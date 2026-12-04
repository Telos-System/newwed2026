"use client";

type DividerProps = {
  children: string;
  field?: string;
};

function EditorialDivider({ children, field }: DividerProps) {
  return (
    <div
      className="mx-auto mb-8 flex max-w-md items-center gap-5"
      aria-label={children}
    >
      <span className="h-px flex-1 bg-black/10" />
      <span data-landing-copy={field} className="whitespace-nowrap font-sans text-[0.65rem] uppercase tracking-[0.22em] text-[var(--color-destinos-turquoise)]">
        {children}
      </span>
      <span className="h-px flex-1 bg-black/10" />
    </div>
  );
}

export function OpenEditionsHeading({ eyebrow, title }: { eyebrow: string; title: string }) {
  return (
    <header className="mb-10 text-center">
      <EditorialDivider field="editionsEyebrow">{eyebrow}</EditorialDivider>
      <h2 data-landing-copy="editionsTitle" className="m-0 font-serif text-[2.5rem] font-light text-[#191010]">
        {title}
      </h2>
    </header>
  );
}

export function InterestFormHeading({ title, description }: { title: string; description: string }) {
  return (
    <header className="mb-10 text-center">
      <EditorialDivider>PRÉ-INSCRIÇÃO</EditorialDivider>
      <h2 data-landing-copy="interestTitle" className="m-0 font-serif text-[clamp(2rem,4vw,2.8rem)] font-light leading-[1.15] text-[#191010]">
        {title}
      </h2>
      <p data-landing-copy="interestDescription" className="mt-5 font-sans text-[0.92rem] leading-[1.72] text-black/75">
        {description}
      </p>
    </header>
  );
}
