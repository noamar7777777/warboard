// WARBOARD — the miniatures, drawn as layered SVG.
// Each figure stands on a painted base like a tabletop miniature. The weapon arm
// is its own group (.arm) pivoting at the shoulder, so attacks are real swings,
// draws and thrusts, not a picture sliding around.
// When the Blender minis arrive they replace these functions; nothing else changes.

const INK = '#0b0d14';
const SW = 2.4; // outline weight

export const TEAM = {
  b: { light: '#a8d2ff', main: '#3d7fe6', dark: '#16326f', deep: '#0b1838', glow: '#5cc0ff', name: 'Azure' },
  r: { light: '#ffb3a3', main: '#d83c3c', dark: '#6d1219', deep: '#2e070a', glow: '#ff6a4d', name: 'Crimson' },
};

export function defsSVG() {
  const team = (s) => {
    const c = TEAM[s];
    return `
    <linearGradient id="${s}-cloth" x1="0" y1="0" x2="0.35" y2="1">
      <stop offset="0" stop-color="${c.light}"/><stop offset=".35" stop-color="${c.main}"/><stop offset="1" stop-color="${c.dark}"/>
    </linearGradient>
    <linearGradient id="${s}-cloak" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="${c.dark}"/><stop offset="1" stop-color="${c.deep}"/>
    </linearGradient>
    <radialGradient id="${s}-base" cx=".45" cy=".35" r=".75">
      <stop offset="0" stop-color="${c.main}"/><stop offset=".7" stop-color="${c.dark}"/><stop offset="1" stop-color="${c.deep}"/>
    </radialGradient>
    <radialGradient id="${s}-glow" cx=".5" cy=".5" r=".5">
      <stop offset="0" stop-color="#fff"/><stop offset=".35" stop-color="${c.glow}"/><stop offset="1" stop-color="${c.glow}" stop-opacity="0"/>
    </radialGradient>`;
  };
  return `<svg width="0" height="0" style="position:absolute" aria-hidden="true"><defs>
    ${team('b')}${team('r')}
    <linearGradient id="steel" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stop-color="#f4f7fb"/><stop offset=".45" stop-color="#a9b4c2"/><stop offset="1" stop-color="#4a5466"/>
    </linearGradient>
    <linearGradient id="steelDark" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stop-color="#8d98a8"/><stop offset="1" stop-color="#2c3340"/>
    </linearGradient>
    <linearGradient id="gold" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stop-color="#fff0b8"/><stop offset=".45" stop-color="#e0b351"/><stop offset="1" stop-color="#7d5618"/>
    </linearGradient>
    <linearGradient id="leather" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="#8a6446"/><stop offset="1" stop-color="#3d2a1d"/>
    </linearGradient>
    <linearGradient id="wood" x1="0" y1="0" x2="1" y2="0">
      <stop offset="0" stop-color="#6b4a2e"/><stop offset=".5" stop-color="#a77b4f"/><stop offset="1" stop-color="#4a301c"/>
    </linearGradient>
    <linearGradient id="skin" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="#f2c9a0"/><stop offset="1" stop-color="#b9845c"/>
    </linearGradient>
    <radialGradient id="arcane" cx=".4" cy=".35" r=".7">
      <stop offset="0" stop-color="#ffffff"/><stop offset=".3" stop-color="#c9a8ff"/><stop offset=".7" stop-color="#7b4dff"/><stop offset="1" stop-color="#2a0f6e"/>
    </radialGradient>
    <radialGradient id="cyanGlow" cx=".5" cy=".5" r=".5">
      <stop offset="0" stop-color="#ffffff"/><stop offset=".3" stop-color="#7ff6ff"/><stop offset="1" stop-color="#14d0e6" stop-opacity="0"/>
    </radialGradient>
    <radialGradient id="violetGlow" cx=".5" cy=".5" r=".5">
      <stop offset="0" stop-color="#ffffff" stop-opacity=".95"/><stop offset=".3" stop-color="#b98cff"/><stop offset="1" stop-color="#6a2cff" stop-opacity="0"/>
    </radialGradient>
    <radialGradient id="dropShadow" cx=".5" cy=".5" r=".5">
      <stop offset="0" stop-color="#000" stop-opacity=".55"/><stop offset="1" stop-color="#000" stop-opacity="0"/>
    </radialGradient>
  </defs></svg>`;
}

