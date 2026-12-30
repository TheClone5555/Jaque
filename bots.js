// The eight opponents.
//
// Levels 1-4 are weaker than Stockfish can go on its own (its floor is 1320), so they
// look only a move or so ahead, misjudge every position by a random amount (`fog`, in
// centipawns) and now and then play without looking at all (`slip`).
// Levels 5-7 use Stockfish's own strength limiter. Level 8 is Stockfish unrestricted.

export const BOTS = [
  { id: 'pip',   level: 1, name: 'Pip',   elo: 200,  depth: 1, fog: 310, slip: 0.18, mateBlind: 0.6,
    line: ['Just learned how the knight moves. Leaves pieces hanging most games.', 'Apenas aprendió cómo mueve el caballo. Deja piezas colgando en casi todas las partidas.'] },
  { id: 'tilo',  level: 2, name: 'Tilo',  elo: 450,  depth: 1, fog: 200, slip: 0.10, mateBlind: 0.4,
    line: ['Grabs what is free, then forgets to look at your reply.', 'Se come todo lo gratis y olvida mirar tu respuesta.'] },
  { id: 'mara',  level: 3, name: 'Mara',  elo: 750,  depth: 2, fog: 165, slip: 0.05, mateBlind: 0.2,
    line: ['Knows a few openings and spots simple threats. Slips under pressure.', 'Conoce algunas aperturas y ve amenazas sencillas. Falla bajo presión.'] },
  { id: 'bruno', level: 4, name: 'Bruno', elo: 1050, depth: 3, fog: 112, slip: 0.03, mateBlind: 0.05,
    line: ['Solid club beginner. You have to earn the win.', 'Principiante sólido de club. La victoria hay que ganársela.'] },
  { id: 'vera',  level: 5, name: 'Vera',  elo: 1400, uciElo: 1320, ms: 350,
    line: ['Punishes loose pieces and sees two-move tactics.', 'Castiga las piezas sueltas y ve táctica de dos jugadas.'] },
  { id: 'iker',  level: 6, name: 'Iker',  elo: 1800, uciElo: 1800, ms: 500,
    line: ['Strong club player. Small mistakes start to cost you.', 'Jugador fuerte de club. Los errores pequeños empiezan a costar.'] },
  { id: 'sable', level: 7, name: 'Sable', elo: 2200, uciElo: 2450, ms: 800,
    line: ['Master strength. Rarely gives you a second chance.', 'Fuerza de maestro. Casi nunca da una segunda oportunidad.'] },
  { id: 'atlas', level: 8, name: 'Atlas', elo: 3000, full: true, ms: 1200,
    line: ['Full-strength Stockfish. Stronger than any human.', 'Stockfish a plena potencia. Más fuerte que cualquier humano.'] },
];
export const botById = id => BOTS.find(b => b.id === id) || null;

const gauss = () => Math.sqrt(-2 * Math.log(1 - Math.random())) * Math.cos(2 * Math.PI * Math.random());
const pick = a => a[Math.floor(Math.random() * a.length)];
const toCp = l => l.mate != null ? (l.mate > 0 ? 3000 - l.mate * 10 : -3000 - l.mate * 10) : Math.max(-2500, Math.min(2500, l.cp));

// Returns the bot's move in UCI form, such as "e2e4" or "e7e8q".
export async function botMove(engine, chess, bot, book) {
  const fen = chess.fen(), legal = chess.moves({ verbose: true });
  if (legal.length === 1) return legal[0].lan;

  // A little opening variety: any sound book move for the first few moves.
  if (book && bot.level >= 3 && chess.history().length < 10) {
    const known = legal.filter(m => book.has(m.after));
    if (known.length) {
      const r = await engine.search({ fen, depth: 9, multipv: 8 });
      const best = toCp(r.lines[0]);
      const ok = r.lines.filter(l => best - toCp(l) <= 45 && known.some(m => m.lan === l.pv[0]));
      if (ok.length) return pick(ok).pv[0];
    }
  }

  if (bot.full) return (await engine.search({ fen, ms: bot.ms })).best;
  if (bot.uciElo) return (await engine.search({ fen, ms: bot.ms, elo: bot.uciElo, depth: 18 })).best;

  if (Math.random() < bot.slip) return pick(legal).lan;
  const r = await engine.search({ fen, depth: bot.depth, multipv: legal.length });
  const mate = r.lines.find(l => l.mate === 1);
  if (mate && Math.random() > bot.mateBlind) return mate.pv[0];
  let top = null, topScore = -Infinity;
  for (const l of r.lines) {
    if (l.mate === 1 && mate) continue; // it just missed this one
    const s = toCp(l) + gauss() * bot.fog;
    if (s > topScore) { topScore = s; top = l; }
  }
  return (top || r.lines[0]).pv[0];
}
