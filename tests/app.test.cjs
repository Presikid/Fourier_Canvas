// Headless application smoke checks with a small DOM/canvas adapter.
// These check state transitions and boot wiring, not browser layout/SVG APIs.
const test = require('node:test'),
  assert = require('node:assert/strict'),
  vm = require('node:vm'),
  fs = require('node:fs'),
  path = require('node:path');
function parsePathData(d) {
  const tokens = d.match(/[MLml]|-?\d*\.?\d+(?:e[-+]?\d+)?/gi) || [];
  const points = [];
  let cmd = 'M',
    x = 0,
    y = 0,
    i = 0;
  while (i < tokens.length) {
    if (/^[MLml]$/.test(tokens[i])) cmd = tokens[i++];
    const a = Number(tokens[i++]),
      b = Number(tokens[i++]);
    if (!Number.isFinite(a) || !Number.isFinite(b)) break;
    if (cmd === 'M') {
      x = a;
      y = b;
    } else if (cmd === 'm') {
      x += a;
      y += b;
    } else if (cmd === 'L') {
      x = a;
      y = b;
    } else {
      x += a;
      y += b;
    }
    points.push({ x, y });
  }
  return points;
}
function pathGeometry(d) {
  const points = parsePathData(d);
  let length = 0;
  for (let i = 1; i < points.length; i++)
    length += Math.hypot(points[i].x - points[i - 1].x, points[i].y - points[i - 1].y);
  return {
    length,
    pointAt(target) {
      if (!points.length) return { x: 0, y: 0 };
      let walked = 0;
      for (let i = 1; i < points.length; i++) {
        const a = points[i - 1],
          b = points[i],
          segment = Math.hypot(b.x - a.x, b.y - a.y);
        if (walked + segment >= target || i === points.length - 1) {
          const u = segment ? Math.min(1, Math.max(0, (target - walked) / segment)) : 0;
          return { x: a.x + (b.x - a.x) * u, y: a.y + (b.y - a.y) * u };
        }
        walked += segment;
      }
      return points[0];
    },
  };
}
function boot(deferred = false, options = {}) {
  const html = fs.readFileSync(path.join(__dirname, '../index.html'), 'utf8'),
    els = new Map(),
    listeners = new Map(),
    writes = {};
  class Element {
    constructor(id = '') {
      this.id = id;
      this.value = '';
      this.type = '';
      this.checked = false;
      this.children = [];
      this.disabled = false;
      this.hidden = false;
      this.style = {};
      this.dataset = {};
      this.classList = {
        add() {},
        remove() {},
        toggle() {},
        contains() {
          return false;
        },
      };
      this.tagName = 'DIV';
    }
    addEventListener(event, fn) {
      listeners.set(this.id + ':' + event, fn);
    }
    append(...nodes) {
      this.children.push(...nodes);
    }
    replaceChildren(...nodes) {
      this.children = nodes;
    }
    setAttribute(name, value) {
      this.attrs ||= {};
      this.attrs[name] = String(value);
    }
    getAttribute(name) {
      return this.attrs?.[name] ?? null;
    }
    getBoundingClientRect() {
      return { width: 800, height: this.id === 'stage' ? 500 : 135, left: 0, top: 0 };
    }
    getContext() {
      return new Proxy({}, { get: (o, k) => o[k] ?? (() => {}) });
    }
    click() {
      this.onclick?.();
    }
    remove() {}
    closest() {
      return null;
    }
    setPointerCapture() {}
  }
  for (const m of html.matchAll(/<(\w+)\b[^>]*\bid="([^"]+)"[^>]*>/g)) {
    const el = new Element(m[2]);
    el.tagName = m[1].toUpperCase();
    el.type = /type="([^"]+)"/.exec(m[0])?.[1] || '';
    els.set(el.id, el);
  }
  const body = new Element('body');
  let raf;
  const blobs = [];
  const workers = [];
  class FakeWorker {
    constructor() {
      this.engine = require('../math.js').createEngine();
      this.jobs = [];
      workers.push(this);
    }
    terminate() {
      this.terminated = true;
    }
    postMessage(data) {
      const work = () => {
        try {
          if (data.type === 'export') {
            const f = this.engine.exportFile(data.kind, data.style);
            this.onmessage({
              data: {
                id: data.id,
                type: data.type,
                name: f.name,
                mime: f.mime,
                bytes: new TextEncoder().encode(f.text),
              },
            });
          } else {
            const result =
              data.type === 'analyze'
                ? this.engine.analyze(data.strokes, data.n, data.closed, data.settings)
                : this.engine.select(data.settings);
            this.onmessage({ data: { id: data.id, type: data.type, result } });
          }
        } catch (e) {
          this.onmessage({ data: { id: data.id, type: data.type, error: e.message } });
        }
      };
      if (deferred) {
        work.message = data;
        this.jobs.push(work);
      } else work();
    }
  }
  const context = {
    Worker: FakeWorker,
    console,
    Fourier: require('../math.js'),
    document: {
      getElementById: (id) => els.get(id),
      createElement: () => new Element(),
      createElementNS(ns, name) {
        const el = new Element();
        el.tagName = name.toUpperCase();
        if (name === 'path') {
          el.getTotalLength = () => pathGeometry(el.attrs?.d || '').length;
          el.getPointAtLength = (length) => pathGeometry(el.attrs?.d || '').pointAt(length);
          el.getCTM = () => ({ a: 1, b: 0, c: 0, d: 1, e: 0, f: 0 });
        }
        return el;
      },
      querySelectorAll: () => [],
      body,
      addEventListener() {},
      fullscreenElement: null,
    },
    window: {},
    matchMedia: () => ({ matches: false }),
    ResizeObserver: class {
      observe() {}
    },
    devicePixelRatio: 1,
    getComputedStyle: () => ({ getPropertyValue: () => '#111111' }),
    localStorage: {
      getItem(key) {
        return options.storage?.[key] ?? null;
      },
      setItem(key, value) {
        writes[key] = value;
      },
    },
    requestAnimationFrame: (fn) => {
      raf = fn;
    },
    setTimeout: () => 1,
    clearTimeout() {},
    URL: {
      createObjectURL: (blob) => {
        blobs.push(blob);
        return 'blob:test';
      },
      revokeObjectURL() {},
    },
    Blob,
    DOMParser: class {
      parseFromString() {
        if (!options.svgDoc) throw new Error('DOMParser is not available in this harness');
        return options.svgDoc;
      }
    },
  };
  vm.createContext(context);
  vm.runInContext(fs.readFileSync(path.join(__dirname, '../preset-data.js'), 'utf8'), context);
  vm.runInContext(fs.readFileSync(path.join(__dirname, '../detail-preset.js'), 'utf8'), context);
  // 与 index.html 保持相同的模块加载顺序；新增模块时两处一起改。
  const modules = [
    '00-core',
    '10-presets',
    '20-history',
    '30-settings',
    '40-worker',
    '50-render',
    '60-input',
    '70-io',
    '75-image',
    '80-export',
    '90-app',
  ];
  for (const name of modules) {
    vm.runInContext(fs.readFileSync(path.join(__dirname, '../js', name + '.js'), 'utf8'), context);
  }
  return {
    els,
    blobs,
    writes,
    workers,
    flush: () => workers.at(-1).jobs.shift()?.(),
    lastJobs: () => workers.at(-1).jobs,
    run: (code) => vm.runInContext(code, context),
    event: (id, event) => listeners.get(id + ':' + event)?.(),
    frame: (now) => raf(now),
  };
}
test('app boots with a reconstructed heart and renders animation/analysis without script errors', () => {
  const app = boot();
  assert.equal(app.run('state.samples.length'), 512);
  assert.equal(app.run('state.selected.length'), 80);
  assert.match(app.els.get('curveName').textContent, /HEART/);
  app.frame(16);
  app.frame(32);
  assert.equal(app.run('state.dirty'), false);
});
test('harmonic count clamps to resolution and selecting all produces negligible RMS', () => {
  const app = boot();
  app.els.get('harmonicNumber').value = 9999;
  app.els.get('harmonicNumber').onchange();
  assert.equal(app.run('state.settings.harmonics'), 512);
  assert.equal(app.els.get('rms').textContent, '0.000');
});
test('clear/undo/redo keep curves and reconstruction consistent', () => {
  const app = boot();
  app.els.get('clearInput').onclick();
  assert.equal(app.run('state.strokes.length'), 0);
  assert.equal(app.run('state.samples.length'), 0);
  assert.equal(app.run('state.drawing'), true);
  app.els.get('undo').onclick();
  assert.equal(app.run('state.samples.length'), 512);
  app.els.get('redo').onclick();
  assert.equal(app.run('state.samples.length'), 0);
});
test('CSV parser handles separate strokes and rejects corrupted rows', () => {
  const app = boot();
  assert.equal(app.run("readCsv('x,y\\n0,0\\n1,2\\n\\n3,4\\n5,6').length"), 2);
  assert.throws(() => app.run("readCsv('0,1\\nabc,2')"));
  assert.throws(() => app.run("readCsv('0,1\\n,2')"));
});
test('project validation sanitizes settings and rejects nonfinite points', () => {
  const app = boot();
  assert.equal(
    app.run(
      "validateProject({format:'fourier-studio',version:1,strokes:[[{x:0,y:0},{x:1,y:1}]],settings:{samples:17,harmonics:999999,color:'javascript:bad',sort:'bad'}}).settings.samples",
    ),
    512,
  );
  assert.equal(
    app.run(
      "validateProject({format:'fourier-studio',version:1,strokes:[],settings:{color:'bad'}}).settings.color",
    ),
    '#7df5ce',
  );
  assert.throws(() =>
    app.run("validateProject({format:'fourier-studio',version:1,strokes:[[{x:Infinity,y:0}]]})"),
  );
});

