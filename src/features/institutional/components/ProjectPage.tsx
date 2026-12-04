import Link from "next/link";
import { landingContent, type LandingValues } from "@/features/landing-pages/catalog";
import { FeiraHistory } from "./FeiraHistory";
import { InstitutionalHeader } from "./InstitutionalHeader";
import { institutionalProjects, type InstitutionalProjectId } from "../projects";
import { PROJECT_INSTAGRAM_URLS, waLink } from "../contact";

export function ProjectPage({ projectId, values }: { projectId: InstitutionalProjectId; values: LandingValues }) {
  const { copy, image } = landingContent(projectId, values);
  const project = institutionalProjects[projectId];
  return (
    <div className={`nw-home nw-project-page nw-project-${projectId}`}>
      <InstitutionalHeader currentProject={projectId} />
      <main>
        <section className="nw-detail-hero" aria-labelledby="project-title">
          <div className="nw-detail-copy">
            <Link className="nw-back-link" href="/#projetos">← Todos os projetos</Link>
            {"brand" in project && <img className="nw-detail-brand" {...project.brand} />}
            <p className="nw-eyebrow" data-landing-copy="heroEyebrow">{project.name} · {copy("heroEyebrow")}</p>
            <h1 id="project-title" data-landing-copy="heroTitle">{copy("heroTitle")}</h1>
            <p className="nw-detail-description" data-landing-copy="heroDescription">{copy("heroDescription")}</p>
            <div className="nw-detail-actions">
              <a className="nw-button nw-button-dark" href={projectId === "guia" ? "#contato" : waLink(`Olá! Gostaria de informações para ${projectId === "feira" ? "visitar a New Wed Feira" : "participar do New Wed Workshop"}.`)} data-landing-copy="heroAction">{copy("heroAction")}</a>
              {projectId !== "feira" && <a className="nw-button nw-button-light-outline" href={project.secondary.href} data-landing-copy="secondaryAction">{copy("secondaryAction")}</a>}
            </div>
          </div>
          <img className="nw-detail-image" data-landing-image="cover" src={image("cover")} alt={copy("coverAlt")} />
        </section>
        <section className="nw-detail-section" aria-labelledby="project-overview">
          <p className="nw-eyebrow" data-landing-copy="overviewEyebrow">{copy("overviewEyebrow")}</p>
          <h2 id="project-overview" data-landing-copy="overviewTitle">{copy("overviewTitle")}</h2>
          <div className="nw-detail-grid">
            {project.pillars.map((pillar, index) => (
              <article key={pillar.title}>
                <span className="nw-eyebrow">{String(index + 1).padStart(2, "0")}</span>
                <h3 data-landing-copy={`pillar${index}Title`}>{copy(`pillar${index}Title`)}</h3>
                <p data-landing-copy={`pillar${index}Description`}>{copy(`pillar${index}Description`)}</p>
              </article>
            ))}
          </div>
        </section>
        {projectId === "feira" && (
          <section className="nw-numbers" aria-label="A feira em números">
            <div className="nw-numbers-inner">
              {[["2016", "Desde"], ["+5 mil", "Visitantes por edição"], ["+100", "Expositores"], ["+8 milhões", "Em contratos movimentados"]].map(([value, label]) => (
                <div className="nw-number" key={label}><strong>{value}</strong><span>{label}</span></div>
              ))}
            </div>
          </section>
        )}
        {projectId === "feira" && <FeiraHistory />}
        {"formats" in project && (
          <section className="nw-detail-section nw-detail-formats" id="formatos" aria-labelledby="project-formats">
            <p className="nw-eyebrow">Formatos de participação</p>
            <h2 id="project-formats" data-landing-copy="formatsTitle">{copy("formatsTitle")}</h2>
            <div className="nw-detail-grid">
              {project.formats.map((format, index) => (
                <article key={format.title}><h3 data-landing-copy={`format${index}Title`}>{copy(`format${index}Title`)}</h3><p data-landing-copy={`format${index}Description`}>{copy(`format${index}Description`)}</p></article>
              ))}
            </div>
          </section>
        )}
        <section className="nw-detail-contact" id="contato" aria-labelledby="project-contact">
          <p className="nw-eyebrow">{projectId === "guia" ? "Fale com a equipe" : "Faça parte do"} · {project.name}{projectId === "feira" ? " Tendência" : ""}</p>
          <h2 id="project-contact" data-landing-copy="contactTitle">{copy("contactTitle")}</h2>
          <p data-landing-copy="contactDescription">{copy("contactDescription")}</p>
          <a className="nw-button nw-button-dark" href={waLink(`Olá! Gostaria de informações sobre ${project.name}${projectId === "feira" ? " para ser expositor" : ""}.`)} target="_blank" rel="noopener noreferrer" data-landing-copy="contactAction">{copy("contactAction")}</a>
        </section>
      </main>
      <footer className="nw-footer">
        <span>© 2026 Grupo New Wed</span>
        <Link href="/#projetos">Todos os projetos</Link>
        <a href={PROJECT_INSTAGRAM_URLS[projectId]} target="_blank" rel="noopener noreferrer" aria-label={`Instagram ${project.name} no rodapé`}>Instagram · {project.name}</a>
        <span>Pernambuco · Alagoas · Rio Grande do Norte</span>
      </footer>
    </div>
  );
}
