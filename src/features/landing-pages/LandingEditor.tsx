"use client";

import Link from "next/link";
import { ArrowLeft, ArrowUpRight, Eye, ImagePlus } from "lucide-react";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { adminApi } from "@/features/admin/api";
import { IMAGE_TYPES, landingFields, type LandingDefinition, type LandingSnapshot, type LandingValues } from "./catalog";
import { prepareLandingImage } from "./prepare-image";

const primaryButton = "inline-flex min-h-11 items-center justify-center gap-2 bg-[#7A2535] px-5 py-2 text-sm font-medium text-white hover:bg-[#611c2a] disabled:cursor-not-allowed disabled:opacity-50";
const secondaryButton = "inline-flex min-h-11 items-center justify-center border border-black/20 bg-white px-4 py-2 text-sm hover:border-[#7A2535] disabled:opacity-50";
const inputClass = "mt-2 block w-full border border-black/20 bg-white px-3 py-2 text-sm focus-visible:outline-[#7A2535]";

type Upload = { file: File; url: string; originalName: string };
type Preview = { changes: Record<string, string>; values: LandingValues };

export function LandingEditor({ page, initial }: { page: LandingDefinition; initial: LandingSnapshot }) {
  const [published, setPublished] = useState(initial);
  const [copy, setCopy] = useState(initial.copy);
  const [uploads, setUploads] = useState<Record<string, Upload>>({});
  const [preparing, setPreparing] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [preview, setPreview] = useState<Preview>();
  const [previewReady, setPreviewReady] = useState(false);
  const frame = useRef<HTMLIFrameElement>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  const urls = useRef(new Map<string, string>());
  const fields = landingFields(page);
  const changes = Object.fromEntries(Object.entries(copy).filter(([key, value]) => (
    value.trim() !== (published.copy[key] ?? fields.copy[key]!.value)
  )));
  const hasChanges = Object.keys(changes).length > 0 || Object.keys(uploads).length > 0;

  useEffect(() => {
    const map = urls.current;
    return () => { for (const url of map.values()) URL.revokeObjectURL(url); };
  }, []);

  useEffect(() => {
    if (!preview) return;
    const receive = (event: MessageEvent) => {
      const target = frame.current?.contentWindow;
      if (!target || event.source !== target || event.origin !== window.location.origin || event.data?.slug !== page.slug) return;
      if (event.data.type === "landing-preview-ready") {
        target.postMessage({ type: "landing-preview-content", slug: page.slug, values: preview.values }, window.location.origin);
      }
      if (event.data.type === "landing-preview-rendered") setPreviewReady(true);
    };
    window.addEventListener("message", receive);
    dialog.current?.showModal();
    return () => window.removeEventListener("message", receive);
  }, [page.slug, preview]);

  function releaseUpload(slot: string) {
    const url = urls.current.get(slot);
    if (url) URL.revokeObjectURL(url);
    urls.current.delete(slot);
  }

  async function selectImage(slot: string, file: File) {
    setPreparing(slot);
    setError("");
    setNotice("");
    try {
      const image = await prepareLandingImage(file);
      releaseUpload(slot);
      const url = URL.createObjectURL(image);
      urls.current.set(slot, url);
      setUploads(current => ({ ...current, [slot]: { file: image, url, originalName: file.name } }));
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Não foi possível preparar a imagem.");
    } finally {
      setPreparing("");
    }
  }

  function openPreview(event: FormEvent) {
    event.preventDefault();
    if (!hasChanges || preparing) return;
    for (const [key, value] of Object.entries(changes)) {
      if (!value.trim()) {
        setError(`Preencha o campo “${fields.copy[key]!.label}”.`);
        return;
      }
    }
    const images = { ...published.images };
    for (const [slot, upload] of Object.entries(uploads)) images[slot] = upload.url;
    const trimmedChanges = Object.fromEntries(Object.entries(changes).map(([key, value]) => [key, value.trim()]));
    setError("");
    setPreviewReady(false);
    setPreview({ changes: trimmedChanges, values: { copy: { ...published.copy, ...trimmedChanges }, images } });
  }

  async function publish() {
    if (!preview || !previewReady || busy) return;
    setBusy(true);
    setError("");
    const data = new FormData();
    data.set("revision", published.revision);
    data.set("copy", JSON.stringify(preview.changes));
    for (const [slot, upload] of Object.entries(uploads)) data.set(slot, upload.file);

    try {
      const updated = await adminApi<LandingSnapshot>(`/api/admin/landing-pages/${page.slug}`, { method: "PUT", body: data });
      dialog.current?.close();
      for (const slot of Object.keys(uploads)) releaseUpload(slot);
      setPublished(updated);
      setCopy(updated.copy);
      setUploads({});
      setNotice("Alterações publicadas.");
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Não foi possível publicar.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="min-h-screen bg-[#F7F4EE] px-5 py-7 pb-24 text-[#191010] md:px-8">
      <div className="mx-auto max-w-4xl">
        <Link href="/admin/landing-pages" className="inline-flex items-center gap-2 text-sm hover:underline">
          <ArrowLeft aria-hidden="true" size={17} /> Landing pages
        </Link>
        <header className="mb-6 mt-6 flex flex-wrap items-end justify-between gap-4">
          <div>
            <h1 className="serif text-4xl font-light md:text-5xl">{page.name}</h1>
            <p className="mt-2 text-sm text-black/65">Edite o conteúdo e confira a prévia antes de publicar.</p>
          </div>
          <a href={`/${page.slug}`} target="_blank" rel="noopener noreferrer"
            className="inline-flex items-center gap-2 text-sm text-[#7A2535] underline">
            Abrir página pública <ArrowUpRight aria-hidden="true" size={16} />
          </a>
        </header>
        {notice && <p role="status" className="mb-4 border border-[#2E8E8E]/30 bg-white p-4 text-sm">{notice}</p>}
        {error && !preview && <p role="alert" className="mb-4 border border-[#7A2535]/30 bg-white p-4 text-sm text-[#7A2535]">{error}</p>}
        <form onSubmit={openPreview} className="space-y-3">
          {page.sections.map((section, index) => (
            <details key={section.label} open={index === 0} className="border border-black/10 bg-white">
              <summary className="cursor-pointer px-5 py-4 text-lg font-medium">{section.label}</summary>
              <div className="space-y-5 border-t border-black/10 px-5 py-5">
                {Object.entries(section.copy ?? {}).filter(([key]) => (
                  !Object.values(section.images ?? {}).some(image => image.altKey === key)
                )).map(([key, field]) => {
                  const props = {
                    id: key,
                    name: key,
                    value: copy[key] ?? field.value,
                    maxLength: field.limit,
                    onChange: (event: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => {
                      setCopy(current => ({ ...current, [key]: event.target.value }));
                      setNotice("");
                    },
                    className: inputClass,
                  };
                  return (
                    <div key={key}>
                      <label htmlFor={key} className="block text-sm">{field.label}</label>
                      {field.multiline ? <textarea rows={3} {...props} /> : <input type="text" {...props} />}
                    </div>
                  );
                })}
                {section.images && (
                  <p className="text-sm text-black/65">JPG, PNG ou WebP de até 25 MB. O editor otimiza arquivos maiores para a página.</p>
                )}
                {Object.entries(section.images ?? {}).map(([slot, image]) => {
                  const alt = fields.copy[image.altKey]!;
                  const upload = uploads[slot];
                  return (
                    <div key={slot} className="grid gap-4 border-t border-black/10 pt-4 sm:grid-cols-[9rem_minmax(0,1fr)]">
                      <img src={upload?.url ?? published.images[slot] ?? image.src} alt="" loading="lazy"
                        className="aspect-[3/2] w-36 border border-black/10 object-cover" />
                      <div>
                        <p className="text-sm font-medium">{image.label}</p>
                        <div className="mt-2 flex flex-wrap items-center gap-3">
                          <label className="inline-flex min-h-10 cursor-pointer items-center gap-2 border border-black/20 px-3 text-sm focus-within:outline focus-within:outline-[#7A2535]">
                            <ImagePlus aria-hidden="true" size={16} />
                            {preparing === slot ? "Preparando…" : "Escolher imagem"}
                            <input className="sr-only" type="file" aria-label={`Substituir ${image.label.toLowerCase()}`}
                              accept={IMAGE_TYPES.join(",")} disabled={Boolean(preparing)}
                              onChange={event => {
                                const file = event.currentTarget.files?.[0];
                                event.currentTarget.value = "";
                                if (file) void selectImage(slot, file);
                              }} />
                          </label>
                          {upload && (
                            <button type="button" className="text-sm text-[#7A2535] underline" disabled={Boolean(preparing)}
                              onClick={() => {
                                releaseUpload(slot);
                                setUploads(current => Object.fromEntries(Object.entries(current).filter(([key]) => key !== slot)));
                              }}>Desfazer substituição</button>
                          )}
                        </div>
                        {upload && <p className="mt-2 break-all text-xs text-black/65">{upload.originalName}</p>}
                        <label className="mt-3 block text-sm">
                          {alt.label}
                          <input value={copy[image.altKey] ?? alt.value} maxLength={alt.limit} className={inputClass}
                            onChange={event => {
                              setCopy(current => ({ ...current, [image.altKey]: event.target.value }));
                              setNotice("");
                            }} />
                        </label>
                      </div>
                    </div>
                  );
                })}
              </div>
            </details>
          ))}
          <footer className="sticky bottom-0 flex flex-wrap items-center justify-between gap-3 border border-black/10 bg-white p-3">
            <p className="text-sm text-black/65" aria-live="polite">
              {hasChanges ? "Alterações aguardando publicação." : "Conteúdo publicado."}
            </p>
            <button type="submit" disabled={!hasChanges || Boolean(preparing)} className={primaryButton}>
              <Eye aria-hidden="true" size={18} /> Pré-visualizar
            </button>
          </footer>
        </form>
      </div>

      <dialog ref={dialog} aria-labelledby="landing-preview-title"
        className="m-auto max-h-[94dvh] w-[min(96vw,1280px)] max-w-none border border-black/20 bg-[#F7F4EE] p-0 text-[#191010] backdrop:bg-black/60"
        onCancel={event => { if (busy) event.preventDefault(); }}
        onClose={() => { setPreview(undefined); setPreviewReady(false); }}>
        {preview && (
          <div className="flex h-[92dvh] flex-col">
            <header className="flex shrink-0 flex-wrap items-center justify-between gap-x-5 gap-y-2 border-b border-black/10 px-4 py-3">
              <h2 id="landing-preview-title" className="serif text-xl">Prévia · {page.name}</h2>
              <span className="text-sm text-black/65">{previewReady ? "Esta é a versão que será publicada." : "Carregando prévia…"}</span>
            </header>
            <iframe ref={frame} src={`/admin/landing-pages/preview/${page.slug}`} title={`Prévia da landing page ${page.name}`}
              className="min-h-0 w-full flex-1 border-0 bg-white" />
            {error && <p role="alert" className="px-4 pt-3 text-sm text-[#7A2535]">{error}</p>}
            <footer className="flex shrink-0 flex-wrap justify-end gap-2 border-t border-black/10 p-3">
              <button type="button" onClick={() => dialog.current?.close()} disabled={busy} className={secondaryButton}>Continuar editando</button>
              <button type="button" onClick={() => void publish()} disabled={busy || !previewReady} className={primaryButton}>
                {busy ? "Publicando…" : "Confirmar publicação"}
              </button>
            </footer>
          </div>
        )}
      </dialog>
    </main>
  );
}
