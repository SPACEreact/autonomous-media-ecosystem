// The four channel looks on Instagram, as data plus HTML builders for igmock.mjs.
// Sample copy only (topics come later from research). No em dashes in copy.

// in-world stills: camera [x,y,z] in metres, look-at point, game hour
export const SHOTS = [
  // Rhea, Kesarganj Times
  { id: 'R1', h: 7.0, cam: [-16.25, 11.25, -9.6], look: [-16.4, 11.15, -7.6] },
  { id: 'R2', h: 7.3, cam: [-15.0, 11.7, -10.3], look: [-16.6, 10.9, -7.4] },
  { id: 'R3', h: 10.2, cam: [-12.7, 1.5, 4.6], look: [-13.2, 1.45, 6.6] },
  { id: 'R4', h: 9.0, cam: [-9, 1.6, 2], look: [-15, 8, 12] },
  { id: 'R5', h: 8.47, cam: [14, 2.6, -23], look: [40, 2, -19.8], wait: 1800 },
  { id: 'R6', h: 7.6, cam: [7.5, 1.6, 2.2], look: [0, 1.4, -1] },
  // Kabir, tapri stories
  { id: 'K1', h: 7.7, cam: [0.9, 1.55, 1.4], look: [0.15, 1.5, -2.35] },
  { id: 'K2', h: 17.0, cam: [3.5, 2.2, 3.2], look: [0, 1.2, -2] },
  { id: 'K3', h: 17.2, cam: [0.6, 1.7, -0.9], look: [0.0, 1.3, -2.6] },
  { id: 'K4', h: 18.4, cam: [-8, 1.6, 2], look: [10, 2, 0] },
  { id: 'K5', h: 0.5, cam: [17, 1.6, -108.5], look: [14, 1.2, -116] },
  { id: 'K6', h: 20.0, cam: [-3, 2, -38], look: [-15, 1, -42] },
  // Aarav, yatra
  { id: 'A1', h: 18.0, cam: [-7.4, 1.45, -42.0], look: [-8, 1.45, -39.6] },
  { id: 'A2', h: 17.8, cam: [14, 1.7, -46], look: [14, 20, -128] },
  { id: 'A3', h: 7.0, cam: [-17, 1.6, -33], look: [-22, 2.5, -40] },
  { id: 'A4', h: 8.3, cam: [30, 2.2, -23.5], look: [4, 2, -20] },
  { id: 'A5', h: 10.0, cam: [17, 1.6, -104], look: [14, 14, -128] },
  { id: 'A6', h: 5.6, cam: [-2, 1.8, -39], look: [-12, 1, -44] },
  // Vikram, money on the verandah
  { id: 'V1', h: 18.0, cam: [4.6, 7.85, -4.3], look: [5.2, 7.8, -6.4] },
  { id: 'V2', h: 18.2, cam: [6, 1.5, 1.5], look: [5, 6.8, -6] },
  { id: 'V3', h: 12.0, cam: [-14.8, 1.6, 11.6], look: [-12.8, 1.45, 11.2] },
  { id: 'V4', h: 18.3, cam: [5, 7.9, -6.6], look: [-20, 4, -60] },
  { id: 'V5', h: 11.0, cam: [14, 1.6, 0], look: [12, 1.3, -3.7] },
  { id: 'V6', h: 17.9, cam: [30, 25, 30], look: [0, 0, -20] },
];

const UI = `'Segoe UI', system-ui, sans-serif`;
const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;');
const img = (id) => `stills/${id}.png`;
// a face crop for a circle of `box` px: [still, faceX, faceY] in still pixels, ~380 px of still across
const avaCss = ([id, fx, fy], box) => { const k = box / 380; return `background-image:url(${img(id)});background-size:${1080 * k}px ${1920 * k}px;background-position:${box / 2 - fx * k}px ${box / 2 - fy * k}px`; };

