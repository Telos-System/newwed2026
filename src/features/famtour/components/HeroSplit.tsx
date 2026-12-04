"use client";

import { ChevronLeft, ChevronRight, Pause, Play } from "lucide-react";
import { useEffect, useState, useSyncExternalStore } from "react";

import { famtourSlides as slides, landingContent, type LandingValues } from "@/features/landing-pages/catalog";

const intervalMs = 5000;
const wrapSlide = (index: number) => (index + slides.length) % slides.length;

const motionQuery = "(prefers-reduced-motion: reduce)";
const prefersReducedMotion = () => window.matchMedia(motionQuery).matches;
const initialMotionPreference = () => true;

function subscribeToMotionPreference(notify: () => void) {
  const preference = window.matchMedia(motionQuery);
  preference.addEventListener("change", notify);
  return () => preference.removeEventListener("change", notify);
}

export function HeroSplit({ values, preview, initialImage }: { values: LandingValues; preview: boolean; initialImage?: string }) {
  const content = landingContent("destinos", values);
  const [current, setCurrent] = useState(() => Math.max(0, slides.findIndex(slide => slide.image === initialImage)));
  const [playbackOverride, setPlaybackOverride] = useState<boolean | null>(null);
  const reducedMotion = useSyncExternalStore(subscribeToMotionPreference, prefersReducedMotion, initialMotionPreference);
  const playing = playbackOverride ?? (!preview && !reducedMotion);
  const previous = wrapSlide(current - 1);
  const next = wrapSlide(current + 1);

  useEffect(() => {
    if (!playing) return;
    const timer = window.setTimeout(() => setCurrent(next), intervalMs);
    return () => window.clearTimeout(timer);
  }, [next, playing]);

  return (
    <section id="inicio" className="nw-home nw-detail-hero nw-destinos-hero" aria-labelledby="destinos-title">
      <div className="nw-detail-copy">
        <a className="nw-back-link" href="/#projetos">← Todos os projetos</a>
        <img src="/logo-newed-destinos-transparent.png" width={72} height={72} alt="New Wed Destinos" className="nw-detail-brand nw-destinos-hero-brand" />
        <p className="nw-eyebrow">New Wed Destinos</p>
        <h1 id="destinos-title" data-landing-copy="heroTitle">{content.copy("heroTitle")} <span data-landing-copy="heroEdition">{content.copy("heroEdition")}</span></h1>
        <p className="nw-detail-description" data-landing-copy="heroDescription">{content.copy("heroDescription")}</p>
        <div className="nw-detail-actions">
          <a data-landing-copy="heroAction" href="#famtours" className="nw-button nw-destinos-cta">{content.copy("heroAction")}</a>
        </div>
      </div>

      <div className="nw-destinos-photo" role="region" aria-label="Fotos do FAMTOUR">
        {[previous, current, next].map(index => {
          const slide = slides[index]!;
          const active = index === current;
          return (
            <img key={slide.image} data-landing-image={active ? slide.image : undefined} src={content.image(slide.image)}
              alt={active ? content.copy(`alt-${slide.image}`) : ""} aria-hidden={!active}
              className={active ? "is-active" : undefined}
              loading={active ? "eager" : "lazy"}
              style={{ objectPosition: slide.position }} />
          );
        })}
        <div className="nw-destinos-slide-controls">
          <button type="button" aria-label="Foto anterior" onClick={() => setCurrent(previous)}><ChevronLeft aria-hidden="true" size={18} /></button>
          <span aria-label={`Foto ${current + 1} de ${slides.length}`}>{current + 1} / {slides.length}</span>
          <button type="button" aria-label="Próxima foto" onClick={() => setCurrent(next)}><ChevronRight aria-hidden="true" size={18} /></button>
          <button type="button" className="nw-destinos-slide-playback" aria-label={playing ? "Pausar carrossel" : "Reproduzir carrossel"} onClick={() => setPlaybackOverride(!playing)}>
            {playing ? <Pause aria-hidden="true" size={15} /> : <Play aria-hidden="true" size={15} />}
          </button>
        </div>
      </div>
    </section>
  );
}
