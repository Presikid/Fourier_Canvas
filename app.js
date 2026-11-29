/* Fourier Studio — browser-local application */
'use strict';
const $ = (id) => document.getElementById(id),
  F = Fourier;
const stage = $('stage'),
  ctx = stage.getContext('2d'),
  spectrum = $('spectrum'),
  sctx = spectrum.getContext('2d');
const defaults = {
  samples: 512,
  sampleMin: 128,
  sampleMax: 262144,
  harmonics: 80,
  sort: 'amplitude',
  speed: 1,
  closed: true,
  penLift: true,
  autoEnergy: false,
  showCircles: true,
  showVectors: true,
  showSource: false,
  showFull: false,
  showGrid: true,
  follow: false,
  lineWidth: 2,
  circleOpacity: 25,
  color: '#7df5ce',
  traceMode: 'solid',
  glow: true,
  loop: true,
};
const state = {
  strokes: [],
  history: [],
  future: [],
  samples: [],
  pen: [],
  all: [],
  selected: [],
  reconstruction: [],
  settings: { ...defaults },
  t: 0,
  playing: !matchMedia('(prefers-reduced-motion: reduce)').matches,
  direction: 1,
  drawing: false,
  activeStroke: null,
  name: '心形 · HEART',
  zoom: 1,
  pan: { x: 0, y: 0 },
  mode: 'spectrum',
  recorder: null,
  recordChunks: [],
  recording: false,
  recordElapsed: 0,
  dirty: true,
};
let width = 0,
  height = 0,
  dpr = 1,
  themeColors = {},
  toastTimer,
  saveTimer,
  sampleTimer,
  analysisDirty = true;
const SAMPLE_MIN = 128,
  SAMPLE_MAX = 262144,
  VECTOR_DISPLAY_LIMIT = 800;
const presetDefs = [
  {
    id: 'detail',
    name: '图2 · 精细线稿',
    en: 'DETAILED PORTRAIT',
    strokes: () => FourierPresets.detail,
    preview: true,
    recommended: {
      samples: 131072,
      harmonics: 131072,
      autoEnergy: false,
      penLift: true,
      sort: 'amplitude',
      color: '#e5e7ef',
      lineWidth: 1,
      glow: false,
      showCircles: false,
      showVectors: false,
      showGrid: false,
      showFull: false,
    },
  },
  {
    id: 'smile',
    name: '图1 · 笑脸',
    en: 'SMILING FACE',
    strokes: () => FourierPresets.smile,
    recommended: {
      samples: 4096,
      harmonics: 700,
      autoEnergy: false,
      penLift: true,
      sort: 'amplitude',
      color: '#f0a3b7',
      showCircles: false,
      showVectors: false,
    },
  },
  {
    id: 'heart',
    name: '心形',
    en: 'HEART',
    fn: (a) => ({
      x: 16 * Math.sin(a) ** 3,
      y: -(13 * Math.cos(a) - 5 * Math.cos(2 * a) - 2 * Math.cos(3 * a) - Math.cos(4 * a)),
    }),
  },
  {
    id: 'butterfly',
    name: '蝴蝶',
    en: 'BUTTERFLY',
    fn: (a) => {
      const r = Math.exp(Math.cos(a)) - 2 * Math.cos(4 * a) - Math.sin(a / 12) ** 5;
      return { x: Math.sin(a) * r, y: -Math.cos(a) * r };
    },
    turns: 12,
  },
  {
    id: 'star',
    name: '星星',
    en: 'STAR',
    points: () =>
      Array.from({ length: 11 }, (_, i) => {
        let a = (i * Math.PI) / 5 - Math.PI / 2,
          r = i % 2 ? 100 : 240;
        return { x: r * Math.cos(a), y: r * Math.sin(a) };
      }),
  },
  {
    id: 'flower',
    name: '花朵',
    en: 'FLOWER',
    fn: (a) => ({ x: Math.cos(5 * a) * Math.cos(a), y: Math.cos(5 * a) * Math.sin(a) }),
  },
  {
    id: 'trefoil',
    name: '三叶结',
    en: 'TREFOIL',
    fn: (a) => ({ x: Math.sin(a) + 2 * Math.sin(2 * a), y: Math.cos(a) - 2 * Math.cos(2 * a) }),
  },
  {
    id: 'wave',
    name: '李萨如',
    en: 'LISSAJOUS',
    fn: (a) => ({ x: Math.sin(3 * a + 0.7), y: Math.sin(2 * a) }),
  },
  {
    id: 'square',
    name: '方形',
    en: 'SQUARE',
    points: () => [
      { x: -200, y: -200 },
      { x: 200, y: -200 },
      { x: 200, y: 200 },
      { x: -200, y: 200 },
      { x: -200, y: -200 },
    ],
  },
  {
    id: 'spiral',
    name: '螺旋',
    en: 'SPIRAL',
    fn: (a) => ({
      x: (0.25 + (0.75 * a) / F.TAU) * Math.cos(3 * a),
      y: (0.25 + (0.75 * a) / F.TAU) * Math.sin(3 * a),
    }),
    open: true,
  },
];
function curve(def) {
  return def.points
    ? def.points()
    : Array.from({ length: 1201 }, (_, i) => def.fn((i / 1200) * F.TAU * (def.turns || 1)));
}
function presetStrokes(def) {
  return def.strokes ? clone(def.strokes()) : [curve(def)];
}
function clone(v) {
  return JSON.parse(JSON.stringify(v));
}
function toast(msg) {
  $('toast').textContent = msg;
  $('toast').classList.add('visible');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => $('toast').classList.remove('visible'), 3500);
}
function colors() {
  const css = getComputedStyle(document.body);
  for (const k of ['bg', 'canvas', 'text', 'muted', 'accent', 'grid', 'line', 'purple'])
    themeColors[k] = css.getPropertyValue('--' + k).trim();
}
function resize() {
  const r = stage.getBoundingClientRect();
  width = r.width;
  height = r.height;
  dpr = Math.min(devicePixelRatio || 1, 2);
  stage.width = Math.round(width * dpr);
  stage.height = Math.round(height * dpr);
  const sr = spectrum.getBoundingClientRect();
  if (sr.width && sr.height) {
    spectrum.width = Math.round(sr.width * dpr);
    spectrum.height = Math.round(sr.height * dpr);
  }
  colors();
  analysisDirty = true;
  state.dirty = true;
}
new ResizeObserver(resize).observe($('canvasWrap'));
new ResizeObserver(() => {
  analysisDirty = true;
  resize();
}).observe($('spectrum'));
function sampleBounds(min, max) {
  min = Math.max(SAMPLE_MIN, Math.min(SAMPLE_MAX, Math.round(Number(min)) || SAMPLE_MIN));
  max = Math.max(SAMPLE_MIN, Math.min(SAMPLE_MAX, Math.round(Number(max)) || SAMPLE_MAX));
  if (min > max) throw Error('最小值不能大于最大值');
  const low = 2 ** Math.ceil(Math.log2(min)),
    high = 2 ** Math.floor(Math.log2(max));
  if (low > high) throw Error('范围内至少需要一个 2 的整数次幂档位');
  return { min, max, low, high };
}
function sampleCount(value, bounds) {
  value = Number(value);
  if (!Number.isFinite(value) || value <= 0) throw Error('请输入有效的采样点数');
  return Math.max(bounds.low, Math.min(bounds.high, 2 ** Math.ceil(Math.log2(value))));
}
function samplingUI() {
  const bounds = sampleBounds(state.settings.sampleMin, state.settings.sampleMax);
  state.settings.samples = sampleCount(state.settings.samples, bounds);
  state.settings.harmonics = Math.min(state.settings.harmonics, state.settings.samples);
  $('sampleNumber').value = state.settings.samples;
  $('sampleNumber').min = bounds.low;
  $('sampleNumber').max = bounds.high;
  $('sampleSlider').min = Math.log2(bounds.low);
  $('sampleSlider').max = Math.log2(bounds.high);
  $('sampleSlider').value = Math.log2(state.settings.samples);
  $('sampleSlider').setAttribute('aria-valuetext', state.settings.samples.toLocaleString() + ' 点');
  $('sampleSlider').disabled = bounds.low === bounds.high;
  $('sampleLabel').value = state.settings.samples.toLocaleString() + ' 点';
  $('sampleLowLabel').textContent = bounds.low.toLocaleString();
  $('sampleHighLabel').textContent = bounds.high.toLocaleString();
  for (const option of $('samples').children)
    option.disabled = Number(option.value) < bounds.low || Number(option.value) > bounds.high;
}
function applySampling(value, deferred = false) {
  try {
    const actual = sampleCount(
      value,
      sampleBounds(state.settings.sampleMin, state.settings.sampleMax),
    );
    state.settings.samples = actual;
    settingUI();
    clearTimeout(sampleTimer);
    if (deferred) {
      $('status').textContent = '采样设置为 ' + actual.toLocaleString() + ' 点';
      sampleTimer = setTimeout(compute, 160);
    } else {
      compute();
      if (Number(value) !== actual)
        toast('已使用范围内可用的 ' + actual.toLocaleString() + ' 点档位');
    }
    scheduleSave();
  } catch (e) {
    toast(e.message);
    settingUI();
  }
}
function applySampleBounds() {
  try {
    const b = sampleBounds($('sampleMin').value, $('sampleMax').value);
    state.settings.sampleMin = b.min;
    state.settings.sampleMax = b.max;
    applySampling(state.settings.samples);
  } catch (e) {
    toast(e.message);
    settingUI();
  }
}
function settingUI() {
  samplingUI();
  for (const [id, value] of Object.entries(state.settings)) {
    const el = $(id);
    if (!el) continue;
    if (el.type === 'checkbox') el.checked = value;
    else el.value = value;
  }
  $('harmonics').max = state.settings.samples;
  $('harmonicNumber').max = state.settings.samples;
  $('harmonicNumber').value = state.settings.harmonics;
  $('harmonicsLabel').value = state.settings.harmonics;
  $('widthLabel').value = state.settings.lineWidth + ' px';
  $('opacityLabel').value = state.settings.circleOpacity + '%';
  $('play').textContent = state.playing ? 'Ⅱ' : '▶';
}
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
// Large calculations stay in a cancellable worker; the UI only receives packed buffers.
let transformWorker = null,
  jobId = 0,
  exportJob = 0,
  workerReady = false,
  fallbackEngine = null;