const o = `stroke="${INK}" stroke-width="${SW}" stroke-linejoin="round" stroke-linecap="round"`;
const thin = `stroke="${INK}" stroke-width="1.4" stroke-linejoin="round" stroke-linecap="round"`;

function base(s) {
  return `
  <ellipse cx="60" cy="127" rx="40" ry="11" fill="url(#dropShadow)"/>
  <ellipse cx="60" cy="123.5" rx="33" ry="9.5" fill="${TEAM[s].deep}" ${o}/>
  <ellipse cx="60" cy="120" rx="33" ry="9.5" fill="url(#${s}-base)" stroke="url(#gold)" stroke-width="2.2"/>
  <ellipse cx="60" cy="120" rx="25" ry="6.5" fill="none" stroke="${TEAM[s].light}" stroke-opacity=".25" stroke-width="1"/>`;
}

const legs = (x1, x2, top, w, fill) => `
  <path d="M${x1} ${top} h${w} v${118 - top} h-${w + 2} z" fill="${fill}" ${o}/>
  <path d="M${x2} ${top} h${w} v${118 - top} h-${w - 2} z" fill="${fill}" ${o}/>`;

// ---------------------------------------------------------------- figures

function minion(s) {
  return `
  ${base(s)}
  <g class="body">
    ${legs(50, 62, 100, 8, 'url(#steelDark)')}
    <path d="M45 86 Q60 80 75 86 L79 108 Q60 113 41 108 Z" fill="url(#${s}-cloth)" ${o}/>
    <path d="M47 84 Q60 77 73 84 L72 98 Q60 102 48 98 Z" fill="url(#steel)" ${o}/>
    <path d="M42 107 Q60 112 78 107" fill="none" stroke="url(#gold)" stroke-width="2.4"/>
    <circle cx="60" cy="68" r="14" fill="url(#steel)" ${o}/>
    <path d="M46.5 70 h27 v5 h-27 z" fill="${INK}"/>
    <path d="M58.5 66 h3 v12 h-3 z" fill="url(#steelDark)" ${thin}/>
    <path d="M52 56 Q60 44 68 56" fill="none" stroke="${TEAM[s].main}" stroke-width="5" stroke-linecap="round"/>
    <path d="M52 56 Q60 44 68 56" fill="none" stroke="${TEAM[s].light}" stroke-width="1.6" stroke-linecap="round" opacity=".7"/>
    <path d="M50 62 Q55 58 60 58" fill="none" stroke="#fff" stroke-opacity=".7" stroke-width="2" stroke-linecap="round"/>
    <circle cx="41" cy="95" r="14.5" fill="url(#${s}-cloth)" ${o}/>
    <circle cx="41" cy="95" r="10.5" fill="none" stroke="url(#gold)" stroke-width="2.6"/>
    <circle cx="41" cy="95" r="3.6" fill="url(#gold)" ${thin}/>
  </g>
  <g class="arm" style="transform-origin:74px 88px">
    <path d="M73 86 L83 100" stroke="${INK}" stroke-width="9" stroke-linecap="round"/>
    <path d="M73 86 L83 100" stroke="url(#steelDark)" stroke-width="5.4" stroke-linecap="round"/>
    <path d="M84 100 L101 60 L104 62 L88 102 Z" fill="url(#steel)" ${o}/>
    <path d="M78 97 L92 103" stroke="url(#gold)" stroke-width="4.5" stroke-linecap="round"/>
    <path d="M78 97 L92 103" stroke="${INK}" stroke-width="1" stroke-opacity=".6" fill="none"/>
    <circle cx="84" cy="101" r="3.2" fill="url(#leather)" ${thin}/>
  </g>`;
}

