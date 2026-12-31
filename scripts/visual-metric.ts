/**
 * Visual fidelity metric: measures rendering quality via browser screenshots.
 * Outputs a single score 0-100. Higher is better.
 * Usage: npx tsx scripts/visual-metric.ts [url]
 */
import { chromium } from 'playwright-core';

const url = process.argv[2] ?? 'https://aliasfoxkde.github.io/RollerRiot-Unity-EXP/';

interface MetricResult {
  score: number;
  details: Record<string, number>;
}

async function measureVisualFidelity(): Promise<MetricResult> {
  const browser = await chromium.launch({ headless: true });
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });

  await page.goto(url, { waitUntil: 'networkidle', timeout: 30000 });
  await page.waitForTimeout(500);

  // Measure start screen
  const startScreen = await page.evaluate(() => {
    const c = document.getElementById('game') as HTMLCanvasElement;
    const ctx = c.getContext('2d')!;
    const data = ctx.getImageData(0, 0, c.width, c.height).data;

    let pinkPixels = 0;
    let limePixels = 0;
    let whitePixels = 0;
    const colors = new Set<string>();

    for (let i = 0; i < data.length; i += 4 * 17) {
      const r = data[i], g = data[i + 1], b = data[i + 2];
      colors.add(`${r >> 4},${g >> 4},${b >> 4}`);
      if (r > 200 && g < 100 && b > 100) pinkPixels++;
      if (g > 200 && r > 150 && b < 100) limePixels++;
      if (r > 200 && g > 200 && b > 200) whitePixels++;
    }

    return { pinkPixels, limePixels, whitePixels, distinctColors: colors.size };
  });

  // Start game
  await page.keyboard.press('Space');
  await page.waitForTimeout(2000);

  // Measure gameplay
  const gameplay = await page.evaluate(() => {
    const c = document.getElementById('game') as HTMLCanvasElement;
    const ctx = c.getContext('2d')!;
    const data = ctx.getImageData(0, 0, c.width, c.height).data;

    let pinkPixels = 0;
    let limePixels = 0;
    let cyanPixels = 0;
    let darkPixels = 0;
    const colors = new Set<string>();

    for (let i = 0; i < data.length; i += 4 * 17) {
      const r = data[i], g = data[i + 1], b = data[i + 2];
      colors.add(`${r >> 4},${g >> 4},${b >> 4}`);
      if (r > 200 && g < 100 && b > 100) pinkPixels++;
      if (g > 200 && r > 150 && b < 100) limePixels++;
      if (b > 200 && r < 100 && g > 150) cyanPixels++;
      if (r < 80 && g < 80 && b < 80) darkPixels++;
    }

    return { pinkPixels, limePixels, cyanPixels, darkPixels, distinctColors: colors.size };
  });

  // Run for 10 more seconds to see effects
  await page.waitForTimeout(10000);

  const lateGame = await page.evaluate(() => {
    const c = document.getElementById('game') as HTMLCanvasElement;
    const ctx = c.getContext('2d')!;
    const data = ctx.getImageData(0, 0, c.width, c.height).data;

    let pinkPixels = 0;
    let limePixels = 0;
    const colors = new Set<string>();

    for (let i = 0; i < data.length; i += 4 * 17) {
      const r = data[i], g = data[i + 1], b = data[i + 2];
      colors.add(`${r >> 4},${g >> 4},${b >> 4}`);
      if (r > 200 && g < 100 && b > 100) pinkPixels++;
      if (g > 200 && r > 150 && b < 100) limePixels++;
    }

    return { pinkPixels, limePixels, distinctColors: colors.size };
  });

  await browser.close();

  // Calculate score
  // Start screen: title text (pink), subtitle (lime), controls (white)
  const startScore = Math.min(30, (startScreen.pinkPixels / 100) * 10 + 
    (startScreen.limePixels / 50) * 5 + 
    (startScreen.whitePixels / 200) * 5 +
    (startScreen.distinctColors / 10) * 10);

  // Gameplay: skaters (pink + lime), ball (cyan), arena (dark), color diversity
  const gameplayScore = Math.min(40, (gameplay.pinkPixels / 50) * 8 + 
    (gameplay.limePixels / 50) * 8 + 
    (gameplay.cyanPixels / 20) * 6 +
    (gameplay.darkPixels / 1000) * 8 +
    (gameplay.distinctColors / 15) * 10);

  // Late game: effects, particles, more color diversity
  const lateScore = Math.min(30, (lateGame.pinkPixels / 50) * 10 + 
    (lateGame.limePixels / 50) * 10 +
    (lateGame.distinctColors / 20) * 10);

  const totalScore = Math.round(startScore + gameplayScore + lateScore);

  return {
    score: totalScore,
    details: {
      startScreen: Math.round(startScore),
      gameplay: Math.round(gameplayScore),
      lateGame: Math.round(lateScore),
      startPink: startScreen.pinkPixels,
      startLime: startScreen.limePixels,
      startColors: startScreen.distinctColors,
      gamePink: gameplay.pinkPixels,
      gameLime: gameplay.limePixels,
      gameCyan: gameplay.cyanPixels,
      gameColors: gameplay.distinctColors,
      latePink: lateGame.pinkPixels,
      lateLime: lateGame.limePixels,
      lateColors: lateGame.distinctColors,
    },
  };
}

const result = await measureVisualFidelity();
console.log(`\n=== VISUAL FIDELITY METRIC ===\n`);
console.log(`Score: ${result.score}/100\n`);
console.log(`Breakdown:`);
console.log(`  Start screen: ${result.details.startScreen}/30`);
console.log(`  Gameplay: ${result.details.gameplay}/40`);
console.log(`  Late game: ${result.details.lateGame}/30`);
console.log(`\nDetails:`);
Object.entries(result.details).forEach(([k, v]) => {
  console.log(`  ${k}: ${v}`);
});
console.log(`\nTarget: >= 70/100`);
console.log(`Status: ${result.score >= 70 ? '✅ PASS' : '❌ FAIL'}\n`);

process.exit(result.score >= 70 ? 0 : 1);