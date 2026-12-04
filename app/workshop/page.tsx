import type { Metadata } from "next";
import { PublishedLanding } from "@/features/landing-pages/PublishedLanding";
import { institutionalProjects } from "@/features/institutional/projects";

export const metadata: Metadata = {
  title: "New Wed Workshop · Grupo New Wed",
  description: institutionalProjects.workshop.description,
};


export const dynamic = "force-dynamic";

export default function Page() {
  return <PublishedLanding slug="workshop" />;
}
