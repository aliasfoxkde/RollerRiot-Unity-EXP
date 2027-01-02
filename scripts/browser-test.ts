/**
 * Comprehensive browser test suite for Roller Riot.
 * Usage: npx tsx scripts/browser-test.ts [url]
 */
import { chromium } from 'playwright-core';
import { writeFileSync, mkdirSync, existsSync } from 'node:fs';

const url = process.argv[2] ?? 'http://127.0.0.1:4181/';
const outDir = 'docs/evidence';
if (!existsSync(outDir)) mkdirSync(outDir, { recursive: true });

interface TestResult {
  name: string;
  passed: boolean;
  details: string;
  screenshot?: string;
}

const results: TestResult[] = [];

function log(name: string, passed: boolean, details: string, screenshot?: string): void {
  results.push({ name, passed, details, screenshot });
  const icon = passed ? '✅' : '❌';
  console.log(`${icon} ${name}: ${details}`);
}

async function runTests(): Promise<void> {
  const browser = await chromium.launch({ headless: true });
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });

  const consoleErrors: string[] = [];
  const pageErrors: string[] = [];

  page.on('console', msg => {
    if (msg.type() === 'error') consoleErrors.push(msg.text());
  });
  page.on('pageerror', err => pageErrors.push(String(err)));

  console.log(`\n=== ROLLER RIOT BROWSER TEST SUITE ===\n`);
  console.log(`Testing: ${url}\n`);

  // Test 1: Page loads
  const resp = await page.goto(url, { waitUntil: 'networkidle', timeout: 30000 });
  log('Page loads', resp?.status() === 200, `HTTP ${resp?.status()}`);

  // Test 2: Canvas exists
  const canvasExists = await page.evaluate(() => {
    const c = document.getElementById('game');
    return c !== null;
  });
  log('Canvas element exists', canvasExists, canvasExists ? 'Found' : 'Missing');

  // Test 3: Start screen renders
  await page.waitForTimeout(500);
  await page.screenshot({ path: `${outDir}/test-01-start-screen.png` });
  const startScreenText = await page.evaluate(() => {
    const c = document.getElementById('hud') as HTMLCanvasElement;
    const ctx = c.getContext('2d')!;
    // Sample center region for title text
    const data = ctx.getImageData(400, 200, 480, 100).data;
    let pinkPixels = 0;
    for (let i = 0; i < data.length; i += 4) {
      const r = data[i], g = data[i + 1], b = data[i + 2];
      // Pink is roughly #FF2E91
      if (r > 200 && g < 100 && b > 100 && b < 200) pinkPixels++;
    }
    return { pinkPixels, totalPixels: data.length / 4 };
  });
  log('Start screen renders title', startScreenText.pinkPixels > 100, 
    `Found ${startScreenText.pinkPixels} pink pixels (title text)`, 
    `${outDir}/test-01-start-screen.png`);

  // Test 4: Press space to start
  await page.keyboard.press('Space');
  await page.waitForTimeout(1000);
  await page.screenshot({ path: `${outDir}/test-02-game-started.png` });
  
  const gameStarted = await page.evaluate(() => {
    const c = document.getElementById('hud') as HTMLCanvasElement;
    const ctx = c.getContext('2d')!;
    // Check for arena floor (dark gray)
    const data = ctx.getImageData(600, 300, 80, 80).data;
    let darkPixels = 0;
    for (let i = 0; i < data.length; i += 4) {
      const r = data[i], g = data[i + 1], b = data[i + 2];
      if (r < 80 && g < 80 && b < 80) darkPixels++;
    }
    return { darkPixels, totalPixels: data.length / 4 };
  });
  log('Game starts (arena visible)', gameStarted.darkPixels > 1000,
    `Found ${gameStarted.darkPixels} dark pixels (arena floor)`,
    `${outDir}/test-02-game-started.png`);

  // Test 5: Game animates (clock changes) — wait out the 3s kickoff freeze first
  await page.waitForTimeout(3500);
  const clock1 = await page.evaluate(() => {
    const c = document.getElementById('hud') as HTMLCanvasElement;
    const ctx = c.getContext('2d')!;
    // Sample clock region (top center, below score digits)
    const data = ctx.getImageData(560, 52, 160, 20).data;
    return Array.from(data).join(',');
  });
  await page.waitForTimeout(1000);
  const clock2 = await page.evaluate(() => {
    const c = document.getElementById('hud') as HTMLCanvasElement;
    const ctx = c.getContext('2d')!;
    const data = ctx.getImageData(560, 52, 160, 20).data;
    return Array.from(data).join(',');
  });
  log('Game animates (clock ticking)', clock1 !== clock2, clock1 !== clock2 ? 'Clock changing' : 'Clock static');

  // Test 6: HUD elements visible
  await page.screenshot({ path: `${outDir}/test-03-hud.png` });
  const hudVisible = await page.evaluate(() => {
    const c = document.getElementById('hud') as HTMLCanvasElement;
    const ctx = c.getContext('2d')!;
    // Check top center for score plate (dark background)
    const scoreData = ctx.getImageData(540, 10, 200, 60).data;
    let darkScore = 0;
    for (let i = 0; i < scoreData.length; i += 4) {
      if (scoreData[i] < 50 && scoreData[i + 1] < 50 && scoreData[i + 2] < 50) darkScore++;
    }
    // Check bottom center for boost meter
    const boostData = ctx.getImageData(565, 680, 150, 15).data;
    let blueBoost = 0;
    for (let i = 0; i < boostData.length; i += 4) {
      const r = boostData[i], g = boostData[i + 1], b = boostData[i + 2];
      if (b > 150 && r < 100) blueBoost++; // Blue boost meter
    }
    return { darkScore, blueBoost };
  });
  log('HUD visible (score + boost)', hudVisible.darkScore > 500 && hudVisible.blueBoost > 50,
    `Score plate: ${hudVisible.darkScore} dark px, Boost: ${hudVisible.blueBoost} blue px`,
    `${outDir}/test-03-hud.png`);

  // Test 7: Minimap visible
  const minimapVisible = await page.evaluate(() => {
    const c = document.getElementById('hud') as HTMLCanvasElement;
    const ctx = c.getContext('2d')!;
    // Check bottom right for minimap (dark background with colored dots)
    const mapData = ctx.getImageData(1140, 580, 120, 120).data;
    let darkMap = 0;
    let coloredDots = 0;
    for (let i = 0; i < mapData.length; i += 4) {
      const r = mapData[i], g = mapData[i + 1], b = mapData[i + 2];
      if (r < 50 && g < 50 && b < 50) darkMap++;
      if ((r > 200 && g < 100) || (g > 200 && r < 150)) coloredDots++; // Pink or lime dots
    }
    return { darkMap, coloredDots };
  });
  log('Minimap visible', minimapVisible.darkMap > 5000 && minimapVisible.coloredDots > 10,
    `Minimap: ${minimapVisible.darkMap} dark px, ${minimapVisible.coloredDots} colored dots`);

  // Test 8: Game runs for 15 seconds (check for goals, movement)
  console.log('\nRunning game for 15 seconds to verify gameplay...\n');
  await page.waitForTimeout(15000);
  await page.screenshot({ path: `${outDir}/test-04-gameplay-15s.png` });
  
  const gameplayState = await page.evaluate(() => {
    const c = document.getElementById('hud') as HTMLCanvasElement;
    const ctx = c.getContext('2d')!;
    // Check score plate for non-zero score
    const scoreData = ctx.getImageData(540, 10, 200, 60).data;
    let whitePixels = 0;
    for (let i = 0; i < scoreData.length; i += 4) {
      const r = scoreData[i], g = scoreData[i + 1], b = scoreData[i + 2];
      if (r > 200 && g > 200 && b > 200) whitePixels++; // White score text
    }
  // Skaters are 3D meshes on the WebGL canvas; verify via the minimap dots instead
  const mapData = ctx.getImageData(1140, 520, 120, 180).data;
  let pinkSkaters = 0;
  let limeSkaters = 0;
  for (let i = 0; i < mapData.length; i += 4) {
    const r = mapData[i], g = mapData[i + 1], b = mapData[i + 2];
    if (r > 200 && g < 100 && b > 100) pinkSkaters++; // Riot pink #FF2E91
    if (g > 200 && r > 150 && b < 100) limeSkaters++; // Blitz lime #B7F52B
  }
  return { whitePixels, pinkSkaters, limeSkaters };
  });
  log('Gameplay active (skaters visible)', gameplayState.pinkSkaters > 100 && gameplayState.limeSkaters > 10,
    `Pink skaters: ${gameplayState.pinkSkaters}px, Lime skaters: ${gameplayState.limeSkaters}px`,
    `${outDir}/test-04-gameplay-15s.png`);

  // Test 9: No console errors
  log('No console errors', consoleErrors.length === 0,
    consoleErrors.length === 0 ? 'Clean' : `${consoleErrors.length} errors: ${consoleErrors.join(', ')}`);

  // Test 10: No page errors
  log('No page errors', pageErrors.length === 0,
    pageErrors.length === 0 ? 'Clean' : `${pageErrors.length} errors: ${pageErrors.join(', ')}`);

  await browser.close();

  // Summary
  console.log('\n=== TEST SUMMARY ===\n');
  const passed = results.filter(r => r.passed).length;
  const failed = results.filter(r => !r.passed).length;
  console.log(`Total: ${results.length} | Passed: ${passed} | Failed: ${failed}\n`);
  
  if (failed > 0) {
    console.log('Failed tests:');
    results.filter(r => !r.passed).forEach(r => {
      console.log(`  ❌ ${r.name}: ${r.details}`);
    });
    process.exit(1);
  } else {
    console.log('✅ All tests passed!\n');
  }
}

runTests().catch(err => {
  console.error('Test suite failed:', err);
  process.exit(1);
});