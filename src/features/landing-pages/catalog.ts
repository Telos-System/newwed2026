import { famtourInformation } from "@/content/famtour-information";
import { institutionalProjects, type InstitutionalProjectId } from "@/features/institutional/projects";

export const IMAGE_LIMIT = 512 * 1024;
export const IMAGE_TYPES = ["image/jpeg", "image/png", "image/webp"];
export const LANDING_EDITOR_ROLES = ["admin", "gestor"] as const;

export type LandingSlug = "destinos" | InstitutionalProjectId;
export type LandingValues = { copy: Record<string, string>; images: Record<string, string> };
export type LandingSnapshot = LandingValues & { revision: string; publishedAt: string | null };

type CopyField = { label: string; value: string; limit: number; multiline?: boolean };
type ImageField = { label: string; src: string; altKey: string };
type LandingSection = {
  label: string;
  copy?: Record<string, CopyField>;
  images?: Record<string, ImageField>;
};
export type LandingDefinition = { slug: LandingSlug; name: string; sections: LandingSection[] };

const title = (label: string, value: string): CopyField => ({ label, value, limit: 180 });
const paragraph = (label: string, value: string): CopyField => ({ label, value, limit: 1500, multiline: true });
const alt = (label: string, value: string): CopyField => title(label, value);

export const famtourSlides = [
  { image: "encontro-noronha", alt: "Grupo diante do Morro do Pico, em Fernando de Noronha" },
  { image: "mergulho", alt: "Participantes mergulhando ao lado de uma embarcação" },
  { image: "chegada-noronha", alt: "Grupo diante do letreiro de Noronha" },
  { image: "almoco-famtour", alt: "Participantes reunidos à mesa durante o Famtour" },
  { image: "visita-famtour", alt: "Participantes durante uma visita técnica", position: "50% 45%" },
  { image: "grupo-praia", alt: "Grupo na praia com os morros de Noronha ao fundo" },
  { image: "grupo-coqueiros", alt: "Grupo em Alagoas entre coqueiros", position: "50% 74%" },
  { image: "grupo-piscina", alt: "Grupo à beira da piscina em Noronha", position: "50% 53%" },
  { image: "grupo-mirante", alt: "Participantes reunidos em um mirante de Noronha" },
  { image: "grupo-terraco", alt: "Grupo celebrando em um terraço de Noronha", position: "50% 49%" },
];

const destinations: LandingDefinition = {
  slug: "destinos",
  name: "FamTour",
  sections: [
    {
      label: "Abertura",
      copy: {
        heroTitle: title("Título principal", "Famtour Nordeste"),
        heroEdition: title("Edição em destaque", "Edição 2027"),
        heroDescription: paragraph("Texto de abertura", "O Famtour é uma viagem de imersão para profissionais do mercado de casamentos. Em cada edição, você visita espaços para eventos, conhece fornecedores locais e vive experiências no destino para recomendar com segurança aos seus casais."),
        heroAction: title("Chamada para edições abertas", "Ver edições abertas"),
      },
    },
    {
      label: "Carrossel da abertura",
      copy: Object.fromEntries(famtourSlides.map((slide, index) => [`alt-${slide.image}`, alt(`Texto alternativo da foto ${index + 1}`, slide.alt)])),
      images: Object.fromEntries(famtourSlides.map((slide, index) => [
        slide.image,
        { label: `Foto ${index + 1}`, src: `/assets/destinos/abertura/${slide.image}.webp`, altKey: `alt-${slide.image}` },
      ])),
    },
    {
      label: "Sobre o FamTour",
      copy: {
        experienceTitle: title("Título da experiência", "Não é uma viagem."),
        experienceEmphasis: title("Destaque do título", "É uma especialização no destino."),
        experienceDescription: paragraph("Descrição da experiência", famtourInformation.landingDescription),
        historyAction: title("Chamada para edições anteriores", "CONFIRA EDIÇÕES ANTERIORES"),
      },
    },
    {
      label: "Edições abertas",
      copy: {
        editionsEyebrow: title("Identificação das edições", "FAMTOUR 2027"),
        editionsTitle: title("Título das edições abertas", "Edições abertas"),
      },
    },
    {
      label: "Pré-inscrição",
      copy: {
        interestTitle: title("Título da pré-inscrição", "Pronto para viver essa experiência?"),
        interestDescription: paragraph("Texto da pré-inscrição", "Selecione a edição que mais combina com você e conte um pouco sobre seu perfil. Nossa equipe entrará em contato para apresentar os detalhes, esclarecer dúvidas e orientar os próximos passos."),
      },
    },
  ],
};

function itemFields(prefix: string, items: readonly { title: string; description: string }[]) {
  return Object.fromEntries(items.flatMap((item, index) => [
    [`${prefix}${index}Title`, title(`Título · ${item.title}`, item.title)],
    [`${prefix}${index}Description`, paragraph(`Texto · ${item.title}`, item.description)],
  ]));
}

function projectDefinition(slug: InstitutionalProjectId): LandingDefinition {
  const project = institutionalProjects[slug];
  const sections: LandingSection[] = [
    {
      label: "Abertura",
      copy: {
        heroEyebrow: title("Identificação do projeto", project.eyebrow),
        heroTitle: title("Título principal", project.title),
        heroDescription: paragraph("Texto de abertura", project.description),
        heroAction: title("Chamada principal", project.primary),
        ...(slug !== "feira" ? { secondaryAction: title("Chamada secundária", project.secondary.label) } : {}),
        coverAlt: alt("Texto alternativo da imagem de abertura", project.imageAlt),
      },
      images: { cover: { label: "Imagem de abertura", src: project.image, altKey: "coverAlt" } },
    },
    {
      label: "Apresentação",
      copy: {
        overviewEyebrow: title("Identificação da apresentação", project.intro),
        overviewTitle: title("Título da apresentação", project.heading),
        ...itemFields("pillar", project.pillars),
      },
    },
  ];
  if ("formats" in project) {
    sections.push({
      label: "Formatos de participação",
      copy: {
        formatsTitle: title("Título dos formatos", project.formatsHeading),
        ...itemFields("format", project.formats),
      },
    });
  }
  sections.push({
    label: "Contato",
    copy: {
      contactTitle: title("Título do contato", project.closing),
      contactDescription: paragraph("Texto do contato", project.closingDescription),
      contactAction: title("Chamada de contato", project.contact),
    },
  });
  return { slug, name: project.name, sections };
}

const pages: Record<LandingSlug, LandingDefinition> = {
  destinos: destinations,
  feira: projectDefinition("feira"),
  guia: projectDefinition("guia"),
  workshop: projectDefinition("workshop"),
};

export const landingPages = Object.values(pages);

export function findLandingPage(slug: string) {
  return landingPages.find(page => page.slug === slug);
}

export function landingFields(page: LandingDefinition) {
  return {
    copy: Object.assign({}, ...page.sections.map(section => section.copy)) as Record<string, CopyField>,
    images: Object.assign({}, ...page.sections.map(section => section.images)) as Record<string, ImageField>,
  };
}

export function landingContent(slug: LandingSlug, values: LandingValues) {
  const fields = landingFields(pages[slug]);
  return {
    copy: (key: string) => values.copy[key] ?? fields.copy[key]!.value,
    image: (key: string) => values.images[key] ?? fields.images[key]!.src,
  };
}
