#!/usr/bin/env node
'use strict';
// Rebuild packages/chrome-extension from the root web game.
// Extracts inline scripts, rewrites the page for MV3 CSP (script-src 'self'),
// copies local assets, generates toolbar icons, and optionally zips a store upload.
const fs = require('node:fs');
const path = require('node:path');
const { execFileSync, spawnSync } = require('node:child_process');
const vm = require('node:vm');
const assert = require('node:assert/strict');
const { createHash } = require('node:crypto');

const ROOT = path.resolve(__dirname, '..');
const OUT = path.join(ROOT, 'packages', 'chrome-extension');
const ZIP_NAME = 'block-puzzle-torture-chrome.zip';
const args = new Set(process.argv.slice(2));
const WANT_ZIP = args.has('--zip');
const CHECK_ONLY = args.has('--check');

function read(rel) {
  return fs.readFileSync(path.join(ROOT, rel), 'utf8');
}
function write(rel, data) {
  const dest = path.join(OUT, rel);
  fs.mkdirSync(path.dirname(dest), { recursive: true });
  fs.writeFileSync(dest, data);
}
function copy(srcRel, destRel = srcRel) {
  const dest = path.join(OUT, destRel);
  fs.mkdirSync(path.dirname(dest), { recursive: true });
  fs.copyFileSync(path.join(ROOT, srcRel), dest);
}

function scriptTags(html) {
  const out = [];
  const re = /<script\b([^>]*)>([\s\S]*?)<\/script>/gi;
  let m;
  while ((m = re.exec(html))) {
    out.push({
      full: m[0],
      attrs: m[1],
      body: m[2],
      index: m.index,
      src: (m[1].match(/\bsrc="([^"]*)"/) || [])[1] || null,
      id: (m[1].match(/\bid="([^"]*)"/) || [])[1] || null,
    });
  }
  return out;
}

function skipString(src, i) {
  const q = src[i];
  i++;
  while (i < src.length) {
    const c = src[i];
    if (c === '\\') { i += 2; continue; }
    if (q === '`' && c === '$' && src[i + 1] === '{') {
      i = skipBalanced(src, i + 1, '{', '}');
      continue;
    }
    if (c === q) return i + 1;
    i++;
  }
  throw new Error('Unclosed string');
}

function skipBalanced(src, i, open, close) {
  assert.equal(src[i], open);
  let depth = 1;
  i++;
  while (i < src.length) {
    const c = src[i];
    if (c === "'" || c === '"' || c === '`') { i = skipString(src, i); continue; }
    if (c === '/' && src[i + 1] === '/') { i = src.indexOf('\n', i); if (i < 0) i = src.length; continue; }
    if (c === '/' && src[i + 1] === '*') { i = src.indexOf('*/', i + 2); if (i < 0) throw new Error('Unclosed comment'); i += 2; continue; }
    if (c === open) depth++;
    else if (c === close) {
      depth--;
      if (!depth) return i + 1;
    }
    i++;
  }
  throw new Error('Unbalanced ' + open + close);
}

function extractConst(src, name) {
  const needle = `const ${name} = `;
  const start = src.indexOf(needle);
  if (start < 0) throw new Error('Missing const ' + name);
  let i = start + needle.length;
  while (i < src.length) {
    const c = src[i];
    if (c === "'" || c === '"' || c === '`') { i = skipString(src, i); continue; }
    if (c === '/' && src[i + 1] === '/') { i = src.indexOf('\n', i); if (i < 0) i = src.length; continue; }
    if (c === '/' && src[i + 1] === '*') { i = src.indexOf('*/', i + 2); if (i < 0) throw new Error('Unclosed comment'); i += 2; continue; }
    if (c === '(') { i = skipBalanced(src, i, '(', ')'); continue; }
    if (c === '{') { i = skipBalanced(src, i, '{', '}'); continue; }
    if (c === '[') { i = skipBalanced(src, i, '[', ']'); continue; }
    if (c === ';') return src.slice(start, i + 1);
    i++;
  }
  throw new Error('Unterminated const ' + name);
}

function extractFunction(src, name) {
  const re = new RegExp(`function\\s+${name}\\s*\\(`);
  const m = re.exec(src);
  if (!m) throw new Error('Missing function ' + name);
  let i = m.index + m[0].length - 1;
  i = skipBalanced(src, i, '(', ')');
  while (i < src.length && /\s/.test(src[i])) i++;
  if (src[i] !== '{') throw new Error('Expected body for ' + name);
  const end = skipBalanced(src, i, '{', '}');
  return src.slice(m.index, end);
}

