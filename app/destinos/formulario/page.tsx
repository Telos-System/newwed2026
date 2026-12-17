import { Suspense } from "react";
import type { Metadata } from "next";
import { StandaloneFormPage } from "@/features/famtour/StandaloneFormPage";

export const metadata: Metadata = {
  title: "Pré-inscrição · FAMTOUR New Wed Destinos 2027",
  description: "Preencha sua pré-inscrição para os FAMTOURs New Wed Destinos 2027.",
};

export default function Page() {
  return (
    <Suspense fallback={<div className="min-h-screen bg-white" />}>
      <StandaloneFormPage />
    </Suspense>
  );
}
