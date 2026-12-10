import { expect, test } from '@playwright/test';
const origin = process.env.VISUAL_BASE_URL ?? 'http://localhost:4173';
const noronhaPath = '/destinos/inscricao/famtour-noronha-maio-2027';

test('home, destinos e outros destinos não exibem popup nem atalho flutuante do e-book', async ({ page }) => {
  for (const path of ['/', '/destinos', '/destinos/formulario', '/destinos/inscricao/famtour-alagoas-fevereiro-2027']) {
    await page.goto(`${origin}${path}`, { waitUntil: 'domcontentloaded' });
    await expect(page.getByRole('dialog', { name: 'Noronha além do cenário' })).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'E-book gratuito', exact: true })).toHaveCount(0);
    await expect(page.locator('#ebook-noronha')).toHaveCount(0);
  }
});

for (const [width, height] of [[320, 568], [390, 844], [768, 1024], [1440, 900]]) {
  test(`seção de e-book na página de Noronha acessível em ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await page.goto(`${origin}${noronhaPath}`, { waitUntil: 'domcontentloaded' });
    await expect(page.getByRole('dialog', { name: 'Noronha além do cenário' })).toHaveCount(0);
    const section = page.locator('#ebook-noronha');
    await section.scrollIntoViewIfNeeded();
    await expect(section.getByRole('heading', { name: 'Noronha além do cenário' })).toBeVisible();
    for (const field of ['Nome completo', 'Nome da empresa', 'E-mail', 'WhatsApp com DDD']) {
      await expect(section.getByLabel(field, { exact: true })).toBeVisible();
    }
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  });
}

test('pedido do e-book em Noronha só confirma após resposta e falha permite tentar novamente', async ({ page }) => {
  let attempts = 0;
  await page.route('**/api/public/config', route => route.fulfill({ json: { leadSubmissionEnabled: true, turnstileSiteKey: '' } }));
  await page.route('**/api/public/ebook', route => {
    attempts++;
    expect(route.request().postDataJSON()).toMatchObject({ nome: 'VALIDACAO Pessoa', empresa: 'Empresa sintética', consent: { accepted: true } });
    return route.fulfill({ status: attempts === 1 ? 503 : 200, json: attempts === 1 ? { message: 'Tente novamente.' } : { accepted: true, downloadUrl: null } });
  });
  await page.goto(`${origin}${noronhaPath}`, { waitUntil: 'domcontentloaded' });
  const section = page.locator('#ebook-noronha');
  await section.scrollIntoViewIfNeeded();
  await section.getByLabel('Nome completo', { exact: true }).fill('VALIDACAO Pessoa');
  await section.getByLabel('Nome da empresa', { exact: true }).fill('Empresa sintética');
  await section.getByLabel('E-mail', { exact: true }).fill('ebook@example.test');
  await section.getByLabel('WhatsApp com DDD', { exact: true }).fill('81999990001');
  await section.getByRole('checkbox').check();
  await section.getByRole('button', { name: 'Receber e-book', exact: true }).click();
  await expect(section.getByRole('alert')).toHaveText('Tente novamente.');
  await expect(section.getByText('Cadastro recebido!')).not.toBeVisible();
  await section.getByRole('button', { name: 'Receber e-book', exact: true }).click();
  await expect(section.getByRole('status')).toContainText('Cadastro recebido!');
  await expect(section.getByRole('status')).toContainText('ainda não está disponível');
  await expect(section.getByRole('link', { name: 'Baixar e-book' })).toHaveCount(0);
});

test('página dedicada do formulário carrega sem popup e pré-seleciona edição pela URL', async ({ page }) => {
  await page.goto(`${origin}/destinos/formulario?edicao=famtour-noronha-maio-2027&utm_source=instagram`, { waitUntil: 'domcontentloaded' });
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(page.getByLabel('Nome completo *')).toBeVisible();
  await expect(page.getByLabel('WhatsApp com DDD *')).toBeVisible();
});
