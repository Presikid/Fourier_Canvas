/* 设置：采样范围、控件同步、标签页与设置绑定
 * Fourier Canvas · 由 app.js 拆分；加载顺序见 index.html，勿单独调换。
 */
function sampleBounds(min, max) {
  min = Math.max(SAMPLE_MIN, Math.min(SAMPLE_MAX, Math.round(Number(min)) || SAMPLE_MIN));
  max = Math.max(SAMPLE_MIN, Math.min(SAMPLE_MAX, Math.round(Number(max)) || SAMPLE_MAX));
  if (min > max) throw Error('最小值不能大于最大值');
  const low = 2 ** Math.ceil(Math.log2(min)),
    high = 2 ** Math.floor(Math.log2(max));
  if (low > high) throw Error('范围内至少需要一个 2 的整数次幂档位');
  return { min, max, low, high };
}
function sampleCount(value, bounds) {
  value = Number(value);
  if (!Number.isFinite(value) || value <= 0) throw Error('请输入有效的采样点数');
  return Math.max(bounds.low, Math.min(bounds.high, 2 ** Math.ceil(Math.log2(value))));
}
function samplingUI() {
  const bounds = sampleBounds(state.settings.sampleMin, state.settings.sampleMax);
  state.settings.samples = sampleCount(state.settings.samples, bounds);
  state.settings.harmonics = Math.min(state.settings.harmonics, state.settings.samples);
  $('sampleNumber').value = state.settings.samples;
  $('sampleNumber').min = bounds.low;
  $('sampleNumber').max = bounds.high;
  $('sampleSlider').min = Math.log2(bounds.low);
  $('sampleSlider').max = Math.log2(bounds.high);
  $('sampleSlider').value = Math.log2(state.settings.samples);
  $('sampleSlider').setAttribute('aria-valuetext', state.settings.samples.toLocaleString() + ' 点');
  $('sampleSlider').disabled = bounds.low === bounds.high;
  $('sampleLabel').value = state.settings.samples.toLocaleString() + ' 点';
  $('sampleLowLabel').textContent = bounds.low.toLocaleString();
  $('sampleHighLabel').textContent = bounds.high.toLocaleString();
  for (const option of $('samples').children)
    option.disabled = Number(option.value) < bounds.low || Number(option.value) > bounds.high;
}
function applySampling(value, deferred = false) {
  try {
    const actual = sampleCount(
      value,
      sampleBounds(state.settings.sampleMin, state.settings.sampleMax),
    );
    state.settings.samples = actual;
    settingUI();
    clearTimeout(sampleTimer);
    if (deferred) {
      $('status').textContent = '采样设置为 ' + actual.toLocaleString() + ' 点';
      sampleTimer = setTimeout(compute, 160);
    } else {
      compute();
      if (Number(value) !== actual)
        toast('已使用范围内可用的 ' + actual.toLocaleString() + ' 点档位');
    }
    scheduleSave();
  } catch (e) {
    toast(e.message);
    settingUI();
  }
}
function applySampleBounds() {
  try {
    const b = sampleBounds($('sampleMin').value, $('sampleMax').value);
    state.settings.sampleMin = b.min;
    state.settings.sampleMax = b.max;
    applySampling(state.settings.samples);
  } catch (e) {
    toast(e.message);
    settingUI();
  }
}
function settingUI() {
  samplingUI();
  for (const [id, value] of Object.entries(state.settings)) {
    const el = $(id);
    if (!el) continue;
    if (el.type === 'checkbox') el.checked = value;
    else el.value = value;
  }
  $('harmonics').max = state.settings.samples;
  $('harmonicNumber').max = state.settings.samples;
  $('harmonicNumber').value = state.settings.harmonics;
  $('harmonicsLabel').value = state.settings.harmonics;
  $('widthLabel').value = state.settings.lineWidth + ' px';
  $('opacityLabel').value = state.settings.circleOpacity + '%';
  $('play').textContent = state.playing ? 'Ⅱ' : '▶';
}
function tab(name) {
  document.querySelectorAll('[data-tab]').forEach((b) => {
    const active = b.dataset.tab === name;
    b.classList.toggle('active', active);
    b.setAttribute('aria-selected', String(active));
  });
  for (const id of ['presets', 'draw', 'import', 'export']) $('tab-' + id).hidden = id !== name;
}
document.querySelectorAll('[data-tab]').forEach((b) => (b.onclick = () => tab(b.dataset.tab)));
$('sampleNumber').onchange = () => applySampling($('sampleNumber').value);
$('sampleMin').onchange = applySampleBounds;
$('sampleMax').onchange = applySampleBounds;
$('sampleSlider').oninput = () => applySampling(2 ** Number($('sampleSlider').value), true);
$('sampleSlider').onchange = () => applySampling(2 ** Number($('sampleSlider').value));
const recomputeKeys = new Set(['samples', 'closed']),
  selectionKeys = new Set(['sort', 'autoEnergy']);
for (const id of Object.keys(defaults)) {
  if (['sampleMin', 'sampleMax'].includes(id)) continue;
  $(id).addEventListener('input', () => {
    const el = $(id);
    if (id === 'samples') {
      applySampling(el.value);
      return;
    }
    state.settings[id] =
      el.type === 'checkbox'
        ? el.checked
        : el.type === 'range' || el.type === 'number' || ['samples', 'speed'].includes(id)
          ? Number(el.value)
          : el.value;
    if (id === 'samples') {
      state.settings.harmonics = Math.min(state.settings.harmonics, state.settings.samples);
      settingUI();
    }
    if (id === 'harmonics') {
      $('harmonicNumber').value = state.settings.harmonics;
      $('harmonicsLabel').value = state.settings.harmonics;
      choose();
    } else if (recomputeKeys.has(id)) compute();
    else if (selectionKeys.has(id)) choose();
    if (id === 'lineWidth') $('widthLabel').value = el.value + ' px';
    if (id === 'circleOpacity') $('opacityLabel').value = el.value + '%';
    state.dirty = true;
    analysisDirty = true;
    scheduleSave();
  });
}
$('harmonicNumber').onchange = () => {
  state.settings.harmonics = Math.max(
    1,
    Math.min(state.settings.samples, Math.round(Number($('harmonicNumber').value) || 1)),
  );
  settingUI();
  choose();
  scheduleSave();
};
