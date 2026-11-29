/* 历史：快照、撤销/重做与来源切换
 * Fourier Canvas · 经典脚本模块，加载顺序见 index.html，勿单独调换。
 */
// 笔画数组按“写时复制”更新（见 60-input.js 的 pointerdown/pointerEnd），
// 因此快照可以直接持有引用，不必每次 JSON 深拷贝整张图（图2 有 554 笔、2.8 万点）。
function snapshot() {
  return {
    strokes: state.strokes,
    name: state.name,
    settings: { ...state.settings },
    preview: state.preview,
    direction: state.direction,
  };
}
function restoreSnapshot(p) {
  state.strokes = p.strokes;
  state.name = p.name;
  state.settings = { ...p.settings };
  state.preview = p.preview;
  state.direction = p.direction ?? 1;
  $('direction').textContent = state.direction === 1 ? '正向 →' : '反向 ←';
  settingUI();
}
function updateHistoryButtons() {
  $('undo').disabled = !state.history.length;
  $('redo').disabled = !state.future.length;
}
function remember() {
  state.history.push(snapshot());
  if (state.history.length > 30) state.history.shift();
  state.future = [];
  updateHistoryButtons();
}
function changeSource(strokes, name, defer = false) {
  remember();
  state.strokes = F.normalize(strokes);
  state.name = name;
  state.zoom = 1;
  state.pan = { x: 0, y: 0 };
  setDrawing(false);
  state.preview = false;
  if (!defer) compute();
  scheduleSave();
}
function undo() {
  if (!state.history.length) return;
  state.future.push(snapshot());
  restoreSnapshot(state.history.pop());
  compute();
  state.dirty = true;
  updateHistoryButtons();
  scheduleSave();
}
function redo() {
  if (!state.future.length) return;
  state.history.push(snapshot());
  restoreSnapshot(state.future.pop());
  compute();
  state.dirty = true;
  updateHistoryButtons();
  scheduleSave();
}
$('undo').onclick = undo;
$('redo').onclick = redo;
