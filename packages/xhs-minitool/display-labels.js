'use strict';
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