function warrior(s) {
  return `
  ${base(s)}
  <g class="body">
    ${legs(47, 63, 98, 10, 'url(#steel)')}
    <path d="M36 62 Q60 54 84 62 L79 104 Q60 110 41 104 Z" fill="url(#steel)" ${o}/>
    <path d="M51 66 h18 l-2 50 h-14 z" fill="url(#${s}-cloth)" ${o}/>
    <path d="M51 66 h18 M53 115 h14" stroke="url(#gold)" stroke-width="2.6"/>
    <path d="M60 72 l5 7 l-5 7 l-5 -7 z" fill="url(#gold)" ${thin}/>
    <path d="M40 92 Q60 98 80 92" fill="none" stroke="url(#leather)" stroke-width="5"/>
    <ellipse cx="34" cy="64" rx="15" ry="11" fill="url(#${s}-cloth)" ${o}/>
    <path d="M21 66 Q34 76 48 66" fill="none" stroke="url(#gold)" stroke-width="2.6"/>
    <ellipse cx="86" cy="64" rx="15" ry="11" fill="url(#${s}-cloth)" ${o}/>
    <path d="M72 66 Q86 76 99 66" fill="none" stroke="url(#gold)" stroke-width="2.6"/>
    <path d="M48 36 Q60 30 72 36 L71 60 Q60 64 49 60 Z" fill="url(#steel)" ${o}/>
    <path d="M51 45 h18 v3.5 h-18 z M58.2 45 h3.6 v13 h-3.6 z" fill="${INK}"/>
    <path d="M49 40 Q38 34 34 20 Q42 28 50 33" fill="#efe3c6" ${o}/>
    <path d="M71 40 Q82 34 86 20 Q78 28 70 33" fill="#efe3c6" ${o}/>
    <path d="M53 37 Q58 34 63 34" fill="none" stroke="#fff" stroke-opacity=".8" stroke-width="2" stroke-linecap="round"/>
    <circle cx="33" cy="88" r="6" fill="url(#steelDark)" ${o}/>
  </g>
  <g class="arm" style="transform-origin:86px 70px">
    <path d="M86 70 L92 86" stroke="${INK}" stroke-width="12" stroke-linecap="round"/>
    <path d="M86 70 L92 86" stroke="url(#steelDark)" stroke-width="8" stroke-linecap="round"/>
    <path d="M89 84 L103 8 L112 10 L97 87 Z" fill="url(#steel)" ${o}/>
    <path d="M93 82 L106 12" stroke="#5d6878" stroke-width="1.6"/>
    <path d="M80 82 L106 90" stroke="url(#gold)" stroke-width="6" stroke-linecap="round"/>
    <path d="M80 82 L106 90" stroke="${INK}" stroke-width="1" stroke-opacity=".5"/>
    <circle cx="91" cy="99" r="4.5" fill="url(#gold)" ${thin}/>
    <path d="M91 87 L91 95" stroke="url(#leather)" stroke-width="5"/>
  </g>`;
}

