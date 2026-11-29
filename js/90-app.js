/* 启动：恢复上次项目并进入动画循环
 * Fourier Canvas · 由 app.js 拆分；加载顺序见 index.html，勿单独调换。
 */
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
