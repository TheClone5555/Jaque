// Saved games, PGN import, progress and settings.
import { Chess } from './chess.js';
import { BOTS } from './bots.js';
import { LABELS } from './review.js';
import { avatar, icon } from './art.js';
import { piece } from './pieces.js';
import { setSound } from './sound.js';
import { settings, saveSettings, allGames, saveGame, deleteGame } from './store.js';
import { $, esc, pct, seg, sheet, toast, when } from './ui.js';

const outcome = g => !g.you ? { '1-0': '1–0', '0-1': '0–1', '1/2-1/2': '½–½' }[g.result] || '–' : g.result === '1/2-1/2' ? 'Draw' : g.result === (g.you === 'w' ? '1-0' : '0-1') ? 'Won' : g.result === '*' ? '–' : 'Lost';

export function gamesView(root, ctx) {
  function draw() {
    const list = allGames(), row = g => `<li><button class="open" data-id="${esc(g.id)}">${g.kind === 'bot' ? avatar(g.bot) : `<span class="ava you">${piece(g.you || 'w', 'k')}</span>`}
      <span><strong>${g.kind === 'bot' ? `${g.white === 'You' ? 'You' : esc(g.white)} – ${g.black === 'You' ? 'You' : esc(g.black)}` : `${esc(g.white)} – ${esc(g.black)}`}</strong><small>${g.sample ? 'Example, Paris 1858' : `${when(g.at)}, ${Math.ceil(g.sans.length / 2)} moves`}${g.hints ? `, ${g.hints} ${g.hints === 1 ? 'hint' : 'hints'}` : ''}${g.takebacks ? `, ${g.takebacks} taken back` : ''}</small></span>
      <span class="end"><b class="r-${outcome(g)}">${outcome(g)}</b><small>${g.review ? pct(g.review[g.you || 'w'].accuracy) : 'Review'}</small></span></button>${g.sample ? '' : `<button class="round" data-del="${esc(g.id)}" aria-label="Delete this game">${icon('trash')}</button>`}</li>`;
    root.innerHTML = `<div class="page"><header class="top"><h1>Games</h1><button class="btn small" data-import>${icon('plus')}Import PGN</button></header>
      ${list.length ? '' : '<p class="line">Your finished games land here with their reviews. Until then, open the example, or import a game you played elsewhere.</p>'}
      <ul class="games">${list.map(row).join('')}${row(ctx.sample('sample'))}</ul></div>`;
  }
  draw(); ctx.onGames = draw;
  root.onclick = async e => {
    const o = e.target.closest('[data-id]'), d = e.target.closest('[data-del]');
    if (o) ctx.go('review', o.dataset.id);
    else if (d) { const v = await sheet('<h2>Delete this game?</h2><p>The game and its review are removed for good.</p><button class="btn main" data-v="yes">Delete</button><button class="btn" data-v="">Keep it</button>'); if (v) { deleteGame(d.dataset.del); draw(); } }
    else if (e.target.closest('[data-import]')) importPgn(ctx);
  };
  return () => { ctx.onGames = null; };
}

function importPgn(ctx) {
  let you = 'w';
  sheet(`<h2>Import a game</h2><p>Paste a PGN. In the Chess.com app, open a finished game, tap Share and copy the PGN. On Lichess, use Share and export.</p>
    <textarea id="pgn" rows="7" placeholder="1. e4 e5 2. Nf3 Nc6 …" autocapitalize="off" autocorrect="off" spellcheck="false"></textarea><p class="err" role="alert"></p>
    <div class="row"><span>You were</span><span class="segbox">${seg('side', you, [['w', 'White'], ['b', 'Black'], ['', 'Neither']])}</span></div>
    <button class="btn main big" type="button" data-import-go>Review it</button><button class="btn" data-v="">Cancel</button>`, {
    onOpen(d, done) {
      const area = $('#pgn', d); area.focus(); area.oninput = () => { $('.err', d).textContent = ''; };
      d.addEventListener('click', e => {
        const s = e.target.closest('[data-seg]');
        if (s) { you = s.dataset.v; for (const b of d.querySelectorAll('[data-seg]')) b.setAttribute('aria-checked', b === s); }
        if (!e.target.closest('[data-import-go]')) return;
        const c = new Chess();
        try { c.loadPgn(area.value.trim()); } catch { $('.err', d).textContent = 'That text is not a readable PGN. Check that the whole game was copied, moves included.'; return; }
        const sans = c.history(), h = c.getHeaders();
        if (sans.length < 2) { $('.err', d).textContent = 'There are no moves in that text.'; return; }
        const name = (v, f) => (v && v !== '?' ? v.slice(0, 40) : f);
        const g = { id: 'i' + Date.now().toString(36), at: Date.now(), kind: 'import', you: you || null, white: name(h.White, 'White'), black: name(h.Black, 'Black'), sans, startFen: h.FEN || null, result: h.Result || '*', reason: null, takebacks: 0, hints: 0, review: null };
        saveGame(g); done('ok'); ctx.go('review', g.id);
      });
    },
  });
}

