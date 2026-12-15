// Drives headless Chrome through the DevTools protocol and writes a PNG. No dependencies (Node >= 22: built-in WebSocket and fetch).
// Normally started by shot.sh, which sets up the server and the test plan and passes --host, --plan and --password.
import { spawn } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { parseArgs } from 'node:util';

const HELP = `Usage: scripts/screenshot/shot.sh [options] OUT.png

Several shots in one go: scripts/screenshot/shot.sh [--scenario NAME] --batch FILE (one shot per line, see batch.mjs).

Plan and server:
  --scenario NAME    test plan from scripts/scenarios (default summer-festival)
  --start DATE       start day of the plan (YYYY-MM-DD, default: next Saturday)
  --host URL         use a running instance instead of a throwaway one

Page:
  --path PATH        appended to the plan URL, e.g. /coordinate or /stats or ?view=timeline
  --root-path PATH   page relative to the host root instead of the plan, e.g. /help
  --admin            log in as organiser (stores the admin password like the login does)
  --lang de|en       UI language (default de)
  --theme light|dark (default light)

Browser:
  --viewport V       desktop (1440x900, default), mobile (390x844) or WIDTHxHEIGHT
  --scale N          device pixel ratio (default 1)
  --full-page        capture the whole page height instead of the viewport
  --clip SELECTOR    capture only the first element matching the CSS selector
  --click SELECTOR   click an element before the shot (repeatable, in order)
  --eval JS          run JavaScript in the page before the shot (repeatable, after the clicks)
  --wait-for SEL     wait until an element matching SEL exists (up to 10 s)
  --wait MS          settle time after load and after each step (default 800)

Console errors and warnings of the page are printed to stderr.
`;

const { values: o, positionals } = parseArgs({
  allowPositionals: true,
  options: {
    help: { type: 'boolean' },
    host: { type: 'string' },
    plan: { type: 'string' },
    password: { type: 'string' },
    path: { type: 'string', default: '' },
    'root-path': { type: 'string' },
    admin: { type: 'boolean' },
    lang: { type: 'string', default: 'de' },
    theme: { type: 'string', default: 'light' },
    viewport: { type: 'string', default: 'desktop' },
    scale: { type: 'string', default: '1' },
    'full-page': { type: 'boolean' },
    clip: { type: 'string' },
    click: { type: 'string', multiple: true, default: [] },
    eval: { type: 'string', multiple: true, default: [] },
    'wait-for': { type: 'string' },
    wait: { type: 'string', default: '800' },
  },
});

if (o.help || positionals.length !== 1) {
  process.stdout.write(HELP);
  process.exit(o.help ? 0 : 2);
}
const out = positionals[0];
const settle = Number(o.wait);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// Viewport
let width = 1440, height = 900, mobile = false;
if (o.viewport === 'mobile') { width = 390; height = 844; mobile = true; }
else if (o.viewport !== 'desktop') {
  const m = /^(\d+)x(\d+)$/.exec(o.viewport);
  if (!m) { console.error(`invalid --viewport ${o.viewport}`); process.exit(2); }
  width = Number(m[1]); height = Number(m[2]);
}

// Target URL and the localStorage entries set before the page scripts run
const planToken = o.plan ? o.plan.split('/plans/')[1] : '';
const url = o['root-path'] !== undefined ? o.host + o['root-path'] : o.plan + o.path;
const storage = { locale: o.lang, theme: o.theme };
if (o.admin) {
  if (!planToken || !o.password) { console.error('--admin needs a plan with a password'); process.exit(2); }
  storage[`admin_token_${planToken}`] = o.password;
}

// Chrome
function findChrome() {
  const candidates = [
    process.env.CHROME,
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
    '/Applications/Chromium.app/Contents/MacOS/Chromium',
    '/usr/bin/google-chrome', '/usr/bin/chromium', '/usr/bin/chromium-browser',
  ];
  const found = candidates.find((c) => c && existsSync(c));
  if (!found) { console.error('Chrome not found, set CHROME=/path/to/chrome'); process.exit(1); }
  return found;
}

const profile = mkdtempSync(join(tmpdir(), 'shot-chrome-'));
const chrome = spawn(findChrome(), [
  '--headless=new', '--disable-gpu', '--no-first-run', '--no-default-browser-check',
  '--disable-crash-reporter', '--disable-breakpad', '--hide-scrollbars',
  '--remote-debugging-port=0', `--user-data-dir=${profile}`, 'about:blank',
], { stdio: 'ignore' });

let ws;
function removeProfile() {
  try { rmSync(profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 }); } catch {}
}
async function shutdown() {
  try { ws?.close(); } catch {}
  if (chrome.exitCode === null) {
    const exited = new Promise((resolve) => chrome.once('exit', resolve));
    chrome.kill();
    await Promise.race([exited, sleep(3000)]);
  }
  removeProfile();
}
process.on('exit', () => { chrome.kill(); removeProfile(); });

async function debugPort() {
  for (let i = 0; i < 100; i++) {
    try {
      return readFileSync(join(profile, 'DevToolsActivePort'), 'utf8').split('\n')[0];
    } catch { await sleep(100); }
  }
  throw new Error('Chrome did not start (no DevToolsActivePort)');
}

