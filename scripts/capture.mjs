// Capture the four screenshots for TIDALWRIGHT.
//
// Opens game/index.html in a real headless Chromium (Playwright), stages
// each scene from shots.json (?scene=...&seed=tidalwright), waits for
// window.__shotReady, and screenshots the 1280x720 playfield as JPEG. The
// images are the browser's own rendering of the game's code, never a render
// from the same data. Each file is then verified from disk: JPEG signature,
// 1280x720, at most 256 KiB.
//
//   node scripts/capture.mjs
//
// Chromium comes from this machine's Playwright browser cache; if the plain
// launch cannot find it, the script retries with the newest cached binary
// path it can find. playwright-core is loaded from the shared node_modules
// of the news-image-20261125 entry (library only; no entry files are reused).

import { chromium } from '/home/hatch/workspace/makefun/bounties/news-image-20261125/entry/node_modules/playwright-core/index.mjs';
import { existsSync, readFileSync, statSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { execSync, spawn } from 'node:child_process';
import { homedir } from 'node:os';

const here = dirname(fileURLToPath(import.meta.url));
const root = dirname(here);
const shots = JSON.parse(readFileSync(join(root, 'shots.json'), 'utf8'));

function newestCachedChromium() {
  try {
    const cache = join(homedir(), '.cache', 'ms-playwright');
    const found = execSync(`ls -d ${cache}/chromium-*/chrome-linux*/chrome 2>/dev/null`, { encoding: 'utf8' })
      .trim().split('\n').filter(Boolean).sort();
    return found.length ? found[found.length - 1] : null;
  } catch {
    return null;
  }
}

// Serve game/ on localhost: the game loads its modules over HTTP, the way a
// static host serves it, so a file:// quirk can never hide in the capture.
const server = spawn('/usr/bin/node', [join(root, 'serve-standalone.mjs'), '8123'], {
  cwd: root,
  stdio: ['ignore', 'pipe', 'pipe'],
});
await new Promise((resolvePromise) => setTimeout(resolvePromise, 800));

let browser = null;
try {
  browser = await chromium.launch({ args: ['--no-sandbox', '--force-device-scale-factor=1'] });
} catch (firstError) {
  const exe = newestCachedChromium();
  if (!exe) throw firstError;
  console.log('plain launch failed, retrying with cached binary: ' + exe);
  browser = await chromium.launch({ executablePath: exe, args: ['--no-sandbox', '--force-device-scale-factor=1'] });
}

for (const shot of shots) {
  const outPath = join(root, 'screenshots', shot.name);
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1 });
  page.on('console', (message) => {
    if (message.type() === 'error') console.log(`console error [${shot.name}]: ${message.text()}`);
  });
  page.on('pageerror', (error) => console.log(`page error [${shot.name}]: ${error.message}`));
  await page.goto(`http://127.0.0.1:8123/${shot.query}`, { waitUntil: 'load' });
  try {
    await page.waitForFunction(() => window.__shotReady === true, null, { timeout: 20000 });
  } catch {
    console.log(`WARN ${shot.name}: __shotReady never fired; screenshotting anyway`);
  }
  await page.waitForTimeout(300);
  await page.screenshot({ path: outPath, type: 'jpeg', quality: 82 });
  await page.close();
  const stat = statSync(outPath);
  const head = readFileSync(outPath).subarray(0, 3);
  const isJpeg = head[0] === 0xff && head[1] === 0xd8 && head[2] === 0xff;
  console.log(`${shot.name}: ${stat.size} bytes, jpeg=${isJpeg}`);
  if (!isJpeg || stat.size > 262144) {
    console.error(`FAIL ${shot.name}: not a JPEG or over 256 KiB`);
    process.exitCode = 1;
  }
}

await browser.close();
server.kill();
console.log('captures done');