test('export tab project JSON round-trips without losing strokes or settings', async () => {
  const app = boot();
  app.run("activatePreset(presetDefs.find(p=>p.id==='smile'))");
  app.els.get('exportProject').click();
  const data = JSON.parse(await app.blobs.at(-1).text());
  assert.equal(data.format, 'fourier-studio');
  assert.equal(data.strokes.length, 48);
  assert.equal(data.settings.samples, 4096);
  assert.equal(data.settings.harmonics, 700);
  const validated = app.run('validateProject(' + JSON.stringify(data) + ')');
  assert.deepEqual(JSON.parse(JSON.stringify(validated.strokes)), data.strokes);
  assert.deepEqual(JSON.parse(JSON.stringify(validated.settings)), data.settings);
});
test('reference preset uses multi-stroke Fourier reconstruction and undo restores prior settings', () => {
  const app = boot();
  app.run("activatePreset(presetDefs.find(p=>p.id==='smile'))");
  assert.equal(app.run('state.samples.length'), 4096);
  assert.equal(app.run('state.selected.length'), 700);
  assert.ok(app.run('state.pen.some(p=>!p)'));
  assert.ok(app.run('state.reconstruction.every(p=>Number.isFinite(p.x)&&Number.isFinite(p.y))'));
  app.frame(16);
  app.els.get('undo').click();
  assert.equal(app.run('state.settings.samples'), 512);
  assert.equal(app.run('state.selected.length'), 80);
  assert.match(app.els.get('curveName').textContent, /HEART/);
});
test('original SVG export preserves pen separation and exports from new tab', async () => {
  const app = boot();
  app.run("activatePreset(presetDefs.find(p=>p.id==='smile'))");
  app.els.get('exportSourceSvg').click();
  const svg = await app.blobs.at(-1).text();
  assert.match(svg, /xmlns="http:\/\/www.w3.org\/2000\/svg"/);
  assert.equal((svg.match(/M[-\d]/g) || []).length, 48);
  assert.match(svg, /stroke="#f0a3b7"/);
  app.els.get('exportPointsPanel').click();
  const csv = await app.blobs.at(-1).text();
  const count = app.run('readCsv(' + JSON.stringify(csv) + ').length');
  assert.equal(count, 48);
});
test('custom sample input snaps upward and updates the sample slider', () => {
  const app = boot();
  app.els.get('sampleNumber').value = 5000;
  app.els.get('sampleNumber').onchange();
  assert.equal(app.run('state.samples.length'), 8192);
  assert.equal(app.els.get('sampleSlider').value, 13);
  assert.match(app.els.get('sampleLabel').value, /8.*192/);
});
test('custom sample bounds clamp counts, survive project export and reject invalid ranges', async () => {
  const app = boot();
  app.els.get('sampleMin').value = 1000;
  app.els.get('sampleMax').value = 10000;
  app.els.get('sampleMax').onchange();
  assert.equal(app.run('state.settings.sampleMin'), 1000);
  assert.equal(app.run('state.settings.sampleMax'), 10000);
  assert.equal(app.run('state.samples.length'), 1024);
  assert.equal(app.els.get('sampleSlider').min, 10);
  assert.equal(app.els.get('sampleSlider').max, 13);
  app.els.get('sampleNumber').value = 20000;
  app.els.get('sampleNumber').onchange();
  assert.equal(app.run('state.samples.length'), 8192);
  app.els.get('exportProject').click();
  const json = JSON.parse(await app.blobs.at(-1).text());
  assert.equal(json.settings.sampleMin, 1000);
  assert.equal(json.settings.sampleMax, 10000);
  assert.equal(app.run('validateProject(' + JSON.stringify(json) + ').settings.samples'), 8192);
  app.els.get('sampleMin').value = 12000;
  app.els.get('sampleMax').onchange();
  assert.equal(app.run('state.settings.sampleMin'), 1000);
  assert.throws(() => app.run('sampleBounds(1000,1001)'));
});
test('maximum 262144 samples render spectrum and signals and retain all selected coefficients', () => {
  const app = boot();
  app.els.get('sampleNumber').value = 262144;
  app.els.get('sampleNumber').onchange();
  assert.equal(app.run('state.samples.length'), 262144);
  assert.equal(app.els.get('harmonics').max, 262144);
  assert.ok(app.run('state.displayIndices.length<=6002'));
  app.frame(16);
  app.run("state.mode='signals';analysisDirty=true");
  app.frame(32);
  app.els.get('harmonicNumber').value = 262144;
  app.els.get('harmonicNumber').onchange();
  assert.equal(app.run('state.selected.length'), 262144);
  app.run("state.settings.traceMode='rainbow';state.t=.5;state.dirty=true");
  app.frame(48);
  assert.match(app.els.get('canvasInfo').textContent, /800/);
  assert.ok(app.run('Number.isFinite(tipAt().x)'));
});
test('invalid saved bounds fall back safely and old projects gain default bounds', () => {
  const app = boot();
  const base = "{format:'fourier-studio',version:1,strokes:[]";
  assert.equal(
    app.run(
      'validateProject(' +
        base +
        ',settings:{samples:65536,sampleMin:20000,sampleMax:1000}}).settings.samples',
    ),
    65536,
  );
  assert.equal(app.run('validateProject(' + base + '}).settings.sampleMax'), 262144);
});

