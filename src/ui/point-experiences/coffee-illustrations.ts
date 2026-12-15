import type { ExperienceVisual, PointExperienceIcon } from '../../tour/point-experiences';

const ICON_PATHS: Record<PointExperienceIcon, string> = {
  seed: '<path d="M12 3c-4.5 2.6-6.5 6.8-5.5 11.2.6 2.8 2.9 5.1 5.5 6.8 2.6-1.7 4.9-4 5.5-6.8C18.5 9.8 16.5 5.6 12 3Z"/><path d="M12 5.5c-1.1 3.6 1.1 8.4 0 13"/>',
  sprout: '<path d="M12 21V11"/><path d="M12 12c0-4.2-3.4-7-7.5-7 0 4.1 2.8 7 7.5 7Z"/><path d="M12 14c0-3.8 3.2-6.5 7-6.5 0 3.8-2.6 6.5-7 6.5Z"/>',
  flower: '<circle cx="12" cy="12" r="2.6"/><path d="M12 3.5c1.8 0 3 1.7 2.2 3.6L12 9.4 9.8 7.1C9 5.2 10.2 3.5 12 3.5Zm8.1 5.8c.6 1.7-.6 3.4-2.6 3.2L14.5 11l1.5-2.8c1.6-1.3 3.5-.6 4.1 1.1Zm-3.1 9.8c-1.4 1.1-3.4.5-3.9-1.4l-.2-3.2 3.1.6c1.7 1.1 2.4 2.9 1 4Zm-10 0c-1.4-1.1-.7-2.9 1-4l3.1-.6-.2 3.2c-.5 1.9-2.5 2.5-3.9 1.4ZM3.9 9.3c.6-1.7 2.5-2.4 4.1-1.1L9.5 11l-3 1.5c-2 .2-3.2-1.5-2.6-3.2Z"/>',
  cherry: '<path d="M12 4c1 3.2 2.5 5.5 4.5 7M12 4c-1.2 3.1-2.8 5.2-4.5 7"/><path d="M12 4c1.8-1 3.7-1.1 5.2-.2"/><circle cx="7.5" cy="15.5" r="4"/><circle cx="16.5" cy="15.5" r="4"/>',
  basket: '<path d="M5 10h14l-1.6 8.2a2 2 0 0 1-2 1.8H8.6a2 2 0 0 1-2-1.8L5 10Z"/><path d="M8 10 11 4.5M16 10 13 4.5M3.5 10h17"/>',
  roast: '<path d="M12 20c4.4 0 7.5-3.2 7.5-7.6 0-3.7-2.3-6.6-5.2-8.4-.2 2.4-1.3 3.8-2.9 4.7.2-2-.6-3.9-2.2-5.2-2.6 2.2-4.7 5.1-4.7 8.9 0 4.4 3.1 7.6 7.5 7.6Z"/>',
  cup: '<path d="M4 9h12v5a5 5 0 0 1-5 5H9a5 5 0 0 1-5-5V9Z"/><path d="M16 10h2a2.5 2.5 0 0 1 0 5h-2M6 21h10M8.5 5.5c0-1.2 1-1.8 1-3M12.5 5.5c0-1.2 1-1.8 1-3"/>',
};

export function getExperienceIconSvg(icon: PointExperienceIcon): string {
  return `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">${ICON_PATHS[icon]}</svg>`;
}

function wrapScene(bgTop: string, bgBottom: string, body: string): string {
  return `<svg viewBox="0 0 400 250" xmlns="http://www.w3.org/2000/svg" role="img">
    <defs>
      <linearGradient id="bg" x1="0%" y1="0%" x2="100%" y2="100%">
        <stop offset="0%" stop-color="${bgTop}"/>
        <stop offset="100%" stop-color="${bgBottom}"/>
      </linearGradient>
      <radialGradient id="glow" cx="50%" cy="42%" r="55%">
        <stop offset="0%" stop-color="#ffe2b6" stop-opacity="0.22"/>
        <stop offset="100%" stop-color="#ffe2b6" stop-opacity="0"/>
      </radialGradient>
    </defs>
    <rect width="400" height="250" fill="url(#bg)"/>
    <rect width="400" height="250" fill="url(#glow)"/>
    ${body}
  </svg>`;
}

