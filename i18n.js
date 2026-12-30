// Everything that depends on the language: L('English', 'Spanish') picks the right text,
// san() writes moves with the reader's piece letters, rich() formats lesson texts.
import { settings } from './store.js';

const phone = () => String(globalThis.navigator?.languages?.[0] || globalThis.navigator?.language || 'en').toLowerCase().startsWith('es') ? 'es' : 'en';
export const lang = () => (settings.lang === 'es' || settings.lang === 'en' ? settings.lang : phone());
export const es = () => lang() === 'es';
export const L = (en, sp) => (es() ? sp : en);
export const T = pair => (Array.isArray(pair) ? pair[es() ? 1 : 0] : pair ?? ''); // [English, Spanish]

// ---- Moves ----------------------------------------------------------------------
const LETTERS = { K: 'R', Q: 'D', R: 'T', B: 'A', N: 'C' }, SYMBOLS = { K: '♔', Q: '♕', R: '♖', B: '♗', N: '♘' };
export const san = s => !s ? '' : settings.notation === 'symbols' ? s.replace(/[KQRBN]/g, c => SYMBOLS[c]) : es() ? s.replace(/[KQRBN]/g, c => LETTERS[c]) : s;

const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
// {Nf3} is a move, **word** is bold.
export const rich = s => esc(s).replace(/\{([^}]+)\}/g, (_, m) => `<b class="mv">${san(m)}</b>`).replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>');

const PIECES = { p: ['pawn', 'peón'], n: ['knight', 'caballo'], b: ['bishop', 'alfil'], r: ['rook', 'torre'], q: ['queen', 'dama'], k: ['king', 'rey'] };
export const pieceName = t => T(PIECES[t]);
const FEM = { r: 1, q: 1 };
export const thePiece = t => (es() ? (FEM[t] ? 'la ' : 'el ') + PIECES[t][1] : 'the ' + PIECES[t][0]);
export const toPiece = t => (es() ? (FEM[t] ? 'a la ' : 'al ') + PIECES[t][1] : 'the ' + PIECES[t][0]);
export const ofPiece = t => (es() ? (FEM[t] ? 'de la ' : 'del ') + PIECES[t][1] : 'of the ' + PIECES[t][0]);
export const colorName = c => (c === 'w' ? L('White', 'Blancas') : L('Black', 'Negras'));
export const locale = () => (es() ? 'es-MX' : 'en');