test('pending transforms remain cancellable and obsolete worker replies cannot replace the latest curve', () => {
  const app = boot(true);
  assert.equal(app.run('state.calculating'), true);
  app.frame(16);
  app.flush();
  const old = app.workers.at(-1);
  app.els.get('sampleNumber').value = 131072;
  app.els.get('sampleNumber').onchange();
  const outdated = app.workers.at(-1);
  app.els.get('sampleNumber').value = 262144;
  app.els.get('sampleNumber').onchange();
  assert.equal(outdated.terminated, true);
  outdated.jobs.shift()();
  assert.equal(app.run('state.samples.length'), 512);
  assert.equal(app.run('state.calculating'), true);
  app.flush();
  assert.equal(app.run('state.samples.length'), 262144);
  assert.equal(app.run('state.calculating'), false);
  app.els.get('sampleNumber').value = 131072;
  app.els.get('sampleNumber').onchange();
  const canceled = app.workers.at(-1);
  app.els.get('cancelCompute').click();
  assert.equal(canceled.terminated, true);
  canceled.jobs.shift()();
  assert.equal(app.run('state.samples.length'), 0);
  assert.equal(app.run('state.calculating'), false);
  assert.equal(app.els.get('cancelCompute').hidden, true);
});
test('detailed image preset preserves 554 strokes, 28819 points and full Fourier reconstruction', async () => {
  const app = boot();
  app.run("activatePreset(presetDefs.find(p=>p.id==='detail'))");
  assert.equal(app.run('state.strokes.length'), 554);
  assert.equal(app.run('state.strokes.reduce((n,s)=>n+s.length,0)'), 28819);
  assert.equal(app.run('state.samples.length'), 131072);
  assert.equal(app.run('state.selected.length'), 131072);
  assert.equal(app.els.get('rms').textContent, '0.000');
  assert.equal(app.run('state.playing'), false);
  app.frame(16);
  app.els.get('exportProject').click();
  const json = JSON.parse(await app.blobs.at(-1).text());
  assert.equal(app.run('validateProject(' + JSON.stringify(json) + ').strokes.length'), 554);
  app.els.get('exportSvg').click();
  const svg = await app.blobs.at(-1).text();
  assert.equal((svg.match(/[ML][-\d]/g) || []).length, 131073);
  app.els.get('exportCsv').click();
  const csv = await app.blobs.at(-1).text();
  assert.equal(csv.split('\n').length, 131073);
});