// ---- Instagram chrome (light mode), drawn generically ----
const ICON = {
  heart: '<path d="M12 21s-7.5-4.6-9.6-9.2C.9 8.4 3 4.5 6.7 4.5c2.1 0 3.6 1.2 4.3 2.4.7-1.2 2.2-2.4 4.3-2.4 3.7 0 5.8 3.9 4.3 7.3C19.5 16.4 12 21 12 21z" fill="none" stroke="currentColor" stroke-width="2"/>',
  comment: '<path d="M20.5 12a8.5 8.5 0 1 1-3.4-6.8A8.5 8.5 0 0 1 20.5 12zm0 0 1 8.5-4.8-2.6" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/>',
  send: '<path d="M22 3 9.5 13.5M22 3l-7 18-3.5-7.5L4 10z" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/>',
  more: '<circle cx="5" cy="12" r="1.8" fill="currentColor"/><circle cx="12" cy="12" r="1.8" fill="currentColor"/><circle cx="19" cy="12" r="1.8" fill="currentColor"/>',
  grid: '<path d="M3 3h18v18H3zM9 3v18M15 3v18M3 9h18M3 15h18" fill="none" stroke="currentColor" stroke-width="2"/>',
  reels: '<rect x="3" y="3" width="18" height="18" rx="4" fill="none" stroke="currentColor" stroke-width="2"/><path d="M3 8h18M8 3l3 5M14 3l3 5M10 11.5v6l5-3z" fill="none" stroke="currentColor" stroke-width="1.8"/>',
  tag: '<rect x="4" y="3" width="16" height="18" rx="3" fill="none" stroke="currentColor" stroke-width="2"/><circle cx="12" cy="10" r="3" fill="none" stroke="currentColor" stroke-width="2"/><path d="M7 18c1-2.5 3-3.5 5-3.5s4 1 5 3.5" fill="none" stroke="currentColor" stroke-width="2"/>',
  back: '<path d="M15 4 7 12l8 8" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/>',
  music: '<path d="M9 18V5l11-2v13M9 18a3 3 0 1 1-3-3 3 3 0 0 1 3 3zm11-2a3 3 0 1 1-3-3 3 3 0 0 1 3 3z" fill="none" stroke="currentColor" stroke-width="2"/>',
};
const svg = (k, s = 56) => `<svg width="${s}" height="${s}" viewBox="0 0 24 24">${ICON[k]}</svg>`;

const BASE_CSS = `
*{box-sizing:border-box;margin:0;padding:0}
html,body{width:1080px;height:1920px;overflow:hidden;background:#fff;font-family:${UI};color:#111}
.status{height:66px;display:flex;justify-content:space-between;align-items:center;padding:0 48px;font-weight:600;font-size:30px}
.top{height:96px;display:flex;align-items:center;gap:26px;padding:0 34px;font-size:40px;font-weight:700}
.top .sp{flex:1}
.head{display:flex;align-items:center;padding:16px 40px 0 40px;gap:40px}
.ava{width:200px;height:200px;border-radius:50%;padding:7px;flex:none}
.ava div{width:100%;height:100%;border-radius:50%;border:6px solid #fff;background-size:cover}
.stats{display:flex;flex:1;justify-content:space-around;text-align:center}
.stats b{display:block;font-size:40px}.stats span{font-size:28px;color:#222}
.bio{padding:22px 40px 0;font-size:29px;line-height:1.36}
.bio .nm{font-weight:700}.bio .cat{color:#737373}.bio .ln{color:#00376b;font-weight:600}
.btns{display:flex;gap:14px;padding:26px 40px 0}
.btns div{flex:1;height:72px;border-radius:16px;display:grid;place-items:center;font-weight:700;font-size:29px;background:#efefef}
.btns .f{background:#0095f6;color:#fff}
.hl{display:flex;gap:30px;padding:30px 40px 0}
.hl div{width:150px;text-align:center;font-size:24px}
.hl i{display:block;width:150px;height:150px;border-radius:50%;border:3px solid #dbdbdb;padding:6px;margin-bottom:10px}
.hl i b{display:block;width:100%;height:100%;border-radius:50%;background-size:cover;background-position:center}
.tabs{display:flex;margin-top:26px;border-top:1px solid #dbdbdb}
.tabs div{flex:1;height:96px;display:grid;place-items:center;color:#8e8e8e}
.tabs div.on{color:#111;border-bottom:3px solid #111}
.grid{display:grid;grid-template-columns:repeat(3,357px);gap:4px;justify-content:center}
.cell{width:357px;height:476px;overflow:hidden;position:relative;background:#ddd}
.cover{position:absolute;left:0;top:0;width:1080px;height:1440px;transform:scale(.3306);transform-origin:0 0;overflow:hidden}
.cover .bg{position:absolute;left:0;top:-240px;width:1080px;height:1920px;background-size:cover;background-position:center}
.cell .rl{position:absolute;right:14px;top:14px;color:#fff;filter:drop-shadow(0 1px 2px rgba(0,0,0,.6))}
/* reel */
.reel{position:relative;width:1080px;height:1920px;overflow:hidden;background:#000}
.reel .bg{position:absolute;inset:0;background-size:cover;background-position:center}
.rail{position:absolute;right:28px;bottom:330px;display:flex;flex-direction:column;gap:44px;color:#fff;align-items:center;filter:drop-shadow(0 2px 3px rgba(0,0,0,.5))}
.who{position:absolute;left:40px;bottom:210px;right:180px;color:#fff;font-size:30px;text-shadow:0 1px 3px rgba(0,0,0,.6)}
.who .u{display:flex;align-items:center;gap:18px;font-weight:700}
.who .u i{width:76px;height:76px;border-radius:50%;border:3px solid #fff;background-size:cover;background-position:center}
.who .u em{font-style:normal;border:2px solid #fff;border-radius:12px;padding:4px 18px;font-size:26px}
.who p{margin-top:16px;line-height:1.35}
.who .au{margin-top:14px;display:flex;gap:12px;align-items:center;font-size:26px}
.rtop{position:absolute;left:0;right:0;top:66px;height:96px;display:flex;align-items:center;padding:0 40px;color:#fff;font-size:40px;font-weight:700;text-shadow:0 1px 3px rgba(0,0,0,.6)}
.navbar{position:absolute;left:0;right:0;bottom:0;height:150px;background:#000;display:flex;justify-content:space-around;align-items:center;color:#fff}
.navbar span{width:48px;height:48px;border-radius:10px;border:3.5px solid #fff;display:block}
`;

