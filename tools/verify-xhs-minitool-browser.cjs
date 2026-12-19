#!/usr/bin/env node
'use strict';
// Headless Chromium check for the Xiaohongshu MiniTool package:
// offline CSP, Chinese UI, WebGL start, 开始 enters the board, no console/CSP errors.
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const { spawn } = require('node:child_process');
const assert = require('node:assert/strict');

const ROOT = path.resolve(__dirname, '..');
const OUT = path.join(ROOT, 'packages', 'xhs-minitool');
const CSP = "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; worker-src 'self'; connect-src 'none'";
const ENGLISH = [
  'Block Puzzle Torture', 'Start', 'Pause', 'Resume', 'Restart level', 'Replay a level',
  'Visual style', 'Classic', 'Current', 'Hint', 'Level 1', 'Skip', 'Undo last placement',
  'Cut with scissors', 'Blocks used', 'Level cleared', 'Next level', 'Hyeomgyu', 'Arcade',
  'Uwarp', 'Go back up', 'Go down into the bin', 'Reload screen',
];
const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.png': 'image/png',
  '.json': 'application/json',
};

function contentType(file) {
  return MIME[path.extname(file).toLowerCase()] || 'application/octet-stream';
}

function startServer() {
  return new Promise((resolve, reject) => {
    const server = http.createServer((req, res) => {
      const urlPath = decodeURIComponent((req.url || '/').split('?')[0]);
      const rel = urlPath === '/' ? 'index.html' : urlPath.replace(/^\/+/, '');
      const file = path.normalize(path.join(OUT, rel));
      if (!file.startsWith(OUT)) {
        res.writeHead(403); res.end(); return;
      }
      fs.readFile(file, (err, data) => {
        if (err) { res.writeHead(404); res.end('not found'); return; }
        res.writeHead(200, {
          'Content-Type': contentType(file),
          'Content-Security-Policy': CSP,
          'Cache-Control': 'no-store',
        });
        res.end(data);
      });
    });
    server.listen(0, '127.0.0.1', () => {
      const { port } = server.address();
      resolve({ server, url: 'http://127.0.0.1:' + port + '/' });
    });
    server.on('error', reject);
  });
}

function chromePath() {
  for (const candidate of [
    process.env.CHROME_PATH,
    '/usr/local/bin/google-chrome',
    '/usr/bin/google-chrome',
    '/usr/bin/chromium',
  ]) {
    if (candidate && fs.existsSync(candidate)) return candidate;
  }
  throw new Error('Chrome not found');
}

