// Saved games, PGN import, progress and settings.
import { Chess } from './chess.js';
import { BOTS } from './bots.js';
import { LABELS } from './review.js';
import { PHASES } from './reviewview.js';
import { avatar, icon, RANKS, FIELD } from './art.js';
import { piece } from './pieces.js';
import { setSound, play as sound } from './sound.js';
import { settings, saveSettings, allGames, saveGame, deleteGame, progress, streak, addDays } from './store.js';
import { playerName } from './play.js';
import { dropGame } from './spaced.js';
import { THEMES } from './themes.js';
import { loadLessons, openRank } from './learn.js';
import { L, T, lang, locale } from './i18n.js';
import { $, esc, pct, seg, sheet, toast, when } from './ui.js';

const outcome = g => !g.you ? { '1-0': '1–0', '0-1': '0–1', '1/2-1/2': '½–½' }[g.result] || '–' : g.result === '1/2-1/2' ? 'draw' : g.result === (g.you === 'w' ? '1-0' : '0-1') ? 'won' : g.result === '*' ? '–' : 'lost';
const outcomeText = o => ({ draw: L('Draw', 'Tablas'), won: L('Won', 'Ganada'), lost: L('Lost', 'Perdida') }[o] || o);

export function gamesView(root, ctx) {
  function draw() {
    const list = allGames(), row = g => `<li><button class="open" data-id="${esc(g.id)}">${g.kind === 'bot' ? avatar(g.bot) : `<span class="ava you">${piece(g.you || 'w', 'k')}</span>`}
      <span><strong>${esc(playerName(g, 'w'))} – ${esc(playerName(g, 'b'))}</strong><small>${g.sample ? L('Example, Paris 1858', 'Ejemplo, París 1858') : `${when(g.at)}, ${L(`${Math.ceil(g.sans.length / 2)} moves`, `${Math.ceil(g.sans.length / 2)} jugadas`)}`}${g.coach ? `, ${L('with coach', 'con entrenador')}` : ''}${g.hints ? `, ${L(`${g.hints} ${g.hints === 1 ? 'hint' : 'hints'}`, `${g.hints} ${g.hints === 1 ? 'pista' : 'pistas'}`)}` : ''}${g.takebacks ? `, ${L(`${g.takebacks} taken back`, `${g.takebacks} ${g.takebacks === 1 ? 'deshecha' : 'deshechas'}`)}` : ''}</small></span>
      <span class="end"><b class="r-${outcome(g)}">${outcomeText(outcome(g))}</b><small>${g.review ? pct(g.review[g.you || 'w'].accuracy) : L('Review', 'Revisar')}</small></span></button>${g.sample ? '' : `<button class="round" data-del="${esc(g.id)}" aria-label="${L('Delete this game', 'Borrar esta partida')}">${icon('trash')}</button>`}</li>`;
    root.innerHTML = `<div class="page"><header class="top"><h1>${L('Games', 'Partidas')}</h1><button class="btn small" data-import>${icon('plus')}${L('Import PGN', 'Importar PGN')}</button></header>
      ${list.length ? '' : `<p class="line">${L('Your finished games land here with their reviews. Until then, open the example, or import a game you played elsewhere.', 'Aquí llegan tus partidas terminadas con sus revisiones. Mientras tanto, abre el ejemplo o importa una partida que hayas jugado en otro lado.')}</p>`}
      <ul class="games">${list.map(row).join('')}${row(ctx.sample('sample'))}</ul></div>`;
  }
  draw(); ctx.onGames = draw;
  root.onclick = async e => {
    const o = e.target.closest('[data-id]'), d = e.target.closest('[data-del]');
    if (o) ctx.go('review', o.dataset.id);
    else if (d) { const v = await sheet(`<h2>${L('Delete this game?', '¿Borrar esta partida?')}</h2><p>${L('The game and its review are removed for good.', 'La partida y su revisión se borran para siempre.')}</p><button class="btn main" data-v="yes">${L('Delete', 'Borrar')}</button><button class="btn" data-v="">${L('Keep it', 'Conservarla')}</button>`); if (v) { deleteGame(d.dataset.del); dropGame(d.dataset.del); draw(); } }
    else if (e.target.closest('[data-import]')) importPgn(ctx);
  };
  return () => { ctx.onGames = null; };
}

