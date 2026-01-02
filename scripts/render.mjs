import fs from 'node:fs';
import fsp from 'node:fs/promises';
import path from 'node:path';
import { spawn } from 'node:child_process';
import process from 'node:process';
import puppeteer from 'puppeteer';

function parseArgs(argv) {
  const out = {};
  for (let i = 2; i < argv.length; i++) {
    const a = argv[i];
    if (a.startsWith('--')) {
      const key = a.slice(2);
      const next = argv[i + 1];
      if (!next || next.startsWith('--')) {
        out[key] = true;
      } else {
        out[key] = next;
        i++;
      }
    }
  }
  return out;
}

function pad(n, w) {
  return String(n).padStart(w, '0');
}

function formatTimestamp(d) {
  const yyyy = d.getFullYear();
  const mm = pad(d.getMonth() + 1, 2);
  const dd = pad(d.getDate(), 2);
  const hh = pad(d.getHours(), 2);
  const mi = pad(d.getMinutes(), 2);
  const ss = pad(d.getSeconds(), 2);
  return `${yyyy}${mm}${dd}T${hh}${mi}${ss}`;
}

async function sleep(ms) {
  await new Promise((r) => setTimeout(r, ms));
}

async function ensureDir(p) {
  await fsp.mkdir(p, { recursive: true });
}

async function waitForServer(url, timeoutMs = 30_000) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    try {
      const res = await fetch(url, { cache: 'no-store' });
      if (res.ok) return;
    } catch (_e) {
      // ignore
    }
    await sleep(250);
  }
  throw new Error(`Timed out waiting for server at ${url}`);
}

function run(cmd, args, opts = {}) {
  return new Promise((resolve, reject) => {
    const p = spawn(cmd, args, { stdio: 'inherit', ...opts });
    p.on('error', reject);
    p.on('exit', (code) => {
      if (code === 0) resolve();
      else reject(new Error(`${cmd} ${args.join(' ')} exited with ${code}`));
    });
  });
}

async function main() {
  const args = parseArgs(process.argv);
  const scene = String(args.scene || '');
  if (!['galaxy', 'bigbang', 'dna', 'evolution'].includes(scene)) {
    throw new Error(`--scene must be one of galaxy|bigbang|dna|evolution (got: ${scene})`);
  }
  const seconds = Number(args.seconds ?? 10);
  const fps = Number(args.fps ?? 30);
  const width = Number(args.width ?? 1920);
  const height = Number(args.height ?? 1080);
  const keepFrames = Boolean(args['keep-frames'] || args.keepFrames);
  const port = Number(args.port ?? 5173);

  const repoRoot = process.cwd();
  const outputsDir = path.join(repoRoot, 'outputs');
  const framesDir = path.join(repoRoot, 'frames', scene);
  await ensureDir(outputsDir);
  await ensureDir(framesDir);

  // Unique output file: <slug>_<timestamp>.mp4 (never overwrite)
  let outTs = formatTimestamp(new Date());
  let outFile = path.join(outputsDir, `${scene}_${outTs}.mp4`);
  while (fs.existsSync(outFile)) {
    await sleep(1100);
    outTs = formatTimestamp(new Date());
    outFile = path.join(outputsDir, `${scene}_${outTs}.mp4`);
  }

  const baseUrl = `http://127.0.0.1:${port}/`;
  const url =
    `${baseUrl}?scene=${encodeURIComponent(scene)}` +
    `&fps=${encodeURIComponent(String(fps))}` +
    `&seconds=${encodeURIComponent(String(seconds))}` +
    `&width=${encodeURIComponent(String(width))}` +
    `&height=${encodeURIComponent(String(height))}` +
    `&autoplay=0`;

  // Use Vite dev server (mandatory): reuse existing server if already running on the target port,
  // otherwise start a new one.
  let vite = null;
  let startedVite = false;
  let viteOut = '';
  const onOut = (chunk) => {
    viteOut += chunk.toString();
    if (viteOut.length > 4000) viteOut = viteOut.slice(-4000);
  };

  try {
    try {
      await waitForServer(baseUrl, 2_000);
    } catch (_e) {
      vite = spawn(
        process.platform === 'win32' ? 'npx.cmd' : 'npx',
        ['vite', '--config', 'vite.config.ts', '--port', String(port), '--strictPort'],
        { cwd: repoRoot, stdio: ['ignore', 'pipe', 'pipe'] }
      );
      startedVite = true;
      vite.stdout.on('data', onOut);
      vite.stderr.on('data', onOut);
      await waitForServer(baseUrl, 45_000);
    }

    const browser = await puppeteer.launch({
      headless: 'new',
      args: [
        '--no-sandbox',
        '--disable-setuid-sandbox',
        '--ignore-gpu-blocklist',
        '--enable-webgl',
        '--disable-gpu',
        '--use-gl=swiftshader',
        '--enable-unsafe-swiftshader',
      ],
      defaultViewport: null,
    });

    try {
      const page = await browser.newPage();
      const pageLogs = [];
      page.on('console', (msg) => {
        try {
          pageLogs.push(`[console:${msg.type()}] ${msg.text()}`);
        } catch (_e) {
          // ignore
        }
      });
      page.on('pageerror', (err) => {
        pageLogs.push(`[pageerror] ${String(err?.stack || err)}`);
      });
      await page.setViewport({ width, height, deviceScaleFactor: 1 });
      await page.goto(url, { waitUntil: 'networkidle0' });
      try {
        await page.waitForFunction(() => typeof window.__setFrame === 'function', { timeout: 30_000 });
      } catch (e) {
        const tail = pageLogs.slice(-25).join('\n');
        console.error('\nPage logs (tail):\n', tail || '(no logs captured)');
        throw e;
      }

      const totalFrames = Math.max(1, Math.floor(seconds * fps));
      for (let frame = 0; frame < totalFrames; frame++) {
        const pngName = `${pad(frame, 5)}.png`;
        const pngPath = path.join(framesDir, pngName);
        // Deterministic: frame index drives time in page code
        await page.evaluate((f) => window.__setFrame(f), frame);
        await page.screenshot({ path: pngPath, type: 'png' });
      }

      const inputPattern = path.join(framesDir, '%05d.png');
      await run('ffmpeg', [
        '-hide_banner',
        '-loglevel',
        'error',
        '-framerate',
        String(fps),
        '-i',
        inputPattern,
        '-c:v',
        'libx264',
        '-pix_fmt',
        'yuv420p',
        '-r',
        String(fps),
        '-movflags',
        '+faststart',
        outFile,
      ]);
    } finally {
      await browser.close();
    }
  } catch (e) {
    console.error('\nVite output (tail):\n', viteOut);
    throw e;
  } finally {
    if (startedVite && vite) vite.kill('SIGTERM');
  }

  if (!keepFrames) {
    await fsp.rm(framesDir, { recursive: true, force: true });
  }

  // Confirm output exists
  await run('ls', ['-lh', outFile]);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});