test('export is not silently cancelled by a pending settings change', () => {
  const app = boot(true);
  app.flush(); // 启动时的分析
  app.els.get('exportSvg').click();
  assert.equal(app.run('state.exporting'), true);
  app.els.get('harmonicNumber').value = 64;
  app.els.get('harmonicNumber').onchange(); // 导出之后排一个 select
  app.flush(); // 先跑导出
  assert.equal(app.blobs.length, 1, '导出文件必须真的产生');
  assert.equal(app.run('state.exporting'), false);
  assert.equal(app.els.get('status').textContent, '文件已导出');
});

test('export after a worker failure gives a Chinese hint instead of a raw TypeError', () => {
  const app = boot();
  app.run('stopWorker()');
  app.els.get('exportSvg').click();
  assert.match(app.els.get('toast').textContent, /后台计算未就绪/);
  assert.doesNotMatch(app.els.get('toast').textContent, /Cannot read/);
  assert.equal(app.run('state.exporting'), false);
});

test('selection changes during an analysis coalesce into one select instead of restarting it', () => {
  const app = boot(true); // 分析任务还在队列里
  app.els.get('harmonicNumber').value = 64;
  app.els.get('harmonicNumber').onchange();
  app.els.get('harmonicNumber').value = 32;
  app.els.get('harmonicNumber').onchange();
  assert.equal(app.run('pendingSelect'), true);
  assert.equal(app.lastJobs().length, 1, '不应为每次拖动排一次整图重算');
  app.flush();
  assert.equal(app.run('pendingSelect'), false);
  const jobs = app.lastJobs();
  assert.equal(jobs.length, 1);
  assert.equal(jobs[0].message.type, 'select');
});

