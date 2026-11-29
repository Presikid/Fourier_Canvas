/* 预设：示例定义、缩略图、预设激活与参数曲线生成
 * Fourier Canvas · 由 app.js 拆分；加载顺序见 index.html，勿单独调换。
 */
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