function profilePage(ch) {
  const covers = ch.covers.map((c) => `<div class="cell"><div class="cover"><div class="bg" style="background-image:url(${img(c.still)})"></div>${ch.cover(c)}</div><div class="rl">${svg('reels', 40)}</div></div>`).join('');
  return `<!doctype html><html><head><meta charset="utf-8"><style>${BASE_CSS}${ch.css}</style></head><body>
  <div class="status"><span>9:41</span><span>5G ▮▮▮ 82%</span></div>
  <div class="top">${svg('back', 50)}<span>${esc(ch.handle)}</span><span class="sp"></span>${svg('more', 50)}</div>
  <div class="head"><div class="ava" style="background:${ch.ring}"><div style="${avaCss(ch.avatar, 174)}"></div></div>
    <div class="stats"><div><b>${ch.covers.length * 4}</b><span>posts</span></div><div><b>0</b><span>followers</span></div><div><b>3</b><span>following</span></div></div></div>
  <div class="bio"><div class="nm">${esc(ch.name)}</div><div class="cat">${esc(ch.category)}</div>${ch.bio.map((l) => `<div>${esc(l)}</div>`).join('')}<div class="ln">${esc(ch.link)}</div></div>
  <div class="btns"><div class="f">Follow</div><div>Message</div><div style="flex:.32">⌄</div></div>
  <div class="hl">${ch.highlights.map(([l, id, pos]) => `<div><i><b style="background-image:url(${img(id)});background-position:${pos || 'center'};background-size:${pos ? '400%' : 'cover'}"></b></i>${esc(l)}</div>`).join('')}</div>
  <div class="tabs"><div class="on">${svg('grid', 44)}</div><div>${svg('reels', 44)}</div><div>${svg('tag', 44)}</div></div>
  <div class="grid">${covers}</div>
  </body></html>`;
}
function reelPage(ch) {
  const r = ch.reel;
  return `<!doctype html><html><head><meta charset="utf-8"><style>${BASE_CSS}${ch.css}</style></head><body>
  <div class="reel"><div class="bg" style="background-image:url(${img(r.still)})"></div>
  ${ch.reelOverlay(r)}
  <div class="rtop">Reels</div>
  <div class="rail">${svg('heart', 64)}${svg('comment', 64)}${svg('send', 64)}${svg('more', 64)}</div>
  <div class="who"><div class="u"><i style="${avaCss(ch.avatar, 70)}"></i>${esc(ch.handle)}<em>Follow</em></div>
    <p>${esc(r.caption)}</p><div class="au">${svg('music', 30)}<span>${esc(r.audio)}</span></div></div>
  <div class="navbar"><span></span><span></span><span></span><span></span><span style="border-radius:50%"></span></div>
  </div></body></html>`;
}

