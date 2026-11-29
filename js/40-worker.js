/* 计算：后台 Worker 任务、取消与结果应用
 * Fourier Canvas · 由 app.js 拆分；加载顺序见 index.html，勿单独调换。
 */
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
