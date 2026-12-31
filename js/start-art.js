// The picture of each card on the first screen (js/start.js). Original art, drawn here.
// CarcStartArt(id) -> an svg that fills its card. The subject sits in the middle 90 of 200 and above y = 72.
(function (root) {
  'use strict';
  const stops = c => c.map((k, i) => `<stop offset="${(i / (c.length - 1)).toFixed(2)}" stop-color="${k}"/>`).join('');
  const down = (id, ...c) => `<linearGradient id="${id}" x1="0" y1="0" x2="0" y2="1">${stops(c)}</linearGradient>`;
  const fill = id => `<path fill="url(#${id})" d="M0 0h200v120H0z"/>`;
  const at = (x, y, s, inner, turn) => `<g transform="translate(${x} ${y}) scale(${s})${turn ? ` rotate(${turn})` : ''}">${inner}</g>`;
  // a standing meeple, about 20 tall on y = 0
  const MEEPLE = 'M10 .6c2.700 0 4.400 2 4.400 4.400 0 1.500-.6 2.600-1.500 3.400l5.400 2c2 .8 1.800 3.800-.4 3.600l-3.600-.7 1.900 5.900c.2.600-.2 1-.8 1h-3.600l-1.800-3.800-1.800 3.800H4.600c-.6 0-1-.4-.8-1l1.900-5.900-3.600.7c-2.200.2-2.400-2.800-.4-3.600l5.400-2C6.200 7.600 5.600 6.500 5.600 5 5.600 2.600 7.300.6 10 .6z';
  const meeple = (x, y, s, col, dark) => at(x, y, s, `<ellipse cx="2" cy=".2" rx="9" ry="1.800" fill="#000" opacity=".28"/><path d="${MEEPLE}" transform="translate(-8.800 -20)" fill="${dark}"/><path d="${MEEPLE}" transform="translate(-10 -20.200)" fill="${col}"/><path d="M-2.500-17.500c.6-.9 1.500-1.400 2.600-1.400" fill="none" stroke="#fff" stroke-width="1.100" stroke-linecap="round" opacity=".55"/>`);
  // battlements along the top of a wall: from x to x + w at height y
  const teeth = (x, y, w, n, h, col) => { let d = ''; const k = w / (n * 2 - 1); for (let i = 0; i < n; i++) d += `M${+(x + i * 2 * k).toFixed(2)} ${y}v${-h}h${+k.toFixed(2)}v${h}z`; return `<path d="${d}" fill="${col}"/>`; };
  // a round stone tower with a pointed roof, standing on y = 0, w wide, h tall (roof on top of that)
  const tower = (x, y, w, h, roof, roofDark, o) => { o = o || {}; const r = o.roof || w * 1.15; return `<g transform="translate(${x} ${y})"><path d="M${-w / 2} 0V${-h}h${w}V0z" fill="#d9c9a5"/><path d="M${w * .12} 0V${-h}h${w * .38}V0z" fill="#a8956f"/><path d="M${-w / 2} ${-h + 3}h${w}" stroke="#8d7b58" stroke-width="1" opacity=".7"/>
    <path d="M${-w / 2 - 2} ${-h}L0 ${-h - r}L${w / 2 + 2} ${-h}z" fill="${roof}"/><path d="M0 ${-h - r}L${w / 2 + 2} ${-h}H${w * .1}z" fill="${roofDark}"/><rect x="-1.500" y="${-h * .72}" width="3" height="5.500" rx="1.500" fill="${o.lit || '#4a3a28'}"/>${o.flag ? `<path d="M0 ${-h - r}v-9" stroke="#4a3a28" stroke-width="1.100"/><path d="M.4 ${-h - r - 9}l9 2.600-9 2.600z" fill="${o.flag}"/>` : ''}</g>`; };
  // a small house with a pitched roof, standing on y = 0
  const house = (x, y, s, roof, roofDark, lit) => at(x, y, s, `<path d="M-7 0v-9H9V0z" fill="#f0e2c0"/><path d="M3 0v-9h6V0z" fill="#cdb98c"/><path d="M-9-9l4-8H7l4 8z" fill="${roof}"/><path d="M1-9l6-8 4 8z" fill="${roofDark}"/><path d="M-4 0v-5h3.500v5zM4.500-6.500h2.500v3H4.500z" fill="${lit || '#5b4327'}"/>`);
  const tree = (x, y, s, a, b) => at(x, y, s, `<path d="M-1.200 0h2.400v-6h-2.400z" fill="#5b4327"/><circle cy="-10" r="6.500" fill="${b || '#3f7a34'}"/><circle cx="-1.200" cy="-11" r="5" fill="${a || '#579a45'}"/>`);
  const cloud = (x, y, s, o) => at(x, y, s, `<path d="M-18 0a6 6 0 0 1 3-11 9 9 0 0 1 16-4 8 8 0 0 1 13 5 5 5 0 0 1 3 10z" fill="#fff" opacity="${o || .75}"/>`);

  const SCENE = {
    // the walled city on its hill, the road, two meeples
    base: i => `<defs>${down(i, '#7cc4ee', '#c9e8ee', '#f8e6b6')}</defs>${fill(i)}<circle cx="40" cy="22" r="11" fill="#fff4cc"/>${cloud(38, 32, .7, .8)}${cloud(164, 24, .85)}
      <path d="M0 58c26-16 52-14 78-6 34-14 82-16 122 2v66H0z" fill="#9cc873"/><path d="M0 70c40-16 74-14 104-12 34 0 68-2 96 8v54H0z" fill="#7bb357"/>
      <path d="M44 64c14-14 34-17 56-17s44 4 58 17c-30 10-86 10-114 0z" fill="#93c068"/>
      ${tower(75, 51, 10, 24, '#4a78b8', '#33568c', { roof: 14 })}${tower(127, 51, 10, 24, '#4a78b8', '#33568c', { roof: 14 })}
      ${house(88, 44, .9, '#d8693f', '#a84a28')}${house(116, 44, .9, '#d8693f', '#a84a28')}
      ${tower(101, 48, 15, 31, '#4a78b8', '#33568c', { roof: 17, flag: '#e2483d' })}
      <path d="M62 62V43h78v19c-24 5-54 5-78 0z" fill="#d9c9a5"/>${teeth(62, 43.4, 78, 12, 4, '#d9c9a5')}<path d="M62 47h78" stroke="#8d7b58" stroke-width="1" opacity=".6"/><g stroke="#b7a57e" stroke-width="1"><path d="M66 51h6M78 54h6M70 58h6M84 50h5M116 51h6M128 55h6M120 59h6M112 55h4"/></g>
      ${tower(62, 64, 12, 25, '#4a78b8', '#33568c', { roof: 14 })}${tower(140, 64, 12, 25, '#4a78b8', '#33568c', { roof: 14 })}
      <path d="M92 65V48h18v17z" fill="#c3b189"/>${teeth(92, 48.4, 18, 4, 3.5, '#c3b189')}<path d="M96 66v-8a5 5 0 0 1 10 0v8z" fill="#4a3522"/>
      <path d="M97 65h8c2 8 20 9 16 20-4 10-32 12-30 35H56c2-24 38-28 42-36 3-6-3-10-1-19z" fill="#efe3c4"/><path d="M97 65c-2 9 4 13 1 19-4 8-40 12-42 36" fill="none" stroke="#c7b68c" stroke-width="1.500"/>
      ${tree(40, 74, 1)}${tree(28, 80, 1.15)}${tree(166, 72, 1)}${tree(180, 80, 1.2)}${tree(52, 82, .8)}
      ${meeple(80, 82, .95, '#e2483d', '#9c2820')}${meeple(130, 84, 1.05, '#3f7fd6', '#27559a')}`,
    // from the spring to the lake
    river: i => `<defs>${down(i, '#5fb6e6', '#a9dcec', '#e8f2cf')}${down(i + 'w', '#8fdcf2', '#3f9fd8', '#2470b0')}</defs>${fill(i)}${cloud(48, 20, .8)}${cloud(150, 14, .7, .6)}
      <path d="M0 52l30-26 22 18 40-36 34 32 20-15 54 32v20H0z" fill="#8ea3b5"/><path d="M92 8l17 16-9 3-6-4-6 7-10-6zM30 26l9 7-6 2-4-2-7 1z" fill="#f4f8fb"/><path d="M92 8l34 32-4 14-22-6z" fill="#74899c" opacity=".7"/>
      <path d="M0 50c30-10 60-8 90-2 40-8 76-4 110 4v68H0z" fill="#8cc466"/><path d="M0 66c30-8 48-4 74 0 34-6 90-8 126 4v50H0z" fill="#6fae4e"/>
      <path d="M95 36c-1 5 2 8 1 12-3 8-32 6-34 15-2 8 52 7 66 15 16 10-22 16-46 42h88c0-20 26-32 18-46C178 58 118 64 112 56c-3-4 1-8-2-12-2-3-4-5-5-8z" fill="url(#${i}w)"/>
      <path d="M95 36h10c1 4 3 6 5 9l-14 3c1-4-2-7-1-12z" fill="#dff6fd"/>
      <g fill="none" stroke="#fff" stroke-width="1.300" stroke-linecap="round" opacity=".65"><path d="M84 60c10-3 16 0 24-2M100 70c14-2 26 2 38 4M140 84c12 0 16-3 26-2M118 98c12-2 20 2 30 0M150 70c6-1 10 0 14 2"/></g>
      ${house(48, 56, .95, '#d8693f', '#a84a28')}${house(62, 53, .8, '#d8693f', '#a84a28')}${house(148, 56, .9, '#d8693f', '#a84a28')}${tree(134, 55, .75)}${tree(164, 58, .85)}${tree(32, 62, 1)}${tree(18, 68, 1.200)}${tree(184, 66, 1.100)}
      ${meeple(82, 85, 1.35, '#3f7fd6', '#27559a')}
      <path d="M90 68l15-10" stroke="#6b4a26" stroke-width="1.500" stroke-linecap="round"/><path d="M105 58c2 6 3 10 3 16" fill="none" stroke="#fff" stroke-width=".7"/><circle cx="108" cy="74.500" r="1.900" fill="#e2483d"/>
      <g stroke="#3f7a34" stroke-width="1.700" stroke-linecap="round"><path d="M58 90l-2-10M62 90V77M66 90l2-9"/></g><g stroke="#7a4a22" stroke-width="2.600" stroke-linecap="round"><path d="M56 80l-.5-4M62 77v-4M68 81l.5-4"/></g>`,
    // the cathedral at dusk, the inn by its lake
    ic: i => `<defs>${down(i, '#3b2a6b', '#8a4a86', '#ef9b6a')}</defs>${fill(i)}<g fill="#fff"><circle cx="24" cy="14" r="1"/><circle cx="52" cy="8" r=".8"/><circle cx="160" cy="12" r="1"/><circle cx="184" cy="30" r=".9"/><circle cx="142" cy="24" r=".7"/><circle cx="66" cy="22" r=".8"/></g>
      <path d="M0 58c40-14 70-10 100-8s70-6 100 6v64H0z" fill="#4d5a55"/><path d="M0 72c40-12 160-14 200 0v48H0z" fill="#38483f"/>
      <g transform="translate(14 11) scale(.85)"><path d="M94 74V36l22-16 22 16v38z" fill="#d8c3a8"/><path d="M116 20l22 16v38h-14V30z" fill="#a98f82"/><path d="M92 37l24-18 24 18-3 2-21-15-21 15z" fill="#5a4a78"/>
      <path d="M82 74V26h15v48zM135 74V26h15v48z" fill="#e6d3b6"/><path d="M91 26h6v48h-6zM144 26h6v48h-6z" fill="#b39a89"/><path d="M80 27L89.500 4 99 27zM133 27l9.500-23L152 27z" fill="#5a4a78"/><path d="M89.500 4L99 27h-7zM142.500 4l9.500 23h-7z" fill="#41345c"/>
      <g stroke="#ffe08a" stroke-width="1.200" stroke-linecap="round"><path d="M89.500 4v-5M87.500 1h4M142.500 4v-5M140.500 1h4"/></g>
      <circle cx="116" cy="42" r="8" fill="#5a4a78"/><circle cx="116" cy="42" r="6.500" fill="#ffd36b"/><g stroke="#5a4a78" stroke-width="1"><path d="M116 35.500v13M109.500 42h13M111.400 37.400l9.200 9.200M120.600 37.400l-9.200 9.200"/></g><circle cx="116" cy="42" r="2" fill="#e2604a"/>
      <g fill="#ffd36b"><path d="M87 48v-9a2.500 2.500 0 0 1 5 0v9zM140 48v-9a2.500 2.500 0 0 1 5 0v9zM101 66v-8a2.300 2.300 0 0 1 4.600 0v8zM126.400 66v-8a2.300 2.300 0 0 1 4.600 0v8z"/></g><path d="M110 74V63a6 6 0 0 1 12 0v11z" fill="#4a2f2a"/><path d="M112.500 74V64a3.500 3.500 0 0 1 7 0v10z" fill="#ffb85a"/></g>
      <path d="M0 92c20-9 52-9 66 0 10 7 4 16-14 28H0z" fill="#2f5f86"/><g fill="none" stroke="#ffc58a" stroke-width="1.300" stroke-linecap="round" opacity=".7"><path d="M14 94h20M26 100h24M6 106h18"/></g>
      <g><path d="M46 84V60h30v24z" fill="#e8cfa4"/><path d="M64 84V60h12v24z" fill="#b8996f"/><path d="M42 61l8-15h22l8 15z" fill="#c25a35"/><path d="M62 61l10-15 8 15z" fill="#8f3c22"/><path d="M52 47v-7h4v7z" fill="#8f6a4a"/><path d="M54 37c-3-3 3-5 0-9" fill="none" stroke="#fff" stroke-width="1.600" stroke-linecap="round" opacity=".45"/>
      <g fill="#ffd36b"><rect x="49" y="64" width="5" height="6" rx=".6"/><rect x="67.500" y="64" width="5" height="6" rx=".6"/></g><path d="M56.500 84V72h6v12z" fill="#5b3a22"/><path d="M46 68h-9" stroke="#3a2718" stroke-width="1.500"/><path d="M36 69h8v7h-8z" fill="#f0b354"/><path d="M38 71h3v3.500h-3zM41 72h1.600v2H41" fill="none" stroke="#5b3a22" stroke-width=".9"/></g>
      <path d="M108 74h9c-2 12-28 13-33 19-5 8 10 15 8 27H70c2-14-12-20-14-36h7c2 5 7 7 13 5 14-4 27-5 32-15z" fill="#d9c3a0" opacity=".85"/>
      ${meeple(97, 86, 1.25, '#e2483d', '#9c2820')}`,
    // the market: wine, grain and cloth, the builder and the pig
    tb: i => { const stripe = [0, 1, 2, 3, 4, 5, 6, 7]; return `<defs>${down(i, '#f7c873', '#f3a65c', '#c9693f')}</defs>${fill(i)}<circle cx="100" cy="30" r="40" fill="#fff0c0" opacity=".35"/>
      <path d="M0 60V34h8l8-12 8 12h12V26l10-10 10 10v34zM200 60V32h-10l-9-12-9 12h-10v-8l-9-9-9 9v36z" fill="#a4553a" opacity=".5"/>
      <path d="M0 58h200v62H0z" fill="#c08a55"/><path d="M0 58h200v4H0z" fill="#d9a56c"/><g stroke="#a06c3e" stroke-width="1.200"><path d="M0 74h60M140 78h60M20 88h50M120 92h60M0 104h200"/></g>
      <path d="M58 22h4v52h-4zM138 22h4v52h-4z" fill="#6b4426"/>${stripe.map(k => { const x = 52 + k * 12; return `<path d="M${56 + k * 11} 8h11l${(x + 12) - (56 + k * 11 + 11)} 16a6 6 0 0 1-12 0z" fill="${k % 2 ? '#fdf3df' : '#d2453c'}"/>`; }).join('')}<path d="M56 8h88" stroke="#8c2a24" stroke-width="2"/>
      <path d="M56 54h88v20H56z" fill="#8a5a31"/><path d="M54 51h92v5H54z" fill="#b57b45"/><path d="M78 56v18M100 56v18M122 56v18" stroke="#6b4426" stroke-width="1.200"/>
      <g transform="translate(75 51)"><path d="M-10-3c-2-6-2-10 0-16H10c2 6 2 10 0 16-1 4-19 4-20 0z" fill="#8f5429"/><path d="M4 0c3-8 3-12 0-19h6c2 6 2 10 0 16z" fill="#6b3b1a"/><path d="M-11-6.500h22M-11-14.500h22" stroke="#d9b25f" stroke-width="1.900"/><ellipse cy="-19" rx="10" ry="2.600" fill="#5c1730"/><circle cy="-10.500" r="2" fill="#3a2212"/></g>
      <g transform="translate(101 51)"><g stroke="#e0a92f" stroke-width="1.900" stroke-linecap="round"><path d="M0-6l-9-17M0-6l-5-19M0-6v-20M0-6l5-19M0-6l9-17"/></g><g fill="#f8cf58"><ellipse cx="-10" cy="-24" rx="2" ry="4" transform="rotate(-28 -10 -24)"/><ellipse cx="-5.500" cy="-26" rx="2" ry="4" transform="rotate(-14 -5.500 -26)"/><ellipse cy="-27" rx="2" ry="4"/><ellipse cx="5.500" cy="-26" rx="2" ry="4" transform="rotate(14 5.500 -26)"/><ellipse cx="10" cy="-24" rx="2" ry="4" transform="rotate(28 10 -24)"/></g><path d="M-5 0c3-4 3-6 1-10h8c-2 4-2 6 1 10z" fill="#e0a92f"/><path d="M-4.500-8.500h9" stroke="#a8432f" stroke-width="2.600" stroke-linecap="round"/></g>
      <g transform="translate(126 51)"><rect x="-10" y="-7" width="20" height="7" rx="3.500" fill="#3f7fd6"/><circle cx="-7" cy="-3.500" r="3.500" fill="#27559a"/><circle cx="-7" cy="-3.500" r="1.400" fill="#cfe0f7"/><rect x="-9" y="-14" width="20" height="7" rx="3.500" fill="#8a4fb0"/><circle cx="-6" cy="-10.500" r="3.500" fill="#5f3180"/><circle cx="-6" cy="-10.500" r="1.400" fill="#e5d3f0"/><path d="M4-7c4 3 2 9 5 12h-7c-2-4 1-8-2-12z" fill="#5a93e0"/></g>
      <g transform="translate(84 87)"><ellipse cx="1" cy=".5" rx="20" ry="3" fill="#000" opacity=".25"/><path d="M-12 0v-7M-6 0v-6M7 0v-6M12 0v-7" stroke="#d97f8c" stroke-width="4.200" stroke-linecap="round"/><ellipse cy="-12" rx="18" ry="10.500" fill="#e58f9b"/><ellipse cx="-1" cy="-13.500" rx="17" ry="9.500" fill="#f5b0b8"/><path d="M17-15c5 0 5-6 1-6" fill="none" stroke="#e58f9b" stroke-width="1.900" stroke-linecap="round"/>
        <circle cx="-15" cy="-15" r="8.500" fill="#f5b0b8"/><path d="M-20-22l-1-6 7 3zM-11-23l5-4 1 7z" fill="#e58f9b"/><ellipse cx="-20" cy="-13" rx="4" ry="3.300" fill="#e58f9b"/><circle cx="-21.200" cy="-13" r=".9" fill="#8c4450"/><circle cx="-18.600" cy="-13" r=".9" fill="#8c4450"/><circle cx="-15.500" cy="-17.500" r="1.300" fill="#2a1a1c"/></g>
      ${meeple(126, 89, 1.55, '#4c9a4a', '#2f6a2e')}<path d="M112.500 61c5-8 22-8 27 0z" fill="#ffd34d" transform="translate(0 -.5)"/><path d="M110 60.500h32" stroke="#e0a92f" stroke-width="2.200" stroke-linecap="round"/>`; },
  };
  root.CarcStartArt = id => root.START.svg((SCENE[id] || SCENE.base)('carc-' + id));
})(window);