// =============== 01 Rhea: Kesarganj Times ===============
const rhea = {
  key: '01_rhea_kesarganj_times', handle: 'kesarganj.times', name: 'Rhea Kapoor · Kesarganj Times', category: 'News & media website',
  bio: ['Roz subah 9 baje ki tech khabar, terrace room se.', 'Ek hi sawaal: kaam ka hai ya nahi?', 'Chai: Kabir chacha ki tapri.'], link: 'kesarganj.town/times',
  ring: 'linear-gradient(135deg,#1E7A7A,#E86A4A)', avatar: ['R1', 545, 880],
  highlights: [['Kaam ka', 'R6'], ['Bekaar', 'R3'], ['Desk tour', 'R2'], ['Train', 'R5'], ['Kesarganj', 'R4']],
  css: `
  .rt-tape{position:absolute;left:70px;top:150px;background:rgba(242,214,120,.88);padding:16px 34px;font:700 40px Bahnschrift,${UI};letter-spacing:.14em;color:#1F2933;transform:rotate(-3deg);box-shadow:0 2px 6px rgba(0,0,0,.25)}
  .rt-label{position:absolute;left:70px;right:90px;top:300px;background:#FFFDF8;padding:40px 46px 46px;transform:rotate(-1.6deg);box-shadow:0 10px 24px rgba(0,0,0,.35);border-left:18px solid #1E7A7A}
  .rt-label h1{font:700 92px/1.02 Bahnschrift,${UI};text-transform:uppercase;color:#1F2933;letter-spacing:-.01em}
  .rt-stamp{position:absolute;right:80px;top:820px;width:330px;height:330px;border-radius:50%;display:grid;place-items:center;text-align:center;transform:rotate(9deg);font:700 58px/1 Bahnschrift,${UI};letter-spacing:.06em;color:#fff;border:12px double rgba(255,255,255,.85);box-shadow:0 8px 20px rgba(0,0,0,.35)}
  .rt-lower{position:absolute;left:46px;top:1080px;background:#FFFDF8;padding:18px 30px;transform:rotate(-1deg);box-shadow:0 6px 14px rgba(0,0,0,.35);border-left:14px solid #E86A4A}
  .rt-lower b{display:block;font:700 44px Bahnschrift,${UI};color:#1F2933;letter-spacing:.04em}.rt-lower span{font:600 30px Bahnschrift,${UI};color:#1E7A7A}
  .rt-ticker{position:absolute;left:-20px;right:-20px;top:1236px;height:74px;background:#E86A4A;color:#FFF6EA;font:700 36px Bahnschrift,${UI};letter-spacing:.08em;display:flex;align-items:center;white-space:nowrap;padding-left:60px;transform:rotate(-.6deg);box-shadow:0 4px 10px rgba(0,0,0,.3)}
  .rt-cap{position:absolute;left:90px;right:150px;top:560px;text-align:center}
  .rt-cap span{background:rgba(250,246,238,.94);color:#1F2933;font:700 64px/1.3 Bahnschrift,${UI};padding:6px 22px;box-decoration-break:clone;-webkit-box-decoration-break:clone;border-radius:14px}
  .rt-cap em{font-style:normal;color:#1E7A7A}
  .live{position:absolute;left:46px;top:200px;background:#D8312A;color:#fff;font:700 34px ${UI};padding:8px 20px;border-radius:10px;letter-spacing:.08em}
  .live::before{content:'';display:inline-block;width:18px;height:18px;border-radius:50%;background:#fff;margin-right:12px;vertical-align:2px}
  `,
  covers: [
    { still: 'R1', t: 'iPhone battery gir rahi hai?', v: 'PEHLE YE CHECK', c: '#D49B2A' },
    { still: 'R6', t: 'Voice notes se to-do list', v: 'KAAM KA', c: '#1E7A7A' },
    { still: 'R3', t: '₹999 ki smartwatch', v: 'BEKAAR', c: '#E86A4A' },
    { still: 'R5', t: 'Train ka live status: kaunsa app?', v: 'KAAM KA', c: '#1E7A7A' },
    { still: 'R2', t: 'AI photo filter: data kahan jaata hai?', v: 'RUKO', c: '#D49B2A' },
    { still: 'R4', t: 'Phone storage full? 3 jagah dekho', v: 'KAAM KA', c: '#1E7A7A' },
  ],
  cover: (c) => `<div class="rt-tape" style="top:-60px;top:40px">KESARGANJ TIMES</div><div class="rt-label" style="top:170px"><h1>${esc(c.t)}</h1></div><div class="rt-stamp" style="background:${c.c};top:760px">${esc(c.v)}</div>`,
  reel: { still: 'R1', caption: 'Update ke baad battery gir rahi hai? Pehle ye 3 settings dekho. Verdict end mein, chai ke saath.', audio: 'Original audio · Kesarganj Times' },
  reelOverlay: () => `<div class="live">LIVE</div><div class="rt-cap" style="top:420px"><span>Update ke baad battery <em>gir</em> rahi hai?</span></div>
    <div class="rt-lower"><b>RHEA KAPOOR</b><span>Kesarganj Times · Day 041 · 9:00</span></div>
    <div class="rt-ticker">KAAM KA HAI YA NAHI? · BATTERY HEALTH · BACKGROUND REFRESH · BRIGHTNESS · KAL: VOICE NOTES</div>`,
};

