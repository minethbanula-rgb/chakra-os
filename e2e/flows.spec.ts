import { test, expect, type Page } from '@playwright/test';
import { readFileSync } from 'node:fs';

async function sampleStudio(page: Page) {
  await page.goto('./');
  await page.getByText('Explore a sample studio').click();
  await page.getByRole('button', { name: 'Open sample studio' }).click();
  await expect(page.getByRole('heading', { level: 1 })).toContainText('Good');
}

test('first run: start fresh', async ({ page }) => {
  await page.goto('./');
  await page.getByLabel('Studio name').fill('Test Studio');
  await page.getByLabel('Your name').fill('Ada Lovelace');
  await page.getByRole('button', { name: 'Create my studio' }).click();
  await expect(page.getByRole('heading', { level: 1 })).toContainText('Ada');
  await expect(page.getByText('All clear for today')).toBeVisible();
});

test('v1 data already in this browser imports in one step', async ({ page }) => {
  const v1 = readFileSync(new URL('../tests/legacy-v1.json', import.meta.url), 'utf8');
  await page.addInitScript((data) => { if (!localStorage.getItem('chakra-studio-os-v2')) localStorage.setItem('chakra-studio-os-v1', data); }, v1);
  await page.goto('./');
  await expect(page.getByText('Your v1 studio is in this browser')).toBeVisible();
  await page.getByRole('button', { name: 'Import my v1 data' }).click();
  await page.goto('./#/work?pview=list&pfilter=all');
  await expect(page.getByText('Historical project').filter({ visible: true }).first()).toBeVisible();
});

test('daily check-in: complete a task, then undo', async ({ page }) => {
  await sampleStudio(page);
  const row = page.getByRole('button', { name: /Refine logo lockups/ }).first();
  await row.getByRole('checkbox').click();
  await expect(page.getByText('Completed “Refine logo lockups”')).toBeVisible();
  await page.getByRole('button', { name: 'Undo' }).click();
  await expect(page.getByRole('checkbox', { name: 'Complete Refine logo lockups' })).toBeVisible();
});

test('quick capture parses project, date and priority', async ({ page, isMobile }) => {
  await sampleStudio(page);
  if (isMobile) await page.getByRole('button', { name: 'New task' }).last().click();
  else await page.keyboard.press('n');
  await page.getByLabel('Task', { exact: true }).fill('Print proofs for Lumi tomorrow high');
  await expect(page.getByText('Lumi website').first()).toBeVisible();
  await page.getByRole('button', { name: 'Add task' }).click();
  await page.goto('./#/work/tasks?tscope=all&tview=list');
  const row = page.getByRole('button', { name: /Complete Print proofs/ }).locator('..');
  await expect(row).toContainText('Lumi website');
  await expect(row).toContainText('Tomorrow');
});

test('invoice to cash: record payment marks it paid and adds income', async ({ page }) => {
  await sampleStudio(page);
  await page.goto('./#/money/invoices');
  await page.getByRole('link', { name: /INV-\d{4}-002/ }).click();
  await page.getByRole('button', { name: 'Record payment' }).first().click();
  await page.getByRole('dialog').getByRole('button', { name: 'Record payment' }).click();
  await expect(page.getByText('Paid', { exact: true }).first()).toBeVisible();
  await page.goto('./#/money/expenses');
  await expect(page.getByText(/INV-\d{4}-002 · Lumi Co\./)).toBeVisible();
});

test('invoice and report download as PDF files', async ({ page }) => {
  await sampleStudio(page);
  await page.goto('./#/money/invoices');
  await page.getByRole('link', { name: /INV-\d{4}-002/ }).click();
  const [download] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Download PDF' }).click()]);
  expect(download.suggestedFilename()).toMatch(/^INV-\d{4}-002 - Lumi Co\.\.pdf$|^INV-\d{4}-002 - Lumi Co\.pdf$/);
  await page.goto('./#/money/reports');
  const [report] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Export PDF' }).click()]);
  expect(report.suggestedFilename()).toMatch(/report .*\.pdf$/);
});

test('client portal shows milestones but no money', async ({ page, context }) => {
  await sampleStudio(page);
  await page.goto('./#/clients');
  await page.getByRole('button', { name: /Nova Labs/ }).click();
  await page.getByRole('button', { name: 'Create portal link' }).click();
  const url = await page.getByLabel('Portal link').inputValue();
  await page.waitForTimeout(400); // local mode saves are debounced
  const portal = await context.newPage();
  await portal.goto(url);
  await expect(portal.getByText('Project updates for Nova Labs')).toBeVisible();
  await expect(portal.getByText('Final identity approved')).toBeVisible();
  await expect(portal.getByText(/INV-|\$/)).toHaveCount(0);
});

test('profile photo uploads and shows across the app', async ({ page }) => {
  await sampleStudio(page);
  await page.goto('./#/settings/profile');
  await expect(page.getByText('Your profile').first()).toBeVisible();
  // a 2×1 red PNG: cropped to a square and resized in the browser
  const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAIAAAABCAYAAAD0In+KAAAAEUlEQVR42mP8z8DwnwEIGAEAD/8B/0JmFJ8AAAAASUVORK5CYII=', 'base64');
  await page.locator('input[type=file]').first().setInputFiles({ name: 'me.png', mimeType: 'image/png', buffer: png });
  await expect(page.getByText('Photo updated')).toBeVisible();
  await expect(page.locator('img[alt="Alex Morgan"]').filter({ visible: true }).first()).toBeVisible();
  await page.goto('./#/');
  await page.getByRole('tab', { name: 'Everyone' }).click();
  await expect(page.locator('img[alt="Alex Morgan"]').filter({ visible: true }).first()).toBeVisible();
});