test('project validation snaps values to the controls that render them', () => {
  const app = boot();
  const settings = app.run(
    "validateProject({format:'fourier-studio',version:1,strokes:[[{x:0,y:0},{x:1,y:1}]],settings:{speed:0.3,lineWidth:2.3,circleOpacity:25.7}}).settings",
  );
  assert.equal(settings.speed, 0.25);
  assert.equal(settings.lineWidth, 2.5);
  assert.equal(settings.circleOpacity, 26);
});

test('compact autosave round-trips and restores a saved project', () => {
  const app = boot();
  const result = app.run(`(() => {
    const p = {
      format: 'fourier-studio',
      version: 1,
      name: 'x',
      settings: {},
      view: { t: 1 },
      strokes: [[{ x: 1.23456, y: -2.5 }, { x: 3, y: 4 }]],
    };
    const compact = compactProject(p);
    const back = expandStoredProject(JSON.parse(JSON.stringify(compact)));
    return {
      compact: compact.compact,
      flat: compact.strokes[0],
      x: back.strokes[0][0].x,
      y: back.strokes[0][0].y,
    };
  })()`);
  assert.equal(result.compact, true);
  assert.deepEqual(JSON.parse(JSON.stringify(result.flat)), [1.235, -2.5, 3, 4]);
  assert.equal(result.x, 1.235);
  assert.equal(result.y, -2.5);

  const saved = JSON.stringify({
    format: 'fourier-studio',
    version: 1,
    compact: true,
    name: '恢复的项目',
    settings: { samples: 512 },
    view: { t: 0, zoom: 1, pan: { x: 0, y: 0 } },
    strokes: [[0, 0, 10, 0, 10, 10, 0, 0]],
  });
  const restored = boot(false, { storage: { 'fourier-studio-project': saved } });
  assert.equal(restored.run('state.name'), '恢复的项目');
  assert.equal(restored.run('state.strokes.length'), 1);
  assert.equal(restored.run('state.strokes[0].length'), 4);
});

