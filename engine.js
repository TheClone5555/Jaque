// Runs Stockfish in a Web Worker. The engine is one file of about 7 MB; it is handed to
// the worker as bytes, so it needs no server and no special response headers.
import { Uci } from './uci.js';

const PRELUDE = `
self.onmessage = e => {
  const bytes = e.data.wasm;
  self.fetch = () => Promise.resolve(new Response(bytes, { headers: { 'Content-Type': 'application/wasm' } }));
  self.onmessage = null;
  try { boot(); postMessage('booted'); } catch (err) { postMessage('failed ' + err.message); }
};
self.addEventListener('unhandledrejection', e => postMessage('failed ' + (e.reason && e.reason.message || e.reason)));
self.addEventListener('error', e => postMessage('failed ' + e.message));
function boot() {
`;

async function bytesOf(url, total, onProgress) {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`Could not load ${url} (${res.status})`);
  if (!res.body) return res.arrayBuffer();
  const reader = res.body.getReader(), parts = []; let got = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    parts.push(value); got += value.length;
    onProgress(Math.min(1, got / total));
  }
  return new Blob(parts).arrayBuffer();
}

let loading = null;
export const engineState = { progress: 0, ready: false, error: null };
const listeners = new Set();
export const onEngine = fn => { listeners.add(fn); return () => listeners.delete(fn); };
const tell = () => listeners.forEach(f => f(engineState));

async function start() {
  const [code, wasm] = await Promise.all([
    fetch('engine/stockfish.js').then(r => { if (!r.ok) throw new Error('Could not load the engine script'); return r.text(); }),
    bytesOf('engine/stockfish.wasm', 7295411, p => { engineState.progress = p; tell(); }),
  ]);
  const url = URL.createObjectURL(new Blob([PRELUDE, code, '\n}'], { type: 'text/javascript' }));
  const worker = new Worker(url);
  return new Promise((resolve, reject) => {
    let uci = null;
    worker.onerror = e => reject(new Error(e.message || 'The engine worker could not start'));
    worker.onmessage = e => {
      const line = String(e.data);
      if (line === 'booted') {
        uci = new Uci(l => worker.postMessage(l));
        uci.ready.then(() => { URL.revokeObjectURL(url); resolve(uci); });
      } else if (line.startsWith('failed ')) reject(new Error(line.slice(7)));
      else uci?.receive(line);
    };
    worker.postMessage({ wasm }, [wasm]);
  });
}

// Loads once; every caller gets the same engine. A failed load can be tried again.
export function getEngine() {
  if (!loading) {
    engineState.error = null;
    loading = start().then(
      u => { engineState.ready = true; tell(); return u; },
      err => { loading = null; engineState.error = err.message; tell(); throw err; });
  }
  return loading;
}