// DevTools protocol over one WebSocket (flat session mode)
let nextId = 0;
const pending = new Map();
const listeners = [];
function send(method, params = {}, sessionId) {
  const id = ++nextId;
  ws.send(JSON.stringify({ id, method, params, sessionId }));
  return new Promise((resolve, reject) => pending.set(id, { resolve, reject, method }));
}
function waitEvent(method, timeout = 15000) {
  return new Promise((resolve, reject) => {
    const t = setTimeout(() => reject(new Error(`timeout waiting for ${method}`)), timeout);
    listeners.push({ method, once: true, fn: (p) => { clearTimeout(t); resolve(p); } });
  });
}

try {
  const port = await debugPort();
  const version = await (await fetch(`http://127.0.0.1:${port}/json/version`)).json();
  ws = new WebSocket(version.webSocketDebuggerUrl);
  await new Promise((resolve, reject) => { ws.onopen = resolve; ws.onerror = () => reject(new Error('websocket error')); });
  ws.onmessage = (ev) => {
    const msg = JSON.parse(ev.data);
    if (msg.id && pending.has(msg.id)) {
      const p = pending.get(msg.id);
      pending.delete(msg.id);
      if (msg.error) p.reject(new Error(`${p.method}: ${msg.error.message}`)); else p.resolve(msg.result);
      return;
    }
    for (let i = listeners.length - 1; i >= 0; i--) {
      if (listeners[i].method === msg.method) {
        const l = listeners[i];
        if (l.once) listeners.splice(i, 1);
        l.fn(msg.params);
      }
    }
  };

  const { targetId } = await send('Target.createTarget', { url: 'about:blank' });
  const { sessionId } = await send('Target.attachToTarget', { targetId, flatten: true });
  const cmd = (method, params) => send(method, params, sessionId);
  const evaluate = async (expression) => {
    const r = await cmd('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true });
    if (r.exceptionDetails) throw new Error(`page script failed: ${r.exceptionDetails.exception?.description || r.exceptionDetails.text}`);
    return r.result.value;
  };

  // Console output of the page
  listeners.push({ method: 'Runtime.exceptionThrown', fn: (p) => console.error('[page error]', p.exceptionDetails.exception?.description || p.exceptionDetails.text) });
  listeners.push({ method: 'Runtime.consoleAPICalled', fn: (p) => {
    if (p.type === 'error' || p.type === 'warning') console.error(`[console.${p.type}]`, p.args.map((a) => a.value ?? a.description).join(' '));
  } });

  await cmd('Page.enable');
  await cmd('Runtime.enable');
  await cmd('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: Number(o.scale), mobile });
  await cmd('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-color-scheme', value: o.theme }] });
  await cmd('Page.addScriptToEvaluateOnNewDocument', {
    source: `try { for (const [k, v] of Object.entries(${JSON.stringify(storage)})) localStorage.setItem(k, v); } catch (e) {}`,
  });

  const loaded = waitEvent('Page.loadEventFired');
  await cmd('Page.navigate', { url });
  await loaded;
  await evaluate('document.fonts.ready.then(() => true)');
  await sleep(settle);

  if (o['wait-for']) {
    const sel = JSON.stringify(o['wait-for']);
    let ok = false;
    for (let i = 0; i < 100 && !ok; i++) {
      ok = await evaluate(`!!document.querySelector(${sel})`);
      if (!ok) await sleep(100);
    }
    if (!ok) throw new Error(`--wait-for: no element matches ${o['wait-for']}`);
  }

  for (const sel of o.click) {
    const found = await evaluate(`(() => { const e = document.querySelector(${JSON.stringify(sel)}); if (!e) return false; e.click(); return true; })()`);
    if (!found) throw new Error(`--click: no element matches ${sel}`);
    await sleep(settle);
  }
  for (const js of o.eval) {
    await evaluate(js);
    await sleep(settle);
  }

  let clip;
  if (o.clip) {
    const rect = await evaluate(`(() => { const e = document.querySelector(${JSON.stringify(o.clip)}); if (!e) return null; e.scrollIntoView({ block: 'start' }); const r = e.getBoundingClientRect(); return { x: r.x + scrollX, y: r.y + scrollY, width: r.width, height: r.height }; })()`);
    if (!rect) throw new Error(`--clip: no element matches ${o.clip}`);
    clip = { ...rect, scale: 1 };
  } else if (o['full-page']) {
    const h = await evaluate('Math.ceil(document.documentElement.scrollHeight)');
    await cmd('Emulation.setDeviceMetricsOverride', { width, height: h, deviceScaleFactor: Number(o.scale), mobile });
    await sleep(300);
  }

  const shot = await cmd('Page.captureScreenshot', { format: 'png', captureBeyondViewport: !!clip, ...(clip ? { clip } : {}) });
  writeFileSync(out, Buffer.from(shot.data, 'base64'));
  console.log(`${out}  (${url}, ${o.viewport}, ${o.lang}, ${o.theme}${o.admin ? ', admin' : ''})`);
} catch (err) {
  console.error(`shot failed: ${err.message}`);
  process.exitCode = 1;
}
await shutdown();
process.exit(process.exitCode ?? 0);
