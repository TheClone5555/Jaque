// The eight opponents, drawn as living chess pieces. Each stands on its own flat color.
export const FIELD = {
  pip: '#ffd24d', tilo: '#ff9a7a', mara: '#79d3c2', bruno: '#dca272',
  vera: '#8db7ff', iker: '#b9a4ff', sable: '#f088ae', atlas: '#241838',
};
const K = '#1d1529';
const eyes = (x1, x2, y, r, px = 0, py = 0) => [x1, x2].map(x => `<circle cx="${x}" cy="${y}" r="${r}" fill="#fff"/><circle cx="${x + px}" cy="${y + py}" r="${r * 0.52}" fill="${K}"/><circle cx="${x + px + r * 0.2}" cy="${y + py - r * 0.2}" r="${r * 0.16}" fill="#fff"/>`).join('');
const base = (c, s) => `<path d="M22 118c0-13 12-19 38-19s38 6 38 19z" fill="${c}"/><path d="M60 99c26 0 38 6 38 19H72c2-9-2-16-12-19z" fill="${s}"/>`;
const smile = (x, y, w, d = 4) => `<path d="M${x - w} ${y}q${w} ${d * 2} ${w * 2} 0" fill="none" stroke="${K}" stroke-width="3" stroke-linecap="round"/>`;
const ART = {
  pip: `${base('#fffaf0', '#ead9b4')}<path d="M44 104c2-14 6-22 6-32h20c0 10 4 18 6 32z" fill="#fffaf0"/><path d="M62 72h8c0 10 4 18 6 32H64z" fill="#ead9b4"/>
    <circle cx="60" cy="52" r="28" fill="#fffaf0"/><path d="M60 24a28 28 0 0 1 0 56c14-10 18-40 0-56z" fill="#ead9b4"/>
    <path d="M60 25c0-8-1-12-3-16" stroke="#4c7a2b" stroke-width="3.5" fill="none" stroke-linecap="round"/><path d="M57 10c-10-6-18-2-20 4 8 5 16 3 20-4z" fill="#79b843"/><path d="M58 11c4-9 12-11 18-8-2 8-10 12-18 8z" fill="#94cf58"/>
    ${eyes(49, 72, 50, 9.5, 2, 2)}<ellipse cx="60" cy="68" rx="4.5" ry="5" fill="${K}"/>`,
  tilo: `${base('#8a3b2a', '#6b2a1f')}<path d="M42 104c3-14 7-20 7-32h22c0 12 4 18 7 32z" fill="#8a3b2a"/><path d="M62 72h9c0 12 4 18 7 32H65z" fill="#6b2a1f"/>
    <circle cx="60" cy="52" r="29" fill="#a34a35"/><path d="M60 23a29 29 0 0 1 0 58c15-10 19-42 0-58z" fill="#8a3b2a"/>
    <path d="M31 44c2-20 16-28 29-28s28 8 29 28z" fill="#fff"/><path d="M60 16c13 0 28 8 29 28H70c2-12-2-22-10-28z" fill="#d9e4ec"/><path d="M28 47c0-5 3-7 8-7h48c14 0 24 3 26 9 0 3-4 4-8 3-10-2-20-2-32-2H34c-4 0-6-1-6-3z" fill="#2f6f8f"/>
    ${eyes(50, 72, 58, 7.5, 3, 0)}${smile(62, 71, 8)}`,
  mara: `${base('#fff', '#cfe9e3')}<path d="M40 104c4-12 8-16 8-26h24c0 10 4 14 8 26z" fill="#fff"/><path d="M62 78h10c0 10 4 14 8 26H66z" fill="#cfe9e3"/>
    <circle cx="60" cy="14" r="6" fill="#0f5f55"/><path d="M60 18c20 14 30 28 30 42 0 14-12 22-30 22S30 74 30 60c0-14 10-28 30-42z" fill="#fff"/><path d="M60 18c20 14 30 28 30 42 0 14-12 22-30 22 18-14 20-44 0-64z" fill="#cfe9e3"/>
    <path d="M70 24l12 12-9 9-9-13z" fill="#79d3c2"/><path d="M34 80h52v7H34z" fill="#0f5f55"/>
    ${eyes(49, 70, 58, 7.5, -1, 1)}<path d="M41 47l12 1M67 48l11-2" stroke="${K}" stroke-width="3" stroke-linecap="round"/>${smile(60, 71, 5, 2)}`,
  bruno: `${base('#4b2c1a', '#371f12')}<path d="M36 106l5-52h38l5 52z" fill="#6b4226"/><path d="M64 54h15l5 52H70z" fill="#4b2c1a"/>
    <path d="M28 20h14v10h11V20h14v10h11V20h14v26c0 8-6 12-14 12H42c-8 0-14-4-14-12z" fill="#7d4f2f"/><path d="M78 20h14v26c0 8-6 12-14 12H66c10-4 12-14 12-28z" fill="#5d381f"/>
    <circle cx="46" cy="66" r="6.5" fill="#fff"/><circle cx="74" cy="66" r="6.5" fill="#fff"/><circle cx="47" cy="67" r="3.4" fill="${K}"/><circle cx="73" cy="67" r="3.4" fill="${K}"/><path d="M38 60h16M66 60h16" stroke="${K}" stroke-width="4" stroke-linecap="round"/>
    <ellipse cx="60" cy="82" rx="13" ry="9" fill="#dca272"/><ellipse cx="60" cy="78" rx="5" ry="3.4" fill="${K}"/><path d="M60 81v4" stroke="${K}" stroke-width="2.5"/>`,
  vera: `${base('#fff', '#ccdcf7')}<path d="M40 104c0-14 4-22 8-30h26c4 8 6 16 6 30z" fill="#fff"/><path d="M62 74h12c4 8 6 16 6 30H66z" fill="#ccdcf7"/>
    <path d="M36 34L30 8l20 14zM84 34l6-26-20 14z" fill="#fff"/><path d="M37 27l-3-11 9 7zM83 27l3-11-9 7z" fill="#5a86d8"/>
    <path d="M34 40c0-16 12-24 26-24s26 8 26 24c0 12-6 18-8 30-2 12-8 18-18 18s-16-6-18-18c-2-12-8-18-8-30z" fill="#fff"/><path d="M60 16c14 0 26 8 26 24 0 12-6 18-8 30-2 12-8 18-18 18 12-12 14-50 0-72z" fill="#ccdcf7"/>
    <path d="M60 6c8 4 10 12 8 22-4 6-12 6-16 0-2-10 0-18 8-22z" fill="#254a94"/>
    ${eyes(46, 74, 47, 7, 0, 1)}<path d="M38 38l14 4M82 38l-14 4" stroke="${K}" stroke-width="3.4" stroke-linecap="round"/><ellipse cx="54" cy="76" rx="2.6" ry="3.6" fill="${K}"/><ellipse cx="66" cy="76" rx="2.6" ry="3.6" fill="${K}"/>`,
  iker: `${base('#3b2a78', '#2a1d59')}<path d="M36 106c0-14 4-24 8-30h32c4 6 8 16 8 30z" fill="#4d389a"/><path d="M62 76h14c4 6 8 16 8 30H68z" fill="#3b2a78"/>
    <path d="M60 4c4 6 14 8 22 4-2 10-10 16-20 16z" fill="#ff5d73"/><path d="M30 54c0-22 12-34 30-34s30 12 30 34v22c0 6-8 10-30 10s-30-4-30-10z" fill="#d9d2f2"/><path d="M60 20c18 0 30 12 30 34v22c0 6-8 10-30 10 14-10 16-52 0-66z" fill="#b1a6dd"/>
    <path d="M36 46h48v13c0 4-10 6-24 6s-24-2-24-6z" fill="${K}"/><circle cx="49" cy="54" r="4" fill="#ffd24d"/><circle cx="71" cy="54" r="4" fill="#ffd24d"/><path d="M57 65h6v18h-6z" fill="${K}" opacity=".85"/><path d="M42 72v7M49 73v8M71 73v8M78 72v7" stroke="${K}" stroke-width="3" stroke-linecap="round"/>`,
  sable: `${base('#4a1030', '#350a22')}<path d="M34 106c2-16 10-24 12-34h28c2 10 10 18 12 34z" fill="#65183f"/><path d="M62 72h12c2 10 10 18 12 34H68z" fill="#4a1030"/>
    <path d="M26 24l14 26 6-32 14 28 14-28 6 32 14-26-8 40H34z" fill="#ffd24d"/><path d="M74 18l6 32 14-26-8 40H64c10-10 12-28 10-46z" fill="#e0a92a"/><circle cx="26" cy="22" r="5" fill="#fff"/><circle cx="46" cy="16" r="5" fill="#fff"/><circle cx="74" cy="16" r="5" fill="#fff"/><circle cx="94" cy="22" r="5" fill="#fff"/>
    <path d="M34 60h52c2 18-8 28-26 28S32 78 34 60z" fill="#f7dbe6"/><path d="M60 60h26c2 18-8 28-26 28 10-6 12-18 0-28z" fill="#e5b7ca"/>
    <path d="M41 68q8-6 16 1M79 68q-8-6-16 1" fill="none" stroke="${K}" stroke-width="3.4" stroke-linecap="round"/><circle cx="50" cy="71" r="3.4" fill="${K}"/><circle cx="70" cy="71" r="3.4" fill="${K}"/><path d="M54 80q6 3 12-1" fill="none" stroke="#a11d4f" stroke-width="3.4" stroke-linecap="round"/>`,
  atlas: `${base('#d6f24a', '#a9c42c')}<path d="M34 106c2-16 8-22 10-32h32c2 10 8 16 10 32z" fill="#4b3a6b"/><path d="M62 74h14c2 10 8 16 10 32H68z" fill="#3a2c55"/>
    <path d="M56 2h8v7h7v8h-7v9h-8v-9h-7V9h7z" fill="#d6f24a"/><path d="M28 40c0-10 14-16 32-16s32 6 32 16l-6 38c-1 6-12 9-26 9s-25-3-26-9z" fill="#5d4a82"/><path d="M60 24c18 0 32 6 32 16l-6 38c-1 6-12 9-26 9 14-12 16-50 0-63z" fill="#4b3a6b"/>
    <path d="M35 46h50l-2 17H37z" fill="#120c1c"/><path d="M42 55h13M65 55h13" stroke="#d6f24a" stroke-width="5" stroke-linecap="round"/><path d="M48 73h24M50 79h20" stroke="#120c1c" stroke-width="3" stroke-linecap="round"/>`,
};
export const avatar = (id, cls = 'ava') => `<svg class="${cls}" viewBox="0 0 120 120" aria-hidden="true" style="background:${FIELD[id] || '#8f79bd'}">${ART[id] || ''}</svg>`;
export const figure = id => `<svg class="figure" viewBox="0 0 120 119" preserveAspectRatio="xMidYMax meet" aria-hidden="true">${ART[id]}</svg>`;