// =============== 02 Kabir: tapri stories ===============
const kabir = {
  key: '02_kabir_tapri_kahani', handle: 'kabir.ki.kahani', name: 'Kabir Chacha · Tapri ki Kahani', category: 'Artist',
  bio: ['Chai tapri, bazaar lane, Kesarganj.', 'Har shaam ek kahani. Har kirdaar ki awaaz khud.', 'Naya bhaag: shaam 7 baje.'], link: 'kesarganj.town/kahani',
  ring: 'linear-gradient(135deg,#C85A32,#5BA4CF)', avatar: ['K1', 540, 930],
  highlights: [['Sherlock', 'K4'], ['Panchatantra', 'K3'], ['Raat ki', 'K5'], ['Tapri', 'K2'], ['Ghat', 'K6']],
  css: `
  .kb-steam{position:absolute;inset:0;background:radial-gradient(ellipse at 50% 40%,rgba(0,0,0,0) 55%,rgba(250,243,227,.55) 100%)}
  .kb-ribbon{position:absolute;left:0;right:0;top:0;height:22px}
  .kb-card{position:absolute;left:80px;right:80px;top:820px;background:#FAF3E3;padding:52px 56px 58px;box-shadow:0 14px 30px rgba(0,0,0,.4);clip-path:polygon(0 4%,6% 0,14% 3%,24% 0,36% 2%,48% 0,60% 3%,72% 0,84% 2%,94% 0,100% 3%,100% 100%,0 100%)}
  .kb-card small{display:block;font:italic 600 38px Georgia,serif;color:#C85A32;letter-spacing:.04em;margin-bottom:16px}
  .kb-card h1{font:700 88px/1.04 Georgia,'Palatino Linotype',serif;color:#231F1C}
  .kb-ch{position:absolute;right:70px;top:590px;width:210px;height:210px;border-radius:50%;background:#C85A32;color:#FAF3E3;display:grid;place-items:center;text-align:center;font:700 34px/1.05 Georgia,serif;box-shadow:0 8px 18px rgba(0,0,0,.35);border:6px solid #FAF3E3}
  .kb-ch b{display:block;font-size:96px}
  .kb-cap{position:absolute;left:80px;right:170px;top:1030px;text-align:center}
  .kb-cap span{background:rgba(250,243,227,.94);color:#231F1C;font:600 60px/1.32 Georgia,serif;padding:6px 22px;-webkit-box-decoration-break:clone;border-radius:12px}
  .kb-cap em{color:#C85A32;font-style:italic}
  .kb-tag{position:absolute;left:46px;top:200px;background:rgba(35,31,28,.78);color:#FAF3E3;font:italic 600 36px Georgia,serif;padding:14px 26px;border-radius:10px;border-left:10px solid #5BA4CF}
  .kb-inset{position:absolute;left:46px;top:1180px;width:250px;height:250px;border-radius:50%;border:8px solid #C85A32;background-size:520%;background-position:48% 33%;box-shadow:0 8px 20px rgba(0,0,0,.4)}
  .kb-inset+i{position:absolute;left:58px;top:1440px;background:#C85A32;color:#FAF3E3;font:italic 700 30px Georgia,serif;padding:6px 18px;border-radius:8px}
  `,
  covers: [
    { still: 'K4', s: 'Sherlock Holmes · A Scandal in Bohemia', t: 'Photo kahan chhupi hai?', n: 3, rib: '#5BA4CF' },
    { still: 'K6', s: 'Sherlock Holmes · A Scandal in Bohemia', t: 'Irene Adler ki chaal', n: 2, rib: '#5BA4CF' },
    { still: 'K2', s: 'Sherlock Holmes · A Scandal in Bohemia', t: 'Baker Street ka naqaabposh', n: 1, rib: '#5BA4CF' },
    { still: 'K5', s: 'Kesarganj ki raat · town legend', t: 'Ghat ke us paar kaun aata hai?', n: 1, rib: '#2B3A55' },
    { still: 'K3', s: 'Panchatantra', t: 'Magarmachh ka dil', n: 2, rib: '#5E8048' },
    { still: 'K1', s: 'Panchatantra', t: 'Bandar aur magarmachh', n: 1, rib: '#5E8048' },
  ],
  cover: (c) => `<div class="kb-steam"></div><div class="kb-ribbon" style="background:${c.rib}"></div><div class="kb-ch"><div>BHAAG<b>${c.n}</b></div></div><div class="kb-card"><small>${esc(c.s)}</small><h1>${esc(c.t)}</h1></div>`,
  reel: { still: 'K1', caption: 'Bhaag 1. Ek naqaabposh mehmaan, ek raaz, aur Baker Street ki raat. Bhaag 2 kal shaam 7 baje, isi tapri pe.', audio: 'Kabir Chacha · Original audio' },
  reelOverlay: () => `<div class="kb-steam"></div><div class="kb-tag">Bhaag 1 · Baker Street ka naqaabposh</div>
    <div class="kb-cap" style="top:1000px"><span>"Holmes ne kaha, <em>Watson</em>, ye aadmi raja hai."</span></div>
    <div class="kb-inset" style="background-image:url(${img('K3')})"></div><i>Kabir chacha</i>`,
};

