// Usage: node render.mjs stills 6,20,40   |   node render.mjs video
// Frames are captured by seeking a pure function of t, then piped to ffmpeg.
import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import { writeFileSync } from 'node:fs';
const require = createRequire('/home/sanika/.npm/_npx/702923228c2ce1e6/node_modules/');
const puppeteer = require('puppeteer-core');
const HERE = new URL('.', import.meta.url).pathname;
const ROOT = new URL('../../', import.meta.url).pathname;
const CHROME = `${process.env.HOME}/.cache/ms-playwright/chromium_headless_shell-1234/chrome-headless-shell-linux64/chrome-headless-shell`;
const FFMPEG = `${process.env.HOME}/.cache/ffmpeg-static/ffmpeg`;
const [mode = 'stills', list = ''] = process.argv.slice(2);
const PORT = 5199;

const vite = spawn('npx', ['vite', '--port', String(PORT), '--strictPort'], { cwd: ROOT, stdio: ['ignore', 'pipe', 'inherit'], detached: true });
await new Promise((resolve) => vite.stdout.on('data', (d) => String(d).includes('Local') && resolve()));
const browser = await puppeteer.launch({ executablePath: CHROME, headless: 'shell', args: ['--no-sandbox', '--hide-scrollbars', '--font-render-hinting=none', '--autoplay-policy=no-user-gesture-required'] });
try {
  const page = await browser.newPage();
  await page.setViewport({ width: 1920, height: 1080, deviceScaleFactor: 1 });
  page.on('pageerror', (e) => console.error('PAGE ERROR', e.message));
  page.on('console', (m) => m.type() === 'error' && console.error('CONSOLE', m.text().slice(0, 200)));
  console.log('vite up, opening page');
  await page.goto(`http://localhost:${PORT}/${HERE.slice(ROOT.length)}video.html`, { waitUntil: 'load', timeout: 120000 });
  console.log('loaded');
  await page.waitForFunction(() => typeof window.prepare === 'function', { timeout: 60000 });
  await page.evaluate(() => window.prepare());
  console.log('prepared');
  if (mode === 'stills') {
    for (const t of list.split(',').map(Number)) {
      await page.evaluate((x) => window.seek(x), t);
      await page.screenshot({ path: `${HERE}still-${t}.jpg`, type: 'jpeg', quality: 80 });
      console.log('still', t);
    }
  } else {
    const duration = await page.evaluate(() => window.duration);
    const fps = 30, frames = Math.round(duration * fps);
    const ff = spawn(FFMPEG, ['-y', '-loglevel', 'error', '-f', 'image2pipe', '-framerate', String(fps), '-c:v', 'mjpeg', '-i', '-', '-c:v', 'libx264', '-preset', 'medium', '-crf', '18', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', `${HERE}brag-raw.mp4`], { stdio: ['pipe', 'inherit', 'inherit'] });
    const t0 = Date.now();
    for (let f = 0; f < frames; f++) {
      await page.evaluate((x) => window.seek(x), f / fps);
      const buf = await page.screenshot({ type: 'jpeg', quality: 94 });
      if (!ff.stdin.write(buf)) await new Promise((r) => ff.stdin.once('drain', r));
      if (f % 300 === 0) console.log(`frame ${f}/${frames} ${((Date.now() - t0) / 1000).toFixed(0)}s`);
    }
    ff.stdin.end();
    await new Promise((r) => ff.on('close', r));
    writeFileSync(`${HERE}render-done.txt`, String(frames));
  }
} finally {
  await browser.close();
  process.kill(-vite.pid); // npx starts vite as a child: end the whole group
  process.exit(0);
}