const P = {
  play: '<path d="M8 5.5v13l11-6.5z" fill="currentColor" stroke="none"/>', list: '<path d="M8 6h12M8 12h12M8 18h12M4 6h.01M4 12h.01M4 18h.01"/>',
  chart: '<path d="M4 19V11M10 19V5M16 19v-6M21 19H3"/>', gear: '<path d="M4 7h9M17 7h3M4 17h3M11 17h9"/><circle cx="15" cy="7" r="2.2"/><circle cx="9" cy="17" r="2.2"/>',
  back: '<path d="M15 5l-7 7 7 7"/>', undo: '<path d="M8 5L4 9l4 4M4 9h10a5 5 0 0 1 0 10H9"/>', bulb: '<path d="M9 18h6M10 21h4M8 14a6 6 0 1 1 8 0c-.8.8-1 1.4-1 2H9c0-.6-.2-1.2-1-2z"/>',
  flip: '<path d="M7 4v14M7 18l-3-3M7 18l3-3M17 20V6M17 6l-3 3M17 6l3 3"/>', flag: '<path d="M5 21V4M5 4c5-2 8 2 14 0v9c-6 2-9-2-14 0"/>',
  first: '<path d="M18 6l-7 6 7 6M7 6v12"/>', prev: '<path d="M15 5l-7 7 7 7"/>', next: '<path d="M9 5l7 7-7 7"/>', last: '<path d="M6 6l7 6-7 6M17 6v12"/>',
  star: '<path d="M12 4l2.4 5.1 5.6.7-4.1 3.8 1.1 5.5L12 16.4 7 19.1l1.1-5.5L4 9.8l5.6-.7z"/>', target: '<circle cx="12" cy="12" r="8"/><circle cx="12" cy="12" r="3.4"/>',
  copy: '<rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V5a1 1 0 0 0-1-1H5a1 1 0 0 0-1 1v10a1 1 0 0 0 1 1h3"/>', trash: '<path d="M5 7h14M10 7V4h4v3M7 7l1 13h8l1-13"/>', plus: '<path d="M12 5v14M5 12h14"/>', close: '<path d="M6 6l12 12M18 6L6 18"/>',
};
export const icon = n => `<svg class="ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${P[n]}</svg>`;