function assassin(s) {
  const c = TEAM[s];
  return `
  ${base(s)}
  <g class="body">
    <path d="M60 30 C73 34 78 52 75 64 L84 114 L76 108 L71 118 L63 110 L57 119 L51 109 L44 117 L38 110 L45 64 C42 52 47 34 60 30 Z" fill="url(#${s}-cloak)" ${o}/>
    <path d="M60 30 C68 33 73 44 73 52 Q60 47 47 52 C47 44 52 33 60 30 Z" fill="url(#${s}-cloth)" ${o}/>
    <ellipse cx="60" cy="58" rx="10.5" ry="10" fill="#05060a" ${thin}/>
    <path d="M53.5 57.5 l5 1.5 M66.5 57.5 l-5 1.5" stroke="${c.glow}" stroke-width="2.6" stroke-linecap="round"/>
    <path d="M53.5 57.5 l5 1.5 M66.5 57.5 l-5 1.5" stroke="#fff" stroke-width=".9" stroke-linecap="round"/>
    <path d="M48 66 Q60 72 72 66 L71 72 Q60 77 49 72 Z" fill="${c.main}" ${thin}/>
    <path d="M48 88 Q60 92 72 88" fill="none" stroke="url(#leather)" stroke-width="4.5"/>
    <rect x="57" y="86" width="6" height="5" rx="1" fill="url(#gold)" ${thin}/>
    <path d="M44 84 L28 100 L31 102 L46 88 Z" fill="url(#steel)" ${o}/>
    <path d="M44 84 L49 80" stroke="url(#leather)" stroke-width="5" stroke-linecap="round"/>
    <path d="M58 38 Q62 35 66 38" fill="none" stroke="#fff" stroke-opacity=".35" stroke-width="1.6"/>
  </g>
  <g class="arm" style="transform-origin:71px 72px">
    <path d="M71 72 L80 86" stroke="${INK}" stroke-width="8" stroke-linecap="round"/>
    <path d="M71 72 L80 86" stroke="url(#${s}-cloak)" stroke-width="4.6" stroke-linecap="round"/>
    <path d="M80 86 Q92 82 99 70 Q93 85 82 90 Z" fill="url(#steel)" ${o}/>
    <path d="M77 85 L83 91" stroke="url(#gold)" stroke-width="3.4" stroke-linecap="round"/>
  </g>`;
}

function sniper(s) {
  const c = TEAM[s];
  return `
  ${base(s)}
  <g class="body">
    <path d="M70 52 L80 40 L84 42 L74 56 Z M74 48 L86 38 L89 41 L77 52 Z" fill="#e9eef7" ${thin}/>
    <path d="M66 54 L78 50 L84 92 L72 96 Z" fill="url(#leather)" ${o}/>
    ${legs(51, 61, 100, 8, 'url(#leather)')}
    <path d="M44 66 Q60 58 76 66 L74 104 Q60 109 46 104 Z" fill="url(#leather)" ${o}/>
    <path d="M44 66 Q60 58 76 66 L72 74 Q60 69 48 74 Z" fill="url(#${s}-cloth)" ${o}/>
    <path d="M50 76 L70 100" stroke="url(#gold)" stroke-width="2.6"/>
    <path d="M46 102 Q60 107 74 102" fill="none" stroke="${c.main}" stroke-width="3"/>
    <path d="M60 38 C70 38 74 48 72 58 Q60 64 48 58 C46 48 50 38 60 38 Z" fill="url(#${s}-cloth)" ${o}/>
    <path d="M52 50 Q60 46 68 50 L67 58 Q60 61 53 58 Z" fill="url(#skin)" ${thin}/>
    <path d="M54 53 h4 M62 53 h4" stroke="${INK}" stroke-width="1.8" stroke-linecap="round"/>
    <path d="M70 42 Q82 32 92 34 Q82 38 74 46" fill="${c.glow}" ${thin}/>
    <path d="M52 41 Q57 38 62 38" fill="none" stroke="#fff" stroke-opacity=".6" stroke-width="1.8" stroke-linecap="round"/>
  </g>
  <g class="arm" style="transform-origin:46px 74px">
    <path d="M47 72 L36 80" stroke="${INK}" stroke-width="8" stroke-linecap="round"/>
    <path d="M47 72 L36 80" stroke="url(#leather)" stroke-width="4.6" stroke-linecap="round"/>
    <path d="M34 34 Q16 58 22 80 Q16 102 34 124" fill="none" stroke="${INK}" stroke-width="7.5" stroke-linecap="round"/>
    <path d="M34 34 Q16 58 22 80 Q16 102 34 124" fill="none" stroke="url(#wood)" stroke-width="4.4" stroke-linecap="round"/>
    <path d="M34 34 Q16 58 22 80 Q16 102 34 124" fill="none" stroke="url(#gold)" stroke-width="1.4" stroke-dasharray="6 9"/>
    <path class="string" d="M34 34 L34 124" stroke="#7ff6ff" stroke-width="1.4"/>
    <circle cx="21" cy="80" r="3.6" fill="url(#cyanGlow)"/>
    <circle cx="21" cy="80" r="2.2" fill="#bffaff" ${thin}/>
    <path d="M34 80 L60 80" stroke="#d9dde6" stroke-width="1.8"/>
    <path d="M60 80 l-6 -3 v6 z" fill="url(#steel)" ${thin}/>
  </g>`;
}

