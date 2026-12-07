import { z } from "zod";
import { validBillingDocument } from "@/features/billing/billing-document";

export const checkoutContactFields = z.object({
  name: z.string().trim().min(3).max(120),
  phone: z.string().trim().min(10).max(24).regex(/^[+()\d\s-]+$/).refine(value => /^(?:55)?[1-9][1-9]9?\d{8}$/.test(value.replace(/\D/g, ""))),
  email: z.string().trim().max(254).email(),
  whatsappConsent: z.boolean(),
});

export const checkoutEditionSlug = z.string().max(150).regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/);
export const checkoutDocumentField = z.string().trim().max(24).refine(validBillingDocument, "Confira o CPF ou CNPJ do pagador.");