// =============== 03 Aarav: yatra ===============
const aarav = {
  key: '03_aarav_yatra', handle: 'aarav.yatri', name: 'Aarav Shastri · Yatra', category: 'Education',
  bio: ['Dadi ki katha, unki jagah tak.', 'Platform 2 se har hafte ek yatra.', 'Katha · Samvaad · Yatra report'], link: 'kesarganj.town/yatra',
  ring: 'linear-gradient(135deg,#E68A2E,#2A8C82)', avatar: ['A1', 545, 800],
  highlights: [['Kashi', 'A4'], ['Ghat', 'A1'], ['Mandir', 'A3'], ['Subah', 'A6'], ['Shelf', 'A5']],
  css: `
  .aa-veil{position:absolute;inset:0;background:linear-gradient(180deg,rgba(43,29,20,.0) 30%,rgba(43,29,20,.55) 100%)}
  .aa-arch{position:absolute;left:90px;right:90px;top:110px;bottom:90px;border:5px solid #E8B24A;border-radius:450px 450px 18px 18px;box-shadow:inset 0 0 0 14px rgba(232,178,74,.18)}
  .aa-kick{position:absolute;left:0;right:0;top:300px;text-align:center;font:600 38px Constantia,Cambria,Georgia,serif;letter-spacing:.32em;color:#FCE7CE;text-shadow:0 2px 6px rgba(0,0,0,.6)}
  .aa-title{position:absolute;left:140px;right:140px;top:880px;text-align:center;font:700 92px/1.06 Constantia,Cambria,Georgia,serif;color:#FFF7EA;text-shadow:0 3px 12px rgba(0,0,0,.7)}
  .aa-mode{position:absolute;left:50%;top:1200px;transform:translateX(-50%);background:#2A8C82;color:#FCE7CE;font:700 32px ${UI};letter-spacing:.2em;padding:12px 30px;border-radius:40px}
  .aa-ticket{position:absolute;left:200px;right:200px;top:1290px;height:96px;white-space:nowrap;background:#F4E4CC;color:#2B1D14;display:flex;align-items:center;justify-content:center;font:700 30px ${UI};letter-spacing:.16em;border-radius:10px;
    -webkit-mask:radial-gradient(circle 14px at 0 50%,transparent 98%,#000) left/51% 100% no-repeat,radial-gradient(circle 14px at 100% 50%,transparent 98%,#000) right/51% 100% no-repeat}
  .aa-cap{position:absolute;left:90px;right:160px;top:980px;text-align:center}
  .aa-cap span{background:rgba(252,244,232,.93);color:#2B1D14;font:600 58px/1.34 Constantia,Cambria,Georgia,serif;padding:6px 22px;-webkit-box-decoration-break:clone;border-radius:12px}
  .aa-cap em{font-style:normal;color:#C26018}
  `,
  covers: [
    { still: 'A1', k: 'KATHA · 07', t: 'Sudama ki mutthi bhar poha', m: 'KATHA' },
    { still: 'A2', k: 'KESARGANJ', t: 'Ghat ke us paar', m: 'SAMVAAD' },
    { still: 'A4', k: 'YATRA 04 · KASHI', t: 'Kashi ki pehli subah', m: 'YATRA REPORT' },
    { still: 'A3', k: 'KATHA · 06', t: 'Tukaram aur roz ki bhakti', m: 'KATHA' },
    { still: 'A6', k: 'SAMVAAD · 05', t: 'Brahma muhurta kya hai?', m: 'SAMVAAD' },
    { still: 'A5', k: 'KESARGANJ', t: 'Pehle yogi ke charnon mein', m: 'SAMVAAD' },
  ],
  cover: (c) => `<div class="aa-veil"></div><div class="aa-arch"></div><div class="aa-kick" style="top:250px">${esc(c.k)}</div><div class="aa-title" style="top:760px">${esc(c.t)}</div><div class="aa-mode" style="top:1150px">${esc(c.m)}</div>`,
  reel: { still: 'A1', caption: 'Sudama ke paas dene ko sirf mutthi bhar poha tha. Krishna ne use kyun sabse bada maana? Katha, ghat ki seedhiyon se.', audio: 'Aarav Shastri · Original audio' },
  reelOverlay: () => `<div class="aa-veil"></div><div class="aa-kick" style="top:230px">KATHA · 07 · SUDAMA</div>
    <div class="aa-cap"><span>Dene ko sirf <em>mutthi bhar poha</em> tha.</span></div>
    <div class="aa-ticket" style="top:1210px">PLATFORM 2 · KESARGANJ SE</div>`,
};

