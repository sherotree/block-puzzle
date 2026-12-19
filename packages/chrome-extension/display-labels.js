function displayLevelLabels(level) {
  for (const id of ['levelLabel', 'pauseSub', 'redoSub', 'clearSub']) {
    gameText.bind(document.getElementById(id), 'level', { level });
  }
}
displayLevelLabels(1);
