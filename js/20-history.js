/* 历史：快照、撤销/重做与来源切换
 * Fourier Canvas · 由 app.js 拆分；加载顺序见 index.html，勿单独调换。
 */
function snapshot() {
  return { strokes: clone(state.strokes), name: state.name, settings: { ...state.settings } };
}
function restoreSnapshot(p) {
  state.strokes = p.strokes;
  state.name = p.name;
  state.settings = { ...p.settings };
  settingUI();
}
function remember() {
  state.history.push(snapshot());
  if (state.history.length > 30) state.history.shift();
  state.future = [];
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
}
function undo() {
  if (!state.history.length) return;
  state.future.push(snapshot());
  restoreSnapshot(state.history.pop());
  compute();
  state.dirty = true;
}
function redo() {
  if (!state.future.length) return;
  state.history.push(snapshot());
  restoreSnapshot(state.future.pop());
  compute();
  state.dirty = true;
}
$('undo').onclick = undo;
$('redo').onclick = redo;