export function progressView(root, ctx) {
  const draw = () => {
    const all = allGames().filter(g => g.you), rev = all.filter(g => g.review), last = rev.slice(0, 20).reverse(), mean = a => a.length ? a.reduce((s, x) => s + x, 0) / a.length : null;
    const lv = mean(rev.slice(0, 10).map(g => g.review[g.you].level).filter(Boolean)), acc = last.map(g => g.review[g.you].accuracy);
    const phases = [0, 1, 2].map(i => mean(rev.slice(0, 20).map(g => g.review[g.you].phases[i]).filter(x => x != null)));
    const weak = phases.some(x => x != null) && phases.filter(x => x != null).length > 1 ? phases.indexOf(Math.min(...phases.filter(x => x != null))) : -1;
    const moves = rev.reduce((s, g) => s + g.review[g.you].moves, 0), per = k => moves ? rev.reduce((s, g) => s + g.review[g.you].counts[k], 0) / moves * 40 : 0;
    const lo = Math.min(60, ...acc) - 5, pts = acc.map((a, i) => [acc.length === 1 ? 50 : i / (acc.length - 1) * 100, 100 - (a - lo) / (100 - lo) * 100]);
    const rows = BOTS.map(b => { const g = all.filter(x => x.kind === 'bot' && x.bot === b.id), w = g.filter(x => outcome(x) === 'Won').length, d = g.filter(x => outcome(x) === 'Draw').length; return { b, n: g.length, w, d, l: g.length - w - d }; });
    root.innerHTML = `<div class="page"><header class="top"><h1>Progress</h1></header>${!rev.length ? `<p class="line">Finish a game and review it. Your accuracy, your weakest phase and your record against each opponent build up here.</p><button class="btn main" data-go="home">Pick an opponent</button>` : `
      <section class="big"><div><b>${lv ? Math.round(lv / 50) * 50 : '–'}</b><span>estimated level, last ${Math.min(10, rev.length)} reviewed ${rev.length === 1 ? 'game' : 'games'}</span></div><div><b>${pct(mean(acc))}</b><span>average accuracy</span></div></section>
      <div class="cols"><section><h2>Accuracy, game by game</h2><div class="trend"><svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true"><polyline points="${pts.map(p => p.map(x => x.toFixed(1)).join(',')).join(' ')}" vector-effect="non-scaling-stroke"/></svg>${pts.map((p, i) => `<i style="left:${p[0]}%;top:${p[1]}%"></i>${i === pts.length - 1 ? `<b style="top:${p[1]}%">${pct(acc[i])}</b>` : ''}`).join('')}</div>
      <h2>By phase</h2><div class="phases one">${['Opening', 'Middlegame', 'Endgame'].map((t, i) => `<div class="${i === weak ? 'weak' : ''}"><span>${t}</span>${phases[i] == null ? '<span class="dim">No data yet</span>' : `<span class="ph"><i style="width:${phases[i]}%"></i><b>${Math.round(phases[i])}</b></span>`}</div>`).join('')}</div>
      ${weak >= 0 ? `<p class="line">Your ${['opening', 'middlegame', 'endgame'][weak]} costs you the most right now.</p>` : ''}</section>
      <section><h2>In a typical 40-move game</h2><div class="labels one">${['brilliant', 'great', 'best', 'inaccuracy', 'mistake', 'miss', 'blunder'].map(k => `<div><i class="mark l-${k}">${LABELS[k].mark}</i><span>${LABELS[k].name}</span><b class="t-${k}">${per(k).toFixed(1)}</b></div>`).join('')}</div></section></div>`}
      ${all.length ? `<section><h2>Against each opponent</h2><div class="vs">${rows.map(r => `<div>${avatar(r.b.id)}<span>${r.b.name}</span>${r.n ? `<span class="wdl"><i class="w" style="flex:${r.w}"></i><i class="d" style="flex:${r.d}"></i><i class="l" style="flex:${r.l}"></i></span><small>${r.w} won, ${r.d} drawn, ${r.l} lost</small>` : '<small class="dim none">Not played</small>'}</div>`).join('')}</div></section>` : ''}</div>`;
  };
  draw(); ctx.onGames = draw; root.onclick = null;
  return () => { ctx.onGames = null; };
}

export function openSettings() {
  const sw = (k, t, sub) => `<label class="sw"><span><strong>${t}</strong><small>${sub}</small></span><input type="checkbox" id="set-${k}" ${settings[k] ? 'checked' : ''}></label>`;
  return sheet(`<h2>Settings</h2>${sw('sound', 'Sound', 'Clicks for moves, captures and checks')}${sw('dots', 'Show legal moves', 'Dots on the squares a piece can reach')}${sw('queen', 'Always promote to a queen', 'Skips the choice when a pawn gets there')}
    <div class="row"><span>Review depth</span>${seg('depth', String(settings.depth), [['11', 'Quick'], ['14', 'Standard'], ['18', 'Deep']])}</div>
    <p class="dim small">Engine: Stockfish 18 (GPLv3), running on this device. Opening names: Lichess (CC0). Pieces: Cburnett and Rfc1394 (CC BY-SA 3.0), recolored.</p><button class="btn main" data-v="ok">Done</button>`, {
    onOpen(d) {
      d.addEventListener('change', e => { const k = e.target.id.replace('set-', ''); saveSettings({ [k]: e.target.checked }); if (k === 'sound') setSound(e.target.checked); });
      d.addEventListener('click', e => { const s = e.target.closest('[data-seg]'); if (!s) return; saveSettings({ depth: +s.dataset.v }); for (const b of d.querySelectorAll('[data-seg]')) b.setAttribute('aria-checked', b === s); });
    },
  });
}
