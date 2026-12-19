'use strict';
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
    if (!/^[1-9]\d{6,}$/.test(String(value))) return null;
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
