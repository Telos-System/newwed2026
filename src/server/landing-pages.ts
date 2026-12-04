import { Buffer } from "node:buffer";
import { env } from "cloudflare:workers";
import { IMAGE_LIMIT, landingFields, type LandingDefinition, type LandingSnapshot } from "@/features/landing-pages/catalog";
import { HttpError } from "@/server/http";
import { readBodyWithLimit } from "@/server/request-context";

const versionPattern = /^[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}$/;
const defaultRevision = "original";
const copyLimitBytes = 128 * 1024;

type ContentRow = {
  revision: string;
  copy_json: string;
  images_json: string;
  published_at: string;
};

export async function loadLanding(page: LandingDefinition): Promise<LandingSnapshot> {
  const row = await env.DB.prepare("SELECT revision,copy_json,images_json,published_at FROM landing_page_content WHERE slug=?")
    .bind(page.slug).first<ContentRow>();
  if (!row) return { revision: defaultRevision, copy: {}, images: {}, publishedAt: null };
  return {
    revision: row.revision,
    copy: JSON.parse(row.copy_json) as Record<string, string>,
    images: JSON.parse(row.images_json) as Record<string, string>,
    publishedAt: row.published_at,
  };
}

export async function loadPublicLanding(page: LandingDefinition) {
  try {
    return await loadLanding(page);
  } catch (error) {
    console.error(JSON.stringify({ event: "landing_pages.read_failed", slug: page.slug, error: error instanceof Error ? error.message : String(error) }));
    return { copy: {}, images: {} };
  }
}

function imageType(bytes: Uint8Array) {
  if (bytes.length < 16) return;
  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff && bytes.at(-2) === 0xff && bytes.at(-1) === 0xd9) return "image/jpeg";
  const signature = Buffer.from(bytes.subarray(0, 16));
  if (signature.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10])) && signature.toString("ascii", 12, 16) === "IHDR") return "image/png";
  if (signature.toString("ascii", 0, 4) === "RIFF" && signature.toString("ascii", 8, 12) === "WEBP" &&
      ["VP8 ", "VP8L", "VP8X"].includes(signature.toString("ascii", 12, 16))) return "image/webp";
}

async function readPublication(request: Request, page: LandingDefinition) {
  const fields = landingFields(page);
  const contentType = request.headers.get("content-type") ?? "";
  if (!contentType.startsWith("multipart/form-data;")) {
    throw new HttpError(415, "INVALID_PUBLICATION", "Formato de publicação inválido.");
  }
  const bytes = await readBodyWithLimit(request, Object.keys(fields.images).length * IMAGE_LIMIT + copyLimitBytes);
  let form: FormData;
  let input: unknown;
  try {
    form = await new Response(bytes, { headers: { "content-type": contentType } }).formData();
    input = JSON.parse(String(form.get("copy")));
  } catch {
    throw new HttpError(400, "INVALID_PUBLICATION", "Não foi possível ler as alterações.");
  }

  const base = form.get("revision");
  if (typeof base !== "string" || (base !== defaultRevision && !versionPattern.test(base)) ||
      form.getAll("revision").length !== 1 || form.getAll("copy").length !== 1 ||
      !input || typeof input !== "object" || Array.isArray(input)) {
    throw new HttpError(422, "INVALID_PUBLICATION", "As alterações são inválidas.");
  }

  const copy: Record<string, string> = {};
  for (const [key, value] of Object.entries(input)) {
    if (!Object.hasOwn(fields.copy, key)) throw new HttpError(422, "UNKNOWN_LANDING_FIELD", "Campo indisponível para edição.");
    const field = fields.copy[key]!;
    if (typeof value !== "string" || !value.trim() || value.length > field.limit) {
      throw new HttpError(422, "INVALID_LANDING_FIELD", `${field.label} deve ter entre 1 e ${field.limit} caracteres.`);
    }
    copy[key] = value.trim();
  }

  const images: { slot: string; version: string; mime: string; data: string }[] = [];
  for (const [slot, file] of form) {
    if (slot === "copy" || slot === "revision") continue;
    if (!Object.hasOwn(fields.images, slot) || form.getAll(slot).length !== 1 || typeof file === "string") {
      throw new HttpError(422, "UNKNOWN_LANDING_IMAGE", "Campo de imagem indisponível para edição.");
    }
    if (file.size > IMAGE_LIMIT) throw new HttpError(413, "IMAGE_TOO_LARGE", "Cada imagem pode ter até 512 KB.");
    const imageBytes = new Uint8Array(await file.arrayBuffer());
    const mime = imageType(imageBytes);
    if (!mime || mime !== file.type) throw new HttpError(422, "INVALID_IMAGE", "Use uma imagem JPG, PNG ou WebP válida.");
    images.push({ slot, version: crypto.randomUUID(), mime, data: Buffer.from(imageBytes).toString("base64") });
  }
  return { base, copy, images, fields };
}

