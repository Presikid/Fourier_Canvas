/* 图片导入：把位图自动识别成可分解的线条
 * Fourier Canvas · 经典脚本模块，加载顺序见 index.html，勿单独调换。
 *
 * 线稿模式：灰度 → 模糊 → Sobel 边缘 → 按灵敏度取最强的一批边缘 →
 * Zhang-Suen 细化成 1px 骨架 → 8 邻域走线成笔画。
 * 剪影模式：Otsu 阈值二值化 → 沿像素边界走轮廓。
 * 全部在浏览器本机完成，不依赖 Canvas 之外的库。
 */
const IMAGE_MAX_SIDE = 760;
const IMAGE_MAX_POINTS = 120000;
const IMAGE_MAX_STROKES = 2200;
const IMAGE_MAX_BYTES = 12 * 1024 * 1024;

let imageSource = null;
let imageBusy = false;
let imagePreviewUrl = '';

function imageLuma(data, w, h) {
  const gray = new Float32Array(w * h);
  for (let i = 0, p = 0; i < w * h; i++, p += 4) {
    const a = data[p + 3] / 255;
    const r = data[p] * a + 255 * (1 - a);
    const g = data[p + 1] * a + 255 * (1 - a);
    const b = data[p + 2] * a + 255 * (1 - a);
    gray[i] = 0.299 * r + 0.587 * g + 0.114 * b;
  }
  return gray;
}

function imageBlur(gray, w, h) {
  const tmp = new Float32Array(w * h);
  const out = new Float32Array(w * h);
  for (let y = 0; y < h; y++) {
    const row = y * w;
    for (let x = 0; x < w; x++) {
      const left = gray[row + Math.max(0, x - 1)];
      const right = gray[row + Math.min(w - 1, x + 1)];
      tmp[row + x] = (left + 2 * gray[row + x] + right) / 4;
    }
  }
  for (let y = 0; y < h; y++) {
    const up = Math.max(0, y - 1) * w;
    const down = Math.min(h - 1, y + 1) * w;
    const row = y * w;
    for (let x = 0; x < w; x++) out[row + x] = (tmp[up + x] + 2 * tmp[row + x] + tmp[down + x]) / 4;
  }
  return out;
}

function imageSobel(gray, w, h) {
  const out = new Float32Array(w * h);
  const at = (x, y) => gray[Math.max(0, Math.min(h - 1, y)) * w + Math.max(0, Math.min(w - 1, x))];
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const gx =
        -at(x - 1, y - 1) +
        at(x + 1, y - 1) -
        2 * at(x - 1, y) +
        2 * at(x + 1, y) -
        at(x - 1, y + 1) +
        at(x + 1, y + 1);
      const gy =
        -at(x - 1, y - 1) -
        2 * at(x, y - 1) -
        at(x + 1, y - 1) +
        at(x - 1, y + 1) +
        2 * at(x, y + 1) +
        at(x + 1, y + 1);
      out[y * w + x] = Math.sqrt(gx * gx + gy * gy);
    }
  }
  return out;
}

function topFractionThreshold(values, w, h, fraction) {
  let max = 0;
  for (const value of values) if (value > max) max = value;
  if (max < 1e-6) return Infinity;
  const bins = 1024;
  const histogram = new Uint32Array(bins);
  for (const value of values)
    histogram[Math.min(bins - 1, Math.floor((value / max) * (bins - 1)))]++;
  const target = Math.max(1, Math.floor(w * h * fraction));
  let count = 0;
  for (let bin = bins - 1; bin >= 0; bin--) {
    count += histogram[bin];
    if (count >= target) return ((bin + 0.5) / bins) * max;
  }
  return 0;
}

// Zhang-Suen 细化，把边缘带压成 1px 骨架。
function thinMask(mask, w, h, maxIterations = 26) {
  const at = (x, y) => (x >= 0 && x < w && y >= 0 && y < h ? mask[y * w + x] : 0);
  for (let iteration = 0; iteration < maxIterations; iteration++) {
    let changed = false;
    for (let step = 0; step < 2; step++) {
      const remove = [];
      for (let y = 1; y < h - 1; y++) {
        for (let x = 1; x < w - 1; x++) {
          const i = y * w + x;
          if (!mask[i]) continue;
          const p2 = at(x, y - 1),
            p3 = at(x + 1, y - 1),
            p4 = at(x + 1, y),
            p5 = at(x + 1, y + 1),
            p6 = at(x, y + 1),
            p7 = at(x - 1, y + 1),
            p8 = at(x - 1, y),
            p9 = at(x - 1, y - 1);
          const neighbours = p2 + p3 + p4 + p5 + p6 + p7 + p8 + p9;
          const transitions =
            (!p2 && p3 ? 1 : 0) +
            (!p3 && p4 ? 1 : 0) +
            (!p4 && p5 ? 1 : 0) +
            (!p5 && p6 ? 1 : 0) +
            (!p6 && p7 ? 1 : 0) +
            (!p7 && p8 ? 1 : 0) +
            (!p8 && p9 ? 1 : 0) +
            (!p9 && p2 ? 1 : 0);
          if (neighbours < 2 || neighbours > 6 || transitions !== 1) continue;
          if (step === 0) {
            if (p2 * p4 * p6 === 0 && p4 * p6 * p8 === 0) remove.push(i);
          } else if (p2 * p4 * p8 === 0 && p2 * p6 * p8 === 0) remove.push(i);
        }
      }
      if (remove.length) {
        for (const i of remove) mask[i] = 0;
        changed = true;
      }
    }
    if (!changed) break;
  }
  return mask;
}

