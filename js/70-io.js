/* 导入与存档：项目校验、CSV/SVG/文字轮廓、自动保存
 * Fourier Canvas · 经典脚本模块，加载顺序见 index.html，勿单独调换。
 */
function download(data, name, type) {
  const blob = data instanceof Blob ? data : new Blob([data], { type }),
    url = URL.createObjectURL(blob),
    a = document.createElement('a');
  a.href = url;
  a.download = name;
  // Safari 需要锚点在文档里才会触发下载。
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 30000);
}
function project() {
  return {
    format: 'fourier-studio',
    version: 1,
    name: state.name,
    strokes: state.strokes,
    settings: state.settings,
    // 视口/播放状态是附加信息；旧版本会忽略，不影响导入兼容性。
    view: {
      t: state.t,
      preview: !!state.preview,
      direction: state.direction,
      zoom: state.zoom,
      pan: state.pan,
    },
  };
}
// 自动保存用紧凑格式：坐标摊平成 [x,y,x,y…] 并保留 3 位小数，
// 图2 项目约 1.4MB → 约 0.4MB；用户导出的项目 JSON 仍是完整精度的原格式。
function roundCoord(value) {
  return Math.round(value * 1000) / 1000;
}
function compactProject(p) {
  return {
    format: p.format,
    version: p.version,
    compact: true,
    name: p.name,
    settings: p.settings,
    view: p.view,
    strokes: p.strokes.map((stroke) => {
      const flat = new Array(stroke.length * 2);
      for (let i = 0; i < stroke.length; i++) {
        flat[i * 2] = roundCoord(stroke[i].x);
        flat[i * 2 + 1] = roundCoord(stroke[i].y);
      }
      return flat;
    }),
  };
}
function expandStoredProject(data) {
  if (!data || data.compact !== true) return data;
  const strokes = (Array.isArray(data.strokes) ? data.strokes : []).map((flat) => {
    const points = [];
    for (let i = 0; i + 1 < flat.length; i += 2)
      points.push({ x: Number(flat[i]), y: Number(flat[i + 1]) });
    return points;
  });
  return { ...data, compact: false, strokes };
}
function setSaveState(text, isError = false) {
  const el = $('saveState');
  if (!el) return;
  el.textContent = text;
  el.classList.toggle('error', isError);
  el.classList.toggle('saved', !isError && text.startsWith('已保存'));
}
function scheduleSave() {
  clearTimeout(saveTimer);
  setSaveState('保存中…');
  saveTimer = setTimeout(() => {
    try {
      localStorage.setItem('fourier-studio-project', JSON.stringify(compactProject(project())));
      const time = new Date().toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit' });
      setSaveState('已保存 ' + time);
    } catch (e) {
      // 配额不足或隐私模式：保留旧存档，只提示一次。
      setSaveState('自动保存失败', true);
      if ($('status').textContent !== '自动保存不可用（浏览器存储不足）')
        $('status').textContent = '自动保存不可用（浏览器存储不足）';
    }
  }, 600);
}
// 多标签页：只提示，不自动覆盖别人的编辑。
window.addEventListener?.('storage', (e) => {
  if (e.key === 'fourier-studio-project' && e.newValue)
    $('status').textContent = '另一个标签页更新了项目；刷新页面可载入最新内容';
});
const SPEED_OPTIONS = [0.1, 0.25, 0.5, 1, 2, 4];
function nearest(value, options) {
  return options.reduce((best, v) => (Math.abs(v - value) < Math.abs(best - value) ? v : best));
}
function validateProject(data) {
  if (!data || typeof data !== 'object') throw Error('项目数据为空');
  if (
    data.format !== 'fourier-studio' ||
    data.version !== 1 ||
    !Array.isArray(data.strokes) ||
    data.strokes.length > 2000
  )
    throw Error('不支持的项目格式');
  let count = 0;
  const strokes = data.strokes
    .map((s) => {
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
    })
    .filter((s) => s.length > 1);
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
  settings.harmonics = Math.max(1, Math.min(settings.samples, Math.round(settings.harmonics) || 1));
  settings.speed = nearest(Math.max(0.1, Math.min(4, settings.speed)), SPEED_OPTIONS);
  settings.lineWidth = Math.round(Math.max(0.5, Math.min(6, settings.lineWidth)) * 2) / 2;
  settings.circleOpacity = Math.round(Math.max(0, Math.min(80, settings.circleOpacity)));
  if (!['amplitude', 'frequency'].includes(settings.sort)) settings.sort = 'amplitude';
  if (!['solid', 'trail', 'rainbow'].includes(settings.traceMode)) settings.traceMode = 'solid';
  if (!/^#[0-9a-f]{6}$/i.test(settings.color)) settings.color = defaults.color;
  // 视口附加信息做范围校验，避免导入文件把画面挪到看不见的地方。
  const view = data.view && typeof data.view === 'object' ? data.view : {};
  const viewT = Number(view.t);
  const viewZoom = Number(view.zoom);
  const panX = Number(view.pan?.x);
  const panY = Number(view.pan?.y);
  return {
    strokes,
    settings,
    name: typeof data.name === 'string' ? data.name.slice(0, 80) : '导入项目',
    view: {
      t: Number.isFinite(viewT) ? Math.max(0, Math.min(1, viewT)) : 0,
      preview: view.preview === true,
      direction: view.direction === -1 ? -1 : 1,
      zoom: Number.isFinite(viewZoom) ? Math.max(0.2, Math.min(8, viewZoom)) : 1,
      pan: {
        x: Number.isFinite(panX) ? Math.max(-1e6, Math.min(1e6, panX)) : 0,
        y: Number.isFinite(panY) ? Math.max(-1e6, Math.min(1e6, panY)) : 0,
      },
    },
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
const MAX_SVG_SUBPATHS = 2000;
function splitPath(d) {
  // Each M/m begins an independent pen stroke. Resolve relative move origins
  // against the preceding subpath endpoint before copying it into a new path.
  if (d.length > 200000) throw Error('SVG 单条路径过长，请简化后导入');
  const chunks = d.match(/[Mm][^Mm]*/g) || [];
  if (chunks.length > MAX_SVG_SUBPATHS) throw Error('SVG 子路径过多（上限 2000）');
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
  function walk(source, parent, depth = 0) {
    if (depth > 200) throw Error('SVG 分组嵌套过深');
    for (const el of source.children) {
      const name = el.localName;
      if (['defs', 'clipPath', 'mask', 'symbol', 'pattern'].includes(name)) continue;
      if (name === 'g' || name === 'svg') {
        const g = document.createElementNS(NS, 'g');
        const t = el.getAttribute('transform');
        if (t && /^[a-zA-Z0-9()\s,+.eE-]+$/.test(t)) g.setAttribute('transform', t);
        parent.append(g);
        walk(el, g, depth + 1);
      } else if (attrs[name]) {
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
        shapes += list.length;
        if (shapes > 2000) throw Error('SVG 图形过多（上限 2000）');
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
  const extension = file.name.split('.').at(-1).toLowerCase();
  const raster =
    /^image\/(png|jpe?g|webp|gif|bmp)$/i.test(file.type || '') ||
    ['png', 'jpg', 'jpeg', 'webp', 'gif', 'bmp'].includes(extension);
  if (raster) {
    $('fileInput').value = '';
    importImage(file);
    return;
  }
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
      state.zoom = p.view.zoom;
      state.pan = { ...p.view.pan };
      state.t = p.view.t;
      state.preview = p.view.preview;
      state.direction = p.view.direction;
      $('direction').textContent = state.direction === 1 ? '正向 →' : '反向 ←';
      setDrawing(false);
      settingUI();
      compute();
      scheduleSave();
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
    const minX = (stroke) => stroke.reduce((min, p) => Math.min(min, p.x), Infinity);
    strokes.sort((a, b) => minX(a) - minX(b));
    changeSource(strokes, '文字 · ' + text);
    toast('已提取 ' + strokes.length + ' 条轮廓');
  } catch (e) {
    toast('提取失败：' + e.message);
  }
};
