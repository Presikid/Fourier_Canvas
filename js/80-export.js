/* 导出与录制：PNG/SVG/CSV/项目、WebM 录制
 * Fourier Canvas · 经典脚本模块，加载顺序见 index.html，勿单独调换。
 */
$('saveProject').onclick = () => {
  download(JSON.stringify(project(), null, 2), 'fourier-project.json', 'application/json');
  toast('项目已导出，可在导入栏重新打开');
};
function exportPngAtScale() {
  if (!state.samples.length) {
    toast('请先完成曲线分解');
    return;
  }
  if (state.calculating || state.exporting) {
    toast('请等待当前任务完成');
    return;
  }
  if (!stage.toBlob) {
    toast('此浏览器不支持 PNG 导出');
    return;
  }
  const scale = Math.max(1, Math.min(3, Math.round(Number($('pngScale')?.value) || 1)));
  const oldDpr = dpr;
  const restore = () => {
    dpr = oldDpr;
    resize();
    state.dirty = true;
  };
  try {
    // 临时提高 backing store 分辨率再绘制，导出的是真正的矢量重绘结果，不是放大位图。
    dpr = scale;
    stage.width = Math.round(width * dpr);
    stage.height = Math.round(height * dpr);
    draw();
    stage.toBlob((blob) => {
      restore();
      if (blob) {
        download(blob, 'fourier-art-' + scale + 'x.png');
        toast('PNG 已导出（' + scale + '×）');
      } else toast('图片导出失败');
    }, 'image/png');
  } catch (e) {
    restore();
    toast('PNG 导出失败：' + e.message);
  }
}
$('exportPng').onclick = exportPngAtScale;
$('exportProject').onclick = () => $('saveProject').click();
$('exportPngPanel').onclick = exportPngAtScale;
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
  if (!points.length) {
    toast('当前没有可导出的坐标点');
    return;
  }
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
    toast('请等待当前计算完成');
    return;
  }
  if (state.exporting) {
    toast('正在生成导出文件，请稍候');
    return;
  }
  if (!state.all.length) {
    toast('请先完成曲线分解');
    return;
  }
  if (fallbackEngine) {
    try {
      const file = fallbackEngine.exportFile(kind, state.settings);
      download(file.text, file.name, file.mime);
    } catch (e) {
      toast('导出失败：' + e.message);
    }
    return;
  }
  if (!workerReady || !transformWorker) {
    // Worker 可能因为崩溃被 stopWorker 置空；此时 state.all 仍是旧数据，不能直接 postMessage。
    toast('后台计算未就绪，请先重新分解曲线');
    return;
  }
  try {
    exportJob = ++jobId;
    setExporting(true, '正在后台生成导出文件…');
    transformWorker.postMessage({
      id: exportJob,
      type: 'export',
      kind,
      style: { ...state.settings },
    });
  } catch (e) {
    exportJob = 0;
    setExporting(false, '导出失败');
    toast('导出失败：' + e.message);
  }
}
$('exportSvg').onclick = () => exportComputed('svg');
$('exportCsv').onclick = () => exportComputed('csv');
$('exportPoints').onclick = () => {
  if (!state.strokes.length) {
    toast('请先添加曲线');
    return;
  }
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
  updateBusyControls();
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
      if (state.recorder === rec) state.recorder = null;
      if (state.recording) stopRecording();
      download(new Blob(state.recordChunks, { type: mime }), 'fourier-animation.webm');
      stream.getTracks().forEach((t) => t.stop());
      toast('动画已导出');
    };
    rec.onerror = () => {
      stream.getTracks().forEach((t) => t.stop());
      if (state.recording) stopRecording();
      toast('动画录制失败');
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
