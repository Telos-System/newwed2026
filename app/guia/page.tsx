import type { Metadata } from "next";
import { PublishedLanding } from "@/features/landing-pages/PublishedLanding";
import { institutionalProjects } from "@/features/institutional/projects";

export const metadata: Metadata = {
  title: "New Wed Guia · Grupo New Wed",
  description: institutionalProjects.guia.description,
};


export const dynamic = "force-dynamic";

export default function Page() {
  return <PublishedLanding slug="guia" />;
}
