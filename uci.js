// Speaks UCI to a Stockfish process. `post` sends a line; feed replies to `receive`.
// Searches run one at a time; `stop()` ends the current one early and drops the queue.
export class Uci {
  constructor(post) {
    this.post = post; this.queue = []; this.job = null; this.opts = {};
    this.ready = new Promise(r => (this._ready = r));
    post('uci');
  }
  receive(line) {
    if (line.startsWith('uciok')) { this.post('setoption name Hash value 32'); this.post('isready'); return; }
    if (line.startsWith('readyok')) { this._ready(); return; }
    const j = this.job;
    if (!j) return;
    if (line.startsWith('info ') && line.includes(' pv ') && !/ (lower|upper)bound/.test(line)) {
      const n = k => { const m = line.match(new RegExp(` ${k} (-?\\d+)`)); return m ? +m[1] : null; };
      const mp = n('multipv') || 1;
      j.lines[mp - 1] = { depth: n('depth'), cp: n('score cp'), mate: n('score mate'), pv: line.split(' pv ')[1].trim().split(' ') };
      if (j.onInfo && mp === 1) j.onInfo(j.lines.filter(Boolean));
    } else if (line.startsWith('bestmove')) {
      this.job = null;
      j.resolve({ best: line.split(' ')[1], lines: j.lines.filter(Boolean), stopped: j.stopped });
      this._next();
    }
  }
  set(name, value) {
    if (this.opts[name] === value) return;
    this.opts[name] = value;
    this.post(`setoption name ${name} value ${value}`);
  }
  // Scores come back from the side to move's point of view.
  search(o) {
    return new Promise(resolve => { this.queue.push({ ...o, lines: [], resolve }); this._next(); });
  }
  async _next() {
    if (this.job || !this.queue.length) return;
    const j = (this.job = this.queue.shift());
    await this.ready;
    this.set('UCI_LimitStrength', !!j.elo);
    if (j.elo) this.set('UCI_Elo', j.elo);
    this.set('MultiPV', j.multipv || 1);
    this.post(`position fen ${j.fen}`);
    this.post('go' + (j.depth ? ` depth ${j.depth}` : '') + (j.nodes ? ` nodes ${j.nodes}` : '') + (j.ms ? ` movetime ${j.ms}` : ''));
    j.sent = true;
    if (j.stopped) this.post('stop');
  }
  stop() {
    for (const q of this.queue.splice(0)) q.resolve({ best: null, lines: [], stopped: true });
    if (this.job && !this.job.stopped) { this.job.stopped = true; if (this.job.sent) this.post('stop'); }
  }
}
