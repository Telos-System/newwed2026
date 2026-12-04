"use client";

import { Camera, Eye, Pencil, X } from "lucide-react";
import { useSearchParams } from "next/navigation";
import { useEffect, useRef, useState, useSyncExternalStore, type FormEvent, type MouseEvent } from "react";
import { adminApi } from "@/features/admin/api";
import { IMAGE_TYPES, landingFields, type LandingDefinition, type LandingSnapshot } from "./catalog";
import { LandingPageView } from "./LandingPageView";
import { prepareLandingImage } from "./prepare-image";
import "./landing-editor.css";

const primary = "inline-flex min-h-11 items-center justify-center gap-2 bg-[#7A2535] px-4 py-2 text-sm font-medium text-white hover:bg-[#611c2a] disabled:opacity-50";
const secondary = "inline-flex min-h-11 items-center justify-center gap-2 border border-black/20 bg-white px-3 py-2 text-sm text-[#191010] hover:border-[#7A2535] disabled:opacity-50";
const inputClass = "mt-1.5 block w-full border border-black/20 bg-white px-3 py-2 text-base text-[#191010] focus-visible:outline-2 focus-visible:outline-[#7A2535] md:text-sm";
const fieldId = (key: string) => `landing-copy-${key}`;
const uploadId = (key: string) => `landing-image-${key}`;

const subscribe = () => () => {};

type Upload = { file: File; url: string; originalName: string };