function archmage(s) {
  const c = TEAM[s];
  return `
  ${base(s)}
  <g class="body">
    <path d="M44 54 Q60 46 76 54 L94 118 Q60 126 26 118 Z" fill="url(#${s}-cloth)" ${o}/>
    <path d="M53 58 h14 l7 62 Q60 123 46 120 Z" fill="url(#${s}-cloak)" ${o}/>
    <path d="M56 70 l4 -4 l4 4 l-4 4 z M56 86 l4 -4 l4 4 l-4 4 z M55 102 l5 -5 l5 5 l-5 5 z" fill="url(#gold)" ${thin}/>
    <path d="M28 116 Q60 125 92 116" fill="none" stroke="url(#gold)" stroke-width="3"/>
    <path d="M40 52 L34 30 L48 44 L52 26 L60 40 L68 26 L72 44 L86 30 L80 52 Q60 60 40 52 Z" fill="url(#gold)" ${o}/>
    <path d="M60 30 C72 30 77 42 75 54 Q60 62 45 54 C43 42 48 30 60 30 Z" fill="url(#${s}-cloth)" ${o}/>
    <ellipse cx="60" cy="49" rx="9.5" ry="8.5" fill="#05060a" ${thin}/>
    <circle cx="56.3" cy="48.5" r="1.9" fill="#d6c2ff"/><circle cx="63.7" cy="48.5" r="1.9" fill="#d6c2ff"/>
    <ellipse class="halo" cx="60" cy="22" rx="17" ry="4.5" fill="none" stroke="url(#gold)" stroke-width="2.4"/>
    <ellipse cx="60" cy="22" rx="17" ry="4.5" fill="none" stroke="#c9a8ff" stroke-width=".9" stroke-dasharray="2 4"/>
    <circle class="mote" cx="30" cy="70" r="2.2" fill="#c9a8ff"/>
    <circle class="mote m2" cx="92" cy="62" r="1.8" fill="#7ff6ff"/>
    <path d="M34 72 Q28 84 33 94" fill="none" stroke="url(#${s}-cloth)" stroke-width="9" stroke-linecap="round"/>
    <circle cx="33" cy="96" r="5" fill="url(#skin)" ${thin}/>
    <circle cx="33" cy="96" r="8" fill="url(#violetGlow)" opacity=".8"/>
  </g>
  <g class="arm" style="transform-origin:80px 66px">
    <path d="M78 64 L88 82" stroke="${INK}" stroke-width="10" stroke-linecap="round"/>
    <path d="M78 64 L88 82" stroke="url(#${s}-cloth)" stroke-width="6.6" stroke-linecap="round"/>
    <path d="M92 122 L92 22" stroke="${INK}" stroke-width="6.5" stroke-linecap="round"/>
    <path d="M92 122 L92 22" stroke="url(#wood)" stroke-width="3.6" stroke-linecap="round"/>
    <path d="M82 22 Q84 6 92 4 Q100 6 102 22 Q97 14 92 14 Q87 14 82 22 Z" fill="url(#gold)" ${o}/>
    <circle cx="92" cy="14" r="17" fill="url(#violetGlow)" class="orbglow"/>
    <circle cx="92" cy="14" r="7.5" fill="url(#arcane)" ${thin}/>
    <circle cx="89.5" cy="11.5" r="2" fill="#fff" opacity=".9"/>
    <circle cx="89" cy="83" r="4.6" fill="url(#skin)" ${thin}/>
  </g>`;
}