function maskToPaths(mask, w, h) {
  const at = (x, y) => x >= 0 && x < w && y >= 0 && y < h && mask[y * w + x];
  const adjacency = new Map();
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      if (!mask[y * w + x]) continue;
      const list = [];
      for (let dy = -1; dy <= 1; dy++) {
        for (let dx = -1; dx <= 1; dx++) {
          if (!dx && !dy) continue;
          const nx = x + dx,
            ny = y + dy;
          if (!at(nx, ny)) continue;
          // 已有正交邻接时，不再连对角线，避免双重连接。
          if (dx && dy && (at(x + dx, y) || at(x, y + dy))) continue;
          list.push(ny * w + nx);
        }
      }
      if (list.length) adjacency.set(y * w + x, list);
    }
  }
  const edgeKey = (a, b) => (a < b ? a + ',' + b : b + ',' + a);
  const used = new Set();
  const walk = (a, b) => {
    const path = [a, b];
    used.add(edgeKey(a, b));
    let previous = a,
      current = b;
    for (let guard = 0; guard < w * h; guard++) {
      const list = adjacency.get(current);
      if (!list || list.length !== 2) break;
      let next = -1;
      for (const candidate of list)
        if (candidate !== previous && !used.has(edgeKey(current, candidate))) {
          next = candidate;
          break;
        }
      if (next < 0) break;
      used.add(edgeKey(current, next));
      path.push(next);
      previous = current;
      current = next;
      if (current === a) break;
    }
    return path;
  };
  const nodes = [...adjacency.keys()];
  nodes.sort(
    (a, b) =>
      (adjacency.get(a).length === 2 ? 1 : 0) - (adjacency.get(b).length === 2 ? 1 : 0) || a - b,
  );
  const raw = [];
  for (const a of nodes) {
    for (const b of adjacency.get(a)) if (!used.has(edgeKey(a, b))) raw.push(walk(a, b));
  }
  return raw.map((path) => path.map((i) => ({ x: i % w, y: Math.floor(i / w) })));
}

function traceMaskBoundaries(mask, w, h) {
  const edges = new Map();
  const key = (x, y) => y * (w + 1) + x;
  const add = (k, x, y) => {
    if (!edges.has(k)) edges.set(k, []);
    edges.get(k).push({ x, y });
  };
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = y * w + x;
      if (!mask[i]) continue;
      if (y === 0 || !mask[i - w]) add(key(x, y), x + 1, y);
      if (x === w - 1 || !mask[i + 1]) add(key(x + 1, y), x + 1, y + 1);
      if (y === h - 1 || !mask[i + w]) add(key(x + 1, y + 1), x, y + 1);
      if (x === 0 || !mask[i - 1]) add(key(x, y + 1), x, y);
    }
  }
  const raw = [];
  const starts = [...edges.keys()].sort((a, b) => a - b);
  for (const start of starts) {
    while (edges.get(start)?.length) {
      const first = { x: start % (w + 1), y: Math.floor(start / (w + 1)) };
      const path = [first];
      let current = first;
      for (let guard = 0; guard < w * h * 4; guard++) {
        const k = key(current.x, current.y),
          list = edges.get(k);
        if (!list || !list.length) break;
        const next = list.pop();
        if (!list.length) edges.delete(k);
        path.push(next);
        current = next;
        if (current.x === first.x && current.y === first.y) break;
      }
      if (path.length >= 4) raw.push(path);
    }
  }
  return raw;
}