function importPgn(ctx) {
  let you = 'w';
  sheet(`<h2>${L('Import a game', 'Importar una partida')}</h2><p>${L('Paste a PGN. In the Chess.com app, open a finished game, tap Share and copy the PGN. On Lichess, use Share and export.', 'Pega un PGN. En la app de Chess.com, abre una partida terminada, toca Compartir y copia el PGN. En Lichess, usa Compartir y exportar.')}</p>
    <textarea id="pgn" rows="7" placeholder="1. e4 e5 2. Nf3 Nc6 …" autocapitalize="off" autocorrect="off" spellcheck="false"></textarea><p class="err" role="alert"></p>
    <div class="row"><span>${L('You were', 'Jugaste con')}</span><span class="segbox">${seg('side', you, [['w', L('White', 'Blancas')], ['b', L('Black', 'Negras')], ['', L('Neither', 'Ninguna')]], L('Your color', 'Tu color'))}</span></div>
    <button class="btn main big" type="button" data-import-go>${L('Review it', 'Revisarla')}</button><button class="btn" data-v="">${L('Cancel', 'Cancelar')}</button>`, {
    onOpen(d, done) {
      const area = $('#pgn', d); area.focus(); area.oninput = () => { $('.err', d).textContent = ''; };
      d.addEventListener('click', e => {
        const s = e.target.closest('[data-seg]');
        if (s) { you = s.dataset.v; for (const b of d.querySelectorAll('[data-seg]')) b.setAttribute('aria-checked', b === s); }
        if (!e.target.closest('[data-import-go]')) return;
        const c = new Chess();
        try { c.loadPgn(area.value.trim()); } catch { $('.err', d).textContent = L('That text is not a readable PGN. Check that the whole game was copied, moves included.', 'Ese texto no es un PGN legible. Revisa que hayas copiado la partida completa, con las jugadas.'); return; }
        const sans = c.history(), h = c.getHeaders();
        if (sans.length < 2) { $('.err', d).textContent = L('There are no moves in that text.', 'No hay jugadas en ese texto.'); return; }
        const name = (v, f) => (v && v !== '?' ? v.slice(0, 40) : f);
        const g = { id: 'i' + Date.now().toString(36), at: Date.now(), kind: 'import', you: you || null, white: name(h.White, 'White'), black: name(h.Black, 'Black'), sans, startFen: h.FEN || null, result: h.Result || '*', reason: null, takebacks: 0, hints: 0, review: null };
        saveGame(g); done('ok'); ctx.go('review', g.id);
      });
    },
  });
}

