/* 渲染：坐标变换、主画布、频谱/信号分析与动画循环
 * Fourier Canvas · 经典脚本模块，加载顺序见 index.html，勿单独调换。
 */
function updateEmptyState() {
  const empty = $('emptyState');
  if (!empty) return;
  empty.hidden = !!state.strokes.length || state.drawing;
}
function updateStats() {
  const m = state.metrics || { energy: 0, rms: 0 };
  $('energy').textContent = (m.energy * 100).toFixed(2) + '%';
  $('energyBar').style.width = m.energy * 100 + '%';
  $('rms').textContent = m.rms.toFixed(3);
  const nameEl = $('curveName');
  // 用户正在改名时不要被计算结果覆盖。
  if (document.activeElement !== nameEl) nameEl.textContent = state.name;
  updateEmptyState();
  $('canvasInfo').textContent =
    state.samples.length + ' SAMPLES · ' + state.selected.length + ' VECTORS';
  $('coeffBody').replaceChildren(
    ...(state.rows || []).map((c) => {
      const tr = document.createElement('tr');
      if (c.retained) tr.className = 'kept';
      for (const value of [
        c.freq,
        c.amp.toFixed(4),
        c.phase.toFixed(4),
        c.re.toFixed(4),
        c.im.toFixed(4),
      ]) {
        const td = document.createElement('td');
        td.textContent = value;
        tr.append(td);
      }
      return tr;
    }),
  );
}
let dragging = null;
function scale() {
  return (Math.min(width - 60, height - 85) / 630) * state.zoom;
}
function tipAt() {
  if (state.selected.length <= 2000) return F.evaluate(state.selected, state.t);
  const n = state.samples.length,
    buffer = state.reconstructionBuffer;
  if (!n || !buffer) return { x: 0, y: 0 };
  const pos = (((state.t % 1) + 1) % 1) * n,
    i = Math.floor(pos) % n,
    u = pos - Math.floor(pos),
    k = (i + 1) % n;
  return {
    x: buffer[i * 2] + (buffer[k * 2] - buffer[i * 2]) * u,
    y: buffer[i * 2 + 1] + (buffer[k * 2 + 1] - buffer[i * 2 + 1]) * u,
  };
}
function camera() {
  const tip = state.settings.follow && !state.drawing ? tipAt() : { x: 0, y: 0 };
  return {
    x: width / 2 + state.pan.x - tip.x * scale(),
    y: height / 2 + state.pan.y - tip.y * scale(),
  };
}
function world(e) {
  const r = stage.getBoundingClientRect(),
    cam = camera(),
    s = scale();
  return { x: (e.clientX - r.left - cam.x) / s, y: (e.clientY - r.top - cam.y) / s };
}
function visibleIndices(points, start, end) {
  if (end <= start) return [];
  if (points !== state.reconstruction || !state.displayIndices)
    return Array.from({ length: end - start }, (_, i) => i + start);
  const indices = [start];
  for (const i of state.displayIndices) if (i > start && i < end - 1) indices.push(i);
  if (end - 1 > start) indices.push(end - 1);
  return indices;
}
function path(points, color, lineWidth, pen = null, start = 0, end = points.length, close = false) {
  if (!points.length) return;
  ctx.beginPath();
  let previous = false;
  for (const i of visibleIndices(points, start, end)) {
    const j = ((i % points.length) + points.length) % points.length,
      p = points[j],
      visible = !pen || !state.settings.penLift || pen[(j - 1 + points.length) % points.length];
    if (!previous || !visible) ctx.moveTo(p.x, p.y);
    else ctx.lineTo(p.x, p.y);
    previous = true;
  }
  if (close && (!pen || !state.settings.penLift || pen.at(-1)))
    ctx.lineTo(points[0].x, points[0].y);
  ctx.strokeStyle = color;
  ctx.lineWidth = lineWidth;
  ctx.stroke();
}
// 重建曲线的热路径：直接读 Float64Array，不再每帧经过 packedView 代理。
function pathPacked(color, lineWidth, pen, start, end, close) {
  const buffer = state.reconstructionBuffer,
    n = state.samples.length;
  if (!buffer || !n || end <= start) return;
  const indices = visibleIndices(state.reconstruction, start, end);
  ctx.beginPath();
  let previous = false;
  for (const i of indices) {
    const j = ((i % n) + n) % n,
      x = buffer[j * 2],
      y = buffer[j * 2 + 1],
      visible = !pen || !state.settings.penLift || pen[(j - 1 + n) % n];
    if (!previous || !visible) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
    previous = true;
  }
  if (close && (!pen || !state.settings.penLift || pen.at(-1))) ctx.lineTo(buffer[0], buffer[1]);
  ctx.strokeStyle = color;
  ctx.lineWidth = lineWidth;
  ctx.stroke();
}
function draw() {
  const s = scale(),
    cam = camera(),
    cfg = state.settings,
    drawColor = readableColor(cfg.color);
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.fillStyle = themeColors.canvas;
  ctx.fillRect(0, 0, width, height);
  ctx.save();
  ctx.translate(cam.x, cam.y);
  ctx.scale(s, s);
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  if (cfg.showGrid) {
    let step = 50;
    while (step * s < 25) step *= 2;
    const x0 = -cam.x / s,
      x1 = (width - cam.x) / s,
      y0 = -cam.y / s,
      y1 = (height - cam.y) / s;
    ctx.strokeStyle = themeColors.grid;
    ctx.lineWidth = 1 / s;
    ctx.beginPath();
    for (let x = Math.ceil(x0 / step) * step; x < x1; x += step) {
      ctx.moveTo(x, y0);
      ctx.lineTo(x, y1);
    }
    for (let y = Math.ceil(y0 / step) * step; y < y1; y += step) {
      ctx.moveTo(x0, y);
      ctx.lineTo(x1, y);
    }
    ctx.stroke();
    ctx.strokeStyle = themeColors.line;
    ctx.beginPath();
    ctx.moveTo(x0, 0);
    ctx.lineTo(x1, 0);
    ctx.moveTo(0, y0);
    ctx.lineTo(0, y1);
    ctx.stroke();
  }
  if (state.drawing || cfg.showSource) {
    ctx.setLineDash(state.drawing ? [] : [4 / s, 5 / s]);
    for (const stroke of state.strokes)
      path(
        stroke,
        state.drawing ? drawColor : themeColors.muted,
        (state.drawing ? cfg.lineWidth : 1) / s,
      );
    ctx.setLineDash([]);
  }
  if (!state.drawing && state.selected.length) {
    if (cfg.showFull) {
      ctx.globalAlpha = 0.25;
      pathPacked(drawColor, cfg.lineWidth / s, state.pen, 0, state.reconstruction.length, true);
      ctx.globalAlpha = 1;
    }
    let x = 0,
      y = 0;
    for (const c of state.vectorDisplay || state.selected.slice(0, VECTOR_DISPLAY_LIMIT)) {
      const a = F.TAU * c.freq * state.t,
        dx = c.re * Math.cos(a) - c.im * Math.sin(a),
        dy = c.re * Math.sin(a) + c.im * Math.cos(a);
      if (cfg.showCircles && c.amp * s > 0.3) {
        ctx.globalAlpha = cfg.circleOpacity / 100;
        ctx.strokeStyle = themeColors.muted;
        ctx.lineWidth = 0.8 / s;
        ctx.beginPath();
        ctx.arc(x, y, c.amp, 0, F.TAU);
        ctx.stroke();
      }
      if (cfg.showVectors) {
        ctx.globalAlpha = 0.5;
        ctx.strokeStyle = themeColors.purple;
        ctx.lineWidth = 0.8 / s;
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.lineTo(x + dx, y + dy);
        ctx.stroke();
      }
      x += dx;
      y += dy;
    }
    ctx.globalAlpha = 1;
    if (state.selected.length > VECTOR_DISPLAY_LIMIT) {
      const tip = tipAt();
      if (cfg.showVectors) {
        ctx.setLineDash([3 / s, 4 / s]);
        ctx.strokeStyle = themeColors.purple;
        ctx.lineWidth = 0.8 / s;
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.lineTo(tip.x, tip.y);
        ctx.stroke();
        ctx.setLineDash([]);
      }
      x = tip.x;
      y = tip.y;
    }
    const n = state.reconstruction.length,
      index = Math.min(n - 1, Math.floor(state.t * n)),
      reverse = state.direction < 0,
      begin = reverse ? index : 0,
      end = reverse ? n : index + 1;
    let start = begin,
      stop = end;
    if (cfg.traceMode === 'trail') {
      if (reverse) stop = Math.min(n, begin + Math.ceil(n * 0.15));
      else start = Math.max(0, end - Math.ceil(n * 0.15));
    }
    if (cfg.glow) {
      ctx.shadowColor = drawColor;
      ctx.shadowBlur = 9;
    }
    if (cfg.traceMode === 'rainbow') {
      const indices = visibleIndices(state.reconstruction, start, stop),
        buffer = state.reconstructionBuffer;
      ctx.shadowColor = 'transparent';
      if (buffer && indices.length > 1) {
        // 高采样下 rainbow 若逐点描边会到 2 万次 stroke/帧；抽稀到最多 1500 段。
        const stride = Math.max(1, Math.ceil((indices.length - 1) / 1500));
        for (let k = stride; k < indices.length; k += stride) {
          const previous = indices[k - stride],
            j = indices[k];
          if (cfg.penLift && !state.pen[(j - 1 + n) % n]) continue;
          ctx.beginPath();
          ctx.moveTo(buffer[previous * 2], buffer[previous * 2 + 1]);
          ctx.lineTo(buffer[j * 2], buffer[j * 2 + 1]);
          ctx.strokeStyle = 'hsl(' + ((j / n) * 280 + 90) + ',75%,65%)';
          ctx.lineWidth = cfg.lineWidth / s;
          ctx.stroke();
        }
      } else {
        for (let i = 1; i < indices.length; i++) {
          const j = indices[i],
            previous = indices[i - 1];
          if (cfg.penLift && !state.pen[(j - 1 + n) % n]) continue;
          path(
            [state.reconstruction[previous], state.reconstruction[j]],
            'hsl(' + ((j / n) * 280 + 90) + ',75%,65%)',
            cfg.lineWidth / s,
          );
        }
      }
    } else
      pathPacked(
        drawColor,
        cfg.lineWidth / s,
        state.pen,
        start,
        stop,
        state.t >= 1 && start === 0 && !reverse,
      );
    ctx.shadowBlur = 0;
    const visible = !cfg.penLift || state.pen[Math.floor((state.t % 1) * n)];
    ctx.fillStyle = visible ? drawColor : themeColors.purple;
    ctx.beginPath();
    ctx.arc(x, y, 3.5 / s, 0, F.TAU);
    ctx.fill();
    ctx.globalAlpha = 0.2;
    ctx.beginPath();
    ctx.arc(x, y, 9 / s, 0, F.TAU);
    ctx.fill();
    ctx.globalAlpha = 1;
  }
  ctx.restore();
  $('canvasInfo').textContent =
    state.samples.length +
    ' SAMPLES · ' +
    state.selected.length +
    ' VECTORS' +
    (state.selected.length > VECTOR_DISPLAY_LIMIT && (cfg.showCircles || cfg.showVectors)
      ? ' · 圆环显示前 ' + VECTOR_DISPLAY_LIMIT + ' 项'
      : '');
  $('position').value = Math.round(state.t * 1000);
  $('timeLabel').value = state.t.toFixed(2) + ' / 1.00';
  state.dirty = false;
}
function drawAnalysis() {
  if (state.mode === 'coefficients') {
    analysisDirty = false;
    return;
  }
  const w = spectrum.width / dpr,
    h = spectrum.height / dpr;
  sctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  sctx.clearRect(0, 0, w, h);
  if (w <= 0) return;
  const pad = { l: 36, r: 9, t: 15, b: 25 },
    pw = w - pad.l - pad.r,
    ph = h - pad.t - pad.b;
  sctx.font = '9px monospace';
  sctx.lineWidth = 1;
  for (let i = 0; i < 4; i++) {
    const y = pad.t + (ph * i) / 3;
    sctx.strokeStyle = themeColors.grid;
    sctx.beginPath();
    sctx.moveTo(pad.l, y);
    sctx.lineTo(w - pad.r, y);
    sctx.stroke();
  }
  if (!state.all.length) {
    analysisDirty = false;
    return;
  }
  if (state.mode === 'spectrum') {
    const data = state.spectrum;
    if (!data) {
      analysisDirty = false;
      return;
    }
    const { bars, max, first, last } = data,
      bins = bars.length;
    for (let b = 0; b < bins; b++) {
      const c = bars[b];
      sctx.fillStyle = c.retained ? readableColor(state.settings.color) : themeColors.line;
      sctx.fillRect(
        pad.l + (b * pw) / bins,
        pad.t + ph - (c.amp / max) * ph,
        Math.max(0.5, pw / bins - 1),
        (c.amp / max) * ph,
      );
    }
    sctx.fillStyle = themeColors.muted;
    sctx.fillText(max.toFixed(0), 0, pad.t + 4);
    sctx.fillText('0', 20, pad.t + ph + 3);
    for (const [pos, label] of [
      [0, first],
      [0.5, '0'],
      [1, last],
    ]) {
      sctx.textAlign = pos === 1 ? 'right' : pos === 0.5 ? 'center' : 'left';
      sctx.fillText(String(label), pad.l + pw * pos, h - 6);
    }
    sctx.textAlign = 'left';
  } else {
    const n = state.samples.length,
      max = state.signalMax || 1,
      buffer = state.sampleBuffer,
      list = state.displayIndices,
      count = list ? list.length : n,
      stride = Math.max(1, Math.ceil(count / 4000)),
      value = (key, i) => (buffer ? buffer[i * 2 + (key === 'x' ? 0 : 1)] : state.samples[i][key]),
      plot = (key, i) => {
        const x = pad.l + (i / (n - 1)) * pw,
          y = pad.t + ph / 2 - ((value(key, i) / max) * ph) / 2;
        return [x, y];
      };
    for (const [key, color] of [
      ['x', readableColor(state.settings.color)],
      ['y', themeColors.purple],
    ]) {
      sctx.beginPath();
      let first = true;
      for (let k = 0; k < count; k += stride) {
        const i = list ? list[k] : k,
          [x, y] = plot(key, i);
        if (first) sctx.moveTo(x, y);
        else sctx.lineTo(x, y);
        first = false;
      }
      const lastIndex = list ? list[count - 1] : n - 1;
      if ((count - 1) % stride !== 0) {
        const [x, y] = plot(key, lastIndex);
        sctx.lineTo(x, y);
      }
      sctx.strokeStyle = color;
      sctx.lineWidth = 1.5;
      sctx.stroke();
      sctx.fillStyle = color;
      sctx.fillText(key + '(t)', key === 'x' ? pad.l + 5 : pad.l + 65, 11);
    }
    sctx.fillStyle = themeColors.muted;
    for (const [pos, label] of [
      [0, '0'],
      [0.5, '0.5'],
      [1, '1.0'],
    ])
      sctx.fillText(label, pad.l + pw * pos - 5, h - 6);
    sctx.strokeStyle = themeColors.text;
    sctx.globalAlpha = 0.4;
    sctx.beginPath();
    sctx.moveTo(pad.l + state.t * pw, pad.t);
    sctx.lineTo(pad.l + state.t * pw, pad.t + ph);
    sctx.stroke();
    sctx.globalAlpha = 1;
  }
  analysisDirty = false;
}
document.querySelectorAll('[data-analysis]').forEach(
  (b) =>
    (b.onclick = () => {
      state.mode = b.dataset.analysis;
      document
        .querySelectorAll('[data-analysis]')
        .forEach((v) => v.classList.toggle('active', v === b));
      spectrum.hidden = state.mode === 'coefficients';
      $('coeffTable').hidden = state.mode !== 'coefficients';
      $('analysisCaption').textContent =
        state.mode === 'spectrum'
          ? '每柱取该频段最大振幅；亮色表示该峰值已保留。'
          : state.mode === 'signals'
            ? '绿色：x(t)；紫色：y(t)。竖线标记当前周期位置。'
            : 'k 为频率；负频率表示反向旋转，k = 0 表示平均位置。';
      resize();
    }),
);
let last = 0;
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000) || 0;
  last = now;
  if (state.playing && !state.drawing && !state.calculating && state.selected.length) {
    const duration = 10 / state.settings.speed;
    if (state.recording) {
      state.recordElapsed += dt;
      state.t = Math.min(1, state.recordElapsed / duration);
      if (state.t >= 1) {
        draw();
        stopRecording();
        state.playing = false;
        settingUI();
      }
    } else {
      state.t += (dt / duration) * state.direction;
      if (state.t > 1 || state.t < 0) {
        if (state.settings.loop) state.t = ((state.t % 1) + 1) % 1;
        else {
          state.t = Math.max(0, Math.min(1, state.t));
          state.playing = false;
          settingUI();
        }
      }
    }
    state.dirty = true;
    if (state.mode === 'signals') analysisDirty = true;
  }
  if (state.dirty) draw();
  if (analysisDirty) drawAnalysis();
  requestAnimationFrame(frame);
}