function soilHill(y = 178): string {
  return `<path d="M0 ${y} Q110 ${y - 16} 210 ${y - 6} T400 ${y} L400 250 L0 250 Z" fill="#3a281c"/><path d="M0 ${y + 12} Q130 ${y} 240 ${y + 8} T400 ${y + 14} L400 250 L0 250 Z" fill="#281a12" opacity=".75"/>`;
}

function seedSvg(stage: number): string {
  const soil = soilHill(174);
  if (stage === 1) {
    return wrapScene('#1b3027', '#101d18', `${soil}<ellipse cx="200" cy="184" rx="28" ry="18" fill="#d7b380" stroke="#ffe2b6" stroke-width="2"/><path d="M174 184 Q200 176 226 184" stroke="#7d5934" stroke-width="2.5" fill="none"/><circle cx="152" cy="144" r="4" fill="#c2f2ef" opacity=".55"/><circle cx="248" cy="132" r="3" fill="#c2f2ef" opacity=".45"/>`);
  }
  if (stage === 2) {
    return wrapScene('#1c3329', '#101d18', `${soil}<path d="M200 184 Q198 206 188 224 M200 192 Q208 210 218 222" stroke="#efe0be" stroke-width="4" stroke-linecap="round" fill="none"/><ellipse cx="200" cy="176" rx="25" ry="17" fill="#d7b380" stroke="#ffe2b6" stroke-width="2"/><path d="M178 176 Q200 169 222 176" stroke="#7d5934" stroke-width="2.2" fill="none"/>`);
  }
  if (stage === 3) {
    return wrapScene('#1d382d', '#11211b', `${soil}<path d="M200 176 Q198 198 188 224 M200 184 Q210 206 218 220" stroke="#e4d4b0" stroke-width="3.5" stroke-linecap="round" fill="none"/><path d="M200 176 Q202 135 200 108" stroke="#8dcf76" stroke-width="6" stroke-linecap="round" fill="none"/><ellipse cx="200" cy="100" rx="18" ry="13" fill="#d7b380" stroke="#ffe2b6" stroke-width="2"/>`);
  }
  if (stage === 4) {
    return wrapScene('#1f3d30', '#12241d', `${soil}<path d="M200 176 L200 104" stroke="#7ac766" stroke-width="6" stroke-linecap="round"/><path d="M200 106 C176 80 144 82 142 104 C158 118 182 118 200 106Z" fill="#6cc76f" stroke="#c2f2ef" stroke-width="1.5"/><path d="M200 106 C224 80 256 82 258 104 C242 118 218 118 200 106Z" fill="#82da7c" stroke="#c2f2ef" stroke-width="1.5"/>`);
  }
  return wrapScene('#214233', '#13261e', `${soil}<path d="M200 176 L200 78" stroke="#6ebb5e" stroke-width="6" stroke-linecap="round"/><path d="M200 116 C168 98 144 104 138 122 C158 134 182 130 200 116Z" fill="#57b05f"/><path d="M200 116 C232 98 256 104 262 122 C242 134 218 130 200 116Z" fill="#6bc46c"/><path d="M200 84 C172 56 146 58 140 78 C160 94 184 94 200 84Z" fill="#77d675" stroke="#c2f2ef" stroke-width="1.4"/><path d="M200 84 C228 56 254 58 260 78 C240 94 216 94 200 84Z" fill="#8ce382" stroke="#c2f2ef" stroke-width="1.4"/>`);
}

