/* 预设：示例定义、缩略图、预设激活与参数曲线生成
 * Fourier Canvas · 经典脚本模块，加载顺序见 index.html，勿单独调换。
 */
// 图2 的 62 万字符坐标数据不在首屏加载：点它时才注入 detail-preset.js。
// thumb 是一段降采样后的内联预览路径，避免网格里出现空卡片。
const DETAIL_THUMB =
  'M-250.0,-200.9 L-245.1,-217.6 L-238.2,-229.4 L-229.4,-238.2 L-217.6,-245.1 L-199.9,-250.0 M-206.8,-203.8 L-212.7,-181.2 L-195.0,-176.3 L-191.1,-178.3 L-189.1,-197.0 L-200.9,-203.8 M-166.5,-78.1 L-148.8,-93.8 L-134.1,-113.5 L-119.4,-133.1 L-99.7,-150.8 L-70.2,-168.5 M-9.3,-173.4 L-85.0,-146.9 L-133.1,-107.6 L-174.4,-54.5 L-204.8,14.2 L-213.7,94.8 M-204.8,-91.8 L-210.7,-98.7 L-213.7,-107.6 L-217.6,-113.5 L-222.5,-121.3 L-226.4,-129.2 M-165.5,-189.1 L-155.7,-189.1 L-144.9,-189.1 L-146.9,-186.1 L-157.7,-186.1 L-165.5,-189.1 M-88.9,-198.9 L-85.0,-194.0 L-82.0,-187.1 L-84.0,-185.2 L-87.9,-191.1 L-88.9,-198.9 M-55.5,-221.5 L-36.8,-226.4 L-17.2,-229.4 L2.5,-229.4 L22.1,-225.4 L34.9,-216.6 M55.5,-210.7 L54.5,-210.7 L54.5,-209.7 L54.5,-208.7 L53.5,-207.8 L53.5,-205.8 M73.2,-203.8 L72.2,-203.8 L70.2,-203.8 L69.3,-203.8 L67.3,-203.8 L65.3,-203.8 M44.7,-200.9 L37.8,-201.9 L35.9,-185.2 L30.9,-180.3 L33.9,-197.9 L33.9,-215.6 M2.5,-198.9 L5.4,-203.8 L-4.4,-208.7 L-14.2,-190.1 L2.5,-179.3 L2.5,-198.9 M142.9,-91.8 L143.9,-91.8 L144.9,-90.9 L144.9,-89.9 L146.9,-88.9 L148.8,-87.9 M162.6,-39.8 L162.6,-38.8 L163.6,-36.8 L164.5,-34.9 L165.5,-33.9 L165.5,-31.9 M191.1,-37.8 L206.8,-33.9 L211.7,-19.2 L203.8,-13.3 L193.0,-22.1 L191.1,-37.8 M109.5,-136.1 L117.4,-132.1 L124.3,-128.2 L131.1,-124.3 L138.0,-120.3 L144.9,-114.4 M44.7,-168.5 L43.7,-169.4 L44.7,-171.4 L45.7,-172.4 L46.7,-173.4 L46.7,-175.3 M30.0,-147.8 L25.0,-110.5 L20.1,-71.2 L10.3,-32.9 L-2.5,3.4 L-20.1,26.0 M-53.5,-33.9 L-54.5,-28.0 L-55.5,-22.1 L-56.5,-15.2 L-57.5,-9.3 L-58.4,-2.5 M-22.1,64.3 L-6.4,47.6 L6.4,30.0 L18.2,11.3 L27.0,-12.3 L34.9,-40.8 M31.9,35.9 L30.0,39.8 L33.9,40.8 L39.8,40.8 L44.7,40.8 L50.6,40.8 M82.0,8.3 L82.0,8.3 L82.0,7.4 L82.0,7.4 L82.0,6.4 L82.0,5.4 M95.8,20.1 L91.8,16.2 L86.9,12.3 L85.0,19.2 L85.0,28.0 L84.0,36.8 M101.7,61.4 L101.7,61.4 L100.7,60.4 L100.7,59.4 L100.7,58.4 L100.7,57.5 M52.6,-142.9 L63.4,-131.1 L71.2,-118.4 L77.1,-103.6 L82.0,-84.0 L84.0,-64.3 M35.9,57.5 L41.7,58.4 L47.6,58.4 L54.5,58.4 L60.4,59.4 L67.3,59.4 M74.2,80.1 L74.2,80.1 L75.1,79.1 L75.1,79.1 L75.1,78.1 L76.1,77.1 M12.3,180.3 L13.3,180.3 L15.2,179.3 L16.2,178.3 L18.2,178.3 L20.1,177.3 M59.4,166.5 L59.4,166.5 L60.4,166.5 L61.4,166.5 L62.4,166.5 L63.4,166.5 M-3.4,187.1 L3.4,199.9 L13.3,188.1 L-2.5,194.0 L7.4,181.2 L-5.4,174.4 M-16.2,179.3 L-16.2,179.3 L-17.2,179.3 L-17.2,179.3 L-18.2,179.3 L-19.2,179.3 M34.9,173.4 L34.9,173.4 L34.9,174.4 L34.9,174.4 L34.9,175.3 L34.9,176.3 M88.9,182.2 L88.9,186.1 L89.9,190.1 L89.9,194.0 L90.9,197.9 L87.9,200.9 M100.7,221.5 L101.7,221.5 L101.7,220.5 L102.7,219.5 L102.7,218.6 L103.6,216.6 M140.0,129.2 L139.0,134.1 L138.0,141.0 L137.0,147.8 L135.1,154.7 L134.1,161.6 M121.3,250.0 L123.3,241.2 L125.2,232.3 L128.2,222.5 L131.1,213.7 L134.1,203.8 M145.9,250.0 L145.9,248.0 L144.9,247.1 L143.9,245.1 L142.9,243.1 L141.0,242.1 M104.6,225.4 L104.6,225.4 L105.6,226.4 L105.6,226.4 L105.6,227.4 L104.6,228.4 M76.1,210.7 L73.2,210.7 L71.2,209.7 L69.3,207.8 L67.3,206.8 L64.3,205.8 M23.1,250.0 L23.1,249.0 L24.1,247.1 L24.1,246.1 L25.0,245.1 L25.0,243.1 M-16.2,227.4 L-26.0,223.5 L-31.9,217.6 L-40.8,211.7 L-52.6,209.7 L-58.4,202.8 M-105.6,81.0 L-96.8,101.7 L-86.9,118.4 L-76.1,134.1 L-77.1,137.0 L-91.8,123.3 M-154.7,70.2 L-151.8,82.0 L-147.8,94.8 L-142.9,106.6 L-138.0,117.4 L-132.1,127.2 M-182.2,26.0 L-182.2,30.9 L-183.2,36.8 L-188.1,37.8 L-194.0,37.8 L-199.9,37.8 M-202.8,97.7 L-203.8,55.5 L-197.9,14.2 L-185.2,-21.1 L-168.5,-47.6 L-150.8,-74.2 M-126.2,144.9 L-132.1,161.6 L-138.0,175.3 L-145.9,191.1 L-151.8,207.8 L-156.7,225.4 M-154.7,248.0 L-149.8,240.2 L-142.9,233.3 L-136.1,226.4 L-127.2,224.5 L-130.2,238.2 M-115.4,210.7 L-115.4,207.8 L-113.5,204.8 L-109.5,204.8 L-108.5,208.7 L-112.5,208.7 M-118.4,249.0 L-118.4,248.0 L-118.4,247.1 L-117.4,247.1 L-117.4,246.1 L-117.4,245.1 M-90.9,199.9 L-77.1,197.0 L-77.1,182.2 L-92.8,181.2 L-88.9,167.5 L-85.0,175.3 M-66.3,223.5 L-65.3,223.5 L-65.3,224.5 L-64.3,224.5 L-64.3,225.4 L-63.4,225.4 M-66.3,223.5 L-67.3,225.4 L-69.3,225.4 L-71.2,225.4 L-73.2,225.4 L-75.1,224.5 M-115.4,198.9 L-109.5,188.1 L-111.5,177.3 L-107.6,177.3 L-106.6,167.5 L-107.6,163.6 M-71.2,209.7 L-68.3,208.7 L-65.3,207.8 L-62.4,206.8 L-60.4,205.8 L-58.4,202.8 M-62.4,164.5 L-66.3,164.5 L-69.3,166.5 L-70.2,169.4 L-72.2,172.4 L-74.2,177.3 M-14.2,221.5 L-5.4,217.6 L-3.4,209.7 L-9.3,204.8 L-20.1,202.8 L-19.2,213.7 M4.4,229.4 L1.5,236.2 L4.4,242.1 L7.4,243.1 L7.4,235.3 L4.4,229.4 M-180.3,250.0 L-170.4,222.5 L-159.6,201.9 L-148.8,181.2 L-137.0,161.6 L-147.8,140.0 M-192.0,-29.0 L-193.0,-29.0 L-195.0,-29.0 L-196.0,-30.0 L-197.0,-30.9 L-198.9,-30.9 M-218.6,5.4 L-220.5,13.3 L-222.5,23.1 L-225.4,33.9 L-226.4,43.7 L-228.4,54.5 M-240.2,45.7 L-237.2,61.4 L-228.4,66.3 L-227.4,84.0 L-223.5,101.7 L-223.5,119.4 M-205.8,102.7 L-213.7,112.5 L-222.5,121.3 L-229.4,132.1 L-238.2,141.0 L-245.1,151.8 M-193.0,120.3 L-202.8,136.1 L-211.7,152.8 L-221.5,169.4 L-230.4,186.1 L-241.2,200.9 M-200.9,215.6 L-201.9,217.6 L-202.8,220.5 L-203.8,222.5 L-204.8,226.4 L-205.8,230.4 M-193.0,120.3 L-192.0,121.3 L-191.1,123.3 L-190.1,124.3 L-189.1,125.2 L-189.1,127.2 M-238.2,201.9 L-239.2,203.8 L-240.2,206.8 L-241.2,209.7 L-242.1,212.7 L-243.1,214.6 M-165.5,117.4 L-163.6,120.3 L-161.6,124.3 L-159.6,128.2 L-157.7,131.1 L-154.7,135.1 M-114.4,24.1 L-117.4,13.3 L-118.4,1.5 L-118.4,-10.3 L-117.4,-22.1 L-115.4,-34.9 M-91.8,-20.1 L-94.8,-4.4 L-94.8,8.3 L-86.0,1.5 L-83.0,-14.2 L-80.1,-30.9 M68.3,-171.4 L82.0,-165.5 L96.8,-158.6 L106.6,-152.8 L116.4,-145.9 L126.2,-137.0 M178.3,-37.8 L177.3,-50.6 L175.3,-63.4 L168.5,-73.2 L165.5,-84.0 L161.6,-97.7 M134.1,88.9 L120.3,118.4 L107.6,146.9 L116.4,141.0 L129.2,120.3 L141.9,93.8 M249.0,125.2 L247.1,124.3 L246.1,123.3 L244.1,122.3 L243.1,121.3 L242.1,119.4 M226.4,83.0 L222.5,80.1 L218.6,77.1 L213.7,75.1 L208.7,72.2 L202.8,70.2 M192.0,83.0 L191.1,82.0 L190.1,82.0 L189.1,82.0 L188.1,82.0 L187.1,81.0 M186.1,26.0 L193.0,5.4 L207.8,10.3 L210.7,30.9 L197.0,43.7 L186.1,26.0 M158.6,68.3 L162.6,70.2 L164.5,67.3 L165.5,62.4 L166.5,57.5 L167.5,51.6 M140.0,32.9 L151.8,5.4 L164.5,-15.2 L143.9,-30.9 L136.1,-0.5 L138.0,34.9 M199.9,78.1 L203.8,81.0 L207.8,84.0 L210.7,86.9 L214.6,89.9 L218.6,92.8 M239.2,145.9 L243.1,147.8 L244.1,152.8 L240.2,153.7 L237.2,150.8 L239.2,145.9 M250.0,199.9 L249.0,208.7 L245.1,216.6 L242.1,223.5 L238.2,228.4 L233.3,233.3 M176.3,140.0 L175.3,140.0 L175.3,138.0 L175.3,136.1 L174.4,134.1 L174.4,132.1 M192.0,250.0 L191.1,237.2 L190.1,223.5 L187.1,210.7 L185.2,197.0 L183.2,183.2 M101.7,65.3 L100.7,69.3 L100.7,73.2 L100.7,77.1 L99.7,81.0 L99.7,85.0 M165.5,115.4 L165.5,117.4 L165.5,119.4 L165.5,121.3 L165.5,123.3 L166.5,126.2 M187.1,77.1 L187.1,77.1 L187.1,78.1 L187.1,78.1 L186.1,78.1 L185.2,78.1 M215.6,10.3 L215.6,10.3 L216.6,10.3 L216.6,10.3 L217.6,11.3 L218.6,12.3 M214.6,-20.1 L214.6,-17.2 L214.6,-14.2 L216.6,-12.3 L218.6,-11.3 L220.5,-9.3 M59.4,-82.0 L59.4,-83.0 L59.4,-85.0 L58.4,-86.0 L57.5,-86.9 L58.4,-88.9 M-1.5,8.3 L-6.4,18.2 L-9.3,29.0 L-13.3,38.8 L-17.2,48.6 L-21.1,59.4 M-64.3,-4.4 L-64.3,-4.4 L-64.3,-3.4 L-64.3,-3.4 L-64.3,-2.5 L-63.4,-1.5 M-86.9,8.3 L-91.8,10.3 L-95.8,12.3 L-97.7,17.2 L-97.7,23.1 L-97.7,30.0 M-104.6,80.1 L-101.7,83.0 L-101.7,78.1 L-102.7,73.2 L-99.7,69.3 L-93.8,68.3 M-56.5,56.5 L-63.4,56.5 L-70.2,57.5 L-77.1,58.4 L-84.0,58.4 L-90.9,59.4 M-114.4,24.1 L-113.5,23.1 L-111.5,22.1 L-110.5,20.1 L-108.5,19.2 L-107.6,17.2 M56.5,-125.2 L63.4,-109.5 L68.3,-95.8 L59.4,-103.6 L52.6,-113.5 L47.6,-129.2 M46.7,-204.8 L49.6,-208.7 L52.6,-213.7 L47.6,-212.7 L44.7,-207.8 L44.7,-200.9 M144.9,-204.8 L144.9,-204.8 L144.9,-203.8 L144.9,-203.8 L144.9,-202.8 L144.9,-201.9 M209.7,-212.7 L222.5,-212.7 L228.4,-204.8 L218.6,-201.9 L206.8,-202.8 L209.7,-212.7 M212.7,-188.1 L212.7,-188.1 L213.7,-187.1 L213.7,-187.1 L214.6,-188.1 L215.6,-189.1';

