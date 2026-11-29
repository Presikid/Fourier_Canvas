/* 输入：指针/滚轮、播放控制、快捷键、主题与重置
 * Fourier Canvas · 由 app.js 拆分；加载顺序见 index.html，勿单独调换。
 */
function setDrawing(value) {
  if (state.recording && value) {
    toast('请先结束录制');
    return;
  }
  state.drawing = value;
  state.activeStroke = null;
  document.body.classList.toggle('drawing', value);
  $('drawBadge').hidden = !value;
  $('drawMode').textContent = value ? '✓ 结束绘制' : '✎ 开始绘制';
  if (value) {
    state.playing = false;
    tab('draw');
  }
  settingUI();
  state.dirty = true;
}
$('drawMode').onclick = () => {
  if (state.drawing) {
    setDrawing(false);
    compute();
  } else setDrawing(true);
};
$('analyze').onclick = () => {
  if (!state.strokes.length) {
    toast('请先在画布上绘制曲线');
    return;
  }
  state.strokes = F.normalize(state.strokes);
  setDrawing(false);
  state.zoom = 1;
  state.pan = { x: 0, y: 0 };
  compute();
  state.playing = true;
  settingUI();
};
$('clearInput').onclick = () => {
  remember();
  state.strokes = [];
  state.name = '自由绘制';
  compute();
  setDrawing(true);
};
stage.onpointerdown = (e) => {
  if (state.recording) return;
  if (e.button !== 0 && e.button !== 1) return;
  stage.setPointerCapture(e.pointerId);
  if (state.drawing && !e.shiftKey) {
    remember();
    const p = world(e);
    state.activeStroke = [p];
    state.strokes.push(state.activeStroke);
    state.name = '自由绘制';
  } else if (e.shiftKey || e.button === 1)
    dragging = { x: e.clientX, y: e.clientY, px: state.pan.x, py: state.pan.y };
  state.dirty = true;
};
stage.onpointermove = (e) => {
  if (state.activeStroke) {
    const p = world(e),
      last = state.activeStroke.at(-1);
    if (Math.hypot(p.x - last.x, p.y - last.y) > 1 / scale()) {
      state.activeStroke.push(p);
      state.dirty = true;
    }
  } else if (dragging) {
    state.pan.x = dragging.px + e.clientX - dragging.x;
    state.pan.y = dragging.py + e.clientY - dragging.y;
    state.dirty = true;
  }
};
function pointerEnd() {
  if (state.activeStroke) {
    if (state.activeStroke.length < 2) state.strokes.pop();
    state.activeStroke = null;
    scheduleSave();
  }
  dragging = null;
  state.dirty = true;
}
stage.onpointerup = pointerEnd;
stage.onpointercancel = pointerEnd;
stage.onlostpointercapture = pointerEnd;
stage.addEventListener(
  'wheel',
  (e) => {
    e.preventDefault();
    state.zoom = Math.max(0.2, Math.min(8, state.zoom * Math.exp(-e.deltaY * 0.001)));
    state.dirty = true;
  },
  { passive: false },
);
$('zoomIn').onclick = () => {
  state.zoom = Math.min(8, state.zoom * 1.25);
  state.dirty = true;
};
$('zoomOut').onclick = () => {
  state.zoom = Math.max(0.2, state.zoom / 1.25);
  state.dirty = true;
};
$('fit').onclick = () => {
  state.zoom = 1;
  state.pan = { x: 0, y: 0 };
  state.settings.follow = false;
  settingUI();
  state.dirty = true;
};
async function fullscreen() {
  try {
    if (document.fullscreenElement) await document.exitFullscreen();
    else if ($('canvasWrap').requestFullscreen) await $('canvasWrap').requestFullscreen();
    else toast('此浏览器不支持全屏');
  } catch (e) {
    toast('无法进入全屏：' + e.message);
  }
}
$('fullscreen').onclick = fullscreen;
function togglePlay() {
  if (state.drawing) return;
  if (!state.samples.length) {
    toast('请先添加曲线');
    return;
  }
  if (!state.settings.loop && (state.t >= 1 || state.t <= 0))
    state.t = state.direction === 1 ? 0 : 1;
  state.playing = !state.playing;
  settingUI();
  state.dirty = true;
}
$('play').onclick = togglePlay;
$('restart').onclick = () => {
  state.t = state.direction === 1 ? 0 : 1;
  state.dirty = true;
};
$('direction').onclick = () => {
  state.direction *= -1;
  $('direction').textContent = state.direction === 1 ? '正向 →' : '反向 ←';
  state.dirty = true;
};
$('position').oninput = () => {
  state.t = Number($('position').value) / 1000;
  state.playing = false;
  settingUI();
  state.dirty = true;
};
document.addEventListener('keydown', (e) => {
  if (
    state.recording ||
    ['INPUT', 'SELECT', 'TEXTAREA'].includes(e.target.tagName) ||
    $('guide').open
  )
    return;
  if (e.code === 'Space') {
    e.preventDefault();
    togglePlay();
  }
  if (e.key.toLowerCase() === 'r') $('restart').click();
  if (e.key.toLowerCase() === 'd') $('drawMode').click();
  if (e.key.toLowerCase() === 'f') fullscreen();
  if ((e.ctrlKey || e.metaKey) && e.key === 'z') {
    e.preventDefault();
    e.shiftKey ? redo() : undo();
  }
});
$('theme').onclick = () => {
  document.body.classList.toggle('light');
  try {
    localStorage.setItem(
      'fourier-studio-theme',
      document.body.classList.contains('light') ? 'light' : 'dark',
    );
  } catch (e) {}
  colors();
  state.dirty = true;
  analysisDirty = true;
};
$('help').onclick = () => $('guide').showModal();
$('closeHelp').onclick = () => $('guide').close();
$('gotIt').onclick = () => $('guide').close();
$('reset').onclick = () => {
  if (state.recording) stopRecording();
  state.settings = { ...defaults };
  state.direction = 1;
  $('direction').textContent = '正向 →';
  state.playing = true;
  settingUI();
  activatePreset(presetDefs.find((p) => p.id === 'heart'));
  toast('已恢复初始设置');
};
