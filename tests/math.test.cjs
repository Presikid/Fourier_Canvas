const test = require('node:test');
const assert = require('node:assert/strict');
const F = require('../math.js');
const near = (a, b, e = 1e-9) => assert.ok(Math.abs(a - b) < e, `${a} ≠ ${b}`);
test('complex FFT matches an independent discrete Fourier sum', () => {
  const n = 16,
    points = Array.from({ length: n }, (_, j) => ({
      x: Math.sin(j * 1.7) + j / 10,
      y: Math.cos(j * 0.6) - j / 12,
    })),
    cs = F.coefficients(points);
  for (const c of cs) {
    let re = 0,
      im = 0;
    points.forEach((p, j) => {
      const t = (-F.TAU * c.freq * j) / n;
      re += p.x * Math.cos(t) - p.y * Math.sin(t);
      im += p.x * Math.sin(t) + p.y * Math.cos(t);
    });
    near(c.re, re / n);
    near(c.im, im / n);
  }
});
test('full reconstruction agrees with original points for all supported resolutions', () => {
  for (const n of [128, 256, 512, 1024, 2048, 4096]) {
    const ps = Array.from({ length: n }, (_, j) => ({
      x: 80 * Math.cos((F.TAU * 3 * j) / n) + 10 * Math.sin((F.TAU * 17 * j) / n),
      y: 60 * Math.sin((F.TAU * 7 * j) / n) + 6,
    }));
    const cs = F.coefficients(ps),
      r = F.reconstruct(cs, n);
    r.forEach((p, j) => {
      near(p.x, ps[j].x, 1e-8);
      near(p.y, ps[j].y, 1e-8);
    });
  }
});
test('a complex circle has the expected signed frequency, amplitude and translation', () => {
  for (const k of [-5, 5]) {
    const ps = Array.from({ length: 128 }, (_, j) => ({
      x: 12 + 30 * Math.cos((F.TAU * k * j) / 128),
      y: -4 + 30 * Math.sin((F.TAU * k * j) / 128),
    }));
    const cs = F.coefficients(ps),
      dominant = F.order(cs)[0];
    assert.equal(dominant.freq, k);
    near(dominant.amp, 30);
    const dc = cs.find((c) => c.freq === 0);
    near(dc.re, 12);
    near(dc.im, -4);
  }
});
test('Parseval RMS equals independently measured truncation error', () => {
  const ps = Array.from({ length: 256 }, (_, j) => ({
      x: Math.sin(j * 0.23) * 42 + Math.cos(j * 0.04) * 17,
      y: Math.cos(j * 0.13) * 31,
    })),
    cs = F.coefficients(ps),
    selected = F.order(cs).slice(0, 12),
    rec = F.reconstruct(selected, ps.length),
    rms = Math.sqrt(
      ps.reduce((s, p, j) => s + (p.x - rec[j].x) ** 2 + (p.y - rec[j].y) ** 2, 0) / ps.length,
    );
  near(F.metrics(cs, selected).rms, rms);
});
test('arc length resampling follows actual lengths and identifies pen lifts', () => {
  const single = F.resample(
    [
      [
        { x: 0, y: 0 },
        { x: 3, y: 0 },
        { x: 3, y: 4 },
      ],
    ],
    12,
    false,
  );
  near(single.length, 12);
  assert.deepEqual(single.points[3], { x: 3, y: 0 });
  assert.equal(single.pen[7], false);
  const multi = F.resample(
    [
      [
        { x: 0, y: 0 },
        { x: 2, y: 0 },
      ],
      [
        { x: 10, y: 0 },
        { x: 12, y: 0 },
      ],
    ],
    24,
    true,
  );
  assert.equal(multi.pen.filter(Boolean).length, 4);
  assert.ok(multi.pen.some((v) => !v));
});
test('normalization is translation and uniform-scale invariant', () => {
  const a = [
      [
        { x: 3, y: 8 },
        { x: 13, y: 18 },
        { x: 8, y: 20 },
      ],
    ],
    b = a.map((s) => s.map((p) => ({ x: p.x * 3 + 9, y: p.y * 3 - 20 })));
  const na = F.normalize(a),
    nb = F.normalize(b);
  na[0].forEach((p, i) => {
    near(p.x, nb[0][i].x);
    near(p.y, nb[0][i].y);
  });
});
test('invalid FFT lengths and degenerate curves are rejected', () => {
  assert.throws(() => F.fft([1, 2, 3], [0, 0, 0]));
  assert.throws(() => F.resample([], 128));
  assert.throws(() =>
    F.resample(
      [
        [
          { x: 1, y: 1 },
          { x: 1, y: 1 },
        ],
      ],
      128,
    ),
  );
});
test('display simplification preserves pen transitions and endpoints', () => {
  const n = 100000,
    pen = Array.from(
      { length: n },
      (_, i) => !((i >= 501 && i < 503) || (i >= 60000 && i < 61000)),
    ),
    indices = F.displayIndices(n, pen);
  assert.equal(indices[0], 0);
  assert.equal(indices.at(-1), n - 1);
  assert.ok(indices.length < 6100);
  for (const i of [500, 501, 502, 503, 504, 59999, 60000, 60001, 60999, 61000, 61001])
    assert.ok(indices.includes(i), String(i));
});
test('262144-point FFT retains analytically known signed frequencies', () => {
  const n = 262144,
    k = -17003,
    points = Array.from({ length: n }, (_, i) => ({
      x: 8 + 12 * Math.cos((F.TAU * k * i) / n),
      y: -2 + 12 * Math.sin((F.TAU * k * i) / n),
    })),
    cs = F.coefficients(points),
    dominant = cs[(k + n) % n];
  near(dominant.re, 12, 1e-8);
  near(dominant.im, 0, 1e-8);
  near(cs[0].re, 8, 1e-8);
  near(cs[0].im, -2, 1e-8);
  const restored = F.reconstruct([dominant, cs[0]], n);
  for (const j of [0, 1, 12345, 131071, 262143]) {
    near(restored[j].x, points[j].x, 1e-8);
    near(restored[j].y, points[j].y, 1e-8);
  }
});
