import { chromium } from 'playwright-core';

const url = process.argv[2] ?? 'http://localhost:8901/';
const outDir = process.argv[3] ?? 'docs/evidence';

async function main(): Promise<void> {
  const b = await chromium.launch({
    headless: true,
    args: ['--no-sandbox', '--use-gl=swiftshader', '--enable-unsafe-swiftshader'],
  });
  const p = await b.newPage({ viewport: { width: 1280, height: 720 } });
  const errs: string[] = [];
  p.on('pageerror', e => errs.push(String(e)));
  p.on('console', m => {
    if (m.type() === 'error') errs.push(m.text());
  });
  await p.goto(url, { waitUntil: 'networkidle', timeout: 30000 });
  await p.waitForTimeout(1500);
  await p.screenshot({ path: `${outDir}/3d-start.png` });
  await p.keyboard.press('Enter');
  await p.waitForTimeout(4000);
  await p.screenshot({ path: `${outDir}/3d-check.png` });
  console.log('errors:', errs.slice(0, 5));
  await b.close();
}

main().catch(e => {
  console.error(e);
  process.exit(1);
});
