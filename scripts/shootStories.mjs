/**
 * Storybook evidence shots for a pull request: one PNG per story, viewport and colour scheme.
 *
 * Runs against a running Storybook dev server (`npm run storybook`) and reads a small JSON list of
 * shots, so the same command takes the "before" shots on `dev` and the "after" shots on the branch.
 *
 *   node scripts/shootStories.mjs <shots.json> <outDir> [baseUrl] [prefix]
 *
 * shots.json: [{ "name": "calendar-platform", "id": "<story id>", "selector": "[data-testid=…]" }]
 * Every shot is taken at 1280 and 390 px wide, light and dark (Storybook global `scheme`), and
 * written as `<prefix>-<name>-<width>-<scheme>.png`. With `selector`, only that element is shot.
 * Set CHROMIUM_PATH when the installed Chromium does not match the project's Playwright version.
 */
import { mkdir, readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { chromium } from 'playwright';

const [shotsFile, outDir, base = 'http://localhost:6006', prefix = 'shot'] = process.argv.slice(2);
if (!shotsFile || !outDir) {
    console.error('usage: node scripts/shootStories.mjs <shots.json> <outDir> [baseUrl] [prefix]');
    process.exit(2);
}

const VIEWPORTS = [
    { width: 1280, height: 900 },
    { width: 390, height: 844 },
];
const SCHEMES = ['light', 'dark'];

const shots = JSON.parse(await readFile(shotsFile, 'utf8'));
await mkdir(outDir, { recursive: true });

const browser = await chromium.launch(
    process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : undefined,
);
try {
    for (const viewport of VIEWPORTS) {
        for (const scheme of SCHEMES) {
            const context = await browser.newContext({ viewport, colorScheme: scheme, deviceScaleFactor: 2 });
            const page = await context.newPage();
            for (const shot of shots) {
                const url = `${base}/iframe.html?id=${shot.id}&viewMode=story&globals=scheme:${scheme}`;
                await page.goto(url, { waitUntil: 'networkidle' });
                await page.locator('#storybook-root').waitFor({ state: 'visible' });
                // Let play functions and late MSW answers settle before the shot.
                await page.waitForTimeout(shot.settleMs ?? 1500);
                const file = join(outDir, `${prefix}-${shot.name}-${viewport.width}-${scheme}.png`);
                if (shot.selector) await page.locator(shot.selector).first().screenshot({ path: file });
                else await page.screenshot({ path: file, fullPage: true });
                console.log(file);
            }
            await context.close();
        }
    }
} finally {
    await browser.close();
}