function nurserySvg(stage: number): string {
  if (stage === 5) {
    return wrapScene('#204839', '#11261e', `<path d="M0 154 Q140 120 270 146 T400 132 L400 250 L0 250Z" fill="#2d4c32"/><path d="M0 184 Q160 166 280 180 T400 174 L400 250 L0 250Z" fill="#3e2b1d"/><path d="M200 186 L200 72" stroke="#6aa956" stroke-width="7" stroke-linecap="round"/><g fill="#5ec268" stroke="#c2f2ef" stroke-width="1.2"><path d="M200 144 C156 122 126 130 120 150 C148 164 178 158 200 144Z"/><path d="M200 144 C244 122 274 130 280 150 C252 164 222 158 200 144Z"/><path d="M200 108 C160 82 132 88 128 110 C152 124 180 120 200 108Z"/><path d="M200 108 C240 82 268 88 272 110 C248 124 220 120 200 108Z"/><path d="M200 76 C174 48 152 50 150 68 C168 82 186 84 200 76Z"/><path d="M200 76 C226 48 248 50 250 68 C232 82 214 84 200 76Z"/></g><circle cx="200" cy="186" r="24" fill="none" stroke="#ffe2b6" stroke-width="2" stroke-dasharray="5 5"/>`);
  }
  const bag = '<path d="M158 152 L242 152 L234 228 Q200 236 166 228 Z" fill="#232c29" stroke="#7d988e" stroke-width="2"/><ellipse cx="200" cy="152" rx="42" ry="9" fill="#463022"/>';
  const height = 148 - stage * 20;
  let leaves = '';
  for (let i = 0; i < stage; i++) {
    const y = 136 - i * 18;
    const span = 24 + i * 8;
    leaves += `<path d="M200 ${y} C${200 - span} ${y - 16} ${200 - span - 14} ${y - 6} ${200 - span - 16} ${y + 6} C${200 - span + 6} ${y + 14} ${200 - 12} ${y + 10} 200 ${y}Z" fill="#63c26b"/><path d="M200 ${y} C${200 + span} ${y - 16} ${200 + span + 14} ${y - 6} ${200 + span + 16} ${y + 6} C${200 + span - 6} ${y + 14} ${200 + 12} ${y + 10} 200 ${y}Z" fill="#7bd87c"/>`;
  }
  const roots = stage >= 3 ? '<path d="M200 158 Q186 184 176 208 M200 158 Q202 190 200 216 M200 158 Q216 186 224 208" stroke="#f0dfb8" stroke-width="2.2" fill="none" opacity=".75"/>' : '';
  return wrapScene('#1b332b', '#101e19', `${bag}${roots}<path d="M200 152 L200 ${height}" stroke="#72bd62" stroke-width="5.5" stroke-linecap="round"/>${leaves}`);
}

function flowerSvg(mode: 'buds' | 'open' | 'macro'): string {
  if (mode === 'macro') {
    return wrapScene('#183029', '#0e1d18', `
      <path d="M200 185 L200 238" stroke="#539758" stroke-width="9" stroke-linecap="round"/>
      <ellipse cx="200" cy="184" rx="19" ry="13" fill="#4f9952" stroke="#c2f2ef" stroke-width="1.5"/>
      <g fill="#fffdf6" stroke="#ffe2b6" stroke-width="1.6">
        <path d="M200 124 C172 108 118 82 102 96 C92 114 140 144 200 134Z"/>
        <path d="M200 124 C228 108 282 82 298 96 C308 114 260 144 200 134Z"/>
        <path d="M200 126 C168 134 122 158 122 178 C138 190 174 166 200 142Z"/>
        <path d="M200 126 C232 134 278 158 278 178 C262 190 226 166 200 142Z"/>
        <path d="M200 124 C180 86 186 44 200 36 C214 44 220 86 200 124Z"/>
      </g>
      <path d="M200 176 L200 54" stroke="#85d68a" stroke-width="4.5" stroke-linecap="round"/>
      <path d="M200 56 Q191 44 186 42 M200 56 Q209 44 214 42" stroke="#c2f2ef" stroke-width="3.2" stroke-linecap="round" fill="none"/>
      <path d="M200 126 Q234 96 254 68 M200 126 Q244 106 270 86 M200 126 Q166 96 146 68" stroke="#f7e8bd" stroke-width="2.4" fill="none"/>
      <ellipse cx="255" cy="64" rx="7" ry="4" transform="rotate(-24 255 64)" fill="#f2c45a"/>
      <ellipse cx="272" cy="83" rx="7" ry="4" transform="rotate(-14 272 83)" fill="#f2c45a"/>
      <ellipse cx="145" cy="64" rx="7" ry="4" transform="rotate(24 145 64)" fill="#f2c45a"/>
    `);
  }
  const branch = '<path d="M26 176 Q170 142 374 108" stroke="#6c4b32" stroke-width="9" stroke-linecap="round" fill="none"/>';
  const leaves = '<path d="M90 158 C64 114 96 80 132 106 C134 134 116 150 90 158Z" fill="#3f8f4d"/><path d="M260 128 C258 80 296 62 320 96 C306 122 284 128 260 128Z" fill="#4aa358"/><path d="M180 144 C190 184 232 198 250 168 C236 146 208 140 180 144Z" fill="#347941"/>';
  if (mode === 'buds') {
    const buds = [125, 195, 270].map((x, i) => {
      const y = 152 - i * 16;
      return `<ellipse cx="${x}" cy="${y - 12}" rx="8" ry="15" fill="#e6f5dc" stroke="#c2f2ef" stroke-width="1.4"/><ellipse cx="${x + 14}" cy="${y - 6}" rx="7" ry="13" transform="rotate(22 ${x + 14} ${y - 6})" fill="#d4ecc7"/>`;
    }).join('');
    return wrapScene('#1b362d', '#10201a', `${branch}${leaves}${buds}`);
  }
  const blooms = [120, 196, 274].map((x, i) => {
    const y = 148 - i * 16;
    return `<g transform="translate(${x} ${y - 10})"><circle cx="0" cy="-14" r="9" fill="#fffdf6"/><circle cx="13" cy="-4" r="9" fill="#fffdf6"/><circle cx="8" cy="11" r="9" fill="#fffdf6"/><circle cx="-8" cy="11" r="9" fill="#fffdf6"/><circle cx="-13" cy="-4" r="9" fill="#fffdf6"/><circle cx="0" cy="0" r="5" fill="#f3c969"/></g>`;
  }).join('');
  return wrapScene('#1d3b31', '#11221c', `${branch}${leaves}${blooms}`);
}

