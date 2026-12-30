// Opening book: which positions are known theory, and what each is called.
// data/openings.json = { names: [[eco, name], ...], pos: { hash: nameIndex | -1 } }

export function hashKey(fen) {
  // Placement, side to move, castling and en passant; the clocks don't matter.
  const key = fen.split(' ').slice(0, 4).join(' ');
  let a = 0xdeadbeef, b = 0x41c6ce57;
  for (let i = 0; i < key.length; i++) {
    const c = key.charCodeAt(i);
    a = Math.imul(a ^ c, 2654435761);
    b = Math.imul(b ^ c, 1597334677);
  }
  a = Math.imul(a ^ (a >>> 16), 2246822507) ^ Math.imul(b ^ (b >>> 13), 3266489909);
  b = Math.imul(b ^ (b >>> 16), 2246822507) ^ Math.imul(a ^ (a >>> 13), 3266489909);
  return (4294967296 * (2097151 & b) + (a >>> 0)).toString(36);
}

export class Book {
  constructor(data) { this.names = data.names; this.pos = data.pos; }
  has(fen) { return this.pos[hashKey(fen)] !== undefined; }
  name(fen) {
    const i = this.pos[hashKey(fen)];
    return i === undefined || i < 0 ? null : { eco: this.names[i][0], name: this.names[i][1] };
  }
}