function rewriteHtml(html, scripts, files) {
  assert.equal(scripts.length, files.length, 'script mapping length');
  let out = html;
  for (let i = scripts.length - 1; i >= 0; i--) {
    const spec = files[i];
    if (!spec) continue;
    const tag = spec.id
      ? `<script id="${spec.id}" src="${spec.src}"></script>`
      : `<script src="${spec.src}"></script>`;
    out = out.slice(0, scripts[i].index) + tag + out.slice(scripts[i].index + scripts[i].full.length);
  }
  return out;
}

function patchGame(src) {
  const workerNeedle = [
    "    const lib=document.getElementById('bp-three').textContent;",
    "    const code=[lib,'\\n;const clamp='+clamp+',lerp='+lerp+',smooth='+smooth+',V3='+V3+',TOP='+TOP+';\\n',",
    "      cutKernels.join('\\n'),'\\nself.onmessage=runBinSlice;'];",
    "    const url=URL.createObjectURL(new Blob(code,{type:'text/javascript'}));",
    "    let worker;",
    "    try { worker=new Worker(url); } finally { URL.revokeObjectURL(url); }",
  ].join('\n');
  const workerPatch = "    const worker=new Worker('slice-worker.js');";
  assert.ok(src.includes(workerNeedle), 'beginBinPrep blob worker block not found');
  src = src.replace(workerNeedle, workerPatch);

  const binNeedle = `async function loadBinScript() {
  if (typeof createBinStage === 'function') return;
  let url = BIN_SCRIPT;
  // Removing an external script does not reliably cancel its download. Abort
  // the transfer (including a stalled body) before allowing another request.
  if (location.protocol !== 'file:') {
    const request = binRequest = new AbortController();
    const timeout = setTimeout(() => request.abort(), 20000);
    try {
      const response = await fetch(BIN_SCRIPT, { signal: request.signal, mode: 'same-origin',
        cache: binFailures ? 'reload' : 'default' });
      if (!response.ok) throw new Error('bin.js HTTP ' + response.status);
      const source = await response.blob();
      if (!/^(application|text)\\/(x-)?(java|ecma)script\\b/i.test(source.type)) throw new Error('Expected bin.js');
      url = URL.createObjectURL(source);
    } finally {
      clearTimeout(timeout);
      binRequest = null;
    }
  }
  const script = document.createElement('script');
  try {
    await new Promise((resolve, reject) => {
      script.onload = resolve;
      script.onerror = () => reject(new Error('Cannot load bin.js'));
      script.src = url;
      document.head.appendChild(script);
    });
    if (typeof createBinStage !== 'function') throw new Error('Incomplete bin.js');
  } finally {
    script.remove();
    if (url !== BIN_SCRIPT) URL.revokeObjectURL(url);
  }
}`;
  const binPatch = `async function loadBinScript() {
  if (typeof createBinStage === 'function') return;
  const script = document.createElement('script');
  try {
    await new Promise((resolve, reject) => {
      script.onload = resolve;
      script.onerror = () => reject(new Error('Cannot load bin.js'));
      script.src = BIN_SCRIPT;
      document.head.appendChild(script);
    });
    if (typeof createBinStage !== 'function') throw new Error('Incomplete bin.js');
  } finally {
    script.remove();
  }
}`;
  assert.ok(src.includes(binNeedle), 'loadBinScript blob loader not found');
  src = src.replace(binNeedle, binPatch);
  assert.ok(!src.includes("getElementById('bp-three')"), 'THREE inline lookup still present');
  assert.ok(!src.includes('createObjectURL'), 'blob URL usage still present');
  return src;
}

function buildSliceWorker(game) {
  const slab = game.match(/const SLAB = \{ depth: ([\d.]+), bevel: ([\d.]+), y: ([\d.]+) \};/);
  assert.ok(slab, 'SLAB definition missing');
  const top = Number(slab[3]) + Number(slab[1]) + Number(slab[2]);
  const kernels = ['refineNearSeam', 'sliceBlock', 'meatHeight', 'capGrid', 'rawEdgeByFace', 'cutVertexPlan', 'runBinSlice']
    .map(name => extractFunction(game, name));
  return [
    "'use strict';",
    '// Classic worker copy of the bin-cut kernels. MV3 cannot spawn blob workers.',
    "importScripts('three.js');",
    extractConst(game, 'clamp'),
    extractConst(game, 'lerp'),
    extractConst(game, 'smooth'),
    extractConst(game, 'V3'),
    `const TOP = ${top};`,
    kernels.join('\n'),
    'self.onmessage = runBinSlice;',
    '',
  ].join('\n');
}