export function progressView(root, ctx) {
  let lessons = null, alive = true;
  const chart = (vals, lo, hi, text) => { const pts = vals.map((a, i) => [vals.length === 1 ? 50 : i / (vals.length - 1) * 100, 100 - (a - lo) / Math.max(1, hi - lo) * 100]); return `<div class="trend"><svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true"><polyline points="${pts.map(p => p.map(x => x.toFixed(1)).join(',')).join(' ')}" vector-effect="non-scaling-stroke"/></svg>${pts.map((p, i) => (vals.length > 40 && i !== vals.length - 1 ? '' : `<i style="left:${p[0]}%;top:${p[1]}%"></i>`) + (i === pts.length - 1 ? `<b style="top:${p[1]}%">${text(vals[i])}</b>` : '')).join('')}</div>`; };
  const draw = () => {
    const all = allGames().filter(g => g.you), rev = all.filter(g => g.review), last = rev.slice(0, 20).reverse(), mean = a => a.length ? a.reduce((s, x) => s + x, 0) / a.length : null;
    const lv = mean(rev.slice(0, 10).map(g => g.review[g.you].level).filter(Boolean)), acc = last.map(g => g.review[g.you].accuracy);
    const phases = [0, 1, 2].map(i => mean(rev.slice(0, 20).map(g => g.review[g.you].phases[i]).filter(x => x != null)));
    const weak = phases.some(x => x != null) && phases.filter(x => x != null).length > 1 ? phases.indexOf(Math.min(...phases.filter(x => x != null))) : -1;
    const moves = rev.reduce((s, g) => s + g.review[g.you].moves, 0), per = k => moves ? rev.reduce((s, g) => s + g.review[g.you].counts[k], 0) / moves * 40 : 0;
    const rows = BOTS.map(b => { const g = all.filter(x => x.kind === 'bot' && x.bot === b.id), w = g.filter(x => outcome(x) === 'won').length, d = g.filter(x => outcome(x) === 'draw').length; return { b, n: g.length, w, d, l: g.length - w - d }; });
    const p = progress.puzzle, days = streak(), hist = p.hist.map(h => h[1]), learned = Object.keys(progress.lessons).length, started = learned || p.n || days || Object.keys(progress.drills).length;
    const weeks = Array.from({ length: 14 }, (_, i) => addDays(i - 13)), themes = Object.entries(progress.themes).filter(([k, v]) => v[0] >= 5 && THEMES[k] && THEMES[k].daily !== false).map(([k, v]) => [k, v[1] / v[0], v[0]]).sort((a, b) => a[1] - b[1]);
    root.innerHTML = `<div class="page"><header class="top"><h1>${L('Progress', 'Progreso')}</h1></header>
      ${!rev.length && !started ? `<p class="line">${L('Finish a game and review it, take a lesson or solve some puzzles. Everything you do builds up here.', 'Termina una partida y revísala, toma una lección o resuelve problemas. Todo lo que hagas se va sumando aquí.')}</p><button class="btn main" data-go="home">${L('Pick an opponent', 'Elegir rival')}</button><button class="btn" data-go="learn">${L('Take a lesson', 'Tomar una lección')}</button>` : ''}
      ${started ? `<section><h2>${L('Training', 'Entrenamiento')}</h2><div class="heat" role="img" aria-label="${L(`${days} days in a row`, `${days} días seguidos`)}">${weeks.map(k => { const n = progress.days[k] || 0; return `<i class="${n > 9 ? 'h3' : n > 3 ? 'h2' : n ? 'h1' : ''}">${+k.slice(8)}</i>`; }).join('')}</div>
        <p class="line">${days ? L(`${days} ${days === 1 ? 'day' : 'days'} in a row.`, `${days} ${days === 1 ? 'día' : 'días'} seguidos.`.replace('1 día seguidos', '1 día')) : L('No streak right now. One lesson or puzzle starts it.', 'Sin racha por ahora. Una lección o un problema la empieza.')}</p>
        ${lessons ? `<div class="ranks">${RANKS.map(r => { const l = lessons.filter(x => x.rank === r.id), n = l.filter(x => progress.lessons[x.id]).length, ok = (progress.tests[r.id] || 0) >= 8; return `<div>${avatar(r.host)}<span><strong>${T(r.name)}</strong><span class="ph"><i style="width:${ok ? 100 : n / l.length * 100}%;background:${FIELD[r.host] === '#241838' ? '#d6f24a' : FIELD[r.host]}"></i><b>${n} / ${l.length}</b></span></span>${ok ? `<span class="medal">${icon('medal')}</span>` : '<span></span>'}</div>`; }).join('')}</div>` : ''}</section>` : ''}
      ${p.n ? `<div class="cols"><section><h2>${L('Puzzle rating', 'Nivel en problemas')}</h2><section class="big"><div><b>${Math.round(p.r)}</b><span>${p.best ? L(`best so far: ${p.best}`, `mejor hasta ahora: ${p.best}`) : L('still settling', 'todavía se ajusta')}</span></div><div><b>${Math.round(p.ok / p.n * 100)}%</b><span>${L(`of ${p.n} solved at the first try`, `de ${p.n} resueltos al primer intento`)}</span></div></section>${hist.length > 1 ? chart(hist, Math.min(...hist) - 40, Math.max(...hist) + 40, x => Math.round(x)) : ''}</section>
        ${themes.length > 1 ? `<section><h2>${L('Themes to work on', 'Temas por trabajar')}</h2><div class="phases one">${themes.slice(0, 5).map(([k, v, n]) => `<div class="${v < 0.5 ? 'weak' : ''}"><span>${esc(T(THEMES[k].name))}</span><span class="ph"><i style="width:${v * 100}%"></i><b>${Math.round(v * 100)}%</b></span></div>`).join('')}</div></section>` : ''}</div>` : ''}
      ${rev.length ? `<section class="big"><div><b>${lv ? Math.round(lv / 50) * 50 : '–'}</b><span>${L(`estimated level, last ${Math.min(10, rev.length)} reviewed ${rev.length === 1 ? 'game' : 'games'}`, `nivel estimado, ${rev.length === 1 ? 'última partida revisada' : `últimas ${Math.min(10, rev.length)} partidas revisadas`}`)}</span></div><div><b>${pct(mean(acc))}</b><span>${L('average accuracy', 'precisión promedio')}</span></div></section>
      <div class="cols"><section><h2>${L('Accuracy, game by game', 'Precisión, partida por partida')}</h2>${chart(acc, Math.min(60, ...acc) - 5, 100, pct)}
      <h2>${L('By phase', 'Por fase')}</h2><div class="phases one">${PHASES.map((t, i) => `<div class="${i === weak ? 'weak' : ''}"><span>${T(t)}</span>${phases[i] == null ? `<span class="dim">${L('No data yet', 'Sin datos')}</span>` : `<span class="ph"><i style="width:${phases[i]}%"></i><b>${Math.round(phases[i])}</b></span>`}</div>`).join('')}</div>
      ${weak >= 0 ? `<p class="line">${[L('Your opening costs you the most right now.', 'La apertura es lo que más te cuesta ahora.'), L('Your middlegame costs you the most right now.', 'El medio juego es lo que más te cuesta ahora.'), L('Your endgame costs you the most right now.', 'El final es lo que más te cuesta ahora.')][weak]}</p>` : ''}</section>
      <section><h2>${L('In a typical 40-move game', 'En una partida típica de 40 jugadas')}</h2><div class="labels one">${['brilliant', 'great', 'best', 'inaccuracy', 'mistake', 'miss', 'blunder'].map(k => `<div><i class="mark l-${k}">${LABELS[k].mark}</i><span>${T(LABELS[k].name)}</span><b class="t-${k}">${per(k).toFixed(1)}</b></div>`).join('')}</div></section></div>` : ''}
      ${all.length ? `<section><h2>${L('Against each opponent', 'Contra cada rival')}</h2><div class="vs">${rows.map(r => `<div>${avatar(r.b.id)}<span>${r.b.name}</span>${r.n ? `<span class="wdl"><i class="w" style="flex:${r.w}"></i><i class="d" style="flex:${r.d}"></i><i class="l" style="flex:${r.l}"></i></span><small>${L(`${r.w} won, ${r.d} drawn, ${r.l} lost`, `${r.w} ganadas, ${r.d} tablas, ${r.l} perdidas`)}</small>` : `<small class="dim none">${L('Not played', 'Sin jugar')}</small>`}</div>`).join('')}</div></section>` : ''}</div>`;
  };
  draw(); ctx.onGames = draw; root.onclick = null;
  loadLessons().then(l => { lessons = l; if (alive) draw(); }).catch(() => {});
  return () => { alive = false; ctx.onGames = null; };
}