function fruitSvg(stage: number): string {
  const colors = ['#59a84f', '#73ba52', '#e49a3a', '#c92e36'];
  const accent = ['#90da7f', '#a6df7e', '#ffd074', '#ff7c7c'];
  const c = colors[stage - 1] ?? colors[3];
  const a = accent[stage - 1] ?? accent[3];
  const branch = '<path d="M24 148 Q186 122 376 112" stroke="#6c4b32" stroke-width="9" stroke-linecap="round" fill="none"/><path d="M72 136 C54 88 94 64 128 96 C120 124 98 134 72 136Z" fill="#3a8548"/><path d="M276 116 C284 70 326 62 344 96 C326 116 302 120 276 116Z" fill="#469a53"/>';
  const r = 13 + stage * 2.5;
  const cherries = [[142, 146], [174, 152], [204, 142], [234, 148], [262, 138]].map(([cx, cy]) =>
    `<circle cx="${cx}" cy="${cy}" r="${r}" fill="${c}" stroke="#231812" stroke-opacity=".28" stroke-width="1.5"/><ellipse cx="${cx - r * 0.28}" cy="${cy - r * 0.28}" rx="${r * 0.26}" ry="${r * 0.18}" fill="${a}" opacity=".75"/>`,
  ).join('');
  return wrapScene('#1b352c', '#101f19', `${branch}${cherries}`);
}

function compareSvg(ripe: boolean): string {
  const fill = ripe ? '#c82934' : '#5ea64e';
  const hi = ripe ? '#ff8b8b' : '#a4e38c';
  const pulp = ripe ? '#ffdb99' : '#d8ecc4';
  return wrapScene(ripe ? '#2e1d20' : '#1a3326', '#101a16', `
    <circle cx="152" cy="126" r="56" fill="${fill}" stroke="#ffe2b6" stroke-opacity=".45" stroke-width="2"/>
    <ellipse cx="132" cy="102" rx="16" ry="11" transform="rotate(-28 132 102)" fill="${hi}" opacity=".68"/>
    <circle cx="256" cy="126" r="52" fill="${fill}" stroke="#ffe2b6" stroke-opacity=".45" stroke-width="2"/>
    <circle cx="256" cy="126" r="41" fill="${pulp}"/>
    <ellipse cx="242" cy="126" rx="12" ry="22" fill="#e5d5b3" stroke="#785b3d" stroke-width="2"/>
    <ellipse cx="270" cy="126" rx="12" ry="22" fill="#e5d5b3" stroke="#785b3d" stroke-width="2"/>
  `);
}

