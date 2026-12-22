#!/usr/bin/env node
'use strict';
// Rebuild packages/xhs-minitool from the root web game.
// Extracts inline scripts, localizes UI to zh-CN, downlevels JS to ES2017 /
// Chrome 61, patches Xiaohongshu MiniTool container rules, and optionally zips.
const fs = require('node:fs');
const path = require('node:path');
const zlib = require('node:zlib');
const vm = require('node:vm');
const assert = require('node:assert/strict');
const { execFileSync, spawnSync } = require('node:child_process');
const { createHash } = require('node:crypto');

const ROOT = path.resolve(__dirname, '..');
const OUT = path.join(ROOT, 'packages', 'xhs-minitool');
const BABEL_DIR = path.join(ROOT, 'tools', '.xhs-babel');
const ZIP_NAME = 'block-puzzle-torture-xhs.zip';
const GAME_TITLE = '方块拼图折磨';
const args = new Set(process.argv.slice(2));
const WANT_ZIP = args.has('--zip');
const CHECK_ONLY = args.has('--check');
const WANT_BROWSER = args.has('--browser');

function read(rel) {
  return fs.readFileSync(path.join(ROOT, rel), 'utf8');
}
function write(rel, data) {
  const dest = path.join(OUT, rel);
  fs.mkdirSync(path.dirname(dest), { recursive: true });
  fs.writeFileSync(dest, data);
}
function copy(srcRel, destRel) {
  const dest = path.join(OUT, destRel || srcRel);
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

function htmlWithoutScriptsAndStyles(html) {
  return html
    .replace(/<script\b[\s\S]*?<\/script>/gi, '')
    .replace(/<style\b[\s\S]*?<\/style>/gi, '');
}

function ensureBabel() {
  const corePath = path.join(BABEL_DIR, 'node_modules', '@babel', 'core');
  if (!fs.existsSync(corePath)) {
    fs.mkdirSync(BABEL_DIR, { recursive: true });
    fs.writeFileSync(path.join(BABEL_DIR, 'package.json'), JSON.stringify({
      private: true,
      name: 'xhs-minitool-babel',
    }));
    execFileSync('npm', [
      'install',
      '--omit=dev',
      '--no-fund',
      '--no-audit',
      '@babel/core@7.26.10',
      '@babel/preset-env@7.26.9',
      'acorn@8.14.1',
    ], { cwd: BABEL_DIR, stdio: 'pipe' });
  }
  return {
    babel: require(corePath),
    acorn: require(path.join(BABEL_DIR, 'node_modules', 'acorn')),
  };
}

function hasModernSyntax(src) {
  return /(?:\?\.(?!\d)|\?\?|replaceAll\s*\(|#\w+\s*[=(]|catch\s*\{|[0-9]+_[0-9]+|\b(?:as|from)\s+['"]|^\s*import\b|\bexport\b)/m.test(src);
}

function transpile(src, filename, babel) {
  const always = filename === 'game.js' || filename === 'bin.js' || filename === 'slice-worker.js' || filename === 'three.js';
  if (!always && !hasModernSyntax(src) && !src.includes('...')) {
    return src.endsWith('\n') ? src : src + '\n';
  }
  const result = babel.transformSync(src, {
    filename,
    babelrc: false,
    configFile: false,
    compact: false,
    comments: filename.indexOf('three') === -1,
    sourceType: 'script',
    presets: [[require(path.join(BABEL_DIR, 'node_modules', '@babel', 'preset-env')), {
      // Chrome 61 runs object spread, but the MiniTool baseline is ES2017 syntax.
      // Target Chrome 58 so rest/spread and later grammar are rewritten.
      targets: { chrome: '58' },
      modules: false,
      bugfixes: true,
      shippedProposals: false,
    }]],
  });
  let code = result.code || '';
  if (!code.endsWith('\n')) code += '\n';
  return code;
}

const ZH_MESSAGES = `'use strict';
var GAME_TEXT = {
  "game.title": "${GAME_TITLE}",
  "settings.effects": "画面风格",
  "settings.classic": "经典",
  "settings.current": "新版",
  "settings.mode": "玩法",
  "settings.original": "原版",
  "settings.friendly": "友好",
  "level": "第 {level} 关",
  "start": "开始",
  "continueLevel": "继续第 {level} 关",
  "pause": "暂停",
  "resume": "继续",
  "restart": "重开关卡",
  "replay": "重玩某一关",
  "pianoCredit": "钢琴采样：Salamander Grand Piano V3（Alexander Holm，CC BY 3.0）",
  "restartPrompt": "要重开这一关吗？",
  "startOver": "重新开始",
  "levelClear": "本关通关",
  "nextLevel": "下一关",
  "back": "返回",
  "reload": "重新载入画面",
  "undo": "撤销上一步摆放",
  "sound": "声音",
  "mute": "关闭声音",
  "unmute": "打开声音",
  "hint": "提示",
  "cut": "用剪刀剪开",
  "cutsLeft": "剩余 {count} 次",
  "cutLabel": "用剪刀剪开，剩余 {count} 次",
  "saveUnconfirmed": "第 {level} 关 · 未能确认本机存档。",
  "no3d": "当前设备无法显示 3D 场景。",
  "hint.fillFirst": "先把棋盘填满，不要留空。",
  "hint.adjust": "再挪一挪试试。",
  "hint.dragToBin": "把用不上的方块拖进垃圾桶。",
  "hint.dragToTrain": "把多出来的方块拖上火车。",
  "hint.move": "点格子移动方块，点棋盘外可以拿下来。",
  "hint.place": "点格子放下这块。",
  "hint.noFit": "这里放不下。",
  "hint.occupied": "原来的位置已被别的方块占了。",
  "hint.undoMove": "方块回到了上一格。",
  "hint.undoPlace": "方块已从棋盘拿下。",
  "hint.alreadyCut": "剪过的方块不能再剪。",
  "hint.chooseCut": "选一块要剪的方块。",
  "hint.cutAcross": "画一条线，从一头剪到另一头。",
  "hint.cutIntro": "用剪刀把方块剪成能放下的形状。",
  "hint.discard": "把用不上的方块扔进垃圾桶。",
  "hint.boardTrain": "把多出来的方块送上火车。",
  "hint.aim": "在要剪的地方画一条线。剪开后无法撤销。",
  "hint.guideCut": "点剪刀，沿虚线剪开。",
  "hint.guidePlace": "把发亮的方块放进虚线轮廓里。",
  "hint.guideRemove": "先把发亮的方块从棋盘上拿下来。",
  "hint.fill": "拖方块把棋盘填满，不要留空。",
  "hint.stuck": "这盘已经填不满了。点「重开」。",
  "hint.unknown": "这盘暂时找不到提示。",
  "hint.noCuts": "本关剪刀次数用完了。",
  "bin.name": "垃圾桶",
  "binLevel": "垃圾桶 · 第 {level} 关",
  "train.name": "火车",
  "trainLevel": "火车 · 第 {level} 关",
  "rescue.title": "把棋盘填满，不要留空。",
  "rescue.ask": "尽量多用方块把棋盘填满。",
  "rescue.saved": "已用方块",
  "rescue.more": "棋盘已满。还差 {n} 块。",
  "rescue.fullStuck": "棋盘已满。还差 {n} 块。点「重开」。",
  "rescue.stuck": "从这里已经凑不齐目标了。点「重开」。",
  "rescue.samePiece": "同一块剪开的碎片只算一块。",
  "rescue.broken": "破格子上不能放东西。",
  "bin.enter": "钻进垃圾桶",
  "train.enter": "请上车！",
  "bin.up": "回到上面",
  "bin.down": "下到垃圾桶里",
  "train.down": "登上火车",
  "rescue.sameFull": "同一块只算一块。还差 {n} 块。",
  "rescue.sameStuck": "同一块只算一块。还差 {n} 块。点「重开」。",
  "bin.skip": "跳过"
};

var gameText = {
  bind: function (element, key, values, attribute) {
    if (!element) return;
    values = values || {};
    attribute = attribute || 'textContent';
    var pattern = Object.prototype.hasOwnProperty.call(GAME_TEXT, key) ? GAME_TEXT[key] : key;
    var value = String(pattern).replace(/\\{(\\w+)\\}/g, function (token, name) {
      return Object.prototype.hasOwnProperty.call(values, name) ? values[name] : token;
    });
    if (attribute === 'textContent') element.textContent = value;
    else element.setAttribute(attribute, value);
  }
};
`;

const DISPLAY_LABELS = `'use strict';
function displayLevelLabels(level) {
  var ids = ['levelLabel', 'pauseSub', 'redoSub', 'clearSub'];
  for (var i = 0; i < ids.length; i++) {
    gameText.bind(document.getElementById(ids[i]), 'level', { level: level });
  }
}
function bindStaticUi() {
  gameText.bind(document.querySelector('h1'), 'game.title');
  gameText.bind(document.querySelector('.title-name'), 'game.title');
  if (typeof GAME_TEXT !== 'undefined') document.title = GAME_TEXT['game.title'];
  gameText.bind(document.querySelector('.bin-logo'), 'bin.name', {}, 'aria-label');
  gameText.bind(document.getElementById('undoBtn'), 'undo', {}, 'aria-label');
  gameText.bind(document.getElementById('undoBtn'), 'undo', {}, 'title');
  gameText.bind(document.getElementById('redoBtn'), 'restart', {}, 'aria-label');
  gameText.bind(document.getElementById('redoBtn'), 'restart', {}, 'title');
  gameText.bind(document.getElementById('soundBtn'), 'sound', {}, 'aria-label');
  gameText.bind(document.getElementById('soundBtn'), 'sound', {}, 'title');
  gameText.bind(document.getElementById('pauseBtn'), 'pause', {}, 'aria-label');
  gameText.bind(document.getElementById('pauseBtn'), 'pause', {}, 'title');
  gameText.bind(document.getElementById('skipKiln'), 'bin.skip');
  gameText.bind(document.querySelector('.hint-aim'), 'hint.aim');
  gameText.bind(document.querySelector('.hint-fill'), 'hint.fill');
  gameText.bind(document.querySelector('.hint-rescue'), 'rescue.ask');
  gameText.bind(document.getElementById('cutBtn'), 'cut', {}, 'aria-label');
  gameText.bind(document.getElementById('cutBtn'), 'cut', {}, 'title');
  gameText.bind(document.getElementById('helpBtn'), 'hint');
  gameText.bind(document.getElementById('savedLbl'), 'rescue.saved');
  gameText.bind(document.getElementById('saved'), 'rescue.saved', {}, 'title');
  gameText.bind(document.querySelector('#pauseDlg h2'), 'pause');
  gameText.bind(document.getElementById('resumeBtn'), 'resume');
  gameText.bind(document.getElementById('restartBtn'), 'restart');
  gameText.bind(document.getElementById('upBtn'), 'bin.up');
  gameText.bind(document.getElementById('replayBtn'), 'replay');
  gameText.bind(document.getElementById('downBtn'), 'bin.down');
  gameText.bind(document.querySelector('#pauseDlg .credit'), 'pianoCredit');
  gameText.bind(document.querySelector('#redoDlg h2'), 'restartPrompt');
  gameText.bind(document.getElementById('redoYes'), 'startOver');
  gameText.bind(document.getElementById('redoNo'), 'resume');
  gameText.bind(document.querySelector('#clearDlg h2'), 'levelClear');
  gameText.bind(document.getElementById('nextBtn'), 'nextLevel');
  gameText.bind(document.getElementById('startBtn'), 'start');
  gameText.bind(document.getElementById('titleReplayBtn'), 'replay');
  gameText.bind(document.querySelector('#modeSetting legend'), 'settings.mode');
  var modeLabels = document.querySelectorAll('#modeSetting .effects-options b');
  if (modeLabels[0]) modeLabels[0].textContent = GAME_TEXT['settings.original'];
  if (modeLabels[1]) modeLabels[1].textContent = GAME_TEXT['settings.friendly'];
  gameText.bind(document.querySelector('#effectsSetting legend'), 'settings.effects');
  var labels = document.querySelectorAll('#effectsSetting .effects-options b');
  if (labels[0]) labels[0].textContent = GAME_TEXT['settings.classic'];
  if (labels[1]) labels[1].textContent = GAME_TEXT['settings.current'];
  gameText.bind(document.querySelector('#pickDlg h2'), 'replay');
  gameText.bind(document.getElementById('pickBack'), 'back');
  gameText.bind(document.getElementById('reload'), 'reload');
}
bindStaticUi();
displayLevelLabels(1);
`;

const STORAGE_JS = `'use strict';
(function (global) {
  var memory = Object.create(null);
  var mode = 'memory';
  var persistTimer = 0;
  var STORAGE_MIN_CLIENT = 9460;

  function storeGet(key) {
    return Object.prototype.hasOwnProperty.call(memory, key) ? memory[key] : null;
  }
  function storeSet(key, value) {
    memory[key] = String(value);
    schedulePersist(key);
  }
  function storeRemove(key) {
    delete memory[key];
    schedulePersist(key);
  }

  global.__bpStore = {
    getItem: storeGet,
    setItem: storeSet,
    removeItem: storeRemove,
    key: function (i) {
      return Object.keys(memory)[i] || null;
    },
    get length() {
      return Object.keys(memory).length;
    }
  };

  function readBuildVersion(launchOptions) {
    var miniToolEnv = launchOptions && launchOptions.miniToolEnv;
    var value = miniToolEnv && miniToolEnv.buildVersion;
    if (typeof value !== 'number' && typeof value !== 'string') return null;
    if (!/^[1-9]\\d{6,}$/.test(String(value))) return null;
    var version = Number(value);
    return Number.isSafeInteger(version) ? version : null;
  }

  function getClientVersion(buildVersion) {
    return Number.isSafeInteger(buildVersion) && buildVersion > 0
      ? Math.floor(buildVersion / 1000) : null;
  }

  function isClientVersionAtLeast(buildVersion, minimum) {
    var clientVersion = getClientVersion(buildVersion);
    return clientVersion !== null && clientVersion >= minimum;
  }

  function getBuildVersionSync() {
    return readBuildVersion(global.xhs && global.xhs.launchOptions);
  }

  function getBuildVersion() {
    var sync = getBuildVersionSync();
    if (sync !== null) return Promise.resolve(sync);
    var miniTool = global.xhs && global.xhs.miniTool;
    if (!miniTool || typeof miniTool.getLaunchOptions !== 'function') {
      return Promise.resolve(null);
    }
    return miniTool.getLaunchOptions().then(readBuildVersion).catch(function () {
      return null;
    });
  }

  function parseStored(data) {
    if (data === null || data === undefined || data === '') return null;
    if (typeof data !== 'string') return null;
    try {
      var parsed = JSON.parse(data);
      return typeof parsed === 'string' ? parsed : data;
    } catch (e) {
      return data;
    }
  }

  function schedulePersist(key) {
    if (mode !== 'xhs' && mode !== 'legacy') return;
    if (persistTimer) clearTimeout(persistTimer);
    persistTimer = setTimeout(function () {
      persistTimer = 0;
      flush(key);
    }, 40);
  }

  function flush(onlyKey) {
    if (mode === 'legacy') {
      try {
        var ls = global.localStorage;
        var keys = onlyKey ? [onlyKey] : Object.keys(memory);
        for (var i = 0; i < keys.length; i++) {
          var k = keys[i];
          if (Object.prototype.hasOwnProperty.call(memory, k)) ls.setItem(k, memory[k]);
          else ls.removeItem(k);
        }
      } catch (e) {}
      return;
    }
    if (mode !== 'xhs') return;
    var miniTool = global.xhs && global.xhs.miniTool;
    if (!miniTool || typeof miniTool.setStorage !== 'function') return;
    var list = onlyKey ? [onlyKey] : Object.keys(memory);
    for (var j = 0; j < list.length; j++) {
      (function (key) {
        if (!Object.prototype.hasOwnProperty.call(memory, key)) {
          if (typeof miniTool.removeStorage === 'function') {
            miniTool.removeStorage({ key: key }).catch(function () {});
          }
          return;
        }
        var payload;
        try { payload = JSON.stringify(memory[key]); } catch (e) { return; }
        miniTool.setStorage({ key: key, data: payload }).catch(function () {});
      })(list[j]);
    }
  }

  function loadLegacy() {
    try {
      var ls = global.localStorage;
      if (!ls) return;
      for (var i = 0; i < ls.length; i++) {
        var key = ls.key(i);
        if (!key || key.indexOf('bp.') !== 0) continue;
        var value = ls.getItem(key);
        if (value !== null) memory[key] = value;
      }
    } catch (e) {}
  }

  function loadXhs(miniTool) {
    if (typeof miniTool.getStorageInfo !== 'function' || typeof miniTool.getStorage !== 'function') {
      return Promise.resolve();
    }
    return miniTool.getStorageInfo().then(function (info) {
      var keys = (info && info.keys) || [];
      var pending = [];
      for (var i = 0; i < keys.length; i++) {
        (function (key) {
          if (!key || key.indexOf('bp.') !== 0) return;
          pending.push(miniTool.getStorage({ key: key }).then(function (res) {
            var value = parseStored(res && res.data);
            if (value !== null) memory[key] = value;
          }).catch(function () {}));
        })(keys[i]);
      }
      return Promise.all(pending);
    }).catch(function () {});
  }

  global.__bpStoreReady = getBuildVersion().then(function (buildVersion) {
    var miniTool = global.xhs && global.xhs.miniTool;
    if (buildVersion === null) {
      mode = 'memory';
      return;
    }
    if (!isClientVersionAtLeast(buildVersion, STORAGE_MIN_CLIENT)) {
      var client = getClientVersion(buildVersion);
      if (client !== null && client < STORAGE_MIN_CLIENT) {
        mode = 'legacy';
        loadLegacy();
      } else {
        mode = 'memory';
      }
      return;
    }
    if (!miniTool || typeof miniTool.setStorage !== 'function') {
      mode = 'memory';
      return;
    }
    mode = 'xhs';
    return loadXhs(miniTool);
  }).catch(function () {
    mode = 'memory';
  });
})(typeof window !== 'undefined' ? window : this);
`;

const BOOT_JS = `'use strict';
(function () {
  function miniTool() {
    return window.xhs && window.xhs.miniTool;
  }

  function setKeepScreenOn(keep) {
    var api = miniTool();
    if (!api || typeof api.setKeepScreenOn !== 'function') return;
    api.setKeepScreenOn({ keepScreenOn: !!keep }).catch(function () {});
  }

  function applyWindowInsets() {
    var api = miniTool();
    if (!api || typeof api.getWindowInfo !== 'function') return;
    api.getWindowInfo().then(function (info) {
      if (!info) return;
      var menuButtons = info.menuButtons || {};
      var capsule = menuButtons.capsule;
      function visible(rect) {
        return rect && rect.width > 0 && rect.height > 0;
      }
      var rects = visible(capsule)
        ? [capsule]
        : [menuButtons.back, menuButtons.me, menuButtons.share].filter(visible);
      var top = (info.safeArea && info.safeArea.top) || 0;
      for (var i = 0; i < rects.length; i++) top = Math.max(top, rects[i].bottom || 0);
      document.documentElement.style.setProperty('--xhs-top', top + 'px');
    }).catch(function () {});
  }

  applyWindowInsets();
  document.addEventListener('visibilitychange', function () {
    setKeepScreenOn(!document.hidden && document.body && !document.getElementById('titleDlg').classList.contains('open'));
  });
  document.addEventListener('click', function (e) {
    var id = e.target && (e.target.id || (e.target.closest && e.target.closest('button') && e.target.closest('button').id));
    if (id === 'startBtn' || id === 'resumeBtn' || id === 'nextBtn') setKeepScreenOn(true);
    if (id === 'pauseBtn') setKeepScreenOn(false);
  }, true);
})();
`;

const WORKER_BLOCK = `function dropBinPrep(c) {
  if (!c || !c.prep) return;
  var worker = c.prep.worker;
  c.prep = null;
  if (!worker) return;
  try {
    if (typeof worker.offTerminate === 'function') worker.offTerminate();
  } catch (e) {}
  try { worker.terminate(); } catch (e2) {}
}
function beginBinPrep(c,p) {
  dropBinPrep(c);
  if (!G.rescue || !p.m || typeof Worker !== 'function' || workerUnavailable) return;
  queueMeat([p.color],true);
  var id=++sliceSerial;
  var available=cutOptions(p.cells,p.w,p.h);
  var preferred = (c.guideSeam && c.guideSeam.p === p) ? c.guideSeam.seam
    : (G.rescue.P && G.rescue.P.bodies && p.body != null && G.rescue.P.bodies[p.body] && G.rescue.P.bodies[p.body].plan
      ? G.rescue.P.bodies[p.body].plan.seam : null);
  var prioritize=function(seam){
    if (!seam) return;
    var i=available.findIndex(function(q){ return q.axis===seam.axis && q.k===seam.k; });
    if (i>0) available.unshift(available.splice(i,1)[0]);
  };
  prioritize(preferred);
  var fail=function(permanent){
    if (c.prep && c.prep.id===id) dropBinPrep(c);
    if (permanent) workerUnavailable=true;
  };
  try {
    var worker=new Worker('slice-worker.js');
    var job=c.prep={worker:worker,id:id,geo:p.m.geo,done:new Map(),prioritize:prioritize};
    var gone=function(){
      if (c.prep===job) dropBinPrep(c);
    };
    if (typeof worker.onTerminate === 'function') {
      worker.onTerminate(function (reason) {
        if (reason !== '\\u4e3b\\u52a8') gone();
      });
    }
    var next=function(){
      if (c.prep!==job) return;
      if (G.cut!==c || c.p!==p || !p.m || p.m.geo!==job.geo || c.mode!=='aim') { dropBinPrep(c); return; }
      if (!available.length) { dropBinPrep(c); return; }
      var T=meatCache.get(p.color);
      if (!T || G.paused || document.hidden) { setTimeout(next,50); return; }
      var step=available.shift(), axis=step.axis, k=step.k, parts=step.parts, runs=seamRuns(p,{axis:axis,k:k});
      if (!runs.length) { next(); return; }
      var attrs=job.geo.attributes;
      var geo={groups:job.geo.groups,attributes:{position:{array:attrs.position.array},normal:{array:attrs.normal.array},uv:{array:attrs.uv.array}}};
      var src={w:p.w,h:p.h,face:p.face,color:p.color};
      var H=T.H, hw=T.hw, hh=T.hh, vessels=T.vessels;
      try {
        worker.postMessage({id:id,src:src,geo:geo,axis:axis,k:k,parts:parts,u0:runs[0].u0,u1:runs[runs.length-1].u1,texture:{H:H,hw:hw,hh:hh,vessels:vessels}});
      } catch (_) { fail(true); }
    };
    worker.onerror=function(e){ if (e && e.preventDefault) e.preventDefault(); fail(true); };
    worker.onmessageerror=function(){ fail(true); };
    worker.onmessage=function(ev){
      var data=ev.data;
      if (c.prep!==job || data.id!==id) return;
      job.done.set(data.axis+data.k,data.slices);
      next();
    };
    next();
  } catch (err) {
    fail(err && (err.name === 'QuotaExceededError' || err.name === 'SecurityError') ? false : true);
  }
}`;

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

  const dropStart = src.indexOf('function dropBinPrep(c) {');
  const beginStart = src.indexOf('function beginBinPrep(c,p) {');
  assert.ok(dropStart >= 0 && beginStart >= 0, 'dropBinPrep / beginBinPrep missing');
  let i = beginStart + 'function beginBinPrep'.length;
  i = src.indexOf('(', i);
  i = skipBalanced(src, i, '(', ')');
  while (i < src.length && /\s/.test(src[i])) i++;
  const beginEnd = skipBalanced(src, i, '{', '}');
  src = src.slice(0, dropStart) + WORKER_BLOCK + src.slice(beginEnd);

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

  src = src.replace("const BIN_SCRIPT = 'bin.js?v=22';", "const BIN_SCRIPT = 'bin.js';");

  const arcadeNeedle = `// Arcade link: leave in place from the title, open a new tab once a level is going so it is not lost
$('#arcadeFace').addEventListener('click', () => {
  const f = $('#arcadeFace');
  if (G.mode === 'title') { f.target = '_top'; f.removeAttribute('rel'); } else { f.target = '_blank'; f.rel = 'noopener'; }
});
`;
  assert.ok(src.includes(arcadeNeedle), 'arcade listener not found');
  src = src.replace(arcadeNeedle, '');

  src = src.replace(
    "new ResizeObserver(() => resize()).observe(stageEl);",
    "if (typeof ResizeObserver === 'function') new ResizeObserver(() => resize()).observe(stageEl);\nelse window.addEventListener('resize', resize);"
  );

  src = src.replace(
    "(async function(){",
    "(async function(){\n  if (window.__bpStoreReady) await window.__bpStoreReady;\n"
  );

  const openNeedleStart = src.indexOf('async function openClearRecord() {');
  assert.ok(openNeedleStart >= 0, 'openClearRecord missing');
  let j = src.indexOf('{', openNeedleStart);
  const openEnd = skipBalanced(src, j, '{', '}');
  src = src.slice(0, openNeedleStart) +
    `async function openClearRecord() {\n  return readRecord('bp.clear');\n}` +
    src.slice(openEnd);

  const persistStart = src.indexOf('async function persistClear(record) {');
  assert.ok(persistStart >= 0, 'persistClear missing');
  j = src.indexOf('{', persistStart);
  const persistEnd = skipBalanced(src, j, '{', '}');
  src = src.slice(0, persistStart) +
    `async function persistClear(record) {\n  try { __bpStore.setItem('bp.clear', JSON.stringify(record)); return true; } catch (e) { return false; }\n}` +
    src.slice(persistEnd);

  src = src.replace(/\blocalStorage\b/g, '__bpStore');
  src = src.replace(/\bindexedDB\b/g, 'undefined');

  assert.ok(!src.includes("getElementById('bp-three')"), 'THREE inline lookup still present');
  assert.ok(!src.includes('createObjectURL'), 'blob URL usage still present');
  assert.ok(!src.includes('arcadeFace'), 'arcade handler still present');
  assert.ok(!/\bfetch\s*\(/.test(src), 'fetch still present');
  return src;
}

function patchBin(src) {
  src = src.replace(/\blocalStorage\b/g, '__bpStore');
  src = src.replace(/catch \{\}/g, 'catch (e) {}');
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
    '// Classic worker copy of the bin-cut kernels. MiniTool cannot spawn blob workers.',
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

function localizeHtml(html) {
  html = html.replace(/<html lang="en">/, '<html lang="zh-CN">');
  html = html.replace(/<title>[^<]*<\/title>/, `<title>${GAME_TITLE}</title>`);
  html = html.replace(
    /<meta name="description" content="[^"]*">/,
    `<meta name="description" content="在浏览器里玩《${GAME_TITLE}》：把棋盘填满不留空，剪开方块来拼，多出来的扔进垃圾桶。">`
  );
  html = html.replace(/<link rel="canonical"[^>]*>\n?/, '');
  html = html.replace(/<meta property="og:[^"]*"[^>]*>\n?/g, '');
  html = html.replace(/<meta name="twitter:[^"]*"[^>]*>\n?/g, '');
  html = html.replace(/href="([^"]+)\?v=\d+"/, 'href="$1"');
  html = html.replace(/href="apple-touch-icon\.png\?v=\d+"/, 'href="apple-touch-icon.png"');
  html = html.replace(/body\.inBin :is\(#undoBtn,#redoBtn\)/, 'body.inBin #undoBtn, body.inBin #redoBtn');
  html = html.replace(/body\.inBin #arcadeFace\{transform:translateZ\(0\)\}\n?/, '');
  html = html.replace(/#arcadeFace\{[^}]*\}\n?/g, '');
  html = html.replace(/#arcadeFace svg\{[^}]*\}\n?/g, '');
  html = html.replace(/#arcadeFace:active svg\{[^}]*\}\n?/g, '');
  html = html.replace(
    'padding:calc(8px + env(safe-area-inset-top)) clamp(12px,3.5vw,40px) 8px;',
    'padding:calc(8px + env(safe-area-inset-top, 0px) + var(--xhs-top, 0px)) clamp(12px,3.5vw,40px) 8px;'
  );
  html = html.replace(
    'padding:8px clamp(12px,3.5vw,40px) calc(8px + env(safe-area-inset-bottom));',
    'padding:8px clamp(12px,3.5vw,40px) calc(8px + env(safe-area-inset-bottom, 0px));'
  );

  const gapFallback = `
nav > * + *{margin-left:7px}
.brand > * + *{margin-left:9px}
.tools > * + *{margin-left:10px}
#cutBtn svg + *{margin-left:5px}
@supports (gap:1px){
  nav > * + *{margin-left:0}
  .brand > * + *{margin-left:0}
  .tools > * + *{margin-left:0}
  #cutBtn svg + *{margin-left:0}
}
`;
  html = html.replace('</style>\n</head>', gapFallback + '</style>\n</head>');

  html = html.replace('aria-label="Bin"', 'aria-label="垃圾桶"');
  html = html.replace(`<h1>Block Puzzle Torture</h1>`, `<h1>${GAME_TITLE}</h1>`);
  html = html.replace(/>Level 1</g, '>第 1 关<');
  html = html.replace(/aria-label="Undo last placement" title="Undo last placement"/g, 'aria-label="撤销上一步摆放" title="撤销上一步摆放"');
  html = html.replace(/aria-label="Restart level" title="Restart level"/g, 'aria-label="重开关卡" title="重开关卡"');
  html = html.replace(/aria-label="Sound" title="Sound"/g, 'aria-label="声音" title="声音"');
  html = html.replace(/aria-label="Pause" title="Pause"/g, 'aria-label="暂停" title="暂停"');
  html = html.replace('>Skip</button>', '>跳过</button>');
  html = html.replace(/<a id="arcadeFace"[\s\S]*?<\/a>/, '');
  html = html.replace(
    'Draw a line where you want to cut. Cuts cannot be undone.',
    '在要剪的地方画一条线。剪开后无法撤销。'
  );
  html = html.replace(
    'Drag the blocks to fill the board. Leave no gaps.',
    '拖方块把棋盘填满，不要留空。'
  );
  html = html.replace(
    'Fill the board with as many blocks as you can.',
    '尽量多用方块把棋盘填满。'
  );
  html = html.replace('aria-label="Cut with scissors" title="Cut with scissors"', 'aria-label="用剪刀剪开" title="用剪刀剪开"');
  html = html.replace('>Hint</button>', '>提示</button>');
  html = html.replace('title="Blocks used"', 'title="已用方块"');
  html = html.replace('>Blocks used</span>', '>已用方块</span>');
  html = html.replace('<h2>Pause</h2>', '<h2>暂停</h2>');
  html = html.replace(/>Resume<\/button>/g, '>继续</button>');
  html = html.replace('>Restart level</button>', '>重开关卡</button>');
  html = html.replace('>Go back up</button>', '>回到上面</button>');
  html = html.replace(/>Replay a level<\/button>/g, '>重玩某一关</button>');
  html = html.replace('>Go down into the bin</button>', '>下到垃圾桶里</button>');
  html = html.replace(
    'Piano samples: Salamander Grand Piano V3 (Alexander Holm, CC BY 3.0)',
    '钢琴采样：Salamander Grand Piano V3（Alexander Holm，CC BY 3.0）'
  );
  html = html.replace('<h2>Restart this level?</h2>', '<h2>要重开这一关吗？</h2>');
  html = html.replace('>Start over</button>', '>重新开始</button>');
  html = html.replace('<h2>Level cleared</h2>', '<h2>本关通关</h2>');
  html = html.replace('>Next level</button>', '>下一关</button>');
  html = html.replace(`<h2 class="title-name">Block Puzzle Torture</h2>`, `<h2 class="title-name">${GAME_TITLE}</h2>`);
  html = html.replace('>Start</button>', '>开始</button>');
  html = html.replace('<legend>Play mode</legend>', '<legend>玩法</legend>');
  html = html.replace('<b>Original</b>', '<b>原版</b>');
  html = html.replace('<b>Friendly</b>', '<b>友好</b>');
  html = html.replace('<legend>Visual style</legend>', '<legend>画面风格</legend>');
  html = html.replace('<b>Classic</b>', '<b>经典</b>');
  html = html.replace('<b>Current</b>', '<b>新版</b>');
  html = html.replace('<h2>Replay a level</h2>', '<h2>重玩某一关</h2>');
  html = html.replace('>Back</button>', '>返回</button>');
  html = html.replace('>Reload screen</button>', '>重新载入画面</button>');
  html = html.replace(/<!-- Piano samples:[^>]*-->\n?/, '');
  html = html.replace(/\?v=\d+"/g, '"');

  const extraScripts = [
    '<script src="storage.js"></script>',
    '<script src="messages.js"></script>',
    '<script src="display-labels.js"></script>',
    '<script src="three.js"></script>',
    '<script src="puzzles.js"></script>',
    '<script src="piano.js"></script>',
    '<script src="boot.js"></script>',
    '<script src="game.js"></script>',
  ].join('\n');
  if (/<script src="messages\.js/.test(html)) {
    html = html.replace(/<script src="messages\.js[^"]*"><\/script>[\s\S]*<script src="game\.js"><\/script>/, extraScripts);
  } else {
    html = html.replace('</body>', extraScripts + '\n</body>');
  }
  return html;
}

function listPackageFiles() {
  const files = [];
  function walk(rel) {
    const here = path.join(OUT, rel);
    for (const name of fs.readdirSync(here)) {
      if (name === 'dist' || name === 'node_modules' || name === '.DS_Store') continue;
      const next = path.join(rel, name);
      const st = fs.statSync(path.join(OUT, next));
      if (st.isDirectory()) walk(next);
      else files.push(next.replace(/\\/g, '/'));
    }
  }
  walk('');
  return files.sort();
}

function crc32(buf) {
  let c = ~0 >>> 0;
  for (let i = 0; i < buf.length; i++) {
    c ^= buf[i];
    for (let k = 0; k < 8; k++) c = (c & 1) ? (0xedb88320 ^ (c >>> 1)) : (c >>> 1);
  }
  return (~c) >>> 0;
}

function nodeZip(files, zipPath) {
  const locals = [];
  const centrals = [];
  let offset = 0;
  for (const rel of files) {
    const name = Buffer.from(rel, 'utf8');
    const raw = fs.readFileSync(path.join(OUT, rel));
    const deflated = zlib.deflateRawSync(raw);
    const crc = crc32(raw);
    const local = Buffer.alloc(30);
    local.writeUInt32LE(0x04034b50, 0);
    local.writeUInt16LE(20, 4);
    local.writeUInt16LE(0, 6);
    local.writeUInt16LE(8, 8);
    local.writeUInt32LE(crc, 14);
    local.writeUInt32LE(deflated.length, 18);
    local.writeUInt32LE(raw.length, 22);
    local.writeUInt16LE(name.length, 26);
    local.writeUInt16LE(0, 28);
    const entry = Buffer.concat([local, name, deflated]);
    locals.push(entry);
    const central = Buffer.alloc(46);
    central.writeUInt32LE(0x02014b50, 0);
    central.writeUInt16LE(20, 4);
    central.writeUInt16LE(20, 6);
    central.writeUInt16LE(0, 8);
    central.writeUInt16LE(8, 10);
    central.writeUInt32LE(crc, 16);
    central.writeUInt32LE(deflated.length, 20);
    central.writeUInt32LE(raw.length, 24);
    central.writeUInt16LE(name.length, 28);
    central.writeUInt32LE(offset, 42);
    centrals.push(Buffer.concat([central, name]));
    offset += entry.length;
  }
  const centralDir = Buffer.concat(centrals);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0);
  end.writeUInt16LE(files.length, 8);
  end.writeUInt16LE(files.length, 10);
  end.writeUInt32LE(centralDir.length, 12);
  end.writeUInt32LE(offset, 16);
  fs.writeFileSync(zipPath, Buffer.concat(locals.concat([centralDir, end])));
}

function zipPackage() {
  const dist = path.join(OUT, 'dist');
  fs.mkdirSync(dist, { recursive: true });
  const zipPath = path.join(dist, ZIP_NAME);
  if (fs.existsSync(zipPath)) fs.unlinkSync(zipPath);
  const zipCli = spawnSync('zip', [
    '-r', '-X', zipPath, '.',
    '-x', 'dist/*', '-x', '*.zip', '-x', 'node_modules/*', '-x', '.DS_Store',
    '-x', 'README.md', '-x', 'package.json',
  ], { cwd: OUT, encoding: 'utf8' });
  if (zipCli.status === 0 && fs.existsSync(zipPath)) return zipPath;

  const files = listPackageFiles().filter(f => f !== 'README.md' && f !== 'package.json' && !f.endsWith('.zip'));
  const py = spawnSync('python3', ['-c', `
import os, sys, zipfile
root, zip_path = sys.argv[1], sys.argv[2]
files = sys.argv[3:]
with zipfile.ZipFile(zip_path, 'w', zipfile.ZIP_DEFLATED) as z:
    for rel in files:
        z.write(os.path.join(root, rel), rel)
`, OUT, zipPath].concat(files), { encoding: 'utf8' });
  if (py.status === 0 && fs.existsSync(zipPath)) return zipPath;

  nodeZip(files, zipPath);
  return zipPath;
}

const FORBIDDEN_UI = [
  'Block Puzzle Torture', 'Start', 'Pause', 'Resume', 'Restart level', 'Replay a level',
  'Visual style', 'Classic', 'Current', 'Hint', 'Level ', 'Skip', 'Undo last placement',
  'Cut with scissors', 'Blocks used', 'Level cleared', 'Next level', 'Go back up',
  'Go down into the bin', 'Board the train', 'Play mode', 'Original', 'Friendly', 'Reload screen', 'Hyeomgyu', 'Arcade', 'Uwarp', 'uwarp',
];

function assertEs2017(src, rel, acorn) {
  try {
    acorn.parse(src, { ecmaVersion: 2017, sourceType: 'script', allowHashBang: false });
  } catch (err) {
    err.message = rel + ': ' + err.message;
    throw err;
  }
  assert.ok(!/\?\.(?!\d)/.test(src), rel + ' optional chaining');
  assert.ok(!/\?\?/.test(src), rel + ' nullish coalescing');
  assert.ok(!/\breplaceAll\s*\(/.test(src), rel + ' replaceAll');
  assert.ok(!/\beval\s*\(/.test(src), rel + ' eval');
  assert.ok(!/\bnew\s+Function\s*\(/.test(src), rel + ' new Function');
  assert.ok(!/\bWebAssembly\b/.test(src), rel + ' WebAssembly');
  assert.ok(!/\bchrome\s*\./.test(src), rel + ' chrome.* API');
}

function verify(acorn) {
  const htmlPath = path.join(OUT, 'index.html');
  assert.ok(fs.existsSync(htmlPath), 'missing index.html');
  const files = listPackageFiles();
  const htmlFiles = files.filter(f => f.endsWith('.html'));
  assert.equal(htmlFiles.length, 1, 'exactly one html file');
  assert.equal(htmlFiles[0], 'index.html');

  const html = fs.readFileSync(htmlPath, 'utf8');
  assert.ok(html.includes(`<html lang="zh-CN">`));
  assert.ok(html.includes(`<title>${GAME_TITLE}</title>`));
  assert.ok(html.includes(`<h1>${GAME_TITLE}</h1>`));
  assert.ok(html.includes('>开始</button>'));
  assert.ok(!html.includes('arcadeFace'));
  assert.ok(!html.includes('Uwarp') && !html.includes('uwarp'));

  const scripts = scriptTags(html);
  for (const s of scripts) {
    assert.ok(s.src, 'inline <script> remains: ' + s.full.slice(0, 80));
    assert.ok(!/^https?:/i.test(s.src), 'remote script ' + s.src);
    assert.ok(!s.src.includes('?'), 'cache-buster query in script src ' + s.src);
    assert.ok(fs.existsSync(path.join(OUT, s.src)), 'missing script ' + s.src);
  }
  const markup = htmlWithoutScriptsAndStyles(html);
  assert.ok(!/\son[a-z]+\s*=/i.test(markup), 'inline on*= handler in markup');
  assert.ok(!/<iframe\b/i.test(html), 'iframe forbidden');
  assert.ok(!/target=["']_blank["']/.test(html), 'target=_blank forbidden');

  const packed = files.filter(f => f !== 'README.md' && f !== 'package.json').map(f => {
    return { rel: f, text: fs.readFileSync(path.join(OUT, f), 'utf8') };
  });
  for (const { rel, text } of packed) {
    const urls = text.match(/https?:\/\/[^\s'"<>)]+/g) || [];
    const bad = urls.filter(u => !/^https?:\/\/www\.w3\.org\//.test(u));
    assert.equal(bad.length, 0, rel + ' remote URL ' + bad.join(', '));
  }

  const jsFiles = files.filter(f => f.endsWith('.js'));
  for (const rel of jsFiles) {
    const src = fs.readFileSync(path.join(OUT, rel), 'utf8');
    assert.doesNotThrow(() => new vm.Script(src, { filename: rel }), rel + ' syntax');
    const check = spawnSync(process.execPath, ['--check', path.join(OUT, rel)], { encoding: 'utf8' });
    assert.equal(check.status, 0, rel + ' ' + check.stderr);
    assertEs2017(src, rel, acorn);
    assert.ok(!/\bimportScripts\s*\(\s*['"]https?:/.test(src), rel + ' remote worker import');
    assert.ok(!/new\s+Worker\s*\(\s*['"]blob:/.test(src), rel + ' blob worker');
    assert.ok(!/type:\s*['"]module['"]/.test(src), rel + ' module worker');
  }

  const game = fs.readFileSync(path.join(OUT, 'game.js'), 'utf8');
  assert.ok(game.includes("new Worker('slice-worker.js')"));
  assert.ok(game.includes('onTerminate'));
  assert.ok(game.includes('__bpStore'));
  assert.ok(!game.includes('createObjectURL'));
  assert.ok(!game.includes('arcadeFace'));
  const worker = fs.readFileSync(path.join(OUT, 'slice-worker.js'), 'utf8');
  assert.ok(worker.includes("importScripts('three.js')"));
  assert.ok(worker.includes('self.onmessage'));
  assert.ok(fs.existsSync(path.join(OUT, 'bin.js')));
  assert.ok(fs.existsSync(path.join(OUT, 'storage.js')));
  assert.ok(fs.existsSync(path.join(OUT, 'boot.js')));
  assert.ok(!fs.existsSync(path.join(OUT, 'manifest.json')));
  assert.ok(!fs.existsSync(path.join(OUT, 'background.js')));

  const messages = fs.readFileSync(path.join(OUT, 'messages.js'), 'utf8');
  assert.ok(messages.includes(GAME_TITLE));
  assert.ok(messages.includes('"start": "开始"'));
  for (const phrase of FORBIDDEN_UI) {
    if (phrase === 'Classic' || phrase === 'Current') continue;
    assert.ok(!html.includes('>' + phrase + '<') && !html.includes('>' + phrase + '</'), 'English leftover ' + phrase);
  }

  return { files };
}

function fingerprint(rel) {
  return createHash('sha256').update(fs.readFileSync(path.join(OUT, rel))).digest('hex').slice(0, 12);
}

function build(babel) {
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

  const rawGame = scripts[6].body.replace(/^\n/, '');
  const game = patchGame(rawGame);
  const bin = patchBin(read('bin.js'));
  write('gesture-guard.js', transpile(scripts[0].body.trim() + '\n', 'gesture-guard.js', babel));
  write('storage.js', STORAGE_JS.endsWith('\n') ? STORAGE_JS : STORAGE_JS + '\n');
  write('messages.js', ZH_MESSAGES.endsWith('\n') ? ZH_MESSAGES : ZH_MESSAGES + '\n');
  write('display-labels.js', DISPLAY_LABELS.endsWith('\n') ? DISPLAY_LABELS : DISPLAY_LABELS + '\n');
  write('boot.js', BOOT_JS.endsWith('\n') ? BOOT_JS : BOOT_JS + '\n');
  write('three.js', transpile(scripts[3].body.replace(/^\n/, ''), 'three.js', babel));
  write('puzzles.js', transpile(scripts[4].body.trim() + '\n', 'puzzles.js', babel));
  write('piano.js', transpile(scripts[5].body.trim() + '\n', 'piano.js', babel));
  write('game.js', transpile(game.endsWith('\n') ? game : game + '\n', 'game.js', babel));
  write('bin.js', transpile(bin.endsWith('\n') ? bin : bin + '\n', 'bin.js', babel));
  write('slice-worker.js', transpile(buildSliceWorker(scripts[6].body), 'slice-worker.js', babel));
  copy('favicon.png', 'favicon.png');
  copy('apple-touch-icon.png', 'apple-touch-icon.png');

  let rewritten = html;
  for (let i = scripts.length - 1; i >= 0; i--) {
    const spec = i === 0
      ? '<script src="gesture-guard.js"></script>'
      : '';
    if (i === 0) {
      rewritten = rewritten.slice(0, scripts[i].index) + spec + rewritten.slice(scripts[i].index + scripts[i].full.length);
    } else {
      rewritten = rewritten.slice(0, scripts[i].index) + rewritten.slice(scripts[i].index + scripts[i].full.length);
    }
  }
  rewritten = localizeHtml(rewritten);
  write('index.html', rewritten);
}

function inspectZip(zipPath) {
  const st = fs.statSync(zipPath);
  const py = spawnSync('python3', ['-c', `
import zipfile, sys
z = zipfile.ZipFile(sys.argv[1])
names = z.namelist()
print('count', len(names))
print('has_index', int('index.html' in names))
print('nested', int(any(n.startswith('packages/') or n.count('/')>2 and n.endswith('index.html') for n in names)))
print('\\n'.join(sorted(names)))
`, zipPath], { encoding: 'utf8' });
  assert.equal(py.status, 0, py.stderr);
  assert.ok(py.stdout.includes('has_index 1'), 'ZIP missing root index.html');
  const names = py.stdout.trim().split('\n');
  assert.ok(!names.includes('README.md') && !names.includes('package.json'), 'ZIP contains docs');
  return { bytes: st.size, listing: py.stdout };
}

if (!CHECK_ONLY) {
  const { babel } = ensureBabel();
  build(babel);
}
const { acorn } = ensureBabel();
const info = verify(acorn);
let zipPath = null;
let zipInfo = null;
if (WANT_ZIP) {
  zipPath = zipPackage();
  zipInfo = inspectZip(zipPath);
}

console.log('Xiaohongshu MiniTool ready at packages/xhs-minitool/');
console.log('title', GAME_TITLE);
console.log('files', info.files.length);
if (zipPath) {
  console.log('zip', path.relative(ROOT, zipPath), zipInfo.bytes, 'bytes');
}
console.log('game.js', fingerprint('game.js'), 'three.js', fingerprint('three.js'));

if (WANT_BROWSER) {
  const verifyBrowser = require('./verify-xhs-minitool-browser.cjs');
  verifyBrowser.run();
}