function outdated() {
  return new HttpError(409, "LANDING_CHANGED", "Esta página foi publicada em outra sessão. Recarregue o editor antes de publicar.");
}

export async function publishLanding(request: Request, page: LandingDefinition, userId: string): Promise<LandingSnapshot> {
  const { base, copy: changes, images: uploads, fields } = await readPublication(request, page);
  const current = await loadLanding(page);
  if (base !== current.revision) throw outdated();

  const copy = { ...current.copy, ...changes };
  for (const key of Object.keys(changes)) {
    if (changes[key] === fields.copy[key]!.value) delete copy[key];
  }
  const images = { ...current.images };
  for (const { slot, version } of uploads) {
    images[slot] = `/api/public/landing-images/${page.slug}/${slot}?v=${version}`;
  }

  const revision = crypto.randomUUID();
  const publishedAt = new Date().toISOString();
  const content = env.DB.prepare(`
    INSERT INTO landing_page_content (slug,revision,copy_json,images_json,published_at,published_by)
    VALUES (?,?,?,?,?,?)
    ON CONFLICT(slug) DO UPDATE SET revision=excluded.revision,copy_json=excluded.copy_json,
      images_json=excluded.images_json,published_at=excluded.published_at,published_by=excluded.published_by
    WHERE landing_page_content.revision=?`)
    .bind(page.slug, revision, JSON.stringify(copy), JSON.stringify(images), publishedAt, userId, base);
  const writeImage = env.DB.prepare(`
    INSERT INTO landing_page_images (slug,slot,version,content_type,data_base64)
    SELECT ?,?,?,?,? WHERE EXISTS (SELECT 1 FROM landing_page_content WHERE slug=? AND revision=?)
    ON CONFLICT(slug,slot) DO UPDATE SET version=excluded.version,content_type=excluded.content_type,data_base64=excluded.data_base64`);
  const [result] = await env.DB.batch([
    content,
    ...uploads.map(({ slot, version, mime, data }) => writeImage.bind(page.slug, slot, version, mime, data, page.slug, revision)),
  ]);
  if (result?.meta.changes !== 1) throw outdated();
  return { revision, copy, images, publishedAt };
}

export async function publishedLandingImage(request: Request, page: LandingDefinition, slot: string) {
  const version = new URL(request.url).searchParams.get("v");
  if (!Object.hasOwn(landingFields(page).images, slot) || !version || !versionPattern.test(version)) {
    throw new HttpError(404, "UNKNOWN_LANDING_IMAGE", "Imagem não encontrada.");
  }
  const image = await env.DB.prepare("SELECT version,content_type,data_base64 FROM landing_page_images WHERE slug=? AND slot=?")
    .bind(page.slug, slot).first<{ version: string; content_type: string; data_base64: string }>();
  if (!image) throw new HttpError(404, "UNKNOWN_LANDING_IMAGE", "Imagem não encontrada.");
  const cacheable = version === image.version;
  return new Response(new Uint8Array(Buffer.from(image.data_base64, "base64")), {
    headers: {
      "content-type": image.content_type,
      "cache-control": cacheable ? "public, max-age=86400, immutable" : "no-store",
      "x-content-type-options": "nosniff",
    },
  });
}
