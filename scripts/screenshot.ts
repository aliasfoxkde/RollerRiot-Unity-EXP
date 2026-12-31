#!/usr/bin/env node
/**
 * Dev tool: take a screenshot of the game using Playwright.
 * Usage: npx tsx scripts/screenshot.ts [outputPath]
 * 
 * Requires: npm run build first, then serve dist/ with a static server.
 */

import { chromium } from 'playwright-core';
import { writeFileSync } from 'fs';
import { join } from 'path';

const outputPath = process.argv[2] || 'screenshot.png';

async function takeScreenshot() {
  console.log('Starting browser...');
  
  const browser = await chromium.launch({
    executablePath: '/usr/bin/chromium',
    headless: true,
    args: ['--no-sandbox', '--disable-setuid-sandbox'],
  });

  const page = await browser.newPage();
  await page.setViewportSize({ width: 1280, height: 720 });

  console.log('Loading game...');
  // Note: This expects the game to be served at localhost:3000
  // Run `npm run preview` or `npx serve dist` first
  await page.goto('http://localhost:3000', { waitUntil: 'networkidle' });

  console.log('Waiting for game to initialize...');
  await page.waitForTimeout(2000);

  console.log('Taking screenshot...');
  const screenshot = await page.screenshot({ path: outputPath, fullPage: false });

  await browser.close();

  console.log(`Screenshot saved to ${outputPath}`);
  console.log(`Size: ${(screenshot.length / 1024).toFixed(2)} KB`);
}

takeScreenshot().catch(console.error);