function pngSize(file) {
  const buf = fs.readFileSync(file);
  assert.equal(buf.toString('ascii', 1, 4), 'PNG', file + ' is not a PNG');
  return { width: buf.readUInt32BE(16), height: buf.readUInt32BE(20) };
}

function generateIcons() {
  const dir = path.join(OUT, 'icons');
  fs.mkdirSync(dir, { recursive: true });
  const jobs = [
    { src: 'favicon.png', size: 16 },
    { src: 'favicon.png', size: 32 },
    { src: 'apple-touch-icon.png', size: 48 },
    { src: 'apple-touch-icon.png', size: 128 },
  ];
  for (const { src, size } of jobs) {
    const dest = path.join(dir, `icon${size}.png`);
    execFileSync('ffmpeg', [
      '-y', '-i', path.join(ROOT, src),
      '-vf', `scale=${size}:${size}:flags=lanczos,format=rgba`,
      '-frames:v', '1',
      dest,
    ], { stdio: 'pipe' });
    const dim = pngSize(dest);
    assert.equal(dim.width, size, dest);
    assert.equal(dim.height, size, dest);
  }
}

function htmlWithoutScriptsAndStyles(html) {
  return html
    .replace(/<script\b[\s\S]*?<\/script>/gi, '')
    .replace(/<style\b[\s\S]*?<\/style>/gi, '');
}

function verify() {
  const manifestPath = path.join(OUT, 'manifest.json');
  const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
  assert.equal(manifest.manifest_version, 3);
  assert.equal(manifest.name, 'Block Puzzle Torture');
  assert.equal(manifest.version, '0.1.0');
  assert.equal(manifest.homepage_url, 'https://www.blockpuzzletorture.store/');
  assert.ok(!manifest.permissions || manifest.permissions.length === 0, 'unexpected permissions');
  assert.ok(!manifest.host_permissions || manifest.host_permissions.length === 0, 'unexpected host_permissions');
  assert.ok(!manifest.action || !manifest.action.default_popup, 'popup would clip the WebGL board');
  assert.equal(manifest.background.service_worker, 'background.js');

  const files = new Set();
  function walk(rel) {
    const here = path.join(OUT, rel);
    for (const name of fs.readdirSync(here)) {
      if (name === 'dist' || name === 'node_modules') continue;
      const next = path.join(rel, name);
      const st = fs.statSync(path.join(OUT, next));
      if (st.isDirectory()) walk(next);
      else files.add(next.replace(/\\/g, '/'));
    }
  }
  walk('');

  for (const size of [16, 32, 48, 128]) {
    const rel = `icons/icon${size}.png`;
    assert.ok(files.has(rel), 'missing ' + rel);
    const dim = pngSize(path.join(OUT, rel));
    assert.equal(dim.width, size);
    assert.equal(dim.height, size);
    assert.equal(manifest.icons[String(size)], rel);
    assert.equal(manifest.action.default_icon[String(size)], rel);
  }

  const html = fs.readFileSync(path.join(OUT, 'index.html'), 'utf8');
  const scripts = scriptTags(html);
  for (const s of scripts) {
    assert.ok(s.src, 'inline <script> remains: ' + s.full.slice(0, 80));
    assert.ok(!/^https?:/i.test(s.src), 'remote script ' + s.src);
    const file = s.src.split('?')[0];
    assert.ok(fs.existsSync(path.join(OUT, file)), 'missing script ' + file);
  }
  const markup = htmlWithoutScriptsAndStyles(html);
  assert.ok(!/\son[a-z]+\s*=/i.test(markup), 'inline on*= handler in markup');
  assert.ok(!/<link[^>]+rel=["']stylesheet["'][^>]+href=["']https?:/i.test(html)
    && !/<link[^>]+href=["']https?:[^>]+rel=["']stylesheet["']/i.test(html), 'remote stylesheet');
  assert.ok(!/unsafe-inline|unsafe-eval/i.test(JSON.stringify(manifest)), 'relaxed CSP');

  const jsFiles = [...files].filter(f => f.endsWith('.js'));
  for (const rel of jsFiles) {
    const src = fs.readFileSync(path.join(OUT, rel), 'utf8');
    assert.doesNotThrow(() => new vm.Script(src, { filename: rel }), rel + ' syntax');
    const check = spawnSync(process.execPath, ['--check', path.join(OUT, rel)], { encoding: 'utf8' });
    assert.equal(check.status, 0, rel + ' ' + check.stderr);
  }

  const game = fs.readFileSync(path.join(OUT, 'game.js'), 'utf8');
  assert.ok(game.includes("new Worker('slice-worker.js')"));
  assert.ok(!game.includes('createObjectURL'));
  const worker = fs.readFileSync(path.join(OUT, 'slice-worker.js'), 'utf8');
  assert.ok(worker.includes("importScripts('three.js')"));
  assert.ok(worker.includes('self.onmessage = runBinSlice'));
  assert.ok(fs.existsSync(path.join(OUT, 'bin.js')));
  assert.ok(fs.existsSync(path.join(OUT, 'messages.js')));
  assert.ok(fs.existsSync(path.join(OUT, 'background.js')));
  return { manifest, files: [...files].sort() };
}

