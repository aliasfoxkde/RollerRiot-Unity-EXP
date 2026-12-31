/**
 * Browser diagnostic: load the game, capture all errors, screenshot each phase.
 * Usage: npx tsx scripts/browser-diag.ts [url]
 */
import { chromium } from 'playwright-core';
import { writeFileSync, mkdirSync, existsSync } from 'node:fs';

const url = process.argv[2] ?? 'https://aliasfoxkde.github.io/RollerRiot-Unity-EXP/';
const outDir = 'docs/evidence';
if (!existsSync(outDir)) mkdirSync(outDir, { recursive: true });

async function main(): Promise<void> {
  const browser = await chromium.launch({ headless: true });
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });

  const consoleErrors: string[] = [];
  const consoleWarnings: string[] = [];
  const pageErrors: string[] = [];

  page.on('console', msg => {
    if (msg.type() === 'error') consoleErrors.push(msg.text());
    if (msg.type() === 'warning') consoleWarnings.push(msg.text());
  });
  page.on('pageerror', err => pageErrors.push(String(err)));

  console.log(`Loading ${url} ...`);
  const resp = await page.goto(url, { waitUntil: 'networkidle', timeout: 30000 });
  console.log(`HTTP ${resp?.status()}`);

  // Wait a moment for the game to initialize
  await page.waitForTimeout(1000);

  // Screenshot start screen
  await page.screenshot({ path: `${outDir}/01-start-screen.png` });
  console.log('Screenshot: 01-start-screen.png');

  // Check canvas exists and has content
  const canvasInfo = await page.evaluate(() => {
    const c = document.getElementById('game') as HTMLCanvasElement | null;
    if (!c) return { exists: false };
    const ctx = c.getContext('2d');
    if (!ctx) return { exists: true, hasCtx: false };
    // Sample some pixels
    const data = ctx.getImageData(0, 0, c.width, c.height).data;
    let nonBlack = 0;
    const colors = new Set<string>();
    for (let i = 0; i < data.length; i += 4 * 97) { // sample every 97th pixel
      const r = data[i], g = data[i + 1], b = data[i + 2];
      if (r > 20 || g > 20 || b > 20) nonBlack++;
      colors.add(`${r >> 4},${g >> 4},${b >> 4}`);
    }
    return { exists: true, hasCtx: true, width: c.width, height: c.height, nonBlack, totalSamples: Math.floor(data.length / (4 * 97)), distinctColors: colors.size };
  });
  console.log('Canvas info:', JSON.stringify(canvasInfo));

  // Press space to start
  console.log('Pressing SPACE to start...');
  await page.keyboard.press('Space');
  await page.waitForTimeout(2000);
  await page.screenshot({ path: `${outDir}/02-after-start.png` });
  console.log('Screenshot: 02-after-start.png');

  // Check if game is running (canvas changing)
  const frame1 = await page.evaluate(() => {
    const c = document.getElementById('game') as HTMLCanvasElement;
    const ctx = c.getContext('2d')!;
    return ctx.getImageData(0, 0, 100, 100).data.slice(0, 400).join(',');
  });
  await page.waitForTimeout(500);
  const frame2 = await page.evaluate(() => {
    const c = document.getElementById('game') as HTMLCanvasElement;
    const ctx = c.getContext('2d')!;
    return ctx.getImageData(0, 0, 100, 100).data.slice(0, 400).join(',');
  });
  console.log(`Canvas changing between frames: ${frame1 !== frame2}`);

  // Try moving
  console.log('Pressing W (move up)...');
  await page.keyboard.down('KeyW');
  await page.waitForTimeout(1000);
  await page.keyboard.up('KeyW');
  await page.screenshot({ path: `${outDir}/03-after-move.png` });
  console.log('Screenshot: 03-after-move.png');

  // Let the game run for a while to see if goals happen
  console.log('Running game for 10 seconds...');
  await page.waitForTimeout(10000);
  await page.screenshot({ path: `${outDir}/04-after-10s.png` });
  console.log('Screenshot: 04-after-10s.png');

  // Report errors
  console.log('\n=== DIAGNOSTIC RESULTS ===');
  console.log(`Console errors: ${consoleErrors.length}`);
  consoleErrors.forEach((e, i) => console.log(`  [${i}] ${e}`));
  console.log(`Page errors: ${pageErrors.length}`);
  pageErrors.forEach((e, i) => console.log(`  [${i}] ${e}`));
  console.log(`Console warnings: ${consoleWarnings.length}`);
  consoleWarnings.slice(0, 5).forEach((e, i) => console.log(`  [${i}] ${e}`));

  await browser.close();

  if (pageErrors.length > 0 || consoleErrors.length > 0) {
    process.exit(1);
  }
}

main().catch(err => {
  console.error('Diagnostic failed:', err);
  process.exit(1);
});