test('every screen renders without errors', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await sampleStudio(page);
  for (const r of ['work', 'work?pview=list', 'work/tasks', 'work/tasks?tview=board', 'work/tasks?tview=calendar', 'shelf', 'calendar', 'settings/customize', 'clients', 'money', 'money/invoices', 'money/expenses', 'money/subscriptions', 'money/reports', 'settings', 'settings/profile', 'settings/team', 'settings/templates', 'settings/notifications', 'settings/data']) {
    await page.goto(`./#/${r}`);
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  }
  expect(errors).toEqual([]);
});

test('shelf time: moving a project resets its stage clock', async ({ page, isMobile }) => {
  test.skip(isMobile, 'stage select lives on the desktop project header');
  await sampleStudio(page);
  await page.goto('./#/work');
  await page.getByRole('link', { name: /sitting too long/ }).click();
  await page.getByRole('row', { name: /Lumi website/ }).click();
  await expect(page.getByText('· limit 5')).toBeVisible();
  await page.getByLabel('Stage').selectOption('Delivered');
  await expect(page.getByText('· limit 5')).toHaveCount(0);
  await page.getByRole('button', { name: 'Undo' }).click();
  await expect(page.getByText('· limit 5')).toBeVisible();
});

test('customize: words, stage names, modules and brand colour apply everywhere', async ({ page, isMobile }) => {
  test.skip(isMobile, 'sidebar is desktop only');
  await sampleStudio(page);
  await page.goto('./#/settings/customize');
  await page.getByRole('button', { name: 'Agency' }).click();
  await page.getByLabel('Name for Review', { exact: true }).fill('Validation');
  await page.getByLabel('Name for Review', { exact: true }).press('Enter');
  await page.getByRole('checkbox', { name: 'Money' }).click();
  await page.getByRole('button', { name: 'Use #ec4899' }).click();
  const side = page.getByRole('navigation', { name: 'Sidebar' });
  await expect(side.getByRole('link', { name: 'Jobs' })).toBeVisible();
  await expect(side.getByRole('link', { name: 'Money' })).toHaveCount(0);
  expect(await page.evaluate(() => document.documentElement.style.getPropertyValue('--c-accent'))).toBe('#ec4899');
  await side.getByRole('link', { name: 'Jobs' }).click();
  await page.getByRole('tab', { name: 'Board' }).click();
  await expect(page.getByRole('region', { name: 'Validation' })).toBeVisible();
  await page.goto('./#/money');
  await expect(page).toHaveURL(/#\/$/);
});

test('projects can have a small picture', async ({ page, isMobile }) => {
  test.skip(isMobile, 'hover controls are desktop only');
  await sampleStudio(page);
  await page.goto('./#/work?pview=board');
  await page.getByRole('link', { name: 'Lumi website' }).click();
  // 2x2 red PNG
  const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAIAAAACCAYAAABytg0kAAAAEklEQVR42mP8z8DwnwEIGGEMAD3zA/2VwYc0AAAAAElFTkSuQmCC', 'base64');
  await page.locator('input[type="file"][accept^="image/png"]').setInputFiles({ name: 'logo.png', mimeType: 'image/png', buffer: png });
  await expect(page.getByText('Picture updated')).toBeVisible();
  await page.goto('./#/work?pview=board');
  await expect(page.getByRole('link', { name: 'Lumi website' }).locator('img')).toHaveAttribute('src', /^data:image\/png/);
});

test('About StudioOS shows the version, channel and maker', async ({ page }) => {
  await sampleStudio(page);
  await page.goto('./#/settings');
  await page.getByRole('button', { name: 'About StudioOS' }).click();
  const dialog = page.getByRole('dialog', { name: 'About StudioOS' });
  await expect(dialog).toBeVisible();
  await expect(dialog.getByText(/Version 4\.0/)).toBeVisible();
  await expect(dialog.getByText('Alpha', { exact: true })).toBeVisible();
  await expect(dialog.getByText('Mineth Banula', { exact: true })).toBeVisible();
  await expect(dialog.getByText(/Stored in this browser only/)).toBeVisible();
  await expect(dialog.getByRole('link', { name: /Send feedback/ })).toHaveAttribute('href', /github\.com/);
});

test('invoice templates: editing a built-in saves a copy, can be made default, and the invoice preview opens', async ({ page }) => {
  await sampleStudio(page);
  await page.goto('./#/settings/invoices');
  await page.getByRole('button', { name: /^Corporate/ }).click();
  await page.getByLabel('Document title').fill('Tax invoice');
  await expect(page.getByRole('button', { name: /Corporate \(custom\)/ })).toBeVisible();
  await page.getByRole('button', { name: /Make default/ }).click();
  await expect(page.getByText('is now the default')).toBeVisible();
  await page.getByRole('button', { name: 'Add field' }).click();
  await page.getByLabel('Field name').fill('PO number');
  await page.goto('./#/money/invoices');
  await page.locator('a[href*="/money/invoices/"]').first().click();
  await page.getByRole('button', { name: 'Preview' }).click();
  const dlg = page.getByRole('dialog', { name: /Preview/ });
  await expect(dlg).toBeVisible();
  await expect(dlg.getByRole('combobox').first()).toHaveValue(/tpl-/);
});
