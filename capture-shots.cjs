// Capture the 4 dossier screenshots with headless Chromium.
// Serves game/ via serve.ts, loads each ?shot= staging URL from
// shots.json at 1280x720, converts PNG -> JPEG (<= 256 KiB) with PIL.
// Usage: node capture-shots.cjs
const { spawn, execFileSync } = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const here = __dirname;
const shots = JSON.parse(fs.readFileSync(path.join(here, 'shots.json'), 'utf8'));
const port = 8419;

function findChromium() {
  const base = path.join(os.homedir(), '.cache', 'ms-playwright');
  const candidates = [];
  for (const dir of fs.readdirSync(base)) {
    if (!dir.startsWith('chromium')) continue;
    const walk = (d, depth) => {
      if (depth > 4) return;
      for (const entry of fs.readdirSync(d, { withFileTypes: true })) {
        const p = path.join(d, entry.name);
        if (entry.isDirectory()) walk(p, depth + 1);
        else if (/^(headless_shell|chrome|chromium)$/.test(entry.name)) {
          candidates.push(p);
        }
      }
    };
    walk(path.join(base, dir), 0);
  }
  // Prefer the headless shell: it is the smaller, purpose-built binary.
  candidates.sort((a, b) =>
    (b.includes('headless') ? 1 : 0) - (a.includes('headless') ? 1 : 0));
  if (!candidates.length) throw new Error('no chromium binary in ~/.cache/ms-playwright');
  return candidates[0];
}

async function waitForServer(url, tries = 60) {
  for (let i = 0; i < tries; i++) {
    try {
      const res = await fetch(url);
      if (res.ok) return;
    } catch { /* not up yet */ }
    await new Promise((r) => setTimeout(r, 150));
  }
  throw new Error(`server never came up at ${url}`);
}

async function main() {
  const chromium = findChromium();
  console.log('chromium:', chromium);
  const server = spawn('node', [path.join(here, 'serve.ts'), '--port', String(port)],
    { stdio: ['ignore', 'pipe', 'pipe'] });
  try {
    await waitForServer(`http://127.0.0.1:${port}/`);
    fs.mkdirSync(path.join(here, 'screenshots'), { recursive: true });
    for (const shot of shots) {
      const png = path.join(os.tmpdir(), `saltroad-${shot.name}.png`);
      const url = `http://127.0.0.1:${port}/${shot.query}`;
      execFileSync(chromium, [
        '--headless', '--disable-gpu', '--no-sandbox', '--hide-scrollbars',
        '--force-device-scale-factor=1', '--window-size=1280,720',
        '--virtual-time-budget=8000', `--screenshot=${png}`, url,
      ], { stdio: 'pipe', timeout: 60000 });
      const jpg = path.join(here, 'screenshots', shot.name);
      execFileSync('python3', ['-c', `
from PIL import Image
import os, sys
img = Image.open(sys.argv[1]).convert('RGB')
assert img.size == (1280, 720), img.size
for quality in (86, 80, 74, 68, 60):
    img.save(sys.argv[2], 'JPEG', quality=quality, optimize=True)
    if os.path.getsize(sys.argv[2]) <= 262144:
        break
print(sys.argv[2], os.path.getsize(sys.argv[2]), 'bytes q', quality)
`, png, jpg], { stdio: 'inherit' });
      fs.unlinkSync(png);
    }
  } finally {
    server.kill();
  }
}

main().catch((err) => { console.error(err); process.exit(1); });