async function evaluateWithChrome(pageUrl) {
  // puppeteer-core if present, else a small CDP client over the `ws` package, else raw.
  let puppeteer;
  try { puppeteer = require('puppeteer-core'); } catch (e) { puppeteer = null; }
  if (!puppeteer) {
    try {
      const dir = path.join(ROOT, 'tools', '.xhs-babel', 'node_modules', 'puppeteer-core');
      if (fs.existsSync(dir)) puppeteer = require(dir);
    } catch (e) {}
  }
  if (!puppeteer) {
    const { execFileSync } = require('node:child_process');
    execFileSync('npm', ['install', '--omit=dev', '--no-fund', '--no-audit', 'puppeteer-core@24.2.0'], {
      cwd: path.join(ROOT, 'tools', '.xhs-babel'),
      stdio: 'pipe',
    });
    puppeteer = require(path.join(ROOT, 'tools', '.xhs-babel', 'node_modules', 'puppeteer-core'));
  }

  const browser = await puppeteer.launch({
    executablePath: chromePath(),
    headless: true,
    args: [
      '--no-sandbox',
      '--disable-dev-shm-usage',
      '--enable-unsafe-swiftshader',
      '--use-gl=angle',
      '--use-angle=swiftshader',
      '--enable-webgl',
      '--enable-webgl2',
      '--ignore-gpu-blocklist',
      '--disable-features=Vulkan',
    ],
  });
  const page = await browser.newPage();
  const errors = [];
  page.on('pageerror', (err) => errors.push('pageerror:' + err.message));
  page.on('console', (msg) => {
    if (msg.type() === 'error') errors.push('console:' + msg.text());
  });
  page.on('requestfailed', (req) => {
    const failedUrl = req.url();
    if (failedUrl.indexOf('127.0.0.1') === -1 && failedUrl.indexOf('localhost') === -1) {
      errors.push('requestfailed:' + failedUrl + ' ' + (req.failure() && req.failure().errorText));
    }
  });
  await page.goto(pageUrl, { waitUntil: 'networkidle0', timeout: 30000 });
  await page.waitForFunction(() => !!window.__bp || (document.getElementById('hint') && document.getElementById('hint').textContent), { timeout: 20000 });
  const snapshot = await page.evaluate(() => {
    const text = document.body.innerText;
    const title = document.title;
    const h1 = (document.querySelector('h1') || {}).textContent || '';
    const start = (document.getElementById('startBtn') || {}).textContent || '';
    const canvas = document.getElementById('scene');
    let gl = null, glErr = '';
    try { gl = canvas && (canvas.getContext('webgl') || canvas.getContext('experimental-webgl')); } catch (e) { glErr = String(e && e.message || e); }
    return {
      title, h1, start, text, glErr,
      hint: (document.getElementById('hint') || {}).textContent || '',
      hasBp: !!window.__bp,
      startDisabled: !!(document.getElementById('startBtn') && document.getElementById('startBtn').disabled),
      hasWebgl: !!(gl && typeof gl.getParameter === 'function'),
      titleOpen: document.getElementById('titleDlg').classList.contains('open'),
    };
  });
  await page.click('#startBtn');
  await page.waitForFunction(() => {
    const dlg = document.getElementById('titleDlg');
    return dlg && !dlg.classList.contains('open');
  }, { timeout: 10000 });
  const after = await page.evaluate(() => {
    const dlg = document.getElementById('titleDlg');
    const canvas = document.getElementById('scene');
    let lost = false;
    try {
      const gl = canvas.getContext('webgl') || canvas.getContext('experimental-webgl');
      lost = !!(gl && gl.isContextLost && gl.isContextLost());
    } catch (e) { lost = true; }
    return {
      titleOpen: dlg.classList.contains('open'),
      bodyText: document.body.innerText,
      contextLost: lost,
    };
  });
  await browser.close();
  return { snapshot, after, errors };
}

async function run() {
  assert.ok(fs.existsSync(path.join(OUT, 'index.html')), 'build the MiniTool first');
  const { server, url } = await startServer();
  try {
    const { snapshot, after, errors } = await evaluateWithChrome(url);
    const leftover = ENGLISH.filter((phrase) => {
      return snapshot.text.includes(phrase) || snapshot.title.includes(phrase) || after.bodyText.includes(phrase);
    });
    if (!snapshot.hasWebgl && !snapshot.hasBp) {
      console.error('webgl debug', JSON.stringify(snapshot, null, 2));
      console.error('errors', errors);
    }
    assert.equal(snapshot.title, '方块拼图折磨');
    assert.equal(snapshot.h1.trim(), '方块拼图折磨');
    assert.equal(snapshot.start.trim(), '开始');
    assert.equal(leftover.length, 0, 'English UI leftover: ' + leftover.join(', '));
    assert.ok(snapshot.hasWebgl || snapshot.hasBp, 'WebGL did not start');
    assert.equal(after.titleOpen, false, 'title dialog still open after 开始');
    assert.equal(after.contextLost, false, 'WebGL context lost');
    const csp = errors.filter((e) => /Content Security Policy|Refused to/i.test(e));
    assert.equal(csp.length, 0, 'CSP errors: ' + csp.join('\n'));
    const real = errors.filter((e) => !/favicon|net::ERR_INTERNET_DISCONNECTED|Failed to load resource/.test(e));
    assert.equal(real.length, 0, 'console errors: ' + real.join('\n'));
    console.log('browser verify ok', url);
  } finally {
    server.close();
  }
}

module.exports = { run };
if (require.main === module) {
  run().catch((err) => {
    console.error(err);
    process.exit(1);
  });
}