function cleanupImageStrokes(paths) {
  const prepared = [];
  for (const raw of paths) {
    if (!raw || raw.length < 4) continue;
    let points = raw;
    const first = points[0],
      last = points[points.length - 1];
    if (points.length > 2 && first.x === last.x && first.y === last.y) points = points.slice(0, -1);
    const deduped = [];
    for (const point of points) {
      const previous = deduped[deduped.length - 1];
      if (!previous || previous.x !== point.x || previous.y !== point.y) deduped.push(point);
    }
    const sampled = deduped.filter((_, i) => i % 2 === 0 || i === deduped.length - 1);
    if (sampled.length >= 2) prepared.push(sampled);
  }
  prepared.sort((a, b) => b.length - a.length);
  const limited = prepared.slice(0, IMAGE_MAX_STROKES);
  const ordered = [];
  let total = 0,
    cursor = { x: 0, y: 0 };
  while (limited.length && total < IMAGE_MAX_POINTS) {
    let best = -1,
      bestDistance = Infinity,
      reverse = false;
    for (let i = 0; i < limited.length; i++) {
      const stroke = limited[i],
        a = stroke[0],
        b = stroke[stroke.length - 1];
      const da = (a.x - cursor.x) ** 2 + (a.y - cursor.y) ** 2;
      const db = (b.x - cursor.x) ** 2 + (b.y - cursor.y) ** 2;
      if (da < bestDistance) {
        bestDistance = da;
        best = i;
        reverse = false;
      }
      if (db < bestDistance) {
        bestDistance = db;
        best = i;
        reverse = true;
      }
    }
    const stroke = limited.splice(best, 1)[0];
    if (reverse) stroke.reverse();
    ordered.push(stroke);
    total += stroke.length;
    cursor = stroke[stroke.length - 1];
  }
  return ordered;
}

function otsuThreshold(gray) {
  const histogram = new Uint32Array(256);
  for (const value of gray) histogram[Math.max(0, Math.min(255, Math.round(value)))]++;
  const total = gray.length;
  let sum = 0;
  for (let i = 0; i < 256; i++) sum += i * histogram[i];
  let sumBackground = 0,
    weightBackground = 0,
    maxVariance = -1,
    threshold = 128;
  for (let i = 0; i < 256; i++) {
    weightBackground += histogram[i];
    if (!weightBackground) continue;
    const weightForeground = total - weightBackground;
    if (!weightForeground) break;
    sumBackground += i * histogram[i];
    const meanBackground = sumBackground / weightBackground;
    const meanForeground = (sum - sumBackground) / weightForeground;
    const variance = weightBackground * weightForeground * (meanBackground - meanForeground) ** 2;
    if (variance > maxVariance) {
      maxVariance = variance;
      threshold = i;
    }
  }
  return threshold;
}

function imageStats(gray) {
  let sum = 0,
    dark = 0,
    bright = 0,
    total = 0;
  for (let i = 0; i < gray.length; i += 4) {
    const value = gray[i];
    sum += value;
    total++;
    if (value < 90) dark++;
    if (value > 225) bright++;
  }
  return {
    mean: sum / total,
    darkRatio: dark / total,
    brightRatio: bright / total,
  };
}

function traceLineartStrokes(gray, w, h, sensitivity, invert) {
  const base = otsuThreshold(gray);
  const threshold = Math.max(8, Math.min(247, base + (sensitivity - 50) * (invert ? -0.6 : 0.6)));
  const mask = new Uint8Array(w * h);
  let count = 0;
  for (let i = 0; i < mask.length; i++) {
    mask[i] = (invert ? gray[i] >= threshold : gray[i] <= threshold) ? 1 : 0;
    if (mask[i]) count++;
  }
  if (count < 10 || count > w * h * 0.8) return [];
  thinMask(mask, w, h);
  return cleanupImageStrokes(maskToPaths(mask, w, h));
}

function traceImageStrokes(gray, w, h, options = {}) {
  let mode = options.mode || 'auto';
  const sensitivity = Math.max(0, Math.min(100, Number(options.sensitivity ?? 50)));
  const invert = !!options.invert;
  if (mode === 'auto') {
    const stats = imageStats(gray);
    // 大量浅色背景 + 少量深色笔画 → 线稿；否则按照片边缘处理。
    mode = stats.brightRatio > 0.55 && stats.darkRatio < 0.15 ? 'lineart' : 'edge';
  }
  if (mode === 'lineart') {
    return traceLineartStrokes(gray, w, h, sensitivity, invert);
  }
  if (mode === 'silhouette') {
    const base = otsuThreshold(gray);
    const threshold = Math.max(8, Math.min(247, base + (sensitivity - 50) * (invert ? -1.2 : 1.2)));
    const mask = new Uint8Array(w * h);
    let count = 0;
    for (let i = 0; i < mask.length; i++) {
      mask[i] = (invert ? gray[i] > threshold : gray[i] <= threshold) ? 1 : 0;
      if (mask[i]) count++;
    }
    if (!count || count === w * h) return [];
    return cleanupImageStrokes(traceMaskBoundaries(mask, w, h));
  }
  const blurred = imageBlur(gray, w, h);
  const magnitude = imageSobel(blurred, w, h);
  const threshold = topFractionThreshold(magnitude, w, h, 0.035 + (sensitivity / 100) * 0.13);
  if (!Number.isFinite(threshold)) return [];
  const mask = new Uint8Array(w * h);
  for (let i = 0; i < mask.length; i++) mask[i] = magnitude[i] > threshold ? 1 : 0;
  thinMask(mask, w, h);
  return cleanupImageStrokes(maskToPaths(mask, w, h));
}

