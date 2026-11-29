// Exercise the actual browser-worker source with real transferable buffers in a Node worker.
const test = require('node:test'),
  assert = require('node:assert/strict'),
  path = require('node:path'),
  { Worker } = require('node:worker_threads');
function worker() {
  return new Worker(
    `const fs=require('node:fs'),vm=require('node:vm'),{parentPort,workerData}=require('node:worker_threads');global.self=global;global.importScripts=()=>vm.runInThisContext(fs.readFileSync(workerData+'/math.js','utf8'));global.postMessage=(data,transfers)=>parentPort.postMessage(data,transfers);vm.runInThisContext(fs.readFileSync(workerData+'/transform-worker.js','utf8'));parentPort.on('message',data=>self.onmessage({data}));parentPort.postMessage({ready:true});`,
    { eval: true, workerData: path.resolve(__dirname, '..') },
  );
}
function reply(w) {
  return new Promise((resolve, reject) => {
    w.once('message', resolve);
    w.once('error', reject);
  });
}
test(
  'real worker computes 131072 and 262144 points while main-thread heartbeat continues, then exports without detached-buffer errors',
  { timeout: 20000 },
  async () => {
    const w = worker();
    try {
      await reply(w);
      const strokes = [
        [
          { x: 0, y: 0 },
          { x: 200, y: 0 },
          { x: 200, y: 200 },
          { x: 0, y: 200 },
          { x: 0, y: 0 },
        ],
      ];
      for (const n of [131072, 262144]) {
        let ticks = 0;
        const timer = setInterval(() => ticks++, 2);
        const pending = reply(w);
        w.postMessage({
          id: n,
          type: 'analyze',
          n,
          strokes,
          closed: true,
          settings: { sort: 'amplitude', harmonics: n, autoEnergy: false },
        });
        const result = await pending;
        clearInterval(timer);
        assert.equal(result.error, undefined);
        assert.ok(ticks > 1, 'main event loop must remain active');
        assert.equal(result.result.samples.length, n * 2);
        assert.equal(result.result.coefficients.length, n * 5);
        assert.equal(result.result.selectedIndices.length, n);
        assert.equal(result.result.metrics.rms, 0);
        const selection = reply(w);
        w.postMessage({
          id: n + 1,
          type: 'select',
          settings: { sort: 'frequency', harmonics: 128 },
        });
        const selected = await selection;
        assert.equal(selected.result.selectedIndices.length, 128);
        assert.equal(selected.result.coefficients, undefined);
        assert.ok(Number.isFinite(selected.result.metrics.rms));
        console.log('background transform', n, 'main-thread ticks', ticks);
      }
      const pending = reply(w);
      w.postMessage({ id: 3, type: 'export', kind: 'csv', style: {} });
      const file = await pending;
      assert.equal(file.error, undefined);
      const csv = new TextDecoder().decode(file.bytes);
      assert.equal(csv.split('\n').length, 262145);
      assert.match(csv, /frequency,real,imaginary/);
    } finally {
      await w.terminate();
    }
  },
);
