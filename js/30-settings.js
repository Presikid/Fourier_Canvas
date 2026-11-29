/* 设置：采样范围、控件同步、标签页与设置绑定
 * Fourier Canvas · 经典脚本模块，加载顺序见 index.html，勿单独调换。
 */
function parseSampleBound(value) {
  if (value === '' || value === null || value === undefined) throw Error('采样范围不能为空');
  const n = Number(value);
  if (!Number.isFinite(n)) throw Error('采样范围必须是数字');
  return Math.max(SAMPLE_MIN, Math.min(SAMPLE_MAX, Math.round(n)));
}
function sampleBounds(min, max) {
  min = parseSampleBound(min);
  max = parseSampleBound(max);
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
  $('harmonicsLabel').textContent = state.settings.harmonics + ' 根';
  $('widthLabel').value = state.settings.lineWidth + ' px';
  $('opacityLabel').value = state.settings.circleOpacity + '%';
  const play = $('play');
  play.textContent = state.playing ? 'Ⅱ' : '▶';
  play.setAttribute('aria-label', state.playing ? '暂停' : '播放');
  // “自动选择向量”开启时手动滑块不生效，直接禁用，避免拖了又弹回去。
  const locked = state.recording || (state.lockedControls && state.lockedControls.length);
  if (!locked) {
    $('harmonics').disabled = state.settings.autoEnergy;
    $('harmonicNumber').disabled = state.settings.autoEnergy;
  }
}
function tab(name) {
  document.querySelectorAll('[data-tab]').forEach((b) => {
    const active = b.dataset.tab === name;
    b.classList.toggle('active', active);
    b.setAttribute('aria-selected', String(active));
    b.tabIndex = active ? 0 : -1;
  });
  for (const id of ['presets', 'draw', 'import', 'export']) {
    const panel = $('tab-' + id);
    panel.hidden = id !== name;
    panel.setAttribute('role', 'tabpanel');
  }
}
document.querySelectorAll('[data-tab]').forEach((b) => (b.onclick = () => tab(b.dataset.tab)));
// tablist 的左右方向键/Home/End 导航（ARIA tabs 惯例）。
const tabList = document.querySelector?.('.tabs[role="tablist"]');
if (tabList)
  tabList.addEventListener('keydown', (e) => {
    const buttons = [...tabList.querySelectorAll('[data-tab]')];
    const index = buttons.findIndex((b) => b === e.target);
    if (index < 0) return;
    let next = -1;
    if (e.key === 'ArrowRight') next = (index + 1) % buttons.length;
    else if (e.key === 'ArrowLeft') next = (index - 1 + buttons.length) % buttons.length;
    else if (e.key === 'Home') next = 0;
    else if (e.key === 'End') next = buttons.length - 1;
    if (next < 0) return;
    e.preventDefault();
    buttons[next].focus();
    buttons[next].click();
  });
$('sampleNumber').onchange = () => applySampling($('sampleNumber').value);
$('sampleMin').onchange = applySampleBounds;
$('sampleMax').onchange = applySampleBounds;
$('sampleSlider').oninput = () => applySampling(2 ** Number($('sampleSlider').value), true);
$('sampleSlider').onchange = () => applySampling(2 ** Number($('sampleSlider').value));
// 需要整张图重算 vs. 只需要重新选择向量的设置项。
const recomputeKeys = new Set(['closed']),
  selectionKeys = new Set(['sort', 'autoEnergy']);
for (const id of Object.keys(defaults)) {
  if (['sampleMin', 'sampleMax'].includes(id)) continue;
  $(id).addEventListener('input', () => {
    const el = $(id);
    if (id === 'samples') {
      applySampling(el.value);
      return;
    }
    const numeric = el.type === 'range' || el.type === 'number' || id === 'speed';
    state.settings[id] =
      el.type === 'checkbox' ? el.checked : numeric ? Number(el.value) : el.value;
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
