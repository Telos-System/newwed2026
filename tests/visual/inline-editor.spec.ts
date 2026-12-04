import { execFileSync } from "node:child_process";
import { expect, test } from "@playwright/test";

const origin = (process.env.VISUAL_BASE_URL ?? "http://localhost:4173").replace(/\/$/, "");
const email = "landing-editor@example.test";
const password = "Synthetic-inline-test-password!";

test("editor autorizado atualiza a própria página e pede confirmação antes de publicar", async ({ page, browser }) => {
  test.skip(Boolean(process.env.VISUAL_BASE_URL), "Usa uma conta sintética provisionada no D1 local.");
  execFileSync("npx", ["wrangler", "d1", "migrations", "apply", "new-wed-platform-development", "--local"], { stdio: "pipe" });
  execFileSync("npx", ["tsx", "scripts/provision-admin.ts", email, "--local"], {
    input: password, stdio: ["pipe", "pipe", "pipe"],
  });

  const visitor = await browser.newPage();
  try {
    await visitor.goto(`${origin}/workshop?editar=1`);
    const publicTitle = visitor.getByRole("heading", { level: 1 });
    const original = await publicTitle.innerText();
    await expect(visitor.getByRole("button", { name: "Editar", exact: true })).toHaveCount(0);
    await expect(visitor.getByRole("heading", { name: "Editar · New Wed Workshop" })).toHaveCount(0);

    await page.goto(`${origin}/admin/login`);
    await page.getByLabel("E-mail", { exact: true }).fill(email);
    await page.getByLabel("Senha", { exact: true }).fill(password);
    await page.getByRole("button", { name: "Entrar", exact: true }).click();
    await expect(page).toHaveURL(`${origin}/admin`);
    await page.goto(`${origin}/workshop`);

    const editableTitle = page.getByRole("heading", { level: 1 });
    await page.getByRole("button", { name: "Editar", exact: true }).click();
    await editableTitle.click();
    const field = page.getByLabel("Título principal", { exact: true });
    await expect(field).toBeFocused();
    await field.fill("Workshop · rascunho de teste");
    await expect(editableTitle).toHaveText("Workshop · rascunho de teste");
    await page.getByRole("button", { name: "Ver página inteira" }).click();
    await expect(field).not.toBeVisible();
    await expect(editableTitle).toHaveText("Workshop · rascunho de teste");

    await page.getByRole("button", { name: "Publicar", exact: true }).click();
    const confirmation = page.getByRole("dialog", { name: "Publicar alterações?" });
    await expect(confirmation).toBeVisible();
    await visitor.reload();
    await expect(publicTitle).toHaveText(original);

    await confirmation.getByRole("button", { name: "Continuar editando", exact: true }).click();
    await expect(editableTitle).toHaveText("Workshop · rascunho de teste");
    await page.getByRole("button", { name: "Sair da edição" }).click();
    await page.getByRole("button", { name: "Descartar alterações", exact: true }).click();
    await expect(editableTitle).toHaveText(original);
  } finally {
    await visitor.close();
  }
});