// =============== 04 Vikram: chai aur paisa ===============
const vikram = {
  key: '04_vikram_chai_aur_paisa', handle: 'vikram.ki.balcony', name: 'Vikram Mehta · Chai aur Paisa', category: 'Education',
  bio: ['Ex bank manager. Balcony se paise ki baat, chai ke saath.', 'Shaam 7 baje. Koi hype nahi.', 'Seekhne ke liye. Advice nahi.'], link: 'kesarganj.town/paisa',
  ring: 'linear-gradient(135deg,#1B8A5A,#D49B2A)', avatar: ['V1', 535, 900],
  highlights: [['Slate', 'V3'], ['Ledger', 'V5'], ['Balcony', 'V4'], ['Chowk', 'V2'], ['Kesarganj', 'V6']],
  css: `
  .vk-slate{position:absolute;left:90px;right:90px;top:170px;height:700px;background:#2D3A33;border:22px solid #8A6A42;border-radius:12px;box-shadow:0 14px 30px rgba(0,0,0,.45);
    background-image:radial-gradient(ellipse at 30% 30%,rgba(255,255,255,.07),transparent 60%),radial-gradient(ellipse at 80% 70%,rgba(255,255,255,.05),transparent 50%)}
  .vk-slate b{position:absolute;left:0;right:0;top:40px;text-align:center;font:400 250px/1 'Segoe Print','Ink Free',cursive;color:#F4F1E6;text-shadow:0 0 2px rgba(255,255,255,.5)}
  .vk-slate span{position:absolute;left:30px;right:30px;top:360px;text-align:center;font:400 74px/1.15 'Segoe Print','Ink Free',cursive;color:#F4F1E6}
  .vk-slate i{position:absolute;left:30px;right:30px;bottom:26px;text-align:center;font:400 32px 'Segoe Print','Ink Free',cursive;color:#c9d6c9}
  .vk-ledger{position:absolute;left:90px;right:90px;top:170px;height:720px;background:#F7F1E3;box-shadow:0 14px 30px rgba(0,0,0,.45);transform:rotate(1deg);
    background-image:linear-gradient(90deg,transparent 110px,#D9534F 110px,#D9534F 114px,transparent 114px),repeating-linear-gradient(180deg,transparent 0 78px,#B9CFE0 78px 81px)}
  .vk-ledger h1{position:absolute;left:150px;right:40px;top:96px;font:900 84px/1.12 'Segoe UI Black','Arial Black',${UI};color:#243447}
  .vk-ledger h1 em{font-style:normal;color:#1B8A5A}
  .vk-ledger u{position:absolute;right:50px;bottom:50px;font:700 120px 'Segoe Print',cursive;color:#1B8A5A;text-decoration:none}
  .vk-note{position:absolute;right:110px;top:880px;width:330px;padding:24px 26px;background:#F7D94C;color:#3a3218;font:600 32px/1.25 'Segoe Print','Ink Free',cursive;transform:rotate(-4deg);box-shadow:0 8px 14px rgba(0,0,0,.35)}
  .vk-cap{position:absolute;left:90px;right:160px;top:420px;text-align:center}
  .vk-cap span{background:rgba(250,244,232,.94);color:#243447;font:900 64px/1.3 'Segoe UI Black','Arial Black',${UI};padding:6px 22px;-webkit-box-decoration-break:clone;border-radius:14px}
  .vk-cap em{font-style:normal;color:#1B8A5A}
  .vk-lower{position:absolute;left:46px;top:1120px;background:#2D3A33;border:10px solid #8A6A42;padding:16px 30px;color:#F4F1E6;border-radius:8px}
  .vk-lower b{display:block;font:400 46px 'Segoe Print',cursive}.vk-lower span{font:600 28px ${UI};color:#c9d6c9;letter-spacing:.06em}
  `,
  covers: [
    { still: 'V1', type: 'slate', big: '1%', line: 'fee = ~₹12 lakh kam?', foot: '₹10k SIP · 20 saal · 12% vs 11%' },
    { still: 'V2', type: 'ledger', t: 'Emergency fund <em>kahan</em> rakhein?', mark: '✓' },
    { still: 'V3', type: 'slate', big: '₹50', line: 'roz ki chai = ₹18,250 saal ka', foot: '50 × 365' },
    { still: 'V4', type: 'ledger', t: 'Salary aate hi <em>pehla</em> kaam', mark: '1' },
    { still: 'V5', type: 'slate', big: '72', line: 'ka rule: paisa double kab?', foot: '72 ÷ byaaj dar = saal' },
    { still: 'V6', type: 'ledger', t: 'Minimum due ka <em>jaal</em>', mark: '!' },
  ],
  cover: (c) => (c.type === 'slate'
    ? `<div class="vk-slate"><b>${esc(c.big)}</b><span>${esc(c.line)}</span><i>${esc(c.foot)}</i></div>`
    : `<div class="vk-ledger"><h1>${c.t}</h1><u>${esc(c.mark)}</u></div>`) + `<div class="vk-note" style="top:930px">Seekhne ke liye. Advice nahi.</div>`,
  reel: { still: 'V1', caption: 'Roz ki ek chai ka hisaab, saal bhar ka. Slate pe likh ke dekhte hain. (Seekhne ke liye, advice nahi.)', audio: 'Vikram Mehta · Original audio' },
  reelOverlay: () => `<div class="vk-cap"><span>Roz ki <em>₹50</em> ki chai = saal ke <em>₹18,250</em></span></div>
    <div class="vk-note" style="top:200px;right:60px;width:300px;font-size:28px">Seekhne ke liye. Advice nahi.</div>
    <div class="vk-lower"><b>Vikram Mehta</b><span>CHAI AUR PAISA · SHAAM 7 BAJE</span></div>`,
};

export const CHANNELS = [rhea, kabir, aarav, vikram].map((ch) => ({ key: ch.key, profile: () => profilePage(ch), reel: () => reelPage(ch) }));