const presetDefs = [
  {
    id: 'detail',
    name: '图2 · 精细线稿',
    en: 'DETAILED PORTRAIT',
    lazy: true,
    strokes: () => FourierPresets.detail,
    preview: true,
    thumb: DETAIL_THUMB,
    recommended: {
      samples: 131072,
      harmonics: 131072,
      autoEnergy: false,
      penLift: true,
      sort: 'amplitude',
      color: '#e5e7ef',
      lineWidth: 1,
      glow: false,
      showCircles: false,
      showVectors: false,
      showGrid: false,
      showFull: false,
    },
  },
  {
    id: 'smile',
    name: '图1 · 笑脸',
    en: 'SMILING FACE',
    strokes: () => FourierPresets.smile,
    recommended: {
      samples: 4096,
      harmonics: 700,
      autoEnergy: false,
      penLift: true,
      sort: 'amplitude',
      color: '#f0a3b7',
      showCircles: false,
      showVectors: false,
    },
  },
  {
    id: 'lemniscate',
    name: '双纽线',
    en: 'LEMNISCATE',
    fn: (a) => {
      const d = 1 + Math.sin(a) ** 2;
      return { x: (260 * Math.cos(a)) / d, y: (260 * Math.sin(a) * Math.cos(a)) / d };
    },
  },
  {
    id: 'rose',
    name: '玫瑰',
    en: 'ROSE',
    fn: (a) => {
      const r = 240 * Math.sin(5 * a);
      return { x: r * Math.cos(a), y: r * Math.sin(a) };
    },
  },
  {
    id: 'astroid',
    name: '星形线',
    en: 'ASTROID',
    fn: (a) => ({
      x: 240 * Math.cos(a) ** 3,
      y: 240 * Math.sin(a) ** 3,
    }),
  },
  {
    id: 'heart',
    name: '心形',
    en: 'HEART',
    fn: (a) => ({
      x: 16 * Math.sin(a) ** 3,
      y: -(13 * Math.cos(a) - 5 * Math.cos(2 * a) - 2 * Math.cos(3 * a) - Math.cos(4 * a)),
    }),
  },
  {
    id: 'butterfly',
    name: '蝴蝶',
    en: 'BUTTERFLY',
    fn: (a) => {
      const r = Math.exp(Math.cos(a)) - 2 * Math.cos(4 * a) - Math.sin(a / 12) ** 5;
      return { x: Math.sin(a) * r, y: -Math.cos(a) * r };
    },
    turns: 12,
  },
  {
    id: 'star',
    name: '星星',
    en: 'STAR',
    points: () =>
      Array.from({ length: 11 }, (_, i) => {
        let a = (i * Math.PI) / 5 - Math.PI / 2,
          r = i % 2 ? 100 : 240;
        return { x: r * Math.cos(a), y: r * Math.sin(a) };
      }),
  },
  {
    id: 'flower',
    name: '花朵',
    en: 'FLOWER',
    fn: (a) => ({ x: Math.cos(5 * a) * Math.cos(a), y: Math.cos(5 * a) * Math.sin(a) }),
  },
  {
    id: 'trefoil',
    name: '三叶结',
    en: 'TREFOIL',
    fn: (a) => ({ x: Math.sin(a) + 2 * Math.sin(2 * a), y: Math.cos(a) - 2 * Math.cos(2 * a) }),
  },
  {
    id: 'wave',
    name: '李萨如',
    en: 'LISSAJOUS',
    fn: (a) => ({ x: Math.sin(3 * a + 0.7), y: Math.sin(2 * a) }),
  },
  {
    id: 'square',
    name: '方形',
    en: 'SQUARE',
    points: () => [
      { x: -200, y: -200 },
      { x: 200, y: -200 },
      { x: 200, y: 200 },
      { x: -200, y: 200 },
      { x: -200, y: -200 },
    ],
  },
  {
    id: 'spiral',
    name: '螺旋',
    en: 'SPIRAL',
    fn: (a) => ({
      x: (0.25 + (0.75 * a) / F.TAU) * Math.cos(3 * a),
      y: (0.25 + (0.75 * a) / F.TAU) * Math.sin(3 * a),
    }),
    open: true,
  },
];
function curve(def) {
  return def.points
    ? def.points()
    : Array.from({ length: 1201 }, (_, i) => def.fn((i / 1200) * F.TAU * (def.turns || 1)));
}
function presetStrokes(def) {
  return def.strokes ? def.strokes() : [curve(def)];
}
let detailLoader = null;
function hasDetailPreset() {
  return typeof FourierPresets !== 'undefined' && !!FourierPresets.detail;
}
function loadDetailPreset() {
  if (hasDetailPreset()) return Promise.resolve();
  if (detailLoader) return detailLoader;
  detailLoader = new Promise((resolve, reject) => {
    const script = document.createElement('script');
    script.src = 'detail-preset.js?v=1';
    script.onload = () => {
      script.remove();
      if (hasDetailPreset()) resolve();
      else reject(Error('数据文件内容为空'));
    };
    script.onerror = () => {
      script.remove();
      reject(Error('网络请求失败或文件缺失'));
    };
    document.head.append(script);
  }).catch((error) => {
    detailLoader = null;
    throw error;
  });
  return detailLoader;
}
async function activatePreset(def) {
  if (def.lazy && !hasDetailPreset()) {
    const card = document.querySelector?.('.preset[data-id="detail"]');
    card?.classList.add('loading');
    try {
      $('status').textContent = '正在加载图2数据…';
      await loadDetailPreset();
    } catch (e) {
      toast('图2 数据加载失败：' + e.message);
      $('status').textContent = '图2 数据加载失败';
      return;
    } finally {
      card?.classList.remove('loading');
    }
  }
  changeSource(presetStrokes(def), def.name + ' · ' + def.en, true);
  state.preview = !!def.preview;
  state.settings.closed = !def.open;
  if (def.recommended) Object.assign(state.settings, def.recommended);
  settingUI();
  compute();
  state.t = def.preview ? 1 : 0;
  state.direction = 1;
  $('direction').textContent = '正向 →';
  state.playing = !def.preview && !matchMedia('(prefers-reduced-motion: reduce)').matches;
  settingUI();
  document
    .querySelectorAll('.preset')
    .forEach((el) => el.classList.toggle('active', el.dataset.id === def.id));
  scheduleSave();
}
for (const def of presetDefs) {
  const b = document.createElement('button');
  b.className = 'preset';
  b.dataset.id = def.id;
  if (def.strokes) b.classList.add('image-preset');
  const path =
    def.thumb ||
    F.normalize(presetStrokes(def))
      .map((pts) =>
        pts
          .filter(
            (_, i) => i % Math.max(1, Math.floor(pts.length / 300)) === 0 || i === pts.length - 1,
          )
          .map((p, i) => (i ? 'L' : 'M') + p.x.toFixed(1) + ',' + p.y.toFixed(1))
          .join(' '),
      )
      .join(' ');
  b.innerHTML =
    '<svg viewBox="-280 -280 560 560" aria-hidden="true"><path d="' +
    path +
    '" fill="none" stroke="currentColor" stroke-width="' +
    (def.strokes ? 1.5 : 9) +
    '" stroke-linejoin="round"/></svg><span>' +
    def.name +
    '</span>';
  b.onclick = () => {
    activatePreset(def).catch((e) => toast('加载预设失败：' + e.message));
  };
  $('presets').append(b);
}
$('generate').onclick = () => {
  const a = Math.max(1, Math.min(20, Number($('paramA').value) || 3)),
    b = Math.max(1, Math.min(20, Number($('paramB').value) || 2)),
    type = $('paramType').value;
  let fn;
  if (type === 'rose')
    fn = (t) => ({ x: Math.cos(a * t) * Math.cos(t), y: Math.cos(a * t) * Math.sin(t) });
  else if (type === 'lissajous')
    fn = (t) => ({ x: Math.sin(a * t + Math.PI / 2), y: Math.sin(b * t) });
  else
    fn = (t) => ({
      x: (a - b) * Math.cos(t) + b * 0.7 * Math.cos(((a - b) / b) * t),
      y: (a - b) * Math.sin(t) - b * 0.7 * Math.sin(((a - b) / b) * t),
    });
  const turns = type === 'hypotrochoid' ? b : 1;
  state.settings.closed = true;
  settingUI();
  changeSource([curve({ fn, turns })], '参数曲线 · ' + a + ' / ' + b);
  document.querySelectorAll('.preset').forEach((b) => b.classList.remove('active'));
};
