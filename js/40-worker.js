/* 计算：后台 Worker 任务、取消与结果应用
 * Fourier Canvas · 经典脚本模块，加载顺序见 index.html，勿单独调换。
 */
// 分析/选择与导出是两类任务，分别用 state.calculating / state.exporting 记账。
// 这样“导出中调整参数”不会静默把导出结果吞掉，导出按钮的禁用状态也一致。
let transformWorker = null,
  jobId = 0,
  exportJob = 0,
  workerReady = false,
  fallbackEngine = null,
  pendingSelect = false;

const exportButtonIds = [
  'exportSvg',
  'exportSvgPanel',
  'exportCsv',
  'exportCsvPanel',
  'exportPoints',
  'exportPointsPanel',
  'exportPng',
  'exportPngPanel',
  'exportSourceSvg',
];
const recordButtonIds = ['record', 'recordPanel'];

function updateBusyControls() {
  const blocked = state.calculating || state.exporting || state.recording;
  $('cancelCompute').hidden = !state.calculating;
  $('status').setAttribute('aria-busy', String(state.calculating || state.exporting));
  for (const id of exportButtonIds) {
    const el = $(id);
    if (el) el.disabled = blocked;
  }
  // 录制按钮在录制中必须保持可点（用于停止），只按浏览器能力禁用。
  for (const id of recordButtonIds) {
    const el = $(id);
    if (el)
      el.disabled =
        !window.MediaRecorder || state.exporting || (state.calculating && !state.recording);
  }
}
function busy(value, message) {
  state.calculating = value;
  updateBusyControls();
  if (message) $('status').textContent = message;
}
function setExporting(value, message) {
  state.exporting = value;
  updateBusyControls();
  if (message) $('status').textContent = message;
}
function stopWorker(cancelMessage) {
  if (transformWorker) transformWorker.terminate();
  transformWorker = null;
  workerReady = false;
  jobId++;
  fallbackEngine = null;
  pendingSelect = false;
  if (exportJob || state.exporting) {
    exportJob = 0;
    state.exporting = false;
    if (cancelMessage) toast(cancelMessage);
  }
  updateBusyControls();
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
  state.coefficientBuffer = null;
  state.displayIndices = null;
  state.reconstructionBuffer = null;
  state.sampleBuffer = null;
  state.vectorDisplay = [];
  state.signalMax = 1;
  state.dirty = true;
  analysisDirty = true;
  updateStats();
}
function applyResult(r, reset) {
  if (r.coefficients) {
    state.coefficientBuffer = r.coefficients;
    state.all = F.packedView(r.coefficients, 5, ['freq', 're', 'im', 'amp', 'phase']);
    state.samples = F.packedView(r.samples, 2, ['x', 'y']);
    state.sampleBuffer = r.samples;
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
  // 渲染热路径直接读 Float64Array，避免每帧为每个采样点分配代理对象。
  state.reconstructionBuffer = r.reconstruction;
  state.metrics = r.metrics;
  state.rows = r.rows;
  state.spectrum = r.spectrum;
  state.signalMax = r.signalMax;
  state.vectorDisplay = state.selected.slice(0, VECTOR_DISPLAY_LIMIT);
  if (state.settings.autoEnergy) {
    state.settings.harmonics = r.count;
    settingUI();
  }
  if (reset) state.t = state.preview ? 1 : 0;
  workerReady = true;
  busy(false, reset ? 'FFT 分解完成' : '选择已更新');
  state.dirty = true;
  analysisDirty = true;
  updateStats();
  // 分析期间用户改过选择参数时，用最新设置补一次 select。
  if (pendingSelect) {
    pendingSelect = false;
    choose();
  }
}
function sendTransform(type) {
  // 只有在“没有导出在排队”时才为了取消旧分析而重启 Worker；
  // 导出优先，新的分析排在它后面，旧结果靠 jobId 丢弃。
  if (type === 'analyze' && state.calculating && !state.exporting) {
    stopWorker();
  }
  const id = ++jobId,
    n = state.settings.samples;
  busy(true, type === 'analyze' ? '正在后台计算 ' + n.toLocaleString() + ' 点…' : '正在更新选择…');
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
          setExporting(false);
          if (data.error) {
            $('status').textContent = '导出失败';
            toast('导出失败：' + data.error);
            return;
          }
          download(new Blob([data.bytes], { type: data.mime }), data.name);
          $('status').textContent = '文件已导出';
          return;
        }
        if (data.id !== jobId) return;
        if (data.error) {
          workerReady = false;
          busy(false, '计算失败');
          toast('计算失败：' + data.error);
          return;
        }
        applyResult(data.result, data.type === 'analyze');
      };
      w.onerror = () => {
        if (w !== transformWorker) return;
        stopWorker('导出已取消：后台计算异常');
        busy(false, '后台计算启动失败');
        toast('后台计算加载失败，请刷新页面后重试');
      };
    }
    transformWorker.postMessage(message);
  } catch (e) {
    busy(false, '计算失败');
    toast('计算失败：' + e.message);
  }
}
function compute() {
  clearTimeout(sampleTimer);
  if (!state.strokes.length) {
    stopWorker('曲线已清空，导出已取消');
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
  // 已经有一个分析/选择在跑：只记一笔，等结果回来再用最新设置补一次 select，
  // 不再重启 Worker、也不再触发整张图重算。
  if (state.calculating) {
    pendingSelect = true;
    return;
  }
  if (!workerReady) {
    compute();
    return;
  }
  sendTransform('select');
}
$('cancelCompute').onclick = () => {
  stopWorker('导出已取消：计算已停止');
  clearResult();
  busy(false, '已取消；调整采样点数或点击“分解并播放”重新计算');
};
