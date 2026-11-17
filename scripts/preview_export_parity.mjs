import { createRequire } from 'node:module';
import { mkdir, writeFile } from 'node:fs/promises';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright-core');
const outputDir = new URL('../outputs/parity/', import.meta.url);
await mkdir(outputDir, { recursive: true });

async function captureStablePreview(page, canvas) {
  let previous = null;
  for (let attempt = 0; attempt < 90; attempt += 1) {
    await page.waitForTimeout(1000);
    const current = await canvas.screenshot();
    if (previous !== null && current.equals(previous)) {
      return current;
    }
    previous = current;
  }
  throw new Error('Preview did not stabilize within 90 seconds');
}

const browser = await chromium.launch({ headless: true, channel: 'chrome' });
try {
  const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
  await page.goto(process.env.PARITY_FRONTEND_URL ?? 'http://127.0.0.1:5174/');
  const canvas = page.locator('canvas[aria-label="分形实时预览"]');
  await canvas.waitFor();
  await page.waitForTimeout(4000);

  await page.locator('#output-width').fill('320');
  await page.locator('#output-height').fill('336');
  await page.locator('#output-iterations').fill(process.env.EXPORT_ITERATIONS ?? '200000');
  await page.locator('#output-format').selectOption('png');
  await page.locator('#splat-mode').selectOption({ label: process.env.SPLAT_LABEL ?? '高斯柔化' });
  if (process.env.PREVIEW_QUALITY) {
    await page.locator('#preview-quality').selectOption(process.env.PREVIEW_QUALITY);
  }
  await writeFile(new URL('preview.png', outputDir), await captureStablePreview(page, canvas));

  const requestPromise = page.waitForRequest((request) =>
    request.url().endsWith('/api/v1/render') && request.method() === 'POST',
  );
  await page.locator('.export-button').click();
  const request = await requestPromise;
  await writeFile(new URL('params.json', outputDir), request.postData() ?? '', 'utf8');

  await page.locator('.download-link').waitFor({ timeout: 30000 });
  const downloadPromise = page.waitForEvent('download');
  await page.locator('.download-link').click();
  const download = await downloadPromise;
  await download.saveAs(new URL('export.png', outputDir).pathname);
  console.log('Captured preview.png, export.png, and params.json');
} finally {
  await browser.close();
}