function harvestBranchSvg(): string {
  return wrapScene('#19332a', '#0f1e18', `
    <path d="M18 118 Q185 88 384 96" stroke="#6c4b32" stroke-width="10" stroke-linecap="round" fill="none"/>
    <path d="M46 112 Q180 128 340 132" stroke="#5c3f29" stroke-width="6" stroke-linecap="round" fill="none"/>
    <path d="M54 96 C44 50 86 34 114 68 C100 94 78 100 54 96Z" fill="#3a8648"/>
    <path d="M174 88 C176 42 222 36 240 72 C220 92 198 94 174 88Z" fill="#469b54"/>
    <path d="M294 92 C308 48 352 46 364 82 C340 98 318 98 294 92Z" fill="#3c8a4a"/>
    <path d="M104 128 C98 168 138 182 162 152 C148 132 126 126 104 128Z" fill="#31743e"/>
    <path d="M254 134 C258 176 300 184 320 152 C302 134 278 130 254 134Z" fill="#377e44"/>
  `);
}

function processSvg(stepIndex: number): string {
  const icons = [
    '<rect x="115" y="96" width="170" height="82" rx="16" fill="#2c4940" stroke="#c2f2ef" stroke-width="2"/><circle cx="165" cy="126" r="11" fill="#c92e36"/><circle cx="195" cy="134" r="11" fill="#d83a40"/><circle cx="225" cy="124" r="11" fill="#c92e36"/>',
    '<circle cx="200" cy="124" r="54" fill="#2d443c" stroke="#ffe2b6" stroke-width="2.5"/><circle cx="200" cy="124" r="24" fill="#c92e36"/><ellipse cx="268" cy="144" rx="14" ry="10" fill="#e6cfa4"/>',
    '<rect x="122" y="88" width="156" height="96" rx="14" fill="#244038" stroke="#c2f2ef" stroke-width="2"/><path d="M126 124 Q165 112 200 124 T274 124 L274 180 L126 180Z" fill="#d9b46e" opacity=".75"/><circle cx="168" cy="108" r="5" fill="#c2f2ef"/><circle cx="208" cy="102" r="7" fill="#c2f2ef"/><circle cx="238" cy="112" r="4" fill="#c2f2ef"/>',
    '<path d="M74 148 Q140 128 200 148 T326 148" stroke="#7fe4e0" stroke-width="10" stroke-linecap="round" fill="none"/><path d="M84 166 Q146 146 204 166 T320 166" stroke="#c2f2ef" stroke-width="6" stroke-linecap="round" fill="none"/><ellipse cx="182" cy="126" rx="13" ry="9" fill="#efe2c4"/><ellipse cx="216" cy="122" rx="13" ry="9" fill="#efe2c4"/>',
    '<circle cx="200" cy="72" r="26" fill="#ffd97d"/><path d="M90 168 L310 168 L292 198 L108 198 Z" fill="#6b4c32" stroke="#ffe2b6" stroke-width="2"/><ellipse cx="152" cy="162" rx="12" ry="7" fill="#e6cf9f"/><ellipse cx="186" cy="160" rx="12" ry="7" fill="#e6cf9f"/><ellipse cx="220" cy="162" rx="12" ry="7" fill="#e6cf9f"/><ellipse cx="254" cy="160" rx="12" ry="7" fill="#e6cf9f"/>',
    '<ellipse cx="176" cy="126" rx="22" ry="30" fill="#89a87a" stroke="#c2f2ef" stroke-width="2"/><ellipse cx="226" cy="126" rx="22" ry="30" fill="#98b788" stroke="#c2f2ef" stroke-width="2"/><path d="M176 98 Q182 126 176 154 M226 98 Q220 126 226 154" stroke="#47613e" stroke-width="2.5" fill="none"/>',
    '<circle cx="200" cy="126" r="56" fill="#3a2319" stroke="#ffb36b" stroke-width="2.5"/><ellipse cx="182" cy="122" rx="16" ry="22" transform="rotate(-18 182 122)" fill="#7d4827" stroke="#ffd59a" stroke-width="1.5"/><ellipse cx="218" cy="130" rx="16" ry="22" transform="rotate(16 218 130)" fill="#65371c" stroke="#ffd59a" stroke-width="1.5"/>',
    '<path d="M126 186 Q200 102 274 186 Z" fill="#6b3e22" stroke="#ffe2b6" stroke-width="2"/><circle cx="176" cy="164" r="3" fill="#c79563"/><circle cx="202" cy="152" r="3" fill="#c79563"/><circle cx="224" cy="168" r="3" fill="#c79563"/>',
  ];
  return wrapScene('#1c3029', '#111c18', icons[stepIndex - 1] ?? icons[0]);
}