function king(s) {
  const c = TEAM[s];
  return `
  ${base(s)}
  <g class="body">
    <path d="M42 56 Q60 50 78 56 L92 118 Q60 124 28 118 Z" fill="url(#${s}-cloth)" ${o}/>
    <path d="M30 116 Q60 124 90 116" fill="none" stroke="url(#gold)" stroke-width="3.2"/>
    <path d="M30 112 Q60 119 90 112" fill="none" stroke="#f2ead8" stroke-width="4" stroke-dasharray="3 4"/>
    ${legs(50, 62, 100, 8, 'url(#gold)')}
    <path d="M45 60 Q60 54 75 60 L73 100 Q60 105 47 100 Z" fill="url(#steel)" ${o}/>
    <path d="M51 64 Q60 60 69 64 L68 92 Q60 97 52 92 Z" fill="url(#gold)" ${o}/>
    <path d="M60 68 l5 7 l-5 9 l-5 -9 z" fill="${c.main}" ${thin}/>
    <path d="M40 60 Q42 52 52 54 L49 64 Q43 65 40 60 Z M80 60 Q78 52 68 54 L71 64 Q77 65 80 60 Z" fill="url(#gold)" ${o}/>
    <path d="M50 52 Q60 60 70 52 Q70 66 60 70 Q50 66 50 52 Z" fill="#e9e4da" ${o}/>
    <path d="M51 38 Q60 32 69 38 L69 50 Q60 56 51 50 Z" fill="url(#skin)" ${o}/>
    <path d="M54.5 44 h3.5 M62 44 h3.5" stroke="${INK}" stroke-width="2" stroke-linecap="round"/>
    <path d="M48 38 L46 20 L53 28 L60 14 L67 28 L74 20 L72 38 Q60 34 48 38 Z" fill="url(#gold)" ${o}/>
    <circle cx="60" cy="27" r="3" fill="${c.main}" ${thin}/><circle cx="60" cy="26" r="1" fill="#fff"/>
    <circle cx="51" cy="32" r="1.8" fill="${c.light}"/><circle cx="69" cy="32" r="1.8" fill="${c.light}"/>
    <circle cx="38" cy="86" r="5" fill="url(#steelDark)" ${o}/>
  </g>
  <g class="arm" style="transform-origin:78px 64px">
    <path d="M77 63 L86 82" stroke="${INK}" stroke-width="10" stroke-linecap="round"/>
    <path d="M77 63 L86 82" stroke="url(#steel)" stroke-width="6.6" stroke-linecap="round"/>
    <path d="M88 84 L98 40" stroke="${INK}" stroke-width="6.5" stroke-linecap="round"/>
    <path d="M88 84 L98 40" stroke="url(#gold)" stroke-width="3.6" stroke-linecap="round"/>
    <path d="M99 26 l6 6 l-2 8 l-8 2 l-6 -6 l2 -8 z" fill="url(#gold)" ${o}/>
    <circle cx="98" cy="34" r="4.5" fill="${c.main}" ${thin}/>
    <circle cx="96.8" cy="32.6" r="1.4" fill="#fff"/>
    <circle cx="87" cy="84" r="4.4" fill="url(#steelDark)" ${thin}/>
  </g>`;
}

const DRAW = { minion, warrior, assassin, sniper, archmage, king };

// Full figure as an <svg>. Red faces the other way so the two armies mirror.
export function figureSVG(type, side, extraClass = '') {
  const flip = side === 'r' ? ' flip' : '';
  return `<svg class="fig ${type}${flip} ${extraClass}" viewBox="0 0 120 134" aria-hidden="true">
    <g class="mirror"><g class="breath">${DRAW[type](side)}</g></g></svg>`;
}