function zipExtension() {
  const dist = path.join(OUT, 'dist');
  fs.mkdirSync(dist, { recursive: true });
  const zipPath = path.join(dist, ZIP_NAME);
  if (fs.existsSync(zipPath)) fs.unlinkSync(zipPath);
  const result = spawnSync('zip', [
    '-r', '-X', zipPath, '.',
    '-x', 'dist/*', '-x', '*.zip', '-x', 'node_modules/*', '-x', '.DS_Store',
    '-x', 'README.md', '-x', 'package.json',
  ], { cwd: OUT, encoding: 'utf8' });
  if (result.status !== 0) {
    throw new Error(result.stderr || result.stdout || 'zip failed');
  }
  return zipPath;
}

function fingerprint(rel) {
  return createHash('sha256').update(fs.readFileSync(path.join(OUT, rel))).digest('hex').slice(0, 12);
}

function build() {
  fs.mkdirSync(OUT, { recursive: true });
  const html = read('index.html');
  const scripts = scriptTags(html);
  assert.equal(scripts.length, 7, 'unexpected number of <script> tags in index.html');
  assert.equal(scripts[0].src, null);
  assert.equal(scripts[1].src, 'messages.js?v=19');
  assert.equal(scripts[2].src, null);
  assert.equal(scripts[3].id, 'bp-three');
  assert.equal(scripts[4].src, null);
  assert.equal(scripts[5].src, null);
  assert.equal(scripts[6].src, null);

  const game = patchGame(scripts[6].body.replace(/^\n/, ''));
  write('gesture-guard.js', scripts[0].body.trim() + '\n');
  write('display-labels.js', scripts[2].body.trim() + '\n');
  write('three.js', scripts[3].body.replace(/^\n/, ''));
  write('puzzles.js', scripts[4].body.trim() + '\n');
  write('piano.js', scripts[5].body.trim() + '\n');
  write('game.js', game.endsWith('\n') ? game : game + '\n');
  write('slice-worker.js', buildSliceWorker(scripts[6].body));
  copy('messages.js');
  copy('bin.js');
  copy('favicon.png');
  copy('apple-touch-icon.png');
  generateIcons();

  const rewritten = rewriteHtml(html, scripts, [
    { src: 'gesture-guard.js' },
    null,
    { src: 'display-labels.js' },
    { src: 'three.js' },
    { src: 'puzzles.js' },
    { src: 'piano.js' },
    { src: 'game.js' },
  ]);
  write('index.html', rewritten);
}

if (!CHECK_ONLY) build();
const info = verify();
let zipPath = null;
if (WANT_ZIP) zipPath = zipExtension();

console.log('Chrome extension ready at packages/chrome-extension/');
console.log('manifest', info.manifest.version, 'permissions', info.manifest.permissions || []);
console.log('files', info.files.length);
if (zipPath) console.log('zip', path.relative(ROOT, zipPath));
console.log('game.js', fingerprint('game.js'), 'three.js', fingerprint('three.js'));