function loadImageElement(url) {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => reject(Error('无法解码这张图片'));
    image.src = url;
  });
}

function syncImageSensitivity() {
  $('imageSensitivityLabel').textContent = $('imageSensitivity').value;
}

function updateImageMeta() {
  if (!imageSource) return;
  $('imageMeta').textContent = imageSource.w + ' × ' + imageSource.h;
}

async function runImageTrace() {
  if (!imageSource || imageBusy) return;
  imageBusy = true;
  $('imageRetrace').disabled = true;
  $('status').textContent = '正在识别图片…';
  await new Promise((resolve) => setTimeout(resolve, 24));
  try {
    const started = performance.now();
    const mode = $('imageMode').value;
    const strokes = traceImageStrokes(imageSource.gray, imageSource.w, imageSource.h, {
      mode,
      sensitivity: Number($('imageSensitivity').value),
      invert: $('imageInvert').checked,
    });
    if (!strokes.length) {
      toast('没有识别到线条：试试提高灵敏度，或换一张对比更清晰的图');
      $('status').textContent = '未识别到线条';
      return;
    }
    state.settings.samples = 8192;
    state.settings.harmonics = 1200;
    state.settings.closed = mode === 'silhouette';
    state.settings.penLift = true;
    state.settings.showCircles = false;
    state.settings.showVectors = false;
    state.settings.showGrid = false;
    state.settings.glow = false;
    state.settings.lineWidth = 1.5;
    settingUI();
    changeSource(strokes, '图片 · ' + imageSource.name);
    state.playing = true;
    settingUI();
    toast(
      '已识别 ' + strokes.length + ' 条线（' + Math.round(performance.now() - started) + ' ms）',
    );
  } catch (e) {
    toast('图片识别失败：' + e.message);
    $('status').textContent = '识别失败';
  } finally {
    imageBusy = false;
    $('imageRetrace').disabled = false;
  }
}

async function importImage(file) {
  if (!file || imageBusy) return;
  if (state.recording) {
    toast('请先结束录制再导入');
    return;
  }
  if (file.size > IMAGE_MAX_BYTES) {
    toast('图片请控制在 12 MB 以内');
    return;
  }
  const url = URL.createObjectURL(file);
  try {
    $('status').textContent = '正在读取图片…';
    const image = await loadImageElement(url);
    const naturalWidth = image.naturalWidth || image.width;
    const naturalHeight = image.naturalHeight || image.height;
    const scale = Math.min(1, IMAGE_MAX_SIDE / Math.max(naturalWidth, naturalHeight));
    const w = Math.max(1, Math.round(naturalWidth * scale));
    const h = Math.max(1, Math.round(naturalHeight * scale));
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const context = canvas.getContext('2d', { willReadFrequently: true });
    if (!context) throw Error('无法读取图片像素');
    // 透明背景铺白，避免透明 PNG 变成整张黑图。
    context.fillStyle = '#fff';
    context.fillRect(0, 0, w, h);
    context.drawImage(image, 0, 0, w, h);
    const data = context.getImageData(0, 0, w, h).data;
    if (imagePreviewUrl) URL.revokeObjectURL(imagePreviewUrl);
    imagePreviewUrl = url;
    imageSource = {
      name: file.name.replace(/\.[^.]+$/, '').slice(0, 40) || '图片',
      w,
      h,
      gray: imageLuma(data, w, h),
    };
    $('imagePreview').src = url;
    $('imagePanel').hidden = false;
    $('imageMode').value = 'auto';
    $('imageSensitivity').value = '50';
    $('imageInvert').checked = false;
    syncImageSensitivity();
    updateImageMeta();
    await runImageTrace();
  } catch (e) {
    URL.revokeObjectURL(url);
    toast('读取图片失败：' + e.message);
    $('status').textContent = '准备就绪';
  }
}

$('imageSensitivity').oninput = syncImageSensitivity;
$('imageSensitivity').onchange = () => runImageTrace();
$('imageMode').onchange = () => runImageTrace();
$('imageInvert').onchange = () => runImageTrace();
$('imageRetrace').onclick = () => runImageTrace();
syncImageSensitivity();
