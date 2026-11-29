# 参与贡献

感谢你愿意改进 Fourier Canvas。这个项目有两条硬性边界，先确认再动手：

- **纯静态**：没有后端、没有账号，不引入打包器；所有运算在浏览器本地完成。
- **中文界面**：面向中文用户，文案保持简洁、可读。

## 提交方式（PR-only）

1. 从最新 `main` 切出 `fix/*`、`feat/*` 或 `refactor/*` 分支。
2. 本地通过检查后提交。
3. 推送分支并在 GitHub 开 PR，等 CI 通过。
4. 由仓库所有者合并；**不要直接向 `main` 提交或推送**。

## 本地检查

```sh
npm install       # 仅安装 Prettier，用于开发校验
npm run verify    # 语法 + 格式 + 34 项自动测试
```

浏览器冒烟：

```sh
npm run serve     # http://localhost:8080
```

`file://` 打开会被浏览器限制 Worker，请始终通过 HTTP 使用。修改 UI 后请同步更新 `docs/screenshots/` 里的截图（桌面深色、浅色、图2、手机；建议用 Playwright + Firefox 在 1440×900 与 390×844 下截图），并同步 `assets/social-preview.png`（1200×630）。

## 代码约定

- 全部源码必须 Prettier 格式化；不要提交压缩/单行代码。
- `js/` 是经典脚本模块，按 `index.html` 底部顺序加载；新增模块要同步 `tests/app.test.cjs` 的 `modules` 列表。
- `state` 与 DOM 句柄只在 `js/00-core.js` 里创建；不要在模块顶层重复声明。
- 大计算走 `transform-worker.js`；主线程热路径使用 `Float64Array` 缓冲区，不要恢复逐点代理。
- 自动保存使用 `compactProject()` / `expandStoredProject()`；导出的项目 JSON 必须保持完整精度格式。
- 图2 数据保持懒加载，`detail-preset.js` 不要重新写成首屏 `<script>`。
- 生成数据文件（`preset-data.js`、`detail-preset.js`）不参与格式化。
- 提交信息建议使用 `feat:`、`fix:`、`perf:`、`docs:`、`ci:`、`chore:` 前缀；一个提交聚焦一件事。

## 测试

- `tests/math.test.cjs`：独立 DFT、Parseval、采样与重建。
- `tests/worker.test.cjs`：真实 worker 线程与可转移缓冲区。
- `tests/app.test.cjs`：vm 假 DOM 下的启动、状态、导入导出、存档与 SVG 几何。

新增行为请补对应测试；纯视觉改动至少保留浏览器冒烟截图。

## 安全

请不要在 issue/PR 中贴出 token、Cookie 或私人路径。安全问题请按 [SECURITY.md](SECURITY.md) 私下报告。