function busy(value, message) {
  state.calculating = value;
  $('cancelCompute').hidden = !value;
  for (const id of [
    'exportSvg',
    'exportSvgPanel',
    'exportCsv',
    'exportCsvPanel',
    'record',
    'recordPanel',
  ])
    $(id).disabled = value || (['record', 'recordPanel'].includes(id) && !window.MediaRecorder);
  if (message) $('status').textContent = message;
}
function stopWorker() {
  if (transformWorker) transformWorker.terminate();
  transformWorker = null;
  workerReady = false;
  jobId++;
  exportJob = 0;
  fallbackEngine = null;
}
function clearResult() {
  state.samples = [];
  state.pen = [];
  state.all = [];
  state.selected = [];
  state.reconstruction = [];
  state.rows = [];
  state.metrics = null;
  state.spectrum = null;
  state.dirty = true;
  analysisDirty = true;
  updateStats();
}
function applyResult(r, reset) {
  if (r.coefficients) {
    state.coefficientBuffer = r.coefficients;
    state.all = F.packedView(r.coefficients, 5, ['freq', 're', 'im', 'amp', 'phase']);
    state.samples = F.packedView(r.samples, 2, ['x', 'y']);
    state.pen = r.pen;
    state.displayIndices = r.display;
  }
  state.selected = F.packedView(
    state.coefficientBuffer,
    5,
    ['freq', 're', 'im', 'amp', 'phase'],
    r.selectedIndices,
  );
  state.reconstruction = F.packedView(r.reconstruction, 2, ['x', 'y']);
  state.metrics = r.metrics;
  state.rows = r.rows;
  state.spectrum = r.spectrum;
  state.signalMax = r.signalMax;
  if (state.settings.autoEnergy) {
    state.settings.harmonics = r.count;
    settingUI();
  }
  if (reset) state.t = state.preview ? 1 : 0;
  workerReady = true;
  busy(false, 'FFT 分解完成');
  state.dirty = true;
  analysisDirty = true;
  updateStats();
  scheduleSave();
}
function sendTransform(type) {
  if (state.calculating || (type === 'analyze' && !workerReady)) stopWorker();
  const id = ++jobId,
    n = state.settings.samples;
  busy(true, '正在后台计算 ' + n.toLocaleString() + ' 点…');
  const message = {
    id,
    type,
    n,
    strokes: type === 'analyze' ? state.strokes : undefined,
    closed: state.settings.closed,
    settings: { ...state.settings },
  };
  try {
    if (typeof Worker === 'undefined') {
      if (n > 32768) throw Error('当前环境不支持后台计算，请用新版浏览器打开网站');
      fallbackEngine = fallbackEngine || F.createEngine();
      applyResult(
        type === 'analyze'
          ? fallbackEngine.analyze(state.strokes, n, state.settings.closed, message.settings)
          : fallbackEngine.select(message.settings),
        type === 'analyze',
      );
      return;
    }
    if (!transformWorker) {
      const w = new Worker('transform-worker.js?v=worker-1');
      transformWorker = w;
      w.onmessage = ({ data }) => {
        if (w !== transformWorker) return;
        if (data.type === 'export') {
          if (data.id !== exportJob) return;
          exportJob = 0;
          if (data.error) {
            busy(false, '导出失败');
            toast(data.error);
            return;
          }
          download(new Blob([data.bytes], { type: data.mime }), data.name);
          busy(false, '文件已导出');
          return;
        }
        if (data.id !== jobId) return;
        if (data.error) {
          workerReady = false;
          busy(false, '计算失败');
          toast(data.error);
          return;
        }
        applyResult(data.result, data.type === 'analyze');
      };
      w.onerror = () => {
        if (w !== transformWorker) return;
        stopWorker();
        busy(false, '后台计算启动失败');
        toast('后台计算加载失败，请刷新页面后重试');
      };
    }
    transformWorker.postMessage(message);
  } catch (e) {
    busy(false, '计算失败');
    toast(e.message);
  }
}
function compute() {
  clearTimeout(sampleTimer);
  if (!state.strokes.length) {
    stopWorker();
    clearResult();
    busy(false, '准备就绪');
    scheduleSave();
    return;
  }
  try {
    state.settings.samples = sampleCount(
      state.settings.samples,
      sampleBounds(state.settings.sampleMin, state.settings.sampleMax),
    );
    sendTransform('analyze');
  } catch (e) {
    busy(false, '计算失败');
    toast(e.message);
  }
}
function choose() {
  if (!state.strokes.length) return;
  if (!workerReady || state.calculating) compute();
  else sendTransform('select');
}
$('cancelCompute').onclick = () => {
  stopWorker();
  clearResult();
  busy(false, '已取消；调整采样点数或点击“分解并播放”重新计算');
};
function updateStats() {
  const m = state.metrics || { energy: 0, rms: 0 };
  $('energy').textContent = (m.energy * 100).toFixed(2) + '%';
  $('energyBar').style.width = m.energy * 100 + '%';
  $('rms').textContent = m.rms.toFixed(3);
  $('curveName').textContent = state.name;
  $('canvasInfo').textContent =
    state.samples.length + ' SAMPLES · ' + state.selected.length + ' VECTORS';
  $('coeffBody').replaceChildren(
    ...(state.rows || []).map((c) => {
      const tr = document.createElement('tr');
      if (c.retained) tr.className = 'kept';
      for (const value of [
        c.freq,
        c.amp.toFixed(4),
        c.phase.toFixed(4),
        c.re.toFixed(4),
        c.im.toFixed(4),
      ]) {
        const td = document.createElement('td');
        td.textContent = value;
        tr.append(td);
      }
      return tr;
    }),
  );
}
function activatePreset(def) {
  changeSource(presetStrokes(def), def.name + ' · ' + def.en, true);
  state.preview = !!def.preview;
  state.settings.closed = !def.open;
  if (def.recommended) Object.assign(state.settings, def.recommended);
  settingUI();
  compute();
  state.t = def.preview ? 1 : 0;
  state.direction = 1;
  $('direction').textContent = '正向 →';
  state.playing = !def.preview && !matchMedia('(prefers-reduced-motion: reduce)').matches;
  settingUI();
  document
    .querySelectorAll('.preset')
    .forEach((el) => el.classList.toggle('active', el.dataset.id === def.id));
}
for (const def of presetDefs) {
  const b = document.createElement('button');
  b.className = 'preset';
  b.dataset.id = def.id;
  if (def.strokes) b.classList.add('image-preset');
  const strokes = F.normalize(presetStrokes(def)),
    path = strokes
      .map((pts) =>
        pts
          .filter(
            (_, i) => i % Math.max(1, Math.floor(pts.length / 300)) === 0 || i === pts.length - 1,
          )
          .map((p, i) => (i ? 'L' : 'M') + p.x.toFixed(1) + ',' + p.y.toFixed(1))
          .join(' '),
      )
      .join(' ');
  b.innerHTML =
    '<svg viewBox="-280 -280 560 560" aria-hidden="true"><path d="' +
    path +
    '" fill="none" stroke="currentColor" stroke-width="' +
    (def.strokes ? 1.5 : 9) +
    '" stroke-linejoin="round"/></svg><span>' +
    def.name +
    '</span>';
  b.onclick = () => activatePreset(def);
  $('presets').append(b);
}
function tab(name) {
  document.querySelectorAll('[data-tab]').forEach((b) => {
    const active = b.dataset.tab === name;
    b.classList.toggle('active', active);
    b.setAttribute('aria-selected', String(active));
  });
  for (const id of ['presets', 'draw', 'import', 'export']) $('tab-' + id).hidden = id !== name;
}
document.querySelectorAll('[data-tab]').forEach((b) => (b.onclick = () => tab(b.dataset.tab)));
$('generate').onclick = () => {
  const a = Math.max(1, Math.min(20, Number($('paramA').value) || 3)),
    b = Math.max(1, Math.min(20, Number($('paramB').value) || 2)),
    type = $('paramType').value;
  let fn;
  if (type === 'rose')
    fn = (t) => ({ x: Math.cos(a * t) * Math.cos(t), y: Math.cos(a * t) * Math.sin(t) });
  else if (type === 'lissajous')
    fn = (t) => ({ x: Math.sin(a * t + Math.PI / 2), y: Math.sin(b * t) });
  else
    fn = (t) => ({
      x: (a - b) * Math.cos(t) + b * 0.7 * Math.cos(((a - b) / b) * t),
      y: (a - b) * Math.sin(t) - b * 0.7 * Math.sin(((a - b) / b) * t),
    });
  const turns = type === 'hypotrochoid' ? b : 1;
  state.settings.closed = true;
  settingUI();
  changeSource([curve({ fn, turns })], '参数曲线 · ' + a + ' / ' + b);
  document.querySelectorAll('.preset').forEach((b) => b.classList.remove('active'));
};
$('sampleNumber').onchange = () => applySampling($('sampleNumber').value);
$('sampleMin').onchange = applySampleBounds;
$('sampleMax').onchange = applySampleBounds;
$('sampleSlider').oninput = () => applySampling(2 ** Number($('sampleSlider').value), true);
$('sampleSlider').onchange = () => applySampling(2 ** Number($('sampleSlider').value));
const recomputeKeys = new Set(['samples', 'closed']),
  selectionKeys = new Set(['sort', 'autoEnergy']);
