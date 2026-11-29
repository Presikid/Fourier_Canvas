# Fourier Canvas project instructions

- Canonical repository: https://github.com/Presikid/Fourier_Canvas
- Project name: Fourier Canvas. The legacy `fourier-studio` JSON format marker and localStorage keys remain supported for existing projects.
- The owner explicitly granted standing authorization on 2026-10-11 to implement their requested changes, commit, merge and deploy this project without asking for confirmation each time. Follow the user's requested scope and report completed changes and validation.
- Keep the application static and compatible with GitHub Pages repository subpaths. Use relative asset URLs; no backend or credentials are required.
- Keep the Chinese interface and local processing of user input.
- Run `for f in math.js transform-worker.js js/*.js; do node --check "$f"; done` and `node --test tests/*.test.cjs` for relevant source changes.
- Keep sources Prettier-formatted: `npx --yes prettier@3.3.3 --check math.js transform-worker.js index.html style.css tests js`. Never commit compressed/minified source.
- `js/` scripts load as classic scripts in the fixed order listed in `index.html`; update `tests/app.test.cjs` module list when adding files.
- Preserve user project import compatibility. Update README when features or deployment steps change.
- `preset-data.js` / `detail-preset.js` are generated one-line data files and are excluded from Prettier; 图2 must stay lazily loaded (`js/10-presets.js` injects it on demand), not added back as an eager `<script>` in `index.html`.
- Never claim real browser tests or a successful deployment without evidence. The application tests use a simulated DOM/Canvas adapter.
