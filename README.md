<div align="center">

# Fourier Canvas

**用圆，画出一切。**

把一条曲线拆成旋转的向量，再由向量端点一笔一笔画回来。
纯静态 · 本地运算 · 无需账号 · 无后端

[**在线体验**](https://presikid.github.io/Fourier_Canvas/) ·
[功能](#功能) ·
[快速开始](#快速开始) ·
[技术实现](#技术实现) ·
[参与贡献](CONTRIBUTING.md)

[![Pages](https://github.com/Presikid/Fourier_Canvas/actions/workflows/pages.yml/badge.svg)](https://github.com/Presikid/Fourier_Canvas/actions/workflows/pages.yml)
![tests](https://img.shields.io/badge/tests-36-brightgreen)
![runtime](https://img.shields.io/badge/backend-none-2ea043)
![deps](https://img.shields.io/badge/runtime%20deps-0-blue)
![license](https://img.shields.io/badge/license-All%20rights%20reserved-lightgrey)

<img src="docs/screenshots/desktop-dark.png" alt="Fourier Canvas 桌面界面" width="92%">

<img src="docs/screenshots/demo.gif" alt="心形的一周期绘制动画" width="720">

</div>

## 为什么值得一试

- **看得见的傅里叶**。频谱、旋转向量、旋转圆、原曲线和重建曲线同时在场，参数一改，画面立刻回应。
- **从输入到作品的一条完整链路**。手绘 / 图片识别 / SVG / CSV / 文字轮廓 → FFT → 动画 → PNG / SVG / CSV / WebM / 可继续编辑的项目。
- **全部在浏览器本地完成**。没有账号、没有上传、没有统计脚本、没有运行时依赖；打开网页就能用。
- **为“画得好看”做了取舍**。深/浅主题、柔光、尾迹、按时间渐变、镜头跟随、2×/3× 高清导出、图2 线稿预设。

## 功能

| 输入 | 计算 | 观看 | 输出 |
| --- | --- | --- | --- |
| 鼠标 / 触摸多笔画手绘，撤销重做 | 复数 FFT，128–262144 点采样 | 旋转圆、旋转向量、完整重建 | 可编辑 JSON 项目 |
| 13 个示例（含 554 笔的图2 线稿） | 振幅排序 / 低频优先 / 自动保留 99% 能量 | 频谱、x/y 信号、前 100 项系数表 | 当前画面 PNG（1× / 2× / 3×） |
| 3 类参数曲线（参数可调） | 等弧长采样、闭合与抬笔控制 | 播放 / 反向 / 变速 / 循环 / 时间滑块 | 重建曲线 SVG、原始笔画 SVG |
| SVG / CSV / JSON / 图片导入，拖放即可 | 傅里叶保留率与 RMS 曲线偏差 | 缩放、平移、全屏、镜头跟随 | 系数 CSV、源坐标 CSV |
| 本机字体文字轮廓提取 | Worker 后台计算与取消 | 深色 / 浅色主题，三种轨迹模式 | 一周期 WebM 动画 |

> 图2 的 62 万字符坐标数据不会阻塞首屏：卡片里只放降采样预览，真正点击时才加载完整数据。

## 界面

| 图2 · 精细线稿（554 笔 / 28819 点） | 浅色主题 |
| --- | --- |
| <img src="docs/screenshots/detail.png" alt="图2 精细线稿" width="100%"> | <img src="docs/screenshots/desktop-light.png" alt="浅色主题" width="100%"> |

| 手机视图 | 频率分析 |
| --- | --- |
| <img src="docs/screenshots/mobile.png" alt="手机视图" width="100%"> | <img src="docs/screenshots/analysis.png" alt="频谱与系数分析" width="100%"> |

## 图片自动识别

导入 PNG / JPG / WebP / GIF / BMP 后，Fourier Canvas 会在本机把图片自动转成可分解的线条：

- **自动（默认）**：浅色背景 + 少量深色笔画时走“线稿中心线”，否则走“边缘轮廓”。
- **线稿中心线**：Otsu 阈值 → Zhang-Suen 细化 → 8 邻域走线，适合白底线稿、logo、手写字。
- **边缘轮廓**：灰度 → 模糊 → Sobel → 按灵敏度取边缘 → 细化，适合照片和明暗边界。
- **剪影轮廓**：Otsu 阈值 → 像素边界追踪，适合剪影、图标和深底浅线（可勾选“反转黑白”）。

识别后自动设置 8192 采样 / 1200 向量，并保留“重新识别”按钮；灵敏度、模式都可再调。

<img src="docs/screenshots/image-trace.png" alt="图片自动识别成心脏线稿" width="92%">

## 快速开始

### 在线使用

打开 [presikid.github.io/Fourier_Canvas](https://presikid.github.io/Fourier_Canvas/)，推荐新版 Chrome、Edge 或 Firefox。所有运算都在本机完成，不会上传你的图形。

### 本地运行

不需要构建，也没有运行时依赖：

```sh
git clone https://github.com/Presikid/Fourier_Canvas.git
cd Fourier_Canvas
python3 -m http.server 8080
# 打开 http://localhost:8080
```

也可以用 `npm run serve`（同样启动 8080 端口）。

> 请通过 HTTP/HTTPS 打开。直接双击 `file://` 时浏览器可能禁止 Worker，导致大采样计算不可用。

## 使用指南

1. **选一条曲线**：左侧示例库，或切到「手绘」自己画，或导入 SVG / CSV / JSON / 图片。
2. **分解曲线**：点击「分解曲线」，观察旋转向量如何合成图形。
3. **调参**：减少「旋转向量数量」看轮廓简化，增加采样点保留细节；「自动选择向量」会保留 99% 能量。
4. **看分析**：在振幅频谱、x(t)/y(t) 信号、系数表之间切换；拖动周期滑块逐帧观察。
5. **导出作品**：导出页有 JSON 项目、PNG（可选 2×/3×）、SVG、CSV 和 WebM；画布标题点一下即可重命名项目。

| 快捷键 | 作用 |
| --- | --- |
| `Space` | 播放 / 暂停 |
| `R` | 重新开始 |
| `D` | 手绘模式 |
| `F` | 全屏 |
| `Ctrl/Cmd + Z` | 撤销 |
| `Ctrl/Cmd + Shift + Z` | 重做 |

输入框获得焦点时快捷键不会触发；`Ctrl+F`、`Ctrl+R` 等浏览器快捷键不会被抢占。

## 示例库

| 示例 | 说明 |
| --- | --- |
| 图2 · 精细线稿 | 554 笔、28819 个源点；点击时加载，完整绘制后暂停在结果 |
| 图1 · 笑脸 | 48 笔手工描绘轮廓，粉色轨迹 |
| 双纽线 / 玫瑰 / 星形线 | 本次新增的参数曲线，适合观察对称与尖点 |
| 心形 / 蝴蝶 / 星星 / 花朵 | 经典数学曲线与手工点集 |
| 三叶结 / 李萨如 / 方形 / 螺旋 | 展示自交、周期、折线与开放曲线 |
| 玫瑰线 / 利萨如 / 内旋轮线 | 参数可调的整数曲线生成器 |

图1、图2 的源图对照和轮廓文件分别在 `assets/smile-reference.svg`、`assets/detail-reference.svg`、`assets/detail-contours.svg`。它们来自用户提供的参考图，属于本仓库素材，不在开源许可范围内。

## 导入与导出

| 格式 | 方向 | 说明 |
| --- | --- | --- |
| JSON 项目 | 导入 / 导出 | 保留笔画、全部设置与视口；自动保存使用更紧凑的本地格式 |
| SVG | 导入 / 导出 | 导入 path / circle / ellipse / line / polyline / polygon / rect 与分组 transform；导出重建曲线或原始笔画 |
| CSV 坐标 | 导入 / 导出 | `x,y` 每行一点，空行分隔笔画；导出可再次导入 |
| 图片（PNG / JPG / WebP / GIF / BMP） | 导入 | 自动/线稿中心线/边缘/剪影四种模式；最大 12 MB，长边缩到 760 px 再处理 |
| CSV 系数 | 导出 | 所有频率的实部、虚部、振幅、相位与是否保留；用于分析，不能当坐标导入 |
| PNG | 导出 | 当前画面，可选 1× / 2× / 3×，按高分辨率重新绘制 |
| WebM | 导出 | 从零录制一周期；依赖浏览器的 MediaRecorder |

CSV 例子：

```csv
x,y
0,0
100,0
100,100

200,0
250,50
```

安全与限制：SVG/JSON/CSV 文件最大 5 MB、图片最大 12 MB；最多 1000 个 SVG 图形、约 150000 个输入点。SVG 只复制白名单几何，脚本、样式、链接、图片和事件属性不会进入页面；SVG 内的文字、图片、`use` 引用需先转为路径；不模拟裁剪、隐藏状态和嵌套视口。

## 技术实现

```mermaid
flowchart LR
  A[手绘 / 图片 / SVG / CSV / 文字] --> B[居中归一化 + 等弧长采样]
  B --> C[Web Worker 复数 FFT]
  C --> D[系数排序 / 自动选择]
  D --> E[逆变换重建]
  E --> F[画布: 旋转圆 / 向量 / 轨迹]
  C --> G[频谱 / 信号 / 系数表]
  D --> H[PNG / SVG / CSV / WebM / 项目]
```

- **后台计算**：采样、FFT、排序、重建、统计与导出都在 Worker；主线程只接收可转移的数值缓冲区。切换参数会取消旧任务，过时结果按 `jobId` 丢弃。
- **直接读缓冲区**：主画布和信号图从 `Float64Array` 直接取点，不在每帧为每个点创建代理对象；信号图超过 4000 个显示点时抽稀，rainbow 轨迹最多 1500 段/帧。
- **按需加载**：图2 的 624 KB 坐标在点击时才注入；首屏只保留缩略图路径。首屏资源约 170 KB 传输（本机实测）。
- **图片识别**：自动判断线稿/照片，分别走“Otsu + Zhang-Suen 中心线”或“Sobel 边缘”；也可手动切剪影轮廓。全在本机完成，没有上传，也没有额外运行时依赖。
- **紧凑自动保存**：坐标扁平化为 `[x,y,x,y…]` 并保留 3 位小数，图2 项目约 0.46 MB；导出项目 JSON 仍是完整精度格式，旧存档可恢复。
- **可访问性**：键盘焦点样式、Tab 方向键导航、`aria-live` 状态、画布替代文本、减少动态效果偏好；手机端不再隐藏循环和方向控件。

<details>
<summary><strong>数学约定与误差口径</strong></summary>

把第 j 个点写成 `z_j = x_j + i y_j`，FFT 使用负号：

`c_k = (1/N) Σ_j z_j exp(-2π i k j/N)`

重建：`z(t) = Σ_k c_k exp(2π i k t)`。正负频率表示相反旋转方向，零频率是平均位置；画布 y 轴向下。

- **傅里叶成分保留率**：保留向量的长度平方和，占全部向量长度平方和的比例。不是向量数量比例，也不是图形相似度。
- **自动选择向量**：按当前选择顺序累计到 99% 能量。
- **曲线偏差 RMS**：重建采样点相对原始采样点的均方根误差，按 Parseval 等式计算截去的能量，使用归一化后的坐标，单位不是屏幕像素。
- **频谱**：最多显示 100 个频段，每段取最大振幅，不是累加能量。
- 源图形按包围盒居中，并缩放到最长边 500 单位；每笔末尾到下一笔开头的移动段参与采样与变换，隐藏笔画间连线只是抬笔显示。

</details>

<details>
<summary><strong>采样、性能与已知限制</strong></summary>

- 采样档位：128 / 256 / … / 131072 / 262144，FFT 只接受 2 的整数次幂；自定义范围低于/高于可用档位会提示。
- 一般画布约绘制 6000 个均匀预览点，源点数超过 20000 时约 24000 个；旋转圆和向量图层最多显示前 800 项。
- 图2（131072 采样 / 131072 向量）在本机无头 Firefox 中约 28fps；不同设备会有差异。高采样 + 全向量 + rainbow 是最重的组合。
- 图2 的 554 笔在低端手机上首次分解可能仍需要几秒；建议先用默认 4096/700 观察流程。
- 浏览器从 `file://` 打开时 Worker 可能被禁止；请用 HTTP/HTTPS。
- SVG 文字、图片和 `use` 引用不会自动转轮廓；WebM 录制取决于 MediaRecorder 与编码器支持。
- 目前没有服务端，因此没有云端同步、分享链接或多人协作。

</details>

## 项目结构

| 路径 | 作用 |
| --- | --- |
| `index.html` | 单页界面、控件、使用指南 |
| `style.css` | 设计令牌、深/浅主题、响应式布局 |
| `js/00-core.js` | 全局状态、画布句柄、常量、DOM/主题/尺寸 |
| `js/10-presets.js` | 示例定义、缩略图、参数曲线、图2 懒加载 |
| `js/20-history.js` | 写时复制快照、撤销/重做 |
| `js/30-settings.js` | 采样范围、控件同步、标签页、设置绑定 |
| `js/40-worker.js` | Worker 任务、取消、结果应用、导出状态 |
| `js/50-render.js` | 坐标变换、主画布、频谱/信号、动画循环 |
| `js/60-input.js` | 指针/滚轮、播放控制、快捷键、主题、重命名 |
| `js/70-io.js` | 校验、CSV/SVG/文字轮廓导入、紧凑自动保存 |
| `js/75-image.js` | 图片导入、Sobel/Zhang-Suen 线稿识别、Otsu 剪影轮廓 |
| `js/80-export.js` | PNG/SVG/CSV/项目导出、WebM 录制 |
| `js/90-app.js` | 启动、恢复存档、错误兜底 |
| `math.js` | FFT、采样、系数、重建，无浏览器依赖 |
| `transform-worker.js` | 后台计算与完整导出 |
| `docs/screenshots/` | README 截图与演示 GIF |
| `assets/` | 参考图、轮廓、图标、社交预览图 |
| `tests/` | 数学、Worker、应用状态与 SVG 测试 |

## 开发

环境：Node.js 22+（测试与格式检查）、任意静态 HTTP 服务（预览）。

```sh
npm install        # 仅 Prettier，用于开发检查
npm run verify     # 语法 + 格式 + 36 项测试
npm run serve      # http://localhost:8080
```

CI（`.github/workflows/pages.yml`）在 PR 上运行同一套校验；只有合并进 `main` 后才打包并部署 GitHub Pages。

新增模块时同步更新：

- `index.html` 底部的加载顺序；
- `tests/app.test.cjs` 的 `modules` 列表；
- `README.md` 的项目结构表。

## 部署

仓库使用 GitHub Pages + GitHub Actions：

1. Settings → Pages → Build and deployment → Source 选择 **GitHub Actions**。
2. PR 运行格式、语法和测试校验，不部署。
3. 合并进 `main` 后，工作流打包 `index.html`、`js/`、`assets/` 等静态文件并发布。

所有资源使用相对路径，支持 `https://<user>.github.io/Fourier_Canvas/` 和自定义域名。

## 路线图

- [x] 模块化、Prettier、CI 校验
- [x] WebUI 重做、深浅主题、手机适配
- [x] 图2 懒加载、紧凑自动保存、渲染缓冲区
- [x] PNG 高清导出、项目重命名、空状态引导
- [ ] 分享链接（把项目编码进 URL）
- [ ] SVG 文本自动轮廓化
- [ ] 更多示例与视觉主题

## 参与贡献

欢迎 PR。请先读 [CONTRIBUTING.md](CONTRIBUTING.md)：项目坚持纯静态、单页、本地运算；**所有改动走 PR，禁止直接推送 `main`**。

- 安全问题请按 [SECURITY.md](SECURITY.md) 私下报告。
- 变更记录见 [CHANGELOG.md](CHANGELOG.md)。

## English

Fourier Canvas is a static, local-first Fourier drawing workbench. Draw or import a curve, watch it decompose into rotating vectors, then export the animation, vector SVG, PNG, or the editable project. No backend, accounts, tracking, or runtime dependencies.

Live demo: [presikid.github.io/Fourier_Canvas](https://presikid.github.io/Fourier_Canvas/)

## 许可与致谢

本仓库未声明开源许可证，代码、品牌、参考图与狂三素材版权归作者所有；未经许可请勿复制或再分发。FFT、采样与重建部分使用原生 JavaScript 实现，不依赖第三方运行时库。

感谢提供图1、图2 参考图的作者，以及所有试玩、反馈和建议。
