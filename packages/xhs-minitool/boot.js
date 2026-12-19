'use strict';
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