for (const id of Object.keys(defaults)) {
  if (['sampleMin', 'sampleMax'].includes(id)) continue;
  $(id).addEventListener('input', () => {
    const el = $(id);
    if (id === 'samples') {
      applySampling(el.value);
      return;
    }
    state.settings[id] =
      el.type === 'checkbox'
        ? el.checked
        : el.type === 'range' || el.type === 'number' || ['samples', 'speed'].includes(id)
          ? Number(el.value)
          : el.value;
    if (id === 'samples') {
      state.settings.harmonics = Math.min(state.settings.harmonics, state.settings.samples);
      settingUI();
    }
    if (id === 'harmonics') {
      $('harmonicNumber').value = state.settings.harmonics;
      $('harmonicsLabel').value = state.settings.harmonics;
      choose();
    } else if (recomputeKeys.has(id)) compute();
    else if (selectionKeys.has(id)) choose();
    if (id === 'lineWidth') $('widthLabel').value = el.value + ' px';
    if (id === 'circleOpacity') $('opacityLabel').value = el.value + '%';
    state.dirty = true;
    analysisDirty = true;
    scheduleSave();
  });
}
$('harmonicNumber').onchange = () => {
  state.settings.harmonics = Math.max(
    1,
    Math.min(state.settings.samples, Math.round(Number($('harmonicNumber').value) || 1)),
  );
  settingUI();
  choose();
  scheduleSave();
};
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
let dragging = null;
function scale() {
  return (Math.min(width - 60, height - 85) / 630) * state.zoom;
}
function tipAt() {
  if (state.selected.length <= 2000) return F.evaluate(state.selected, state.t);
  const pts = state.reconstruction;
  if (!pts.length) return { x: 0, y: 0 };
  const pos = (((state.t % 1) + 1) % 1) * pts.length,
    i = Math.floor(pos),
    u = pos - i,
    a = pts[i],
    b = pts[(i + 1) % pts.length];
  return { x: a.x + (b.x - a.x) * u, y: a.y + (b.y - a.y) * u };
}
function camera() {
  const tip = state.settings.follow && !state.drawing ? tipAt() : { x: 0, y: 0 };
  return {
    x: width / 2 + state.pan.x - tip.x * scale(),
    y: height / 2 + state.pan.y - tip.y * scale(),
  };
}
function world(e) {
  const r = stage.getBoundingClientRect(),
    cam = camera(),
    s = scale();
  return { x: (e.clientX - r.left - cam.x) / s, y: (e.clientY - r.top - cam.y) / s };
}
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
function visibleIndices(points, start, end) {
  if (end <= start) return [];
  if (points !== state.reconstruction || !state.displayIndices)
    return Array.from({ length: end - start }, (_, i) => i + start);
  const indices = [start];
  for (const i of state.displayIndices) if (i > start && i < end - 1) indices.push(i);
  if (end - 1 > start) indices.push(end - 1);
  return indices;
}
function path(points, color, lineWidth, pen = null, start = 0, end = points.length, close = false) {
  if (!points.length) return;
  ctx.beginPath();
  let previous = false;
  for (const i of visibleIndices(points, start, end)) {
    const j = ((i % points.length) + points.length) % points.length,
      p = points[j],
      visible = !pen || !state.settings.penLift || pen[(j - 1 + points.length) % points.length];
    if (!previous || !visible) ctx.moveTo(p.x, p.y);
    else ctx.lineTo(p.x, p.y);
    previous = true;
  }
  if (close && (!pen || !state.settings.penLift || pen.at(-1)))
    ctx.lineTo(points[0].x, points[0].y);
  ctx.strokeStyle = color;
  ctx.lineWidth = lineWidth;
  ctx.stroke();
}
function draw() {
  const s = scale(),
    cam = camera(),
    cfg = state.settings;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.fillStyle = themeColors.canvas;
  ctx.fillRect(0, 0, width, height);
  ctx.save();
  ctx.translate(cam.x, cam.y);
  ctx.scale(s, s);
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  if (cfg.showGrid) {
    let step = 50;
    while (step * s < 25) step *= 2;
    const x0 = -cam.x / s,
      x1 = (width - cam.x) / s,
      y0 = -cam.y / s,
      y1 = (height - cam.y) / s;
    ctx.strokeStyle = themeColors.grid;
    ctx.lineWidth = 1 / s;
    ctx.beginPath();
    for (let x = Math.ceil(x0 / step) * step; x < x1; x += step) {
      ctx.moveTo(x, y0);
      ctx.lineTo(x, y1);
    }
    for (let y = Math.ceil(y0 / step) * step; y < y1; y += step) {
      ctx.moveTo(x0, y);
      ctx.lineTo(x1, y);
    }
    ctx.stroke();
    ctx.strokeStyle = themeColors.line;
    ctx.beginPath();
    ctx.moveTo(x0, 0);
    ctx.lineTo(x1, 0);
    ctx.moveTo(0, y0);
    ctx.lineTo(0, y1);
    ctx.stroke();
  }
  if (state.drawing || cfg.showSource) {
    ctx.setLineDash(state.drawing ? [] : [4 / s, 5 / s]);
    for (const stroke of state.strokes)
      path(
        stroke,
        state.drawing ? cfg.color : themeColors.muted,
        (state.drawing ? cfg.lineWidth : 1) / s,
      );
    ctx.setLineDash([]);
  }
  if (!state.drawing && state.selected.length) {
    if (cfg.showFull) {
      ctx.globalAlpha = 0.25;
      path(
        state.reconstruction,
        cfg.color,
        cfg.lineWidth / s,
        state.pen,
        0,
        state.reconstruction.length,
        true,
      );
      ctx.globalAlpha = 1;
    }
    let x = 0,
      y = 0;
    for (const c of state.selected.slice(0, VECTOR_DISPLAY_LIMIT)) {
      const a = F.TAU * c.freq * state.t,
        dx = c.re * Math.cos(a) - c.im * Math.sin(a),
        dy = c.re * Math.sin(a) + c.im * Math.cos(a);
      if (cfg.showCircles && c.amp * s > 0.3) {
        ctx.globalAlpha = cfg.circleOpacity / 100;
        ctx.strokeStyle = themeColors.muted;
        ctx.lineWidth = 0.8 / s;
        ctx.beginPath();
        ctx.arc(x, y, c.amp, 0, F.TAU);
        ctx.stroke();
      }
      if (cfg.showVectors) {
        ctx.globalAlpha = 0.5;
        ctx.strokeStyle = themeColors.purple;
        ctx.lineWidth = 0.8 / s;
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.lineTo(x + dx, y + dy);
        ctx.stroke();
      }
      x += dx;
      y += dy;
    }
    ctx.globalAlpha = 1;
    if (state.selected.length > VECTOR_DISPLAY_LIMIT) {
      const tip = tipAt();
      if (cfg.showVectors) {
        ctx.setLineDash([3 / s, 4 / s]);
        ctx.strokeStyle = themeColors.purple;
        ctx.lineWidth = 0.8 / s;
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.lineTo(tip.x, tip.y);
        ctx.stroke();
        ctx.setLineDash([]);
      }
      x = tip.x;
      y = tip.y;
    }
    const n = state.reconstruction.length,
      index = Math.min(n - 1, Math.floor(state.t * n)),
      reverse = state.direction < 0,
      begin = reverse ? index : 0,
      end = reverse ? n : index + 1;
    let start = begin,
      stop = end;
    if (cfg.traceMode === 'trail') {
      if (reverse) stop = Math.min(n, begin + Math.ceil(n * 0.15));
      else start = Math.max(0, end - Math.ceil(n * 0.15));
    }
    if (cfg.glow) {
      ctx.shadowColor = cfg.color;
      ctx.shadowBlur = 9;
    }
    if (cfg.traceMode === 'rainbow') {
      const indices = visibleIndices(state.reconstruction, start, stop);
      for (let i = 1; i < indices.length; i++) {
        const j = indices[i],
          previous = indices[i - 1];
        ctx.shadowColor = 'transparent';
        if (cfg.penLift && !state.pen[j - 1]) continue;
        path(
          [state.reconstruction[previous], state.reconstruction[j]],
          'hsl(' + ((j / n) * 280 + 90) + ',75%,65%)',
          cfg.lineWidth / s,
        );
      }
    } else
      path(
        state.reconstruction,
        cfg.color,
        cfg.lineWidth / s,
        state.pen,
        start,
        stop,
        state.t >= 1 && start === 0 && !reverse,
      );
    ctx.shadowBlur = 0;
    const visible = !cfg.penLift || state.pen[Math.floor((state.t % 1) * n)];
    ctx.fillStyle = visible ? cfg.color : themeColors.purple;
    ctx.beginPath();
    ctx.arc(x, y, 3.5 / s, 0, F.TAU);
    ctx.fill();
    ctx.globalAlpha = 0.2;
    ctx.beginPath();
    ctx.arc(x, y, 9 / s, 0, F.TAU);
    ctx.fill();
    ctx.globalAlpha = 1;
  }
  ctx.restore();
  $('canvasInfo').textContent =
    state.samples.length +
    ' SAMPLES · ' +
    state.selected.length +
    ' VECTORS' +
    (state.selected.length > VECTOR_DISPLAY_LIMIT && (cfg.showCircles || cfg.showVectors)
      ? ' · 圆环显示前 ' + VECTOR_DISPLAY_LIMIT + ' 项'
      : '');
  $('position').value = Math.round(state.t * 1000);
  $('timeLabel').value = state.t.toFixed(2) + ' / 1.00';
  state.dirty = false;
}
function drawAnalysis() {
  if (state.mode === 'coefficients') {
    analysisDirty = false;
    return;
  }
  const w = spectrum.width / dpr,
    h = spectrum.height / dpr;
  sctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  sctx.clearRect(0, 0, w, h);
  if (w <= 0) return;
  const pad = { l: 36, r: 9, t: 15, b: 25 },
    pw = w - pad.l - pad.r,
    ph = h - pad.t - pad.b;
  sctx.font = '9px monospace';
  sctx.lineWidth = 1;
  for (let i = 0; i < 4; i++) {
    const y = pad.t + (ph * i) / 3;
    sctx.strokeStyle = themeColors.grid;
    sctx.beginPath();
    sctx.moveTo(pad.l, y);
    sctx.lineTo(w - pad.r, y);
    sctx.stroke();
  }
  if (!state.all.length) {
    analysisDirty = false;
    return;
  }
  if (state.mode === 'spectrum') {
    const data = state.spectrum;
    if (!data) {
      analysisDirty = false;
      return;
    }
    const { bars, max, first, last } = data,
      bins = bars.length;
    for (let b = 0; b < bins; b++) {
      const c = bars[b];
      sctx.fillStyle = c.retained ? state.settings.color : themeColors.line;
      sctx.fillRect(
        pad.l + (b * pw) / bins,
        pad.t + ph - (c.amp / max) * ph,
        Math.max(0.5, pw / bins - 1),
        (c.amp / max) * ph,
      );
    }
    sctx.fillStyle = themeColors.muted;
    sctx.fillText(max.toFixed(0), 0, pad.t + 4);
    sctx.fillText('0', 20, pad.t + ph + 3);
    for (const [pos, label] of [
      [0, first],
      [0.5, '0'],
      [1, last],
    ]) {
      sctx.textAlign = pos === 1 ? 'right' : pos === 0.5 ? 'center' : 'left';
      sctx.fillText(String(label), pad.l + pw * pos, h - 6);
    }
    sctx.textAlign = 'left';
  } else {
    const n = state.samples.length,
      max = state.signalMax || 1;
    for (const [key, color] of [
      ['x', state.settings.color],
      ['y', themeColors.purple],
    ]) {
      sctx.beginPath();
      (state.displayIndices || Array.from({ length: n }, (_, i) => i)).forEach((i) => {
        const p = state.samples[i],
          x = pad.l + (i / (n - 1)) * pw,
          y = pad.t + ph / 2 - ((p[key] / max) * ph) / 2;
        if (i === 0) sctx.moveTo(x, y);
        else sctx.lineTo(x, y);
      });
      sctx.strokeStyle = color;
      sctx.lineWidth = 1.5;
      sctx.stroke();
      sctx.fillStyle = color;
      sctx.fillText(key + '(t)', key === 'x' ? pad.l + 5 : pad.l + 65, 11);
    }
    sctx.fillStyle = themeColors.muted;
    for (const [pos, label] of [
      [0, '0'],
      [0.5, '0.5'],
      [1, '1.0'],
    ])
      sctx.fillText(label, pad.l + pw * pos - 5, h - 6);
    sctx.strokeStyle = themeColors.text;
    sctx.globalAlpha = 0.4;
    sctx.beginPath();
    sctx.moveTo(pad.l + state.t * pw, pad.t);
    sctx.lineTo(pad.l + state.t * pw, pad.t + ph);
    sctx.stroke();
    sctx.globalAlpha = 1;
  }
  analysisDirty = false;
}
document.querySelectorAll('[data-analysis]').forEach(
  (b) =>
    (b.onclick = () => {
      state.mode = b.dataset.analysis;
      document
        .querySelectorAll('[data-analysis]')
        .forEach((v) => v.classList.toggle('active', v === b));
      spectrum.hidden = state.mode === 'coefficients';
      $('coeffTable').hidden = state.mode !== 'coefficients';
      $('analysisCaption').textContent =
        state.mode === 'spectrum'
          ? '每柱取该频段最大振幅；亮色表示该峰值已保留。'
          : state.mode === 'signals'
            ? '绿色：x(t)；紫色：y(t)。竖线标记当前周期位置。'
            : 'k 为频率；负频率表示反向旋转，k = 0 表示平均位置。';
      resize();
    }),
);
let last = 0;
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000) || 0;
  last = now;
  if (state.playing && !state.drawing && !state.calculating && state.selected.length) {
    const duration = 10 / state.settings.speed;
    if (state.recording) {
      state.recordElapsed += dt;
      state.t = Math.min(1, state.recordElapsed / duration);
      if (state.t >= 1) {
        draw();
        stopRecording();
        state.playing = false;
        settingUI();
      }
    } else {
      state.t += (dt / duration) * state.direction;
      if (state.t > 1 || state.t < 0) {
        if (state.settings.loop) state.t = ((state.t % 1) + 1) % 1;
        else {
          state.t = Math.max(0, Math.min(1, state.t));
          state.playing = false;
          settingUI();
        }
      }
    }
    state.dirty = true;
    if (state.mode === 'signals') analysisDirty = true;
  }
  if (state.dirty) draw();
  if (analysisDirty) drawAnalysis();
  requestAnimationFrame(frame);
}
function download(data, name, type) {
  const blob = data instanceof Blob ? data : new Blob([data], { type }),
    url = URL.createObjectURL(blob),
    a = document.createElement('a');
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 30000);
}
function project() {
  return {
    format: 'fourier-studio',
    version: 1,
    name: state.name,
    strokes: state.strokes,
    settings: state.settings,
  };
}
function scheduleSave() {
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => {
    try {
      localStorage.setItem('fourier-studio-project', JSON.stringify(project()));
    } catch (e) {
      $('status').textContent = '自动保存不可用';
    }
  }, 500);
}
$('saveProject').onclick = () => {
  download(JSON.stringify(project(), null, 2), 'fourier-project.json', 'application/json');
  toast('项目已导出，可在导入栏重新打开');
};
$('exportPng').onclick = () => {
  draw();
  stage.toBlob((blob) => {
    if (blob) {
      download(blob, 'fourier-art.png');
      toast('PNG 图片已导出');
    } else toast('图片导出失败');
  }, 'image/png');
};
$('exportProject').onclick = () => $('saveProject').click();
$('exportPngPanel').onclick = () => $('exportPng').click();
$('exportSvgPanel').onclick = () => $('exportSvg').click();
$('exportPointsPanel').onclick = () => $('exportPoints').click();
$('exportCsvPanel').onclick = () => $('exportCsv').click();
$('recordPanel').onclick = () => $('record').click();
$('exportSourceSvg').onclick = () => {
  if (!state.strokes.length) {
    toast('请先添加曲线');
    return;
  }
  const points = state.strokes.flat();
  let minX = Infinity,
    minY = Infinity,
    maxX = -Infinity,
    maxY = -Infinity;
  for (const p of points) {
    minX = Math.min(minX, p.x);
    minY = Math.min(minY, p.y);
    maxX = Math.max(maxX, p.x);
    maxY = Math.max(maxY, p.y);
  }
  const d = state.strokes
    .map((stroke) =>
      stroke.map((p, i) => (i ? 'L' : 'M') + p.x.toFixed(3) + ' ' + p.y.toFixed(3)).join(' '),
    )
    .join(' ');
  download(
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="' +
      [minX - 15, minY - 15, maxX - minX + 30, maxY - minY + 30].join(' ') +
      '"><path d="' +
      d +
      '" fill="none" stroke="' +
      state.settings.color +
      '" stroke-width="' +
      state.settings.lineWidth +
      '" stroke-linecap="round" stroke-linejoin="round"/></svg>',
    'fourier-source.svg',
    'image/svg+xml',
  );
  toast('原始曲线已导出，可重新导入 SVG');
};
function exportComputed(kind) {
  if (state.calculating) {
    toast('请等待计算完成');
    return;
  }
  if (!state.all.length) {
    toast('请先完成曲线分解');
    return;
  }
  try {
    if (fallbackEngine) {
      const file = fallbackEngine.exportFile(kind, state.settings);
      download(file.text, file.name, file.mime);
      return;
    }
    exportJob = ++jobId;
    busy(true, '正在后台生成导出文件…');
    transformWorker.postMessage({
      id: exportJob,
      type: 'export',
      kind,
      style: { ...state.settings },
    });
  } catch (e) {
    busy(false, '导出失败');
    toast(e.message);
  }
}
$('exportSvg').onclick = () => exportComputed('svg');
$('exportCsv').onclick = () => exportComputed('csv');
$('exportPoints').onclick = () => {
  download(
    'x,y\n' + state.strokes.map((s) => s.map((p) => p.x + ',' + p.y).join('\n')).join('\n\n'),
    'fourier-points.csv',
    'text/csv',
  );
};
function lockRecording(value) {
  if (value) {
    state.lockedControls = [...document.querySelectorAll('button,input,select')]
      .filter((el) => !['record', 'recordPanel'].includes(el.id) && !el.closest('dialog'))
      .map((el) => ({ el, disabled: el.disabled }));
    for (const { el } of state.lockedControls) el.disabled = true;
  } else {
    for (const { el, disabled } of state.lockedControls || []) el.disabled = disabled;
    state.lockedControls = [];
  }
}
function stopRecording() {
  lockRecording(false);
  if (state.recorder && state.recorder.state !== 'inactive') state.recorder.stop();
  state.recording = false;
  $('record').textContent = '◉ 录制一周期 WebM';
  $('recordPanel').textContent = '◉ 导出动画（WebM）';
  $('recordHint').textContent = '录制旋转圆动画；需浏览器支持 MediaRecorder。';
}
$('record').onclick = () => {
  if (state.recording) {
    stopRecording();
    return;
  }
  if (!window.MediaRecorder || !stage.captureStream) {
    toast('此浏览器不支持动画录制，请使用新版 Chrome / Edge');
    return;
  }
  if (!state.selected.length || state.drawing) {
    toast('请先完成曲线分解');
    return;
  }
  const mime = ['video/webm;codecs=vp9', 'video/webm;codecs=vp8', 'video/webm'].find((t) =>
    MediaRecorder.isTypeSupported(t),
  );
  if (!mime) {
    toast('当前浏览器不支持 WebM 编码');
    return;
  }
  try {
    const stream = stage.captureStream(30),
      rec = new MediaRecorder(stream, { mimeType: mime, videoBitsPerSecond: 5000000 });
    state.recordChunks = [];
    rec.ondataavailable = (e) => {
      if (e.data.size) state.recordChunks.push(e.data);
    };
    rec.onstop = () => {
      download(new Blob(state.recordChunks, { type: mime }), 'fourier-animation.webm');
      stream.getTracks().forEach((t) => t.stop());
      toast('动画已导出');
      state.recorder = null;
    };
    rec.onerror = () => {
      toast('动画录制失败');
      stopRecording();
    };
    state.recorder = rec;
    state.recording = true;
    lockRecording(true);
    state.recordElapsed = 0;
    state.t = 0;
    state.direction = 1;
    $('direction').textContent = '正向 →';
    state.playing = true;
    setDrawing(false);
    rec.start();
    $('record').textContent = '■ 停止并保存';
    $('recordPanel').textContent = '■ 停止并导出动画';
    $('recordHint').textContent =
      '正在录制，保持此页面在前台。约 ' + (10 / state.settings.speed).toFixed(1) + ' 秒完成。';
    settingUI();
  } catch (e) {
    state.recording = false;
    lockRecording(false);
    toast('录制失败：' + e.message);
  }
};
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
function validateProject(data) {
  if (
    data.format !== 'fourier-studio' ||
    data.version !== 1 ||
    !Array.isArray(data.strokes) ||
    data.strokes.length > 2000
  )
    throw Error('不支持的项目格式');
  let count = 0;
  const strokes = data.strokes.map((s) => {
    if (!Array.isArray(s)) throw Error('笔画格式错误');
    count += s.length;
    if (count > 150000) throw Error('项目点数过多');
    return s.map((p) => {
      if (
        !p ||
        !Number.isFinite(p.x) ||
        !Number.isFinite(p.y) ||
        Math.abs(p.x) > 1e7 ||
        Math.abs(p.y) > 1e7
      )
        throw Error('项目包含无效坐标');
      return { x: p.x, y: p.y };
    });
  });
  const settings = { ...defaults };
  for (const [k, value] of Object.entries(data.settings || {})) {
    if (!(k in defaults)) continue;
    const type = typeof defaults[k];
    if (typeof value !== type) continue;
    if (type === 'number' && !Number.isFinite(value)) continue;
    settings[k] = value;
  }
  let bounds;
  try {
    bounds = sampleBounds(settings.sampleMin, settings.sampleMax);
    settings.sampleMin = bounds.min;
    settings.sampleMax = bounds.max;
  } catch (e) {
    settings.sampleMin = SAMPLE_MIN;
    settings.sampleMax = SAMPLE_MAX;
    bounds = sampleBounds(SAMPLE_MIN, SAMPLE_MAX);
  }
  if (settings.samples < SAMPLE_MIN || settings.samples > SAMPLE_MAX) settings.samples = 512;
  settings.samples = sampleCount(settings.samples, bounds);
  settings.harmonics = Math.max(1, Math.min(settings.samples, Math.round(settings.harmonics)));
  settings.speed = Math.max(0.1, Math.min(4, settings.speed));
  settings.lineWidth = Math.max(0.5, Math.min(6, settings.lineWidth));
  settings.circleOpacity = Math.max(0, Math.min(80, settings.circleOpacity));
  if (!['amplitude', 'frequency'].includes(settings.sort)) settings.sort = 'amplitude';
  if (!['solid', 'trail', 'rainbow'].includes(settings.traceMode)) settings.traceMode = 'solid';
  if (!/^#[0-9a-f]{6}$/i.test(settings.color)) settings.color = defaults.color;
  return {
    strokes,
    settings,
    name: typeof data.name === 'string' ? data.name.slice(0, 80) : '导入项目',
  };
}
function readCsv(text) {
  const strokes = [];
  let current = [];
  let row = 0;
  for (const line of text.split(/\r?\n/)) {
    row++;
    if (!line.trim()) {
      if (current.length > 1) strokes.push(current);
      current = [];
      continue;
    }
    const values = line.trim().split(/[,;\t]+/);
    if (row === 1 && /^x\s*$/i.test(values[0])) continue;
    const x = Number(values[0]),
      y = Number(values[1]);
    if (
      values.length !== 2 ||
      !values.every((v) => v.trim()) ||
      !Number.isFinite(x) ||
      !Number.isFinite(y) ||
      Math.abs(x) > 1e7 ||
      Math.abs(y) > 1e7
    )
      throw Error('CSV 第 ' + row + ' 行需要两个有效坐标 x,y');
    current.push({ x, y });
    if (row > 150000) throw Error('CSV 点数过多');
  }
  if (current.length > 1) strokes.push(current);
  if (!strokes.length) throw Error('CSV 中没有有效曲线');
  return strokes;
}
function splitPath(d) {
  // Each M/m begins an independent pen stroke. Resolve relative move origins
  // against the preceding subpath endpoint before copying it into a new path.
  const chunks = d.match(/[Mm][^Mm]*/g) || [];
  let x = 0,
    y = 0;
  const paths = [];
  for (const chunk of chunks) {
    const cmd = chunk[0],
      rest = chunk.slice(1),
      match = rest.match(
        /^\s*([+-]?(?:\d*\.\d+|\d+\.?\d*)(?:[eE][+-]?\d+)?)\s*[,\s]*([+-]?(?:\d*\.\d+|\d+\.?\d*)(?:[eE][+-]?\d+)?)/,
      );
    if (!match) throw Error('SVG 路径的起点格式无效');
    const sx = Number(match[1]) + (cmd === 'm' ? x : 0),
      sy = Number(match[2]) + (cmd === 'm' ? y : 0);
    let tail = rest.slice(match[0].length);
    if (/^\s*[,\s]*[+\-.\d]/.test(tail)) tail = (cmd === 'm' ? ' l ' : ' L ') + tail;
    const p = document.createElementNS('http://www.w3.org/2000/svg', 'path');
    p.setAttribute('d', 'M' + sx + ',' + sy + ' ' + tail);
    const len = p.getTotalLength(),
      end = p.getPointAtLength(len);
    x = end.x;
    y = end.y;
    paths.push(p);
  }
  return paths;
}
function readSvg(text) {
  const doc = new DOMParser().parseFromString(text, 'image/svg+xml');
  if (doc.querySelector('parsererror') || doc.documentElement.localName !== 'svg')
    throw Error('不是有效的 SVG 文件');
  // Only whitelisted geometry and transforms enter the live DOM. Imported
  // scripts, links, CSS, foreignObject, images and event handlers never execute.
  const NS = 'http://www.w3.org/2000/svg',
    host = document.createElementNS(NS, 'svg');
  host.setAttribute('width', '1000');
  host.setAttribute('height', '1000');
  host.style.cssText = 'position:fixed;left:-2000px;top:0;visibility:hidden;pointer-events:none';
  const viewBox = doc.documentElement.getAttribute('viewBox');
  if (viewBox && /^[-+\d.eE,\s]+$/.test(viewBox)) host.setAttribute('viewBox', viewBox);
  const attrs = {
    path: ['d'],
    circle: ['cx', 'cy', 'r'],
    ellipse: ['cx', 'cy', 'rx', 'ry'],
    line: ['x1', 'x2', 'y1', 'y2'],
    polyline: ['points'],
    polygon: ['points'],
    rect: ['x', 'y', 'width', 'height', 'rx', 'ry'],
  };
  let shapes = 0;
  const elements = [];
  function walk(source, parent, skip = false) {
    for (const el of source.children) {
      const name = el.localName;
      if (['defs', 'clipPath', 'mask', 'symbol', 'pattern'].includes(name)) continue;
      if (name === 'g' || name === 'svg') {
        const g = document.createElementNS(NS, 'g');
        const t = el.getAttribute('transform');
        if (t && /^[a-zA-Z0-9()\s,+.eE-]+$/.test(t)) g.setAttribute('transform', t);
        parent.append(g);
        walk(el, g);
      } else if (attrs[name]) {
        if (++shapes > 1000) throw Error('SVG 图形过多（上限 1000）');
        let list;
        if (name === 'path') {
          const d = el.getAttribute('d') || '';
          if (!/^[a-zA-Z0-9\s,+.eE-]*$/.test(d)) throw Error('SVG 路径格式无效');
          list = splitPath(d);
        } else {
          const node = document.createElementNS(NS, name);
          for (const a of attrs[name]) {
            const v = el.getAttribute(a);
            if (v && /^[-+\d.eE,\s]+$/.test(v)) node.setAttribute(a, v);
          }
          list = [node];
        }
        for (const node of list) {
          const t = el.getAttribute('transform');
          if (t && /^[a-zA-Z0-9()\s,+.eE-]+$/.test(t)) node.setAttribute('transform', t);
          parent.append(node);
          elements.push(node);
        }
      }
    }
  }
  try {
    const root = document.createElementNS(NS, 'g');
    const transform = doc.documentElement.getAttribute('transform');
    if (transform && /^[a-zA-Z0-9()\s,+.eE-]+$/.test(transform))
      root.setAttribute('transform', transform);
    host.append(root);
    walk(doc.documentElement, root);
    document.body.append(host);
    const strokes = [];
    let totalPoints = 0;
    for (const node of elements) {
      const len = node.getTotalLength();
      if (!Number.isFinite(len) || len < 1e-6) continue;
      const ct = node.getCTM();
      if (!ct) continue;
      const count = Math.min(4000, Math.max(32, Math.ceil(len / 2)));
      totalPoints += count;
      if (totalPoints > 150000) throw Error('SVG 采样点过多，请简化后导入');
      const stroke = [];
      for (let i = 0; i <= count; i++) {
        const p = node.getPointAtLength((len * i) / count),
          x = ct.a * p.x + ct.c * p.y + ct.e,
          y = ct.b * p.x + ct.d * p.y + ct.f;
        if (!Number.isFinite(x) || !Number.isFinite(y)) throw Error('SVG 坐标无效');
        stroke.push({ x, y });
      }
      strokes.push(stroke);
    }
    if (!strokes.length) throw Error('SVG 中没有可读取的几何路径；文字请先转为轮廓');
    return strokes;
  } finally {
    host.remove();
  }
}
async function importFile(file) {
  if (!file) return;
  if (file.size > 5 * 1024 * 1024) {
    toast('文件过大，请使用 5 MB 以内文件');
    return;
  }
  if (state.recording) {
    toast('请先结束录制再导入');
    return;
  }
  try {
    const text = await file.text(),
      ext = file.name.split('.').at(-1).toLowerCase();
    if (ext === 'json') {
      const p = validateProject(JSON.parse(text));
      remember();
      state.strokes = p.strokes;
      state.settings = p.settings;
      state.name = p.name;
      state.zoom = 1;
      state.pan = { x: 0, y: 0 };
      setDrawing(false);
      settingUI();
      compute();
    } else if (ext === 'svg') changeSource(readSvg(text), file.name);
    else if (ext === 'csv') changeSource(readCsv(text), file.name);
    else throw Error('请选择 SVG、JSON 或 CSV 文件');
    document.querySelectorAll('.preset').forEach((b) => b.classList.remove('active'));
    toast('已导入 ' + file.name);
  } catch (e) {
    toast('导入失败：' + e.message);
  } finally {
    $('fileInput').value = '';
  }
}
$('fileInput').onchange = (e) => importFile(e.target.files[0]);
const drop = $('drop');
drop.ondragover = (e) => {
  e.preventDefault();
  drop.classList.add('over');
};
drop.ondragleave = () => drop.classList.remove('over');
drop.ondrop = (e) => {
  e.preventDefault();
  drop.classList.remove('over');
  importFile(e.dataTransfer.files[0]);
};
$('textGenerate').onclick = () => {
  const text = $('textInput').value.trim();
  if (!text) {
    toast('请输入文字');
    return;
  }
  try {
    const c = document.createElement('canvas');
    c.width = 900;
    c.height = 210;
    const g = c.getContext('2d', { willReadFrequently: true });
    g.font = 'bold 150px ' + $('textFont').value;
    const measured = g.measureText(text).width;
    if (measured > 860)
      g.font = 'bold ' + Math.floor((150 * 860) / measured) + 'px ' + $('textFont').value;
    g.fillStyle = '#fff';
    g.textBaseline = 'middle';
    g.fillText(text, 20, 105);
    const image = g.getImageData(0, 0, c.width, c.height),
      w = c.width,
      h = c.height,
      solid = (x, y) => x >= 0 && x < w && y >= 0 && y < h && image.data[(y * w + x) * 4 + 3] > 120;
    // Trace directed pixel boundary edges, including holes and disconnected glyphs.
    const edges = new Map(),
      key = (x, y) => y * (w + 1) + x;
    function edge(x, y, a, b) {
      const k = key(x, y);
      if (!edges.has(k)) edges.set(k, []);
      edges.get(k).push({ x: a, y: b });
    }
    for (let y = 0; y < h; y++)
      for (let x = 0; x < w; x++)
        if (solid(x, y)) {
          if (!solid(x, y - 1)) edge(x, y, x + 1, y);
          if (!solid(x + 1, y)) edge(x + 1, y, x + 1, y + 1);
          if (!solid(x, y + 1)) edge(x + 1, y + 1, x, y + 1);
          if (!solid(x - 1, y)) edge(x, y + 1, x, y);
        }
    const strokes = [];
    let steps = 0;
    while (edges.size) {
      const start = edges.keys().next().value,
        p = { x: start % (w + 1), y: Math.floor(start / (w + 1)) },
        stroke = [p];
      let cur = p;
      do {
        const k = key(cur.x, cur.y),
          choices = edges.get(k);
        if (!choices?.length) break;
        const next = choices.pop();
        if (!choices.length) edges.delete(k);
        stroke.push(next);
        cur = next;
        if (++steps > 400000) throw Error('文字轮廓过于复杂');
      } while (key(cur.x, cur.y) !== start);
      if (stroke.length > 16)
        strokes.push(stroke.filter((_, i) => i % 2 === 0 || i === stroke.length - 1));
    }
    if (!strokes.length) throw Error('没有提取到文字轮廓');
    strokes.sort((a, b) => Math.min(...a.map((p) => p.x)) - Math.min(...b.map((p) => p.x)));
    changeSource(strokes, '文字 · ' + text);
    toast('已提取 ' + strokes.length + ' 条轮廓');
  } catch (e) {
    toast('提取失败：' + e.message);
  }
};
function boot() {
  let restored = false;
  try {
    if (localStorage.getItem('fourier-studio-theme') === 'light')
      document.body.classList.add('light');
    const saved = localStorage.getItem('fourier-studio-project');
    if (saved) {
      const p = validateProject(JSON.parse(saved));
      if (p.strokes.length) {
        state.strokes = p.strokes;
        state.settings = p.settings;
        state.name = p.name;
        restored = true;
      }
    }
  } catch (e) {}
  settingUI();
  if (restored) {
    compute();
    $('status').textContent = '已恢复上次项目';
  } else activatePreset(presetDefs.find((p) => p.id === 'heart'));
  state.history = [];
  colors();
  resize();
  requestAnimationFrame(frame);
  if (!window.MediaRecorder) {
    $('record').disabled = true;
    $('recordPanel').disabled = true;
    $('recordHint').textContent = '此浏览器不支持录制，建议使用新版 Chrome / Edge。';
  }
}
boot();