// `redraw` runs after the language or the notation changed.
export function openSettings(redraw) {
  const sw = (k, t, sub) => `<label class="sw"><span><strong>${t}</strong><small>${sub}</small></span><input type="checkbox" id="set-${k}" ${settings[k] ? 'checked' : ''}></label>`;
  let changed = false;
  const html = () => `<h2>${L('Settings', 'Ajustes')}</h2>
    <div class="row"><span>${L('Language', 'Idioma')}</span>${seg('lang', lang(), [['en', 'English'], ['es', 'Español']], L('Language', 'Idioma'))}</div>
    <div class="row"><span>${L('Moves', 'Jugadas')}</span>${seg('notation', settings.notation, [['letters', L('Letters: Nf3', 'Letras: Cf3')], ['symbols', L('Pieces: ♘f3', 'Piezas: ♘f3')]], L('How moves are written', 'Cómo se escriben las jugadas'))}</div>
    ${sw('sound', L('Sound', 'Sonido'), L('Clicks for moves, captures and checks', 'Golpes de madera en jugadas, capturas y jaques'))}${sw('dots', L('Show legal moves', 'Mostrar jugadas legales'), L('Dots on the squares a piece can reach', 'Puntos en las casillas a las que puede ir una pieza'))}${sw('queen', L('Always promote to a queen', 'Coronar siempre dama'), L('Skips the choice when a pawn gets there', 'Sin preguntar cuando un peón llega al final'))}
    <div class="row"><span>${L('Review', 'Revisión')}</span>${seg('depth', String(settings.depth), [['11', L('Quick', 'Rápida')], ['14', L('Standard', 'Normal')], ['18', L('Deep', 'Profunda')]], L('Review depth', 'Profundidad de la revisión'))}</div>
    <p class="dim small">${L('Engine: Stockfish 18 (GPLv3), running on this device. Puzzles and opening names: Lichess (CC0); puzzle selection from Personal Puzzles by Guido Gößling. Pieces: Cburnett and Rfc1394 (CC BY-SA 3.0), recolored.', 'Motor: Stockfish 18 (GPLv3), corre en este dispositivo. Problemas y nombres de aperturas: Lichess (CC0); selección de problemas de Personal Puzzles, de Guido Gößling. Piezas: Cburnett y Rfc1394 (CC BY-SA 3.0), recoloreadas.')}</p><button class="btn main" data-v="ok">${L('Done', 'Listo')}</button>`;
  return sheet(html(), {
    onOpen(d) {
      d.addEventListener('change', e => { const k = e.target.id.replace('set-', ''); if (!k) return; saveSettings({ [k]: e.target.checked }); if (k === 'sound') setSound(e.target.checked); });
      d.addEventListener('click', e => {
        const s = e.target.closest('[data-seg]'); if (!s) return; const k = s.dataset.seg;
        saveSettings({ [k]: k === 'depth' ? +s.dataset.v : s.dataset.v });
        if (k === 'depth') { for (const b of d.querySelectorAll('[data-seg=depth]')) b.setAttribute('aria-checked', b === s); return; }
        changed = true; d.innerHTML = html(); redraw?.();
      });
    },
  }).then(() => changed);
}
