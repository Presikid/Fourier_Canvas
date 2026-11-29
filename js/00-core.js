/* 核心：全局状态、画布句柄、常量、通用工具（DOM/提示/主题/尺寸）
 * Fourier Canvas · 由 app.js 拆分；加载顺序见 index.html，勿单独调换。
 */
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
  exporting: false,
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
function clone(v) {
  return JSON.parse(JSON.stringify(v));
}
function toast(msg) {
  $('toast').textContent = msg;
  $('toast').classList.add('visible');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => $('toast').classList.remove('visible'), 3500);
}
// 浅色主题下，用户可能选到近白/浅色轨迹；这里只在“显示”时压暗，
// 不改写设置值，也不影响导出的 SVG/CSV。
function readableColor(hex) {
  if (!document.body.classList.contains('light')) return hex;
  const match = /^#([0-9a-f]{6})$/i.exec(hex || '');
  if (!match) return hex;
  const value = parseInt(match[1], 16);
  let r = (value >> 16) & 255;
  let g = (value >> 8) & 255;
  let b = value & 255;
  const luminance = (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255;
  if (luminance < 0.62) return hex;
  const k = 0.44;
  r = Math.round(r * k);
  g = Math.round(g * k);
  b = Math.round(b * k);
  return '#' + [r, g, b].map((v) => v.toString(16).padStart(2, '0')).join('');
}
function colors() {
  const css = getComputedStyle(document.body);
  for (const k of ['bg', 'canvas', 'text', 'muted', 'accent', 'grid', 'line', 'purple'])
    themeColors[k] = css.getPropertyValue('--' + k).trim();
}
function resizeSpectrum() {
  const sr = spectrum.getBoundingClientRect();
  if (!sr.width || !sr.height) return;
  spectrum.width = Math.round(sr.width * dpr);
  spectrum.height = Math.round(sr.height * dpr);
}
function resize() {
  const r = stage.getBoundingClientRect();
  width = r.width;
  height = r.height;
  dpr = Math.min(devicePixelRatio || 1, 2);
  stage.width = Math.round(width * dpr);
  stage.height = Math.round(height * dpr);
  resizeSpectrum();
  colors();
  analysisDirty = true;
  state.dirty = true;
}
// 主画布尺寸变化做完整重建；频谱画布变化只重设它自己，避免重复重建主画布。
new ResizeObserver(resize).observe($('canvasWrap'));
new ResizeObserver(() => {
  analysisDirty = true;
  resizeSpectrum();
  state.dirty = true;
}).observe($('spectrum'));