// ---- Opening names ----------------------------------------------------------------
// The names come from Lichess in English. Spanish names are built by rule: the kind of
// opening goes first ("Defensa"), then the translated adjective ("Siciliana").
const WHOLE = {
  'Ruy Lopez': 'Apertura Española (Ruy López)', 'Italian Game': 'Apertura Italiana', 'Scotch Game': 'Apertura Escocesa', 'Four Knights Game': 'Apertura de los Cuatro Caballos', 'Three Knights Opening': 'Apertura de los Tres Caballos',
  'Vienna Game': 'Apertura Vienesa', 'Vienna Gambit': 'Gambito Vienés', 'Center Game': 'Apertura del Centro', "King's Pawn Game": 'Apertura del Peón de Rey', "King's Pawn Opening": 'Apertura del Peón de Rey', "Queen's Pawn Game": 'Apertura del Peón de Dama', "Queen's Pawn": 'Peón de Dama',
  "King's Knight Opening": 'Apertura del Caballo de Rey', "Bishop's Opening": 'Apertura de Alfil', "Queen's Gambit": 'Gambito de Dama', "King's Gambit": 'Gambito de Rey', "King's Indian Defense": 'Defensa India de Rey', "Queen's Indian Defense": 'Defensa India de Dama', "King's Indian Attack": 'Ataque Indio de Rey',
  'Old Indian Defense': 'Defensa India Antigua', 'East Indian Defense': 'Defensa India del Este', 'Nimzo-Indian Defense': 'Defensa Nimzoindia', 'Bogo-Indian Defense': 'Defensa Bogoindia', "Petrov's Defense": 'Defensa Petrov (Rusa)', 'Danish Gambit': 'Gambito Danés', 'Latvian Gambit': 'Gambito Letón', 'Elephant Gambit': 'Gambito Elefante',
  'Two Knights Defense': 'Defensa de los Dos Caballos', 'Fried Liver Attack': 'Ataque Fegatello', 'Giuoco Piano': 'Giuoco Piano', 'Giuoco Pianissimo': 'Giuoco Pianissimo', 'London System': 'Sistema Londres', 'Main Line': 'Línea principal', 'Poisoned Pawn Variation': 'Variante del Peón Envenenado', 'English Attack': 'Ataque Inglés', 'Yugoslav Attack': 'Ataque Yugoslavo', 'Morphy Defense': 'Defensa Morphy', 'Noah\'s Ark Trap': 'Trampa del Arca de Noé',
  'Hungarian Defense': 'Defensa Húngara', 'Berlin Defense': 'Defensa Berlinesa', 'Sicilian Defense': 'Defensa Siciliana', 'Accelerated Dragon': 'Dragón Acelerado', 'Hyperaccelerated Dragon': 'Dragón Hiperacelerado', 'Indian Defense': 'Defensa India', 'Rat Defense': 'Defensa Rata', 'Lion Defense': 'Defensa León',
  Closed: 'Cerrada', Open: 'Abierta', Classical: 'Clásica', 'Reversed Sicilian': 'Siciliana Invertida', "King's English Variation": 'Variante Inglesa de Rey', 'Fully Accepted Variation': 'Variante Totalmente Aceptada', 'Smith-Morra Gambit': 'Gambito Morra', 'Richter-Rauzer Variation': 'Variante Richter-Rauzer', 'Old Variation': 'Variante Antigua', 'Main': 'Principal', 'Modern': 'Moderna', 'Hybrid Formation': 'Formación Híbrida',
};
const KIND = { Defense: ['Defensa', 'f'], Opening: ['Apertura', 'f'], Game: ['Partida', 'f'], Variation: ['Variante', 'f'], Line: ['Línea', 'f'], Gambit: ['Gambito', 'm'], Countergambit: ['Contragambito', 'm'], Attack: ['Ataque', 'm'], Counterattack: ['Contraataque', 'm'], System: ['Sistema', 'm'], Formation: ['Formación', 'f'], Trap: ['Trampa', 'f'], Bind: ['Cerrojo', 'm'], Endgame: ['Final', 'm'], Position: ['Posición', 'f'] };
const ADJ = { // masculine, feminine
  Sicilian: ['Siciliano', 'Siciliana'], French: ['Francés', 'Francesa'], Italian: ['Italiano', 'Italiana'], English: ['Inglés', 'Inglesa'], Scotch: ['Escocés', 'Escocesa'], Scandinavian: ['Escandinavo', 'Escandinava'], Dutch: ['Holandés', 'Holandesa'], Vienna: ['Vienés', 'Vienesa'], Slav: ['Eslavo', 'Eslava'], 'Semi-Slav': ['Semieslavo', 'Semieslava'], 'Anglo-Slav': ['Angloeslavo', 'Angloeslava'], 'Anglo-Indian': ['Angloindio', 'Angloindia'],
  Classical: ['Clásico', 'Clásica'], Modern: ['Moderno', 'Moderna'], Closed: ['Cerrado', 'Cerrada'], Open: ['Abierto', 'Abierta'], Exchange: ['del Cambio', 'del Cambio'], Advance: ['del Avance', 'del Avance'], Normal: ['Normal', 'Normal'], Orthodox: ['Ortodoxo', 'Ortodoxa'], Symmetrical: ['Simétrico', 'Simétrica'], Accelerated: ['Acelerado', 'Acelerada'], Hyperaccelerated: ['Hiperacelerado', 'Hiperacelerada'], Reversed: ['Invertido', 'Invertida'], Old: ['Antiguo', 'Antigua'], Spanish: ['Español', 'Española'], Polish: ['Polaco', 'Polaca'], Hungarian: ['Húngaro', 'Húngara'], Russian: ['Ruso', 'Rusa'], Czech: ['Checo', 'Checa'], Danish: ['Danés', 'Danesa'], Catalan: ['Catalán', 'Catalana'], Berlin: ['Berlinés', 'Berlinesa'], Yugoslav: ['Yugoslavo', 'Yugoslava'], Austrian: ['Austriaco', 'Austriaca'], Portuguese: ['Portugués', 'Portuguesa'], Norwegian: ['Noruego', 'Noruega'], Swiss: ['Suizo', 'Suiza'], Latvian: ['Letón', 'Letona'], Leningrad: ['Leningrado', 'Leningrado'], London: ['Londres', 'Londres'], Paris: ['París', 'París'], Mexican: ['Mexicano', 'Mexicana'], Indian: ['Indio', 'India'], Central: ['Central', 'Central'], Quiet: ['Tranquilo', 'Tranquila'], Traditional: ['Tradicional', 'Tradicional'], Positional: ['Posicional', 'Posicional'], Deferred: ['Diferido', 'Diferida'], Delayed: ['Retrasado', 'Retrasada'], Dragon: ['del Dragón', 'del Dragón'], Fianchetto: ['del Fianchetto', 'del Fianchetto'], Wing: ['del Ala', 'del Ala'], Bishop: ['de Alfil', 'de Alfil'], Knight: ['de Caballo', 'de Caballo'], Queen: ['de Dama', 'de Dama'], King: ['de Rey', 'de Rey'], Pawn: ['de Peón', 'de Peón'], Knights: ['de Caballos', 'de Caballos'], Pawns: ['de Peones', 'de Peones'], Center: ['del Centro', 'del Centro'], Hedgehog: ['del Erizo', 'del Erizo'], Barmen: ['Barmen', 'Barmen'], Neo: ['Neo', 'Neo'], Budapest: ['Budapest', 'Budapest'], Stonewall: ['Stonewall', 'Stonewall'], Moscow: ['de Moscú', 'de Moscú'], Venice: ['de Venecia', 'de Venecia'],
};
const PHRASE = { "King's Indian": ['Indio de Rey', 'India de Rey'], "Queen's Indian": ['Indio de Dama', 'India de Dama'], "King's Knight": ['del Caballo de Rey', 'del Caballo de Rey'], "Queen's Knight": ['del Caballo de Dama', 'del Caballo de Dama'], "King's Bishop": ['del Alfil de Rey', 'del Alfil de Rey'], "Queen's Bishop": ['del Alfil de Dama', 'del Alfil de Dama'], "King's Pawn": ['del Peón de Rey', 'del Peón de Rey'], "Queen's Pawn": ['del Peón de Dama', 'del Peón de Dama'], "King's": ['de Rey', 'de Rey'], "Queen's": ['de Dama', 'de Dama'], "Bishop's": ['de Alfil', 'de Alfil'], "Knight's": ['de Caballo', 'de Caballo'], 'Two Knights': ['de los Dos Caballos', 'de los Dos Caballos'], 'Three Knights': ['de los Tres Caballos', 'de los Tres Caballos'], 'Four Knights': ['de los Cuatro Caballos', 'de los Cuatro Caballos'], 'Three Pawns': ['de los Tres Peones', 'de los Tres Peones'], 'Four Pawns': ['de los Cuatro Peones', 'de los Cuatro Peones'], 'Poisoned Pawn': ['del Peón Envenenado', 'del Peón Envenenado'], 'Nimzo-Indian': ['Nimzoindio', 'Nimzoindia'], 'Bogo-Indian': ['Bogoindio', 'Bogoindia'], 'Fried Liver': ['Fegatello', 'Fegatello'], 'Old Main': ['Principal Antiguo', 'Principal Antigua'], Main: ['Principal', 'Principal'], 'Open Sicilian': ['Siciliano Abierto', 'Siciliana Abierta'], 'Double Fianchetto': ['del Doble Fianchetto', 'del Doble Fianchetto'], 'Closed Sicilian': ['Siciliano Cerrado', 'Siciliana Cerrada'] };
function segment(s) {
  let tail = '';
  const acc = s.match(/^(.*?) (Accepted|Declined)$/);
  if (acc) { s = acc[1]; tail = acc[2] === 'Accepted' ? ' Aceptado' : ' Rehusado'; }
  if (WHOLE[s]) return WHOLE[s] + (tail && /^(Defensa|Apertura|Partida)/.test(WHOLE[s]) ? tail.replace(/o$/, 'a') : tail);
  const w = s.split(' '), k = KIND[w.at(-1)];
  if (!k || w.length < 2) return s + tail;
  const g = k[1] === 'm' ? 0 : 1, body = w.slice(0, -1).join(' ');
  const adj = PHRASE[body]?.[g] ?? ADJ[body]?.[g] ?? body.split(' ').map(x => ADJ[x]?.[g] ?? x).join(' ');
  return `${k[0]} ${adj}${tail && g ? tail.replace(/o$/, 'a') : tail}`;
}
export function openingName(name) {
  if (!name || !es()) return name;
  return name.split(': ').map((part, i) => part.split(', ').map(s => (s.startsWith('with ') ? 'con ' + (/^(\.\.)?[KQRBN]?[a-h]/.test(s.slice(5)) ? s.slice(5).replace(/[KQRBN]/g, c => LETTERS[c]) : segment(s.slice(5).replace(/^the /, ''))) : segment(s))).join(', ')).join(': ');
}
