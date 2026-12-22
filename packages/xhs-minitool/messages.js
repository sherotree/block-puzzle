'use strict';
var GAME_TEXT = {
  "game.title": "方块拼图折磨",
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
    var value = String(pattern).replace(/\{(\w+)\}/g, function (token, name) {
      return Object.prototype.hasOwnProperty.call(values, name) ? values[name] : token;
    });
    if (attribute === 'textContent') element.textContent = value;
    else element.setAttribute(attribute, value);
  }
};