export function LandingEditor({ page, initial }: { page: LandingDefinition; initial: LandingSnapshot }) {
  const searchParams = useSearchParams();
  const interactive = useSyncExternalStore(subscribe, () => true, () => false);
  const [editingOverride, setEditing] = useState<boolean>();
  const editing = editingOverride ?? searchParams.get("editar") === "1";
  const [drawerOpen, setDrawerOpen] = useState(true);
  const [published, setPublished] = useState(initial);
  const [copy, setCopy] = useState(initial.copy);
  const [uploads, setUploads] = useState<Record<string, Upload>>({});
  const [previewImage, setPreviewImage] = useState<string>();
  const [preparing, setPreparing] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [confirmation, setConfirmation] = useState<"publish" | "discard">();
  const dialog = useRef<HTMLDialogElement>(null);
  const editButton = useRef<HTMLButtonElement>(null);
  const urls = useRef(new Map<string, string>());

  const fields = landingFields(page);
  const changes = Object.fromEntries(Object.entries(copy).filter(([key, value]) => (
    value.trim() !== (published.copy[key] ?? fields.copy[key]!.value)
  )).map(([key, value]) => [key, value.trim()]));
  const changed = Object.keys(changes).length > 0 || Object.keys(uploads).length > 0;
  const images = { ...published.images, ...Object.fromEntries(Object.entries(uploads).map(([key, upload]) => [key, upload.url])) };

  useEffect(() => {
    const map = urls.current;
    return () => { for (const url of map.values()) URL.revokeObjectURL(url); };
  }, []);

  function focusField(id: string) {
    setDrawerOpen(true);
    requestAnimationFrame(() => {
      const field = document.getElementById(id);
      const section = field?.closest("details");
      if (section) section.open = true;
      field?.focus();
    });
  }

  function clickPage(event: MouseEvent) {
    if (!editing || !(event.target instanceof Element)) return;
    const target = event.target.closest<HTMLElement>("[data-landing-copy], [data-landing-image]");
    const copyKey = target?.dataset.landingCopy;
    const imageKey = target?.dataset.landingImage;
    if (copyKey || imageKey) {
      event.preventDefault();
      event.stopPropagation();
      focusField(copyKey ? fieldId(copyKey) : uploadId(imageKey!));
      return;
    }
    const href = event.target.closest("a")?.getAttribute("href");
    if (href && !href.startsWith("#")) {
      event.preventDefault();
      event.stopPropagation();
    }
  }

  function releaseUpload(slot: string) {
    const url = urls.current.get(slot);
    if (url) URL.revokeObjectURL(url);
    urls.current.delete(slot);
  }

  async function selectImage(slot: string, file: File) {
    setPreparing(slot);
    setError("");
    try {
      const image = await prepareLandingImage(file);
      releaseUpload(slot);
      const url = URL.createObjectURL(image);
      urls.current.set(slot, url);
      setUploads(current => ({ ...current, [slot]: { file: image, url, originalName: file.name } }));
      setPreviewImage(slot);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Não foi possível preparar a imagem.");
    } finally {
      setPreparing("");
    }
  }

  function startConfirmation(action: "publish" | "discard") {
    setError("");
    setConfirmation(action);
    dialog.current?.showModal();
  }

  function requestPublication(event: FormEvent) {
    event.preventDefault();
    if (!changed || preparing || busy) return;
    for (const [key, value] of Object.entries(changes)) {
      if (!value) {
        setError(`Preencha o campo “${fields.copy[key]!.label}”.`);
        focusField(fieldId(key));
        return;
      }
    }
    startConfirmation("publish");
  }

  function finishEditing(snapshot: LandingSnapshot) {
    dialog.current?.close();
    for (const slot of Object.keys(uploads)) releaseUpload(slot);
    setPublished(snapshot);
    setCopy(snapshot.copy);
    setUploads({});
    setEditing(false);
    setDrawerOpen(true);
    setPreviewImage(undefined);
    setError("");
    requestAnimationFrame(() => editButton.current?.focus());
  }

  async function publish() {
    if (busy || confirmation !== "publish") return;
    setBusy(true);
    setError("");
    const data = new FormData();
    data.set("revision", published.revision);
    data.set("copy", JSON.stringify(changes));
    for (const [slot, upload] of Object.entries(uploads)) data.set(slot, upload.file);
    try {
      const updated = await adminApi<LandingSnapshot>(`/api/admin/landing-pages/${page.slug}`, { method: "PUT", body: data });
      finishEditing(updated);
      setNotice("Alterações publicadas.");
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Não foi possível publicar.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <div className={editing && drawerOpen ? "landing-editable" : undefined} onClickCapture={clickPage} onAuxClickCapture={clickPage}
        onSubmitCapture={event => { if (editing) { event.preventDefault(); event.stopPropagation(); } }}>
        <LandingPageView slug={page.slug}
          values={editing ? { copy, images } : { copy: published.copy, images: published.images }}
          preview={editing} previewImage={previewImage} />
      </div>

      <div className="landing-editor-toolbar">
        {editing ? (
          <>
            {changed && <span className="px-2 text-xs font-medium">Rascunho</span>}
            <button type="button" className={secondary} aria-expanded={drawerOpen} aria-controls="landing-editor-panel"
              onClick={() => setDrawerOpen(open => !open)}>
              {drawerOpen ? <Eye aria-hidden="true" size={17} /> : <Pencil aria-hidden="true" size={16} />}
              {drawerOpen ? "Ver página inteira" : "Continuar editando"}
            </button>
            <button type="submit" form="landing-editor-form" disabled={!changed || Boolean(preparing) || busy} className={primary}>Publicar</button>
            <button type="button" aria-label="Sair da edição" title="Sair da edição" disabled={Boolean(preparing) || busy} className={secondary}
              onClick={() => changed ? startConfirmation("discard") : finishEditing(published)}>
              <X aria-hidden="true" size={18} />
            </button>
          </>
        ) : (
          <>
            {notice && <span role="status" className="px-2 text-sm">{notice}</span>}
            <button ref={editButton} type="button" disabled={!interactive} className={primary}
              onClick={() => { setNotice(""); setEditing(true); setDrawerOpen(true); }}>
              <Pencil aria-hidden="true" size={17} /> Editar
            </button>
          </>
        )}
      </div>

      {editing && (
        <aside id="landing-editor-panel" aria-labelledby="landing-editor-title" hidden={!drawerOpen} className="landing-editor-panel">
          <header className="sticky top-0 z-10 border-b border-black/10 bg-[#F7F4EE] px-4 py-3">
            <h2 id="landing-editor-title" className="serif text-xl">Editar · {page.name}</h2>
            <p className="mt-1 text-sm text-black/65">Clique no conteúdo da página ou escolha um campo abaixo.</p>
          </header>
          {error && !confirmation && <p role="alert" className="mx-3 mt-3 border border-[#7A2535]/30 bg-white p-3 text-sm text-[#7A2535]">{error}</p>}
          <form id="landing-editor-form" onSubmit={requestPublication} className="space-y-2 p-3">
            {page.sections.map((section, index) => {
              const imageFields = Object.entries(section.images ?? {});
              return (
                <details key={section.label} open={index === 0} className="border border-black/10 bg-white">
                  <summary className="cursor-pointer px-3 py-3 text-sm font-medium">{section.label}</summary>
                  <div className="space-y-3 border-t border-black/10 p-3">
                    {Object.entries(section.copy ?? {}).filter(([key]) => !imageFields.some(([, image]) => image.altKey === key)).map(([key, field]) => {
                      const props = {
                        id: fieldId(key),
                        value: copy[key] ?? field.value,
                        maxLength: field.limit,
                        onChange: (event: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => {
                          setCopy(current => ({ ...current, [key]: event.target.value }));
                          setError("");
                        },
                        className: inputClass,
                      };
                      return (
                        <div key={key}>
                          <label htmlFor={props.id} className="block text-sm">{field.label}</label>
                          {field.multiline ? <textarea rows={3} {...props} /> : <input type="text" {...props} />}
                        </div>
                      );
                    })}
                    {imageFields.length > 0 && <p className="text-xs text-black/65">JPG, PNG ou WebP de até 25 MB.</p>}
                    {imageFields.map(([slot, image]) => {
                      const alt = fields.copy[image.altKey]!;
                      const upload = uploads[slot];
                      return (
                        <div key={slot} className="space-y-2 border-t border-black/10 pt-3">
                          <div className="flex items-start gap-3">
                            <img src={images[slot] ?? image.src} alt="" loading="lazy" className="aspect-[3/2] w-20 object-cover" />
                            <div className="min-w-0">
                              <p className="text-sm font-medium">{image.label}</p>
                              <label className="mt-1 inline-flex min-h-9 cursor-pointer items-center gap-2 border border-black/20 px-2 text-xs focus-within:outline focus-within:outline-[#7A2535]">
                                <Camera aria-hidden="true" size={15} />
                                {preparing === slot ? "Preparando…" : "Escolher imagem"}
                                <input id={uploadId(slot)} className="sr-only" type="file" aria-label={`Substituir ${image.label.toLowerCase()}`}
                                  accept={IMAGE_TYPES.join(",")} disabled={Boolean(preparing)}
                                  onChange={event => {
                                    const file = event.currentTarget.files?.[0];
                                    event.currentTarget.value = "";
                                    if (file) void selectImage(slot, file);
                                  }} />
                              </label>
                              {upload && <>
                                <p className="mt-1 break-all text-xs text-black/65">{upload.originalName}</p>
                                <button type="button" className="mt-1 text-xs text-[#7A2535] underline" disabled={Boolean(preparing)}
                                  onClick={() => {
                                    releaseUpload(slot);
                                    setUploads(current => Object.fromEntries(Object.entries(current).filter(([key]) => key !== slot)));
                                  }}>Desfazer substituição</button>
                              </>}
                            </div>
                          </div>
                          <label htmlFor={fieldId(image.altKey)} className="block text-sm">{alt.label}</label>
                          <input id={fieldId(image.altKey)} value={copy[image.altKey] ?? alt.value} maxLength={alt.limit}
                            className={inputClass} onChange={event => setCopy(current => ({ ...current, [image.altKey]: event.target.value }))} />
                        </div>
                      );
                    })}
                  </div>
                </details>
              );
            })}
          </form>
        </aside>
      )}

      <dialog ref={dialog} aria-labelledby="landing-confirmation-title" aria-describedby="landing-confirmation-message"
        className="m-auto w-[min(90vw,28rem)] border border-black/20 bg-[#F7F4EE] p-5 text-[#191010] backdrop:bg-black/45"
        onCancel={event => { if (busy) event.preventDefault(); }} onClose={() => { setConfirmation(undefined); setError(""); }}>
        <h2 id="landing-confirmation-title" className="serif text-2xl">
          {confirmation === "discard" ? "Descartar alterações?" : "Publicar alterações?"}
        </h2>
        <p id="landing-confirmation-message" className="mt-2 text-sm">
          {confirmation === "discard" ? "O rascunho desta sessão será descartado." : "O conteúdo que você está vendo ficará disponível na página pública."}
        </p>
        {error && confirmation && <p role="alert" className="mt-3 text-sm text-[#7A2535]">{error}</p>}
        <footer className="mt-5 flex flex-wrap justify-end gap-2">
          <button type="button" disabled={busy} onClick={() => dialog.current?.close()} className={secondary}>Continuar editando</button>
          {confirmation === "discard" ? (
            <button type="button" onClick={() => finishEditing(published)} className={primary}>Descartar alterações</button>
          ) : (
            <button type="button" disabled={busy} onClick={() => void publish()} className={primary}>
              {busy ? "Publicando…" : "Confirmar publicação"}
            </button>
          )}
        </footer>
      </dialog>
    </>
  );
}
