# Fourier Canvas project instructions

- Canonical repository: https://github.com/Presikid/Fourier_Canvas
- Project name: Fourier Canvas. The legacy `fourier-studio` JSON format marker and localStorage keys remain supported for existing projects.
- The owner granted authorization on 2026-10-11 to implement requested changes; since 2026-11-29 all code changes must go through a PR. **Never commit or push directly to `main`.** Work on a `fix/*`, `feat/*` or `refactor/*` branch cut from `main`, push the branch, open a PR, wait for CI, and let the owner merge. Follow the requested scope and report changes and validation.
- Keep the application static and compatible with GitHub Pages repository subpaths. Use relative asset URLs; no backend or credentials are required.
- Keep the Chinese interface and local processing of user input.
- Run `for f in math.js transform-worker.js js/*.js; do node --check "$f"; done` and `node --test tests/*.test.cjs` for relevant source changes.
- Keep sources Prettier-formatted: `npx --yes prettier@3.3.3 --check math.js transform-worker.js index.html style.css tests js`. Never commit compressed/minified source.
- `js/` scripts load as classic scripts in the fixed order listed in `index.html`; update `tests/app.test.cjs` module list when adding files.
- Preserve user project import compatibility. Update README when features or deployment steps change.
- Autosave uses `compactProject` / `expandStoredProject` (flat coordinates, 3 decimals); exported project JSON stays in the full object format. Rendering hot paths read `state.reconstructionBuffer` / `state.sampleBuffer` typed arrays — do not reintroduce per-point Proxy iteration in draw loops.
- `preset-data.js` / `detail-preset.js` are generated one-line data files and are excluded from Prettier; 图2 must stay lazily loaded (`js/10-presets.js` injects it on demand), not added back as an eager `<script>` in `index.html`.
- Keep `docs/screenshots/` in sync when UI or presets change; README images and `assets/social-preview.png` are part of the repository's presentation. Regenerate them with a real browser at 1440×900, 390×844 and 1200×630 (social card).
- Never claim real browser tests or a successful deployment without evidence. The application tests use a simulated DOM/Canvas adapter.
