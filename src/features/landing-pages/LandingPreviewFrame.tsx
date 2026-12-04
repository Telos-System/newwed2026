"use client";

import { useEffect, useState, type MouseEvent } from "react";
import { LandingPageView } from "./LandingPageView";
import type { LandingSlug, LandingValues } from "./catalog";

export function LandingPreviewFrame({ slug }: { slug: LandingSlug }) {
  const [values, setValues] = useState<LandingValues>();

  useEffect(() => {
    if (window.parent === window) return;
    const receive = (event: MessageEvent) => {
      if (event.origin === window.location.origin && event.source === window.parent &&
          event.data?.type === "landing-preview-content" && event.data.slug === slug) {
        setValues(event.data.values);
      }
    };
    window.addEventListener("message", receive);
    window.parent.postMessage({ type: "landing-preview-ready", slug }, window.location.origin);
    return () => window.removeEventListener("message", receive);
  }, [slug]);

  useEffect(() => {
    if (values) window.parent.postMessage({ type: "landing-preview-rendered", slug }, window.location.origin);
  }, [slug, values]);

  function keepLinksInPreview(event: MouseEvent) {
    const link = event.target instanceof Element ? event.target.closest("a") : null;
    const href = link?.getAttribute("href");
    if (href && !href.startsWith("#")) event.preventDefault();
  }

  if (!values) return <p className="p-6 text-sm">Aguardando conteúdo do editor…</p>;

  return (
    <div onClickCapture={keepLinksInPreview} onAuxClickCapture={keepLinksInPreview}
      onSubmitCapture={event => { event.preventDefault(); event.stopPropagation(); }}>
      <LandingPageView slug={slug} values={values} preview />
    </div>
  );
}