test('rendering uses raw typed arrays instead of per-point proxies', () => {
  const app = boot();
  assert.equal(app.run('state.reconstructionBuffer.constructor.name'), 'Float64Array');
  assert.equal(app.run('state.sampleBuffer.constructor.name'), 'Float64Array');
  assert.equal(app.run('state.vectorDisplay.length'), 80);
  app.run("state.traceMode = 'rainbow'; state.t = 0.5; state.dirty = true");
  app.frame(16);
  assert.equal(app.run('state.dirty'), false);
});

const svgDoc = (d) => ({
  querySelector: () => null,
  documentElement: {
    localName: 'svg',
    getAttribute: () => null,
    children: [
      {
        localName: 'path',
        children: [],
        getAttribute: (name) => (name === 'd' ? d : null),
      },
    ],
  },
});

test('SVG path splitting handles subpaths, relative moves and limits', () => {
  const app = boot(false, { svgDoc: svgDoc('M0,0 L10,0 M20,0 L30,0') });
  const strokes = app.run("readSvg('<svg/>')");
  assert.equal(strokes.length, 2);
  assert.equal(strokes[0].length, 33);
  assert.deepEqual(JSON.parse(JSON.stringify(strokes[0][0])), { x: 0, y: 0 });
  assert.deepEqual(JSON.parse(JSON.stringify(strokes[0].at(-1))), { x: 10, y: 0 });

  const relative = app.run("splitPath('M10,10 m5,5 l1,0')");
  assert.equal(relative.length, 2);
  assert.equal(relative[1].getTotalLength(), 1);
  assert.deepEqual(JSON.parse(JSON.stringify(relative[1].getPointAtLength(1))), {
    x: 16,
    y: 15,
  });
  assert.throws(() => app.run("splitPath('M0,0 ' + 'M1,1 '.repeat(2001))"));
  assert.throws(() => app.run("splitPath('M0,0' + ' L1,1'.repeat(50000))"));
});

test('SVG import rejects invalid path data and keeps the DOM whitelist', () => {
  const bad = boot(false, { svgDoc: svgDoc('M0,0 L10,0 #') });
  assert.throws(() => bad.run("readSvg('<svg/>')"));
  const withText = boot(false, {
    svgDoc: {
      querySelector: () => null,
      documentElement: {
        localName: 'svg',
        getAttribute: () => null,
        children: [{ localName: 'text', children: [], getAttribute: () => null }],
      },
    },
  });
  assert.throws(() => withText.run("readSvg('<svg/>')"));
});

