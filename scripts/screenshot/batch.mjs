// Runs several shots from a batch file (started by shot.sh --batch FILE, which passes --host, --plan and --password).
// One shot per line: OUT.png followed by the options of shot.sh (--admin, --viewport mobile, --path "?view=timeline", ...).
// Empty lines and lines starting with # are ignored. Quotes group words; there is no shell involved (no expansion, no escapes).
// A relative OUT.png is resolved against the directory of the batch file. A failing shot does not stop the others.
import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { dirname, isAbsolute, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const [file, ...common] = process.argv.slice(2);
if (!file) { console.error('usage: batch.mjs FILE --host URL --plan URL --password PW'); process.exit(2); }
const shot = join(dirname(fileURLToPath(import.meta.url)), 'shot.mjs');
const base = dirname(resolve(file));

function tokenize(line) {
  const tokens = [];
  const re = /"([^"]*)"|'([^']*)'|(\S+)/g;
  let m;
  while ((m = re.exec(line))) tokens.push(m[1] ?? m[2] ?? m[3]);
  return tokens;
}

let failed = 0;
for (const raw of readFileSync(file, 'utf8').split('\n')) {
  const line = raw.trim();
  if (!line || line.startsWith('#')) continue;
  const [name, ...opts] = tokenize(line);
  const out = isAbsolute(name) ? name : join(base, name);
  const r = spawnSync('node', [shot, ...common, ...opts, out], { stdio: ['ignore', 'inherit', 'inherit'] });
  if (r.status !== 0) { failed++; console.error(`FAILED: ${line}`); }
}
console.log(failed ? `${failed} shot(s) failed` : 'all shots done');
process.exit(failed ? 1 : 0);