function brewSvg(stepIndex: number): string {
  if (stepIndex === 1) {
    return wrapScene('#222e29', '#121a17', '<ellipse cx="200" cy="176" rx="76" ry="22" fill="#2d3e37" stroke="#ffe2b6" stroke-width="2"/><path d="M140 172 Q200 112 260 172 Z" fill="#6b3e22"/><path d="M242 98 L288 76" stroke="#ffe2b6" stroke-width="5" stroke-linecap="round"/><ellipse cx="236" cy="102" rx="22" ry="11" fill="#3a5248" stroke="#ffe2b6" stroke-width="2"/>');
  }
  if (stepIndex === 2) {
    return wrapScene('#1e302a', '#111d18', '<path d="M138 66 L262 66 L216 146 L184 146 Z" fill="#f2ead9" stroke="#ffe2b6" stroke-width="2.5"/><path d="M164 106 L236 106 L216 144 L184 144 Z" fill="#6b3e22"/><path d="M156 148 L244 148 L256 210 Q200 222 144 210 Z" fill="#2c443d" fill-opacity=".55" stroke="#c2f2ef" stroke-width="2"/>');
  }
  return wrapScene('#1e2d28', '#111a17', '<path d="M144 58 L256 58 L214 134 L186 134 Z" fill="#f2ead9" stroke="#ffe2b6" stroke-width="2.2"/><path d="M168 96 L232 96 L214 132 L186 132 Z" fill="#62361c"/><path d="M152 148 L248 148 L260 212 Q200 224 140 212 Z" fill="#2c443d" fill-opacity=".45" stroke="#c2f2ef" stroke-width="2"/><path d="M146 184 L254 184 L259 211 Q200 222 141 211 Z" fill="#6e3819" opacity=".9"/><line x1="200" y1="136" x2="200" y2="178" stroke="#c47a3f" stroke-width="4" stroke-dasharray="6 6"/>');
}

export function getIllustrationMarkup(key: string): string {
  if (key.startsWith('seed-')) return seedSvg(Number(key.slice(5)) || 1);
  if (key.startsWith('nursery-')) return nurserySvg(Number(key.slice(8)) || 1);
  if (key === 'flower-buds') return flowerSvg('buds');
  if (key === 'flower-open') return flowerSvg('open');
  if (key === 'flower-macro') return flowerSvg('macro');
  if (key.startsWith('fruit-')) return fruitSvg(Number(key.slice(6)) || 1);
  if (key === 'compare-green') return compareSvg(false);
  if (key === 'compare-ripe') return compareSvg(true);
  if (key === 'harvest-branch') return harvestBranchSvg();
  if (key.startsWith('proc-')) return processSvg(Number(key.slice(5)) || 1);
  if (key.startsWith('brew-')) return brewSvg(Number(key.slice(5)) || 1);
  return wrapScene('#1e312a', '#101a16', '');
}

export function renderExperienceVisual(container: HTMLElement, visual: ExperienceVisual) {
  if (visual.imageSrc) {
    const img = document.createElement('img');
    img.src = visual.imageSrc;
    img.alt = visual.alt;
    img.className = 'point-exp-photo';
    container.replaceChildren(img);
    return;
  }
  container.innerHTML = getIllustrationMarkup(visual.illustration);
  const svg = container.querySelector('svg');
  if (svg) svg.setAttribute('aria-label', visual.alt);
}
