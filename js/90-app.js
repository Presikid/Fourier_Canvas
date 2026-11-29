/* 启动：恢复上次项目并进入动画循环
 * Fourier Canvas · 经典脚本模块，加载顺序见 index.html，勿单独调换。
 */
function backupSavedProject(saved) {
  try {
    localStorage.setItem('fourier-studio-project-backup', saved);
  } catch (ignored) {
    // 配额不足时只能放弃备份，但仍继续启动，避免卡在这里。
  }
}
function restoreSavedProject(saved) {
  if (!saved) return false;
  let parsed;
  try {
    parsed = expandStoredProject(JSON.parse(saved));
  } catch (e) {
    // 保留原始数据再继续，避免随后自动保存把损坏内容彻底盖掉。
    backupSavedProject(saved);
    toast('上次项目的存档已损坏，已保留备份并以默认项目启动');
    return false;
  }
  try {
    const p = validateProject(parsed);
    if (!p.strokes.length) {
      backupSavedProject(saved);
      toast('上次项目没有可用笔画，已保留存档并以默认项目启动');
      return false;
    }
    state.strokes = p.strokes;
    state.settings = p.settings;
    state.name = p.name;
    state.zoom = p.view.zoom;
    state.pan = { ...p.view.pan };
    state.t = p.view.t;
    state.preview = p.view.preview;
    state.direction = p.view.direction;
    $('direction').textContent = state.direction === 1 ? '正向 →' : '反向 ←';
    state.playing = !state.preview && !matchMedia('(prefers-reduced-motion: reduce)').matches;
    return true;
  } catch (e) {
    backupSavedProject(saved);
    toast('上次项目的格式不兼容，已保留备份并以默认项目启动');
    return false;
  }
}
function boot() {
  if (localStorage.getItem('fourier-studio-theme') === 'light')
    document.body.classList.add('light');
  $('theme').setAttribute('aria-pressed', String(document.body.classList.contains('light')));
  const restored = restoreSavedProject(localStorage.getItem('fourier-studio-project'));
  settingUI();
  if (restored) compute();
  else activatePreset(presetDefs.find((p) => p.id === 'heart'));
  state.history = [];
  updateHistoryButtons();
  colors();
  resize();
  requestAnimationFrame(frame);
  if (!window.MediaRecorder) {
    $('recordHint').textContent = '此浏览器不支持录制，建议使用新版 Chrome / Edge。';
    updateBusyControls();
  }
  // 兜底：未捕获异常至少让用户看到，而不是静默停在半截状态。
  window.addEventListener?.('error', (e) => {
    if (e?.message) toast('发生错误：' + e.message);
  });
  window.addEventListener?.('unhandledrejection', (e) => {
    const reason = e?.reason;
    toast('操作失败：' + (reason?.message || reason || '未知错误'));
  });
}
boot();
