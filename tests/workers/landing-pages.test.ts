import { env } from "cloudflare:workers";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { PUT } from "../../app/api/admin/landing-pages/[slug]/route";
import { GET } from "../../app/api/public/landing-images/[slug]/[slot]/route";
import { findLandingPage, IMAGE_LIMIT, type LandingSnapshot } from "@/features/landing-pages/catalog";
import { createSession, sessionCookie } from "@/server/auth/session";
import { loadLanding } from "@/server/landing-pages";

const origin = "https://newwed.test";
const page = findLandingPage("destinos")!;
const slot = "encontro-noronha";
const png = Uint8Array.from(atob("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+a1k0AAAAASUVORK5CYII="), char => char.charCodeAt(0));

beforeEach(() => { env.ALLOW_LOCAL_ACCESS = "false"; });
afterEach(() => { env.ALLOW_LOCAL_ACCESS = "true"; });

async function signIn(role: "admin" | "gestor" | "vendedor") {
  const now = new Date().toISOString();
  const id = `landing-${role}`;
  await env.DB.batch([
    env.DB.prepare("INSERT INTO users (id,email,name,active,created_at,updated_at) VALUES (?,?,?,1,?,?)")
      .bind(id, `${id}@example.test`, "Usuário de teste", now, now),
    env.DB.prepare("INSERT INTO roles (id,user_id,role,created_at) VALUES (?,?,?,?)").bind(`${id}-role`, id, role, now),
  ]);
  return sessionCookie(await createSession(id)).split(";")[0]!;
}

function publication(copy: Record<string, unknown>, revision = "original", file?: File) {
  const body = new FormData();
  body.set("copy", JSON.stringify(copy));
  body.set("revision", revision);
  if (file) body.set(slot, file);
  return body;
}

async function publish(body: FormData, cookie?: string, slug = "destinos", requestOrigin = origin) {
  const request = new Request(`${origin}/api/admin/landing-pages/${slug}`, {
    method: "PUT",
    headers: { origin: requestOrigin, ...(cookie ? { cookie } : {}) },
    body,
  });
  return PUT(request, { params: Promise.resolve({ slug }) });
}

function download(path: string) {
  return GET(new Request(new URL(path, origin)), { params: Promise.resolve({ slug: page.slug, slot }) });
}

describe("publicação de landing pages no Worker com D1", () => {
  it("exige permissão de gestão, mesma origem e página cadastrada", async () => {
    const body = publication({ heroTitle: "Título de teste" });
    expect((await publish(body)).status).toBe(401);
    const seller = await signIn("vendedor");
    expect((await publish(body, seller)).status).toBe(403);
    const manager = await signIn("gestor");
    expect((await publish(body, manager, "destinos", "https://outside.test")).status).toBe(403);
    expect((await publish(body, manager, "crm")).status).toBe(404);
    expect(await loadLanding(page)).toMatchObject({ revision: "original", copy: {}, images: {} });
  });

  it("publica título, texto e bytes da imagem e mantém a foto em uma edição só de texto", async () => {
    const manager = await signIn("gestor");
    const copy = { heroTitle: "Novas experiências", heroDescription: "Texto de apresentação atualizado" };
    const response = await publish(publication(copy, "original", new File([png], "foto.png", { type: "image/png" })), manager);
    expect(response.status).toBe(200);
    const snapshot = await response.json<LandingSnapshot>();
    expect(snapshot.copy).toEqual(copy);
    expect(await loadLanding(page)).toEqual(snapshot);
    expect(await env.DB.prepare("SELECT published_by FROM landing_page_content WHERE slug='destinos'").first("published_by")).toBe("landing-gestor");

    const image = await download(snapshot.images[slot]!);
    expect(image.status).toBe(200);
    expect(image.headers.get("content-type")).toBe("image/png");
    expect(image.headers.get("cache-control")).toContain("immutable");
    expect(new Uint8Array(await image.arrayBuffer())).toEqual(png);

    const next = await publish(publication({ heroTitle: "Famtour Nordeste" }, snapshot.revision), manager);
    expect(next.status).toBe(200);
    expect(await next.json()).toMatchObject({
      copy: { heroDescription: copy.heroDescription },
      images: snapshot.images,
    });
    expect((await loadLanding(page)).copy).not.toHaveProperty("heroTitle");
  });

  it("rejeita campos fora do escopo, arquivo inválido e corpo acima do limite", async () => {
    const admin = await signIn("admin");
    expect((await publish(publication({ themeColor: "#ffffff" }), admin)).status).toBe(422);
    expect((await publish(publication({ heroDescription: "   " }), admin)).status).toBe(422);
    const invalid = new File(["arquivo inválido"], "foto.png", { type: "image/png" });
    expect((await publish(publication({ heroTitle: "Não publicar" }, "original", invalid), admin)).status).toBe(422);
    const large = new File([new Uint8Array(IMAGE_LIMIT + 1)], "foto.png", { type: "image/png" });
    expect((await publish(publication({}, "original", large), admin)).status).toBe(413);
    expect(await loadLanding(page)).toMatchObject({ revision: "original", copy: {}, images: {} });
    expect((await download(`/api/public/landing-images/destinos/${slot}?v=${crypto.randomUUID()}`)).status).toBe(404);
  });

  it("rejeita a segunda publicação concorrente e grava imagem somente para a revisão vencedora", async () => {
    const admin = await signIn("admin");
    const file = new File([png], "foto.png", { type: "image/png" });
    const results = await Promise.all([
      publish(publication({ heroTitle: "Com imagem" }, "original", file), admin),
      publish(publication({ heroTitle: "Somente título" }), admin),
    ]);
    expect(results.map(result => result.status).sort()).toEqual([200, 409]);
    const winner = await results.find(result => result.ok)!.json<LandingSnapshot>();
    expect(await loadLanding(page)).toEqual(winner);
    const mediaCount = Number(await env.DB.prepare("SELECT count(*) AS count FROM landing_page_images").first("count"));
    expect(mediaCount).toBe(Object.keys(winner.images).length);
  });
});
