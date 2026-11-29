# Changelog

本项目遵循 [Keep a Changelog](https://keepachangelog.com/zh-CN/1.1.0/) 的风格，版本号使用 SemVer。

## [Unreleased]

### Added

- 图片导入与自动识别：PNG / JPG / WebP / GIF / BMP → 自动判断线稿/照片，支持线稿中心线（Otsu + Zhang-Suen）、边缘轮廓（Sobel）与剪影轮廓；可调灵敏度、反转和重新识别。
- 导入图片后自动设置 8192 采样 / 1200 向量，并保留可编辑的项目。

## [1.0.0] - 2026-11-29

首个“可维护 + 可展示”版本。

### Added

- 在线体验与 README 视觉素材：桌面深/浅色、图2 线稿、手机视图、演示 GIF、社交预览图。
- 3 个新示例：双纽线、玫瑰、星形线（共 13 个）。
- PNG 导出倍率 1× / 2× / 3×，按更高分辨率重绘后导出，而不是放大位图。
- 画布空状态引导、可点击重命名的项目标题、撤销/重做禁用态、自动保存时间指示。
- 更完整的仓库包装：CONTRIBUTING、SECURITY、CHANGELOG、Issue/PR 模板、Dependabot、robots/sitemap、Open Graph 元信息。

### Changed

- 源码拆分为 10 个职责模块；加入 Prettier、EditorConfig、`npm run verify`，CI 卡格式。
- WebUI 重做：新的深/浅主题、响应式布局、画布覆盖层、控制件与焦点态；短屏改为页面滚动而不是面板内截断。
- 图2 数据改为点击懒加载；首屏不再加载 624 KB。
- 自动保存改为紧凑格式（扁平坐标 + 3 位小数），图2 项目约 456 KB；旧存档兼容。
- 主画布与信号图直接读取 `Float64Array`；信号图抽稀、rainbow 限 1500 段/帧。

### Fixed

- 导出被重算静默取消、Worker 崩溃后抛原生 TypeError。
- 拖动向量数量反复整图重算；选择请求合并为一次。
- 撤销深拷贝整张图；快照改为写时复制。
- 自动保存损坏时静默覆盖；现在先备份原始存档。
- 空笔画导出非法 SVG、非法采样范围被静默纠正、speed 非枚举值显示空白。
- 快捷键抢占 Ctrl+F / Ctrl+R / Ctrl+D；SVG 子路径无上限。
- 滑块/标签页/表格/画布的可访问性标注；移动端不再隐藏循环/方向控件。