test('empty state, rename and history buttons follow app state', () => {
  const app = boot();
  assert.equal(app.els.get('emptyState').hidden, true);
  assert.equal(app.els.get('undo').disabled, true);
  app.run('state.strokes = []; updateStats()');
  assert.equal(app.els.get('emptyState').hidden, false);
  app.run('setDrawing(true)');
  assert.equal(app.els.get('emptyState').hidden, true);
  app.run('setDrawing(false)');
  app.els.get('curveName').textContent = '新名字';
  app.event('curveName', 'blur');
  assert.equal(app.run('state.name'), '新名字');
  app.run('remember()');
  assert.equal(app.els.get('undo').disabled, false);
  app.run('undo()');
  assert.equal(app.els.get('undo').disabled, true);
  assert.equal(app.els.get('redo').disabled, false);
});

test('preset library includes the new parametric curves', () => {
  const app = boot();
  const ids = app.run('presetDefs.map((p) => p.id).join(",")');
  for (const id of ['lemniscate', 'rose', 'astroid']) assert.match(ids, new RegExp(id));
  assert.equal(app.run('presetDefs.length'), 13);
});

test('image tracing extracts skeleton paths and silhouette boundaries', () => {
  const app = boot();
  const skeleton = app.run(`(() => {
    const w = 40, h = 40, mask = new Uint8Array(w * h);
    for (let x = 5; x < 31; x++) mask[10 * w + x] = 1;
    const paths = maskToPaths(mask, w, h);
    return { count: paths.length, points: paths[0]?.length, first: paths[0]?.[0], last: paths[0]?.at(-1) };
  })()`);
  assert.ok(skeleton.count >= 1);
  assert.ok(skeleton.points >= 20);
  assert.deepEqual(JSON.parse(JSON.stringify(skeleton.first)), { x: 5, y: 10 });

  const boundary = app.run(`(() => {
    const w = 40, h = 40, mask = new Uint8Array(w * h);
    for (let y = 10; y < 26; y++)
      for (let x = 10; x < 26; x++)
        if (x === 10 || x === 25 || y === 10 || y === 25) mask[y * w + x] = 1;
    return traceMaskBoundaries(mask, w, h).map((p) => p.length);
  })()`);
  assert.ok(boundary.length >= 1);
  assert.ok(boundary[0] > 20);
});

test('image tracing handles blank images and generates strokes for shapes', () => {
  const app = boot();
  const blank = app.run(`(() => {
    const w = 40, h = 40, gray = new Float32Array(w * h).fill(255);
    return traceImageStrokes(gray, w, h, { mode: 'silhouette', sensitivity: 50 }).length;
  })()`);
  assert.equal(blank, 0);

  const shape = app.run(`(() => {
    const w = 48, h = 48, gray = new Float32Array(w * h).fill(240);
    for (let y = 14; y < 34; y++)
      for (let x = 14; x < 34; x++)
        if (y < 16 || y > 31 || x < 16 || x > 31) gray[y * w + x] = 20;
    const auto = traceImageStrokes(gray, w, h, { mode: 'auto', sensitivity: 60 });
    const edge = traceImageStrokes(gray, w, h, { mode: 'edge', sensitivity: 60 });
    const silhouette = traceImageStrokes(gray, w, h, { mode: 'silhouette', sensitivity: 50 });
    return { auto: auto.length, edge: edge.length, silhouette: silhouette.length, points: edge[0]?.length || 0 };
  })()`);
  assert.ok(shape.auto > 0, 'auto mode should find the square');
  assert.ok(shape.edge > 0, 'edge mode should find the square');
  assert.ok(shape.silhouette > 0, 'silhouette mode should find the square');
  assert.ok(shape.points > 0);
});
