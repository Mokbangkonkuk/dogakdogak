/* =========================================================
   도각도각 · 전시 관람 안내 (annae.js) · 49판
   - 임원진: [전시회 관리] → 전시회 → [관람 안내 만들기]에서 소개글 · 지도(전시대 배치) · 관람 순서를 정하고 공개해요.
   - 관람객: 입구 QR로 tour/?s=전시회ID 페이지가 열려요 (도각도각 앱과 따로 떨어진 작은 페이지).
   - 작품 정보는 출품 기획서에서 가져와요. 학번은 관람객 화면에 보내지 않아요.
   - 이 파일은 관람 안내 화면을 처음 열 때만 불러와요. 도각도각 다른 화면은 그대로예요.
   index.html의 도구는 window.DG로 받아 써요. 화면은 그림자 DOM 안에 그려서 도각도각 화면 모양과 섞이지 않아요.
   ========================================================= */
(function(){
'use strict';
const DG = window.DG;
const LIVE = DG.LIVE;
let host = null, root = null;
const $ = s => root.querySelector(s);
const $$ = s => [...root.querySelectorAll(s)];
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const clone = o => JSON.parse(JSON.stringify(o));
const TUTON = () => !!(DG.tut && DG.tut());
function lsGet(k, d){ try { const v = localStorage.getItem(k); return v == null ? d : JSON.parse(v); } catch(e){ return d; } }
function lsSet(k, v){ if (TUTON()) return; try { v == null ? localStorage.removeItem(k) : localStorage.setItem(k, JSON.stringify(v)); } catch(e){} }
function toast(msg){ const t = $('#toast'); if (!t) return; t.textContent = msg; t.classList.add('show'); clearTimeout(toast._t); toast._t = setTimeout(() => t.classList.remove('show'), 2400); }
async function copyText(txt, msg){
  try { await navigator.clipboard.writeText(txt); }
  catch(e){ const ta = document.createElement('textarea'); ta.value = txt; ta.style.position = 'fixed'; ta.style.opacity = '0'; document.body.appendChild(ta); ta.select(); try { document.execCommand('copy'); } catch(_){} ta.remove(); }
  toast(msg || '복사했어요');
}
const uid = () => 'i' + Math.random().toString(36).slice(2, 8);

/* ---------- 색: 도각도각 원래 디자인 그대로 읽어 와요 ---------- */
function hexRgb(h){ h = String(h || '#000000').trim().replace('#', ''); if (h.length === 3) h = h.split('').map(c => c + c).join(''); const n = parseInt(h, 16) || 0; return [n >> 16 & 255, n >> 8 & 255, n & 255]; }
function mix(a, b, t){ const x = hexRgb(a), y = hexRgb(b); return '#' + x.map((v, i) => Math.round(v + (y[i] - v) * t).toString(16).padStart(2, '0')).join(''); }
function lum(h){ const c = hexRgb(h).map(v => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); }); return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]; }
function applyTheme(){
  const cs = getComputedStyle(document.documentElement), v = (k, d) => (cs.getPropertyValue(k) || '').trim() || d;
  const bg = v('--paper', '#eef0eb'), ink = v('--ink', '#1d2420'), dark = lum(bg) < 0.25;
  const vars = { '--bg': bg, '--ink': ink, '--muted': v('--muted', '#5b665e'), '--accent': v('--accent', '#2d5a46'), '--on-accent': v('--accent-ink', '#ffffff'),
    '--card': v('--surface', '#fbfbf8'), '--line': v('--line', '#d6dbd2'), '--soft': v('--soft', '#e1eae3'), '--red': v('--bad', '#b23a32'), '--warm': v('--warn', '#9a6200'),
    '--wood': v('--wood', '#8a5a35'), '--bg-deep': v('--surface', '#fbfbf8'), '--dim': mix(bg, ink, 0.5), '--hi': mix(ink, dark ? '#ffffff' : '#000000', 0.3), '--scheme': dark ? 'dark' : 'light',
    '--logo-filter': dark ? 'invert(1) brightness(1.4)' : 'none',
    '--hang': mix(v('--accent', '#2d5a46'), bg, 0.5), '--plhi': dark ? '#f08a4b' : '#d9692b', '--shd': dark ? 'rgba(0,0,0,.35)' : 'rgba(30,45,38,.08)' };
  Object.keys(vars).forEach(k => host.style.setProperty(k, vars[k]));
  document.body.style.setProperty('--an-bg', bg);
}
function watchTheme(){
  if (watchTheme.on) return; watchTheme.on = true;
  const re = () => { if (host && !host.hidden) applyTheme(); };
  try { matchMedia('(prefers-color-scheme: dark)').addEventListener('change', re); } catch(e){}
  try { new MutationObserver(re).observe(document.documentElement, {attributes: true, attributeFilter: ['data-theme']}); } catch(e){}
}

/* ---------- 지도에 놓는 것들 ---------- */
const K = {
  stand: { name: '전시대', w: 40, h: 40, holds: true, fixed: true, hint: '39.5 × 39.5 cm · 크기 고정' },   // 62c판: 실제 39.5cm (지도는 cm 단위라 40)
  table: { name: '긴 테이블', w: 180, h: 60, holds: true, hint: '작품 여러 점 · 크기 직접' },
  hang:  { name: '벽 걸이 자리', w: 200, h: 10, holds: true, hint: '벽에 거는 작품 · 여러 점' },
  floor: { name: '바닥 자리', w: 80, h: 80, holds: true, one: true, hint: '바닥에 놓는 작품 · 한 점' },
  wall:  { name: '입간판', w: 91, h: 8, fixed: true, hint: '가로 91 cm · 우리만 봐요' },
  cloth: { name: '천', w: 180, h: 6, hint: '지난번에 쓴 길이로 놓여요 · 길이 직접' },   // 62l판
  light: { name: '조명', w: 60, h: 60, hint: '비추는 곳 · 28개 한정 · 우리만 봐요' },   // 63g판: 안내 화면 · 리플렛엔 안 보여요
  rail:  { name: '전구 레일', w: 105, h: 6, fixed: true, hint: '길이 105 cm · 24개 한정 · 우리만 봐요' },   // 63h판: 안내 화면 · 리플렛엔 안 보여요
  cone:  { name: '크리스마스 트리', w: 100, h: 100, holds: true, hint: '높이 직접 (처음 180 cm) · 작품도 올려요' },   // 63o판: 원뿔 → 크리스마스 트리 (서버 kind는 cone 그대로 · 높이 z cm)
  custom: { name: '직접 넣기', w: 120, h: 80, holds: true, hint: '거울 · 포토존처럼 이름을 직접 · 작품도 올려요' },   // 62m판
  tv:    { name: 'TV', w: 120, h: 10, hint: '포스터를 보여 주는 TV · 지도에 표시만' },
  door:  { name: '입구', w: 120, h: 20 },
  exit:  { name: '출구', w: 120, h: 20 },
  text:  { name: '글씨', w: 240, h: 50 },
  zone:  { name: '구역', w: 300, h: 200 },
};
const HOLDS = k => !!(K[k] && K[k].holds);
/* 63h판: 한정 수량 — 넘으면 막지 않고 알려만 줘요 */
const LIMIT = { rail: 24, light: 28 };
const limTxt = (k, n) => LIMIT[k] ? (n > LIMIT[k] ? `${K[k].name} ${n}개 · ${LIMIT[k]}개뿐이에요` : `${K[k].name} ${n} / ${LIMIT[k]}`) : `${K[k].name} ${n}`;
/* 63i판: 천은 마지막에 쓴 길이로 놓여요 (레일처럼 길이가 정해진 채로) */
const CLOTH_LS = 'dg_cloth_len';
function clothLen(){
  if (S.clothLen) return S.clothLen;
  try { const v = +localStorage.getItem(CLOTH_LS); if (v >= 20 && v <= 5000) return v; } catch(_){}
  const cs = ((S.D && S.D.map && S.D.map.items) || []).filter(it => it.k === 'cloth'); const l = cs.length && Math.max(cs[cs.length - 1].w, cs[cs.length - 1].h);
  return l || K.cloth.w;
}
function setClothLen(it){ if (!it || it.k !== 'cloth') return; const v = Math.round(Math.max(it.w, it.h)); if (v < 20) return; S.clothLen = v; try { localStorage.setItem(CLOTH_LS, String(v)); } catch(_){} }
const dimOf = k => k === 'cloth' ? { w: clothLen(), h: K.cloth.h } : { w: K[k].w, h: K[k].h };
/* 63i판: 겹친 것 — 입간판 위에 천을 씌우는 식으로 위 · 아래 순서를 보며 고르기 */
const RANK = { wall: 1, cloth: 2, rail: 3, tv: 4, cone: 5, stand: 5, table: 5, hang: 5, floor: 5, custom: 5, light: 7 };
function bbox(it){
  if (!it.r) return { x0: it.x, y0: it.y, x1: it.x + it.w, y1: it.y + it.h };
  const a = it.r * Math.PI / 180, c = Math.abs(Math.cos(a)), sn = Math.abs(Math.sin(a)), cx = it.x + it.w / 2, cy = it.y + it.h / 2, hw = (it.w * c + it.h * sn) / 2, hh = (it.w * sn + it.h * c) / 2;
  return { x0: cx - hw, y0: cy - hh, x1: cx + hw, y1: cy + hh };
}
function stackOf(it){
  if (!it || !RANK[it.k]) return [];
  const g = 6, b = bbox(it), items = S.D.map.items;
  return items.filter(o => o === it || (RANK[o.k] && (() => { const q = bbox(o); return q.x0 < b.x1 + g && q.x1 > b.x0 - g && q.y0 < b.y1 + g && q.y1 > b.y0 - g; })()))
    .sort((a, c) => (RANK[c.k] - RANK[a.k]) || (items.indexOf(c) - items.indexOf(a)));
}
/* 63j판: 천 사용량 — 높이는 2 m 고정이라 (총 길이 × 2 m) 가 천으로 채울 면적 */
const CLOTH_H = 200;
function clothTotal(){ const cs = S.D.map.items.filter(it => it.k === 'cloth'), len = cs.reduce((a, it) => a + Math.max(it.w, it.h), 0); return { n: cs.length, len, area: len / 100 * (CLOTH_H / 100) }; }
const r1 = v => String(Math.round(v * 10) / 10);
function clothTxt(){ const t = clothTotal(); return `천 ${t.n}장 · 길이 ${r1(t.len / 100)} m × 높이 2 m = ${r1(t.area)} ㎡`; }
function limitWarn(k){ if (!LIMIT[k]) return; const n = S.D.map.items.filter(it => it.k === k).length; if (n > LIMIT[k]) toast(`${K[k].name}은 ${LIMIT[k]}개뿐이에요 · 지금 ${n}개`); }

/* 출품 기획서 → 관람객에게 보일 작품 (Annae.gs의 gaWorks_와 같은 규칙. 학번은 넣지 않아요) */
const cut = (v, n) => String(v == null ? '' : v).trim().slice(0, n);
const num = v => { const n = Math.round(Number(String(v == null ? '' : v).replace(/[^\d.]/g, ''))); return n > 0 && n <= 100000 ? n : ''; };
function pubWorks(list){
  return (list || []).slice().sort((a, b) => String(a.at || '').localeCompare(String(b.at || ''))).slice(0, 300).map(r => {
    r = r || {};
    const who = [{ n: cut(r.name, 20), g: cut(r.gen, 3).replace(/\D/g, '') }].concat((r.co || []).slice(0, 29).map(p => ({ n: cut(p && p.name, 20), g: cut(p && p.gen, 3).replace(/\D/g, '') }))).filter(p => p.n);
    const objs = (r.objs || []).slice(0, 30).map(o => { o = o || {}; return { n: cut(o.n, 30), m: cut(o.m, 30), w: num(o.w), d: num(o.d), h: num(o.h) }; }).filter(o => o.n || o.m);
    return { id: cut(r.id, 40), t: cut(r.work, 60), who, objs, d: cut(r.desc, 1500) };
  }).filter(w => w.id && (w.t || w.who.length));
}
const whoText = w => (w.who || []).map(p => p.n + (p.g ? ` (${p.g}기)` : '')).join(', ');
const objLine = o => [o.n, o.m].filter(String).join(' · ');   // 50판: 안내 화면 · 리플렛에는 크기를 안 보여요 (기획서에만)

/* 처음 만들 때 채워 둘 내용 (전시회 이름으로 골라요) */
/* 해마다 그대로 쓸 수 있는 동아리 소개 (37회 '동심' 리플렛 글) */
const CLUB_INTRO = `건국대 중앙동아리 '목방(木房)'은
1985년 몇몇 뜻있는 선배님들이 모여
창립한 순수 목공예 동아리입니다.
예로부터 나무는 우리의 생활과 문화에 있어
밀접한 관계를 맺어왔습니다.
많은 건축물, 예술작품,
가구 등에 나무가 쓰이고 있습니다.
그것은 나무만이 가진 연하면서도
강하고, 강하면서 부드러운
성질 때문일 것입니다.
'목방'에서는 나무를 충분히 이해한 뒤,
깎고 다듬어 작품으로 승화시키는
창작 활동을 합니다.
축제 기간에는 직접 구성원들이
갖가지 나무로 조각한 악세사리를
판매하고, 매년 가을에 전시회를 여는 등의
다양한 활동을 해오고 있습니다.
민예적인 목공예 창작 활동을 통해
우리나라 고유 예술의 계승과 발전을 꾀하고
이를 통한 원만한 인격 형성을
목적으로 하는 동아리,
가족적인 분위기에서
서로의 사랑을 느낄 수 있는 곳,
'지구 위의 조그마한 사랑 공간'
바로 목방입니다.`;
const secId = () => 'g' + Math.random().toString(36).slice(2, 7);
/* 49판: 글은 세 개로 고정이에요.
   - 회장 축사 · 동문 축사: 리플렛에만 (해마다 새로 적어요)
   - 목방은 어떤 동아리인가요?: 늘 같은 글. 안내 화면 맨 끝과 리플렛에 들어가요 (수정할 필요 없어요) */
const SEC_FIXED = [
  { id: 'pres', t: '회장 축사', tour: false, leaf: true, at: 'pre' },
  { id: 'club', t: '목방은 어떤 동아리인가요?', tour: true, leaf: true, at: 'post' },
  { id: 'alum', t: '동문 축사', tour: false, leaf: true, at: 'post' }];
function defaultSections(){ return SEC_FIXED.map(x => Object.assign({ b: x.id === 'club' ? CLUB_INTRO : '', s: '' }, x)); }
function fixSections(list){
  const L = Array.isArray(list) ? list : [];
  const find = (id, t) => L.find(x => x && x.id === id) || L.find(x => x && x.t === t) || {};
  return SEC_FIXED.map(f => { const o = find(f.id, f.t); return Object.assign({}, f, { b: f.id === 'club' ? CLUB_INTRO : String(o.b || ''), s: f.id === 'club' ? '' : String(o.s || '') }); });
}
/* 장소 · 찾아오시는 길은 늘 같아요 (건국대학교 제1학생회관 2층 대회의실). 지도 앱은 대회의실까지는 못 찾아서 건물로 찾게 해요 */
const PLACE = '건국대학교 제1학생회관 2층 대회의실';
const MAPQ = '건국대학교 제1학생회관';
const WAY = "지도 앱에서는 '건국대학교 제1학생회관'으로 찾아 주세요. 건물 2층에 대회의실이 있어요.";
/* 임원진 소개: 회장단 · 총무부 · 학술부 · 기홍부 순서. 차장 · 부원은 해마다 인원이 달라서 칸을 더하고 뺄 수 있어요 */
const STAFF_GROUPS = [
  { g: '회장단', roles: [{ r: '회장' }, { r: '부회장' }] },
  { g: '총무부', roles: [{ r: '총무' }, { r: '총무차장', multi: true }] },
  { g: '학술부', roles: [{ r: '학술부장' }, { r: '학술부원', multi: true }] },
  { g: '기홍부', roles: [{ r: '기홍부장' }, { r: '기홍부원', multi: true }] }];
const ROLES = STAFF_GROUPS.flatMap(x => x.roles.map(y => y.r));
const MULTI = new Set(STAFF_GROUPS.flatMap(x => x.roles.filter(y => y.multi).map(y => y.r)));
function staffRows(text){
  const rows = [];
  String(text || '').split('\n').map(l => l.trim()).filter(Boolean).forEach(l => { const m = l.match(/^([^:：]{1,12})\s*[:：]\s*(.*)$/); rows.push(m ? { r: m[1].trim(), v: m[2].trim() } : { r: '', v: l }); });
  const out = ROLES.map(r => ({ r, v: '' })), extra = [];
  rows.forEach(x => {
    const i = out.findIndex(y => y.r === x.r && !y.v);
    if (i >= 0){ out[i].v = x.v; return; }
    if (MULTI.has(x.r)){ let j = -1; out.forEach((y, k) => { if (y.r === x.r) j = k; }); out.splice(j + 1, 0, { r: x.r, v: x.v }); return; }
    extra.push(x);   // 예전 직책(운영진 등)은 맨 아래 '그 밖에'로
  });
  return out.concat(extra.map(x => Object.assign(x, { other: true })));
}
const staffText = rows => rows.filter(x => x.v.trim()).map(x => (x.r ? x.r + ' : ' : '') + x.v.trim()).join('\n');
/* 초대장 글: 온각 전시 소개글 (다음 전시회부터는 새로 적어요) */
const ONKAK_TEXT = `어느덧 한 해의 끝자락, 차가운 바람이 불어오는 겨울이 찾아왔습니다. 올 한 해도 나무와 함께 시간을 보내온 목방이 저마다의 이야기를 담은 작품들과 함께 전시회를 열게 되었습니다.

이번 전시의 제목은 <온각(溫刻): 차가운 계절에 새긴 따스함>입니다.

여러분은 추운 겨울, 어떤 순간에 따뜻함을 느끼시나요?

차가운 바람을 피해 들어온 포근한 공간, 두 손을 감싸는 따뜻한 차 한 잔, 소중한 사람과 나누는 작은 웃음처럼 우리의 일상에는 저마다의 온기가 스며들어 있습니다.

나무도 그러합니다. 투박하고 거친 나무 한 조각은 누군가의 손길을 거쳐 조금씩 다듬어지고, 그 안에는 오랜 시간 쌓아온 정성과 마음이 깃들게 됩니다.

저마다의 시간과 마음을 나무에 새겨 넣었습니다. 서로 다른 결을 가진 나무들이 저마다의 모습을 찾아가듯, 각기 다른 손끝에서 피어난 이야기들을 하나의 전시에 담아보았습니다.

따뜻할 온(溫), 새길 각(刻).

차가운 계절 속에서도 오래도록 남을 따스함을 새긴다는 의미처럼, 이번 전시가 여러분의 마음에도 작은 온기로 남기를 바랍니다.`;
function defaultInv(title){
  const v = { pub: false, hello: '', text: '', end: '많은 관심 부탁드립니다. 전시장에서 만나요.', days: [], ev: null, works: true, staff: false };
  if (/온각|溫刻/.test(title || '')) Object.assign(v, { hello: '목방 제40회 전시회에 초대합니다', text: ONKAK_TEXT,
    days: [{ d: '2026-12-24', o: '11:00', c: '18:00' }, { d: '2026-12-25', o: '11:00', c: '18:00' }, { d: '2026-12-26', o: '11:00', c: '17:00' }] });
  return v;
}
function defaultGuide(title){
  const g = { published: false, label: '목공 동아리 목방 전시회', sub: '', dates: '', place: PLACE, sections: defaultSections(), staff: '', way: WAY, mapq: MAPQ, notes: '작품은 눈으로만 감상해 주세요.\n궁금한 점은 상주 중인 부원에게 물어봐 주세요.', map: { W: 1500, H: 1000, route: true, items: [] }, order: [], grp: [], leafMode: 'auto' };
  if (/온각|溫刻/.test(title || '')) Object.assign(g, { label: '목방 제40회 전시회', sub: '차가운 계절에 새긴 따스함',
    dates: '12월 24일(목) – 25일(금) 11:00 – 18:00\n12월 26일(토) 11:00 – 17:00' });
  g.map.items.push({ id: uid(), k: 'door', x: 100, y: 980, w: 120, h: 20, lab: '' });
  return g;
}
function fromServer(g, title){
  const d = Object.assign(defaultGuide(title), clone(g || {}));
  d.map = Object.assign({ W: 1500, H: 1000, route: true, items: [] }, d.map || {});
  d.order = Array.isArray(d.order) ? d.order : [];
  d.grp = Array.isArray(d.grp) ? d.grp.map(String) : [];
  d.leafMode = ['auto', 'one', 'two'].includes(d.leafMode) ? d.leafMode : 'auto';   // 50판: 리플렛 작품 표를 몇 칸에   // 단체작품: 리플렛 이름 칸에 '단체작품'만
  d.sections = fixSections(d.sections);
  d.inv = Object.assign(defaultInv(title), (g && g.inv) || {});   // 62g판: 발표회는 [전시회 수정] → 전시 일정의 발표회 줄에서 가져와요
  d.way = WAY; d.mapq = MAPQ; if (!d.place) d.place = PLACE;
  delete d.intro;
  return d;
}
/* 관람객 화면 · 리플렛에 보낼 것만 */
const pubGuide = D => ({ label: D.label, sub: D.sub, dates: D.dates, place: D.place, sections: D.sections.filter(x => x.tour !== false).map(x => ({ t: x.t, b: x.b, s: x.s, at: x.at })), notes: D.notes, map: D.map, order: D.order, grp: D.grp || [], ev: (D.inv && D.inv.ev) || null });
/* 초대장에 보낼 것 (Annae.gs의 gaInvite와 같은 모양) */
const invData = D => ({ ex: { id: X.exhId, title: X.ex.title }, ready: true, theme: S.theme || { mode: 'default' },
  inv: { hello: D.inv.hello, text: D.inv.text, end: D.inv.end, days: D.inv.days.filter(x => /^\d{4}-\d\d-\d\d$/.test(x.d)).sort((a, b) => a.d < b.d ? -1 : 1), ev: D.inv.ev && /^\d{4}-\d\d-\d\d$/.test(D.inv.ev.d) ? D.inv.ev : null },
  label: D.label, sub: D.sub, dates: D.dates, place: D.place, way: D.way, mapq: D.mapq, staff: D.inv.staff ? D.staff : '', titles: D.inv.works ? S.works.map(w => w.t).filter(String) : [] });
const inviteUrl = () => DG.SITE + 'invite/?s=' + encodeURIComponent(X.exhId);
/* 작품이 있는 전시대만 순서에 넣고, 빠진 전시대는 맨 뒤에 붙여요 */
function normalize(D, works){
  const ok = new Set((works || []).map(w => w.id)), taken = new Set();
  // 62i판: 입간판은 91 cm 고정 — 예전에 100 · 140 cm로 놓아 둔 것도 91로 (가운데 그대로)
  D.map.items.forEach(it => { if (it.k !== 'wall') return; const L = Math.max(it.w, it.h); if (L !== 100 && L !== 140) return; const v = it.h > it.w, dd = (L - 91) / 2;
    if (v){ it.y = Math.round(it.y + dd); it.h = 91; } else { it.x = Math.round(it.x + dd); it.w = 91; } });
  D.map.items.forEach(it => { if (HOLDS(it.k)){ it.ws = (it.ws || []).filter(id => ok.has(id) && !taken.has(id)); it.ws.forEach(id => taken.add(id)); } else delete it.ws; });
  const holders = new Set(D.map.items.filter(it => it.ws && it.ws.length).map(it => it.id));
  const seen = new Set();
  D.order = D.order.filter(id => holders.has(id) && !seen.has(id) && seen.add(id));
  D.map.items.forEach(it => { if (holders.has(it.id) && !seen.has(it.id)){ seen.add(it.id); D.order.push(it.id); } });
  const gs = new Set(); D.grp = (D.grp || []).filter(id => ok.has(id) && !gs.has(id) && gs.add(id));
  return D;
}
const itemById = (D, id) => D.map.items.find(it => it.id === id);
const numOf = (D, id) => { const i = D.order.indexOf(id); return i < 0 ? 0 : i + 1; };
function placeName(D, it){
  if (!it) return '';
  const n = numOf(D, it.id);
  if (n) return n + '번' + (it.lab ? ' · ' + it.lab : '');
  if (it.lab) return it.lab;
  // 번호도 이름도 없는 전시대는 위쪽 왼쪽부터 센 자리로 구별해요
  const hs = D.map.items.filter(x => HOLDS(x.k) && !numOf(D, x.id) && !x.lab).sort((a, b) => a.y - b.y || a.x - b.x);
  return `빈 ${K[it.k].name} · 위에서 ${hs.indexOf(it) + 1}번째`;
}
function whereIs(D, wid){ return D.map.items.find(it => (it.ws || []).includes(wid)); }

/* ---------- 지도 그리기 (tour/index.html의 drawMap과 같은 모양) ----------
   단위는 cm예요. o: { sel, pick(Set), focus, editor, minHit(cm) } */
// 62o판: 비스듬히 놓기 — it.r(도)만큼 가운데를 기준으로 돌려 그려요
const RT = it => it.r ? ` transform="rotate(${it.r} ${it.x + it.w / 2} ${it.y + it.h / 2})"` : '';
const rotPt = (it, x, y) => { if (!it.r) return { x, y }; const a = it.r * Math.PI / 180, c = it.x + it.w / 2, d = it.y + it.h / 2, dx = x - c, dy = y - d; return { x: c + dx * Math.cos(a) - dy * Math.sin(a), y: d + dx * Math.sin(a) + dy * Math.cos(a) }; };
const CIC = {   // 62n판: 직접 넣기 아이콘 (이름 보고 자동)
  cam: '<path d="M3 7.5h3.5l1.6-2.5h5.8l1.6 2.5H19a1 1 0 0 1 1 1V17a1 1 0 0 1-1 1H3a1 1 0 0 1-1-1V8.5a1 1 0 0 1 1-1z"/><circle cx="11" cy="12.5" r="3.4"/>',
  mirror: '<ellipse cx="11" cy="9.5" rx="5.5" ry="7"/><path d="M11 16.5v3.5M7.5 20h7M8.6 7.2l2.6-2.4"/>',
  star: '<path d="M11 3.5l2.2 4.6 5 .6-3.7 3.4 1 5L11 14.6 6.5 17.1l1-5L3.8 8.7l5-.6z"/>' };
function mapSVG(D, o){
  o = o || {};
  const M = D.map, W = M.W, H = M.H, U = Math.max(W, H), pad = U * 0.05, BR = U / 40;
  const items = M.items, order = D.order;
  const cx = it => it.x + it.w / 2, cy = it => it.y + it.h / 2;
  const R = it => Math.max(Math.min(it.w, it.h) / 2, BR * (o.bs || 1));
  const sw = U / 400;
  let s = `<rect x="0" y="0" width="${W}" height="${H}" class="floor" stroke-width="${sw * 2}"/>`;
  if (o.editor){ for (let x = 100; x < W; x += 100) s += `<line x1="${x}" y1="0" x2="${x}" y2="${H}" class="grid" stroke-width="${sw * (x % 500 ? 0.5 : 1)}"/>`;
    for (let y = 100; y < H; y += 100) s += `<line x1="0" y1="${y}" x2="${W}" y2="${y}" class="grid" stroke-width="${sw * (y % 500 ? 0.5 : 1)}"/>`; }
  const layer = k => items.filter(it => it.k === k);
  layer('zone').forEach(it => { s += `<g data-g="${it.id}"${RT(it)}><rect x="${it.x}" y="${it.y}" width="${it.w}" height="${it.h}" rx="${BR * 0.3}" class="zone" stroke-width="${sw}" stroke-dasharray="${sw * 4} ${sw * 3}"/>${it.lab ? `<text x="${it.x + BR * 0.4}" y="${it.y + BR * 0.95}" class="zl" font-size="${BR * 0.8}">${esc(it.lab)}</text>` : ''}</g>`; });
  // 62l판: 입간판은 설치하는 우리만 · 천은 관람객에게 벽으로 보여요
  if (!o.guest) layer('wall').forEach(it => { s += `<rect data-g="${it.id}" x="${it.x}" y="${it.y}" width="${it.w}" height="${it.h}" class="wall"${RT(it)}/>`; });
  if (!o.guest) layer('rail').forEach(it => { s += `<rect data-g="${it.id}" x="${it.x}" y="${it.y}" width="${it.w}" height="${it.h}" rx="${Math.min(it.w, it.h) / 2}" class="rail"${RT(it)}/>`; });   // 63h판: 전구 레일도 우리만
  layer('cloth').forEach(it => { s += `<rect data-g="${it.id}" x="${it.x}" y="${it.y}" width="${it.w}" height="${it.h}" class="${o.guest ? 'wall' : 'cloth'}"${RT(it)}/>`; });
  layer('tv').forEach(it => { const vert = it.h > it.w, fs = BR * 0.7;   // 62d판: 포스터 보여 주는 TV (표시만)
    s += `<g data-g="${it.id}"><rect x="${it.x}" y="${it.y}" width="${it.w}" height="${it.h}" rx="${Math.min(it.w, it.h) * 0.2}" class="tv"${RT(it)}/><text x="${vert ? it.x + it.w + fs * 0.4 : cx(it)}" y="${vert ? cy(it) + fs * 0.35 : it.y + it.h + fs * 1.05}" text-anchor="${vert ? 'start' : 'middle'}" class="dl" font-size="${fs}">${esc(it.lab || 'TV')}</text></g>`; });
  // 62n판: 직접 넣기 = 말랑 카드 (테두리 없이 연한 색 · 이름 따라 아이콘) · 작품도 올릴 수 있어요
  layer('custom').forEach(it => { const lab = it.lab || '꾸밈', has = it.ws && it.ws.length, ic = /포토|사진|카메라/.test(lab) ? 'cam' : /거울/.test(lab) ? 'mirror' : 'star';
    let fs = Math.max(BR * 0.45, Math.min(BR * 0.9, it.h * 0.34, it.w / Math.max(2, lab.length * 1.1))); const big = it.h >= BR * 1.8 && it.w >= BR * 2, is = Math.min(BR * 1.1, it.h * 0.3, it.w * 0.4); 
    if (big) fs = Math.min(fs, it.h * 0.24);
    const tx = cx(it), ty = big ? cy(it) + is * 0.5 + fs * 0.55 : cy(it) + fs * 0.36;
    s += `<g${RT(it)}>` + `<rect data-g="${it.id}" x="${it.x}" y="${it.y}" width="${it.w}" height="${it.h}" rx="${Math.min(it.w, it.h) * 0.28}" class="cust${has ? ' has' : ''}${o.focus === it.id ? ' focus' : ''}"/>`
      + (big ? `<g transform="translate(${tx - is / 2} ${cy(it) - is * 0.75}) scale(${is / 22})" class="cic">${CIC[ic]}</g>` : '')
      + `<text x="${tx}" y="${ty}" text-anchor="middle" class="cl" font-size="${fs}">${esc(lab)}</text></g>`; });   // 62p판: 비스듬히면 이름 · 아이콘도 같이 돌아가요
  ['door', 'exit'].forEach(k => layer(k).forEach(it => {
    const lab = it.lab || K[k].name, vert = it.h > it.w, fs = BR * 0.85;
    const tx = vert ? (it.x + it.w / 2 > W / 2 ? it.x - fs * 0.5 : it.x + it.w + fs * 0.5) : cx(it), ty = vert ? cy(it) + fs * 0.35 : (it.y + it.h / 2 > H / 2 ? it.y - fs * 0.45 : it.y + it.h + fs * 1.05);
    const anchor = vert ? (it.x + it.w / 2 > W / 2 ? 'end' : 'start') : 'middle';
    s += `<g data-g="${it.id}"><rect x="${it.x}" y="${it.y}" width="${it.w}" height="${it.h}" class="door ${k}"/><text x="${tx}" y="${ty}" text-anchor="${anchor}" class="dl" font-size="${fs}">${esc(lab)}</text></g>`;
  }));
  layer('text').forEach(it => { s += `<text data-g="${it.id}" x="${cx(it)}" y="${cy(it) + it.h * 0.22}" text-anchor="middle" class="tx" font-size="${it.h * 0.62}"${RT(it)}>${esc(it.lab || '글씨')}</text>`; });
  items.filter(it => HOLDS(it.k) && it.k !== 'custom').forEach(it => {
    const n = numOf(D, it.id), has = it.ws && it.ws.length;
    if (it.k === 'cone'){ const tr = Math.max(0, Math.min(1, (it.tp || 0) / (it.w || 1)));   // 63n판: 원뿔 = 바깥 동그라미 + 윗면
      s += `<ellipse data-g="${it.id}" cx="${cx(it)}" cy="${cy(it)}" rx="${it.w / 2}" ry="${it.h / 2}" class="hold cone${has ? ' has' : ''}${o.focus === it.id ? ' focus' : ''}" stroke-width="${sw * 1.2}"${RT(it)}/><ellipse cx="${cx(it)}" cy="${cy(it)}" rx="${Math.max(it.w / 2 * tr, BR * 0.12)}" ry="${Math.max(it.h / 2 * tr, BR * 0.12)}" class="cone-top" stroke-width="${sw}"/>`; return; }
    if (it.k === 'floor'){ s += `<ellipse data-g="${it.id}" cx="${cx(it)}" cy="${cy(it)}" rx="${it.w / 2}" ry="${it.h / 2}" class="hold floor${has ? ' has' : ''}${o.focus === it.id ? ' focus' : ''}" stroke-width="${sw * 1.2}"${RT(it)}/>`; if (!has) s += `<circle cx="${cx(it)}" cy="${cy(it)}" r="${BR * 0.13}" class="fdot"/>`; return; }   // 62n판: 바닥 자리 = 점선 동그라미
    s += `<rect data-g="${it.id}" x="${it.x}" y="${it.y}" width="${it.w}" height="${it.h}" rx="${Math.min(it.w, it.h) * (it.k === 'hang' ? 0.5 : 0.08)}" class="hold${it.k === 'hang' ? ' hang' : it.k === 'floor' ? ' floor' : ''}${has ? ' has' : ''}${o.focus === it.id ? ' focus' : ''}" stroke-width="${sw * 1.2}"${RT(it)}/>`;
    if (!n && o.editor) s += `<text x="${cx(it)}" y="${cy(it) + BR * 0.3}" text-anchor="middle" class="empty" font-size="${BR * 0.8}">+</text>`;
  });
  // 63g판: 조명 — 비추는 곳(연한 노랑) + 가운데 전구 · 설치하는 우리만 봐요
  if (!o.guest) layer('light').forEach(it => { const r = BR * 0.42, x = cx(it), y = cy(it);
    s += `<g data-g="${it.id}" class="lgt-g"><ellipse cx="${x}" cy="${y}" rx="${it.w / 2}" ry="${it.h / 2}" class="lgt" stroke-width="${sw}" stroke-dasharray="${sw * 3} ${sw * 2}"${RT(it)}/><circle cx="${x}" cy="${y}" r="${r}" class="lgd" stroke-width="${sw * 1.4}"/>`
      + (it.lab ? `<text x="${x}" y="${y + Math.max(it.h / 2, r) + BR * 0.62}" text-anchor="middle" class="lgl" font-size="${BR * 0.55}">${esc(it.lab)}</text>` : '') + '</g>'; });
  // 동선: 입구 → 1번 → 2번 … → 출구
  if (o.route && order.length){   // 63판: 동선 선은 안 그려요 — 번호(관람 순서)만
    // 62z판: 입구 → 작품 → 출구 · 방 안에 있는 입구 · 출구를 먼저 써요
    const inRoom = it => cx(it) >= 0 && cy(it) >= 0 && cx(it) <= M.W && cy(it) <= M.H, door = layer('door').filter(inRoom)[0] || layer('door')[0], exit = layer('exit').filter(inRoom)[0] || layer('exit')[0];
    const pts = [];
    if (door) pts.push({ x: cx(door), y: cy(door), r: 0 });
    order.forEach(id => { const it = itemById(D, id); if (it) pts.push({ x: cx(it), y: cy(it), r: R(it) * 1.05 }); });
    if (exit) pts.push({ x: cx(exit), y: cy(exit), r: 0 });
    let path = '', arrows = '';
    for (let i = 1; i < pts.length; i++){
      const a = pts[i - 1], b = pts[i], dx = b.x - a.x, dy = b.y - a.y, L = Math.hypot(dx, dy); if (L < a.r + b.r + 1) continue;
      const ux = dx / L, uy = dy / L, x1 = a.x + ux * a.r, y1 = a.y + uy * a.r, x2 = b.x - ux * b.r, y2 = b.y - uy * b.r;
      path += `M${x1.toFixed(1)} ${y1.toFixed(1)}L${x2.toFixed(1)} ${y2.toFixed(1)}`;
      const mx = (x1 + x2) / 2, my = (y1 + y2) / 2, ang = Math.atan2(dy, dx) * 180 / Math.PI, A = BR * 0.55;
      if (Math.hypot(x2 - x1, y2 - y1) > A * 2.4) arrows += `<path d="M${A} 0L${-A * 0.7} ${A * 0.7}L${-A * 0.7} ${-A * 0.7}Z" transform="translate(${mx.toFixed(1)} ${my.toFixed(1)}) rotate(${ang.toFixed(1)})" class="arw"/>`;
    }
    s += `<path d="${path}" class="route" stroke-width="${BR * 0.16}" stroke-dasharray="${BR * 0.5} ${BR * 0.35}" fill="none"/>${arrows}`;
  }
  if (!o.noRoute) order.forEach((id, i) => { const it = itemById(D, id); if (!it) return; const cu = it.k === 'custom', r = BR * (o.bs || 1) * 0.85,   /* 63판: 번호는 모두 같은 작은 크기 */ cp = cu ? rotPt(it, it.x + it.w - r * 0.35, it.y + r * 0.35) : null, cx = t => cu ? cp.x : t.x + t.w / 2, cy = t => cu ? cp.y : t.y + t.h / 2;
    s += `<g class="badge${o.focus === id ? ' focus' : ''}" data-stop="${id}"><circle cx="${cx(it)}" cy="${cy(it)}" r="${r}"/><text x="${cx(it)}" y="${cy(it) + r * 0.36}" text-anchor="middle" font-size="${r * (i >= 9 ? 0.9 : 1.05)}">${i + 1}</text></g>`; });
  if (o.pick) [...o.pick].forEach((id, i) => { const it = itemById(D, id); if (!it) return; s += `<circle cx="${cx(it)}" cy="${cy(it)}" r="${R(it) * 1.35}" class="picked"/>`; });
  // 고른 것 테두리 + 누를 곳
  if (o.sel){ const it = itemById(D, o.sel); if (it){ const g = BR * 0.25; s += `<rect x="${it.x - g}" y="${it.y - g}" width="${it.w + g * 2}" height="${it.h + g * 2}" class="selbox" stroke-width="${sw * 1.6}" stroke-dasharray="${sw * 3} ${sw * 2}"${RT(it)}/>`; } }
  if (o.editor || o.hits){
    const mh = o.minHit || 0; let lh = '';
    items.filter(it => o.pick ? HOLDS(it.k) && (it.ws || []).length : (o.editor || HOLDS(it.k))).slice().sort((a, b) => (b.w * b.h) - (a.w * a.h)).forEach(it => {   // 62x판: 순서 고를 땐 작품 있는 자리만 눌려요 (벽 걸이 위 입간판 · 천에 안 막히게)
      if (it.k === 'light'){ const z = Math.max(mh, BR * 1.1); lh += `<rect class="hit${o.sel === it.id ? ' sel' : ''}" data-id="${it.id}" x="${cx(it) - z / 2}" y="${cy(it) - z / 2}" width="${z}" height="${z}"/>`; return; }   // 63g판: 조명은 가운데만 눌려요 (밑의 전시대도 눌리게)
      const gx = Math.max(0, (mh - it.w) / 2), gy = Math.max(0, (mh - it.h) / 2);
      s += `<rect class="hit${o.sel === it.id ? ' sel' : ''}" data-id="${it.id}" x="${it.x - gx}" y="${it.y - gy}" width="${it.w + gx * 2}" height="${it.h + gy * 2}"${RT(it)}/>`;
    });
    s += lh;
  }
  if (o.editor){ const b = mapBox(D); return { vb: `${b.x} ${b.y} ${b.w} ${b.h}`, body: s }; }
  return { vb: `${-pad} ${-pad} ${W + pad * 2} ${H + pad * 2}`, body: s };
}

/* ---------- 서버 ---------- */
const X = { exhId: '', ex: null, list: [] };
async function call(fn, ...args){
  if ((!LIVE || TUTON()) && Mock[fn]){ await new Promise(r => setTimeout(r, 140)); return clone(Mock[fn](...clone(args))); }
  return DG.api(fn, ...args);
}
const tourUrl = () => DG.SITE + 'tour/?s=' + encodeURIComponent(X.exhId);

/* ---------- 상태 ---------- */
const S = { plSort: (() => { try { return localStorage.getItem('dg_pl_sort') || 'in'; } catch (e){ return 'in'; } })(), A: null, D: null, tab: 'intro', sel: null, zoom: 1, pick: null, undo: [], dirty: false, theme: null, multi: false, works: [] };
const draftKey = () => 'dg_ga_draft_' + (LIVE ? '' : 'demo_') + X.exhId;
function markDirty(){ S.dirty = true; lsSet(draftKey(), { at: (S.A && S.A.guide && S.A.guide.at) || 0, t: Date.now(), d: S.D }); drawStatus(); }
function snap(){ S.undo.push(JSON.stringify({ map: S.D.map, order: S.D.order })); if (S.undo.length > 40) S.undo.shift(); }
function undo(){ const u = S.undo.pop(); if (!u) return toast('되돌릴 게 없어요'); const o = JSON.parse(u); S.D.map = o.map; S.D.order = o.order; if (S.sel && !itemById(S.D, S.sel)) S.sel = null; S.msel = (S.msel || []).filter(id => itemById(S.D, id)); markDirty(); drawTab(); }
const savedJSON = () => JSON.stringify(normalize(fromServer(S.A.guide, X.ex.title), S.works));
const worksChanged = () => JSON.stringify(S.works) !== JSON.stringify(S.A.works || []);

/* ---------- 화면 틀 ---------- */
function mount(){
  host = document.getElementById('v-annae');
  if (!host.shadowRoot){
    root = host.attachShadow({ mode: 'open' }); if (window.dgTypeWatch) window.dgTypeWatch(root);
    const st = document.createElement('style'); st.textContent = CSS; root.appendChild(st);
    const wrap = document.createElement('div');
    wrap.innerHTML = `<header class="top"><div class="in"><button class="mk" data-a="back" aria-label="전시회 화면으로"><img src="logo.png" alt=""></button><span class="ln"></span><span class="ttl">임원진 · 전시 안내서</span><button class="back" data-a="back">← 전시회로</button></div></header><div class="main" id="app"></div><div class="toast" id="toast" role="status"></div><div class="pvwrap" id="pvwrap" hidden></div><div class="lfwrap" id="lfwrap" hidden></div>`;
    while (wrap.firstChild) root.appendChild(wrap.firstChild);
    wire();
  } else root = host.shadowRoot;
  if (!document.getElementById('an-global')){
    const g = document.createElement('style'); g.id = 'an-global';
    g.textContent = 'body[data-view="annae"]{background:var(--an-bg,#eef0eb)!important}body[data-view="annae"] main.wrap{max-width:none;padding:0;margin:0}#v-annae{display:block}#v-annae[hidden]{display:none}';
    document.head.appendChild(g);
  }
  applyTheme(); watchTheme();
}

async function admin(exhId, ex, list, tab){
  mount(); X.exhId = exhId; X.ex = ex || { id: exhId, title: '' }; X.list = list || [];
  S.works = pubWorks(X.list);
  /* 62판: 작품 배치(works · map)는 전시회 ④단계, 안내서(intro · pub · inv)는 ⑥단계 — 같은 데이터, 다른 입구 */
  const GT = ['intro', 'pub', 'inv'];
  S.mode = tab === 'works' || tab === 'map' ? 'place' : 'guide';
  S.tab = S.mode === 'place' ? tab : tab === 'leaf' ? 'pub' : GT.includes(tab) ? tab : GT.includes(S.tab) ? S.tab : 'intro';
  S.sel = null; S.pick = null; S.undo = []; S.multi = false; S.plSheet = null;
  const ck = 'dg_ga_adm_' + exhId, cached = DG.cacheGet ? DG.cacheGet(DG.PWK, ck) : null;
  if (cached){ setData(cached); render(); }
  else $('#app').innerHTML = `<p class="muted small" style="margin-top:40px">불러오는 중…</p>`;
  S.themeFor = null; loadTheme();
  if (DG.sched) DG.sched(exhId).then(sc => { if (X.exhId !== exhId) return; S.sched = sc; S.schedFor = exhId; if (S.D && applySched()) render(); }).catch(() => {});
  try {
    const A = await call('gaAdmin', DG.S.pw, exhId);
    if (DG.cacheSet) DG.cacheSet(DG.PWK, ck, A);
    if (!cached || !S.dirty){ setData(A); render(); } else S.A = A;
  } catch(e){
    if (!cached) $('#app').innerHTML = `<div class="card" style="margin-top:30px"><h2>불러오지 못했어요</h2><p class="muted">${esc(/알 수 없는 요청/.test(e.message) ? '관람 안내는 앱스 스크립트에 Annae.gs를 넣고 [새 버전]으로 배포하면 열려요.' : e.message)}</p><button class="btn" data-a="back">← 전시회로</button></div>`;
  }
}
/* 59판: 전시 일정은 [전시회 수정] 한 곳에서 — 안내서 표지 일정 · 장소 · 초대장 날짜는 거기서 그대로 가져와요 */
const WDK = '일월화수목금토';
function schedKo(sc){
  const kd = d => { const t = new Date(d + 'T00:00:00'); return { m: t.getMonth() + 1, d: t.getDate(), w: WDK[t.getDay()], t: t.getTime() }; };
  const g = []; sc.days.forEach(x => { const k = kd(x.d), l = g[g.length - 1]; if (l && l.o === x.o && l.c === x.c && k.t - l.b.t === 86400000) l.b = k; else g.push({ a: k, b: k, o: x.o, c: x.c }); });
  return g.map(x => `${x.a.m}월 ${x.a.d}일(${x.a.w})${x.b.t !== x.a.t ? ` – ${x.b.m !== x.a.m ? x.b.m + '월 ' : ''}${x.b.d}일(${x.b.w})` : ''} ${x.o} – ${x.c}`).join('\n');
}
const datesPlace = D => { const L = String(D.dates || '').split('\n'), ev = L.filter(l => /^발표회 /.test(l)); if (!ev.length && D.inv && D.inv.ev && D.inv.ev.d) ev.push(evKo(D.inv.ev));   /* 63e판: 발표회 줄이 없으면 [전시회 수정]의 발표회로 */ return [L.filter(l => !/^발표회 /.test(l)).join('\n'), D.place, ev.join('\n')].filter(Boolean).join('\n'); };
function evKo(e){ const t = new Date(e.d + 'T00:00:00'); return `발표회 ${t.getMonth() + 1}월 ${t.getDate()}일(${WDK[t.getDay()]}) ${e.o}${e.c ? ' – ' + e.c : ''}${e.p ? ' · ' + e.p : ''}`; }
function applySched(){
  const sc = S.sched; if (!sc || !S.D || S.schedFor !== X.exhId) return false;
  const days = sc.days.map(x => ({ d: x.d, o: x.o, c: x.c })), txt = schedKo(sc) + (sc.ev ? '\n' + evKo(sc.ev) : ''); let ch = false;
  if (JSON.stringify(S.D.inv.days) !== JSON.stringify(days)){ S.D.inv.days = days; ch = true; }
  const ev = sc.ev ? { d: sc.ev.d, o: sc.ev.o, c: sc.ev.c || '', t: '발표회', p: sc.ev.p || '' } : null;
  if (JSON.stringify(S.D.inv.ev || null) !== JSON.stringify(ev)){ S.D.inv.ev = ev; ch = true; }
  if ((S.D.dates || '') !== txt){ S.D.dates = txt; ch = true; }
  if (sc.place && S.D.place !== sc.place){ S.D.place = sc.place; ch = true; }
  if (ch){ S.dirty = JSON.stringify(S.D) !== savedJSON(); S.schedCh = S.dirty; }
  return ch;
}
/* 일정 수정은 이 화면 안에서 바로 (전시회 화면으로 넘어가지 않게) — 저장하면 전시회 일정 한 곳이 바뀌어요 */
function schedEdHTML(){
  const E = S.schedEd;
  return `<div class="sched-ed">
    ${E.days.map((x, i) => `<div class="sed-row"><input class="inp sed-d" data-sed="${i}" data-k="d" data-dt="date" inputmode="numeric" placeholder="예: 1224" value="${esc(x.d)}" aria-label="날짜">
      <input class="inp tm" data-sed="${i}" data-k="o" data-dt="time" inputmode="numeric" placeholder="11:00" value="${esc(x.o)}" aria-label="여는 시각"><span class="muted">–</span>
      <input class="inp tm" data-sed="${i}" data-k="c" data-dt="time" inputmode="numeric" placeholder="18:00" value="${esc(x.c)}" aria-label="닫는 시각">
      <button class="btn ghost sm" data-a="sed-del" data-i="${i}" aria-label="이 날짜 빼기">×</button></div>`).join('')}
    <div><button class="btn ghost sm" data-a="sed-add">+ 하루 더</button></div>
    <div><label class="f" for="sed-place">장소</label><input class="inp" id="sed-place" maxlength="100" value="${esc(E.place || '')}"></div>
    <div class="row" style="justify-content:flex-end;gap:8px"><button class="btn ghost sm" data-a="sed-cancel">취소</button><button class="btn primary sm" data-a="sed-save">저장</button></div>
    <p class="muted small" style="margin:0">저장하면 전시회 일정이 바뀌어서 상주 시간표 · 초대장에도 같이 들어가요.</p></div>`;
}
function sedRead(){ const E = S.schedEd; if (!E) return; $$('[data-sed]').forEach(el => { const d = E.days[+el.dataset.sed]; if (d) d[el.dataset.k] = el.value.trim(); }); const pl = $('#sed-place'); if (pl) E.place = pl.value.trim(); }
function schedRO(what){
  const D = S.D;
  if (S.schedEd) return schedEdHTML();
  return `<div class="schedro"><div class="grow"><div class="muted small">${what}</div>${what === '초대장 날짜' ? D.inv.days.map(x => `${esc(dayLabel(x.d))} ${esc(x.o)} – ${esc(x.c)}`).join('<br>') : esc(D.dates).replace(/\n/g, '<br>') + (D.place ? `<br><span class="muted">${esc(D.place)}</span>` : '')}</div>
    <button class="btn ghost sm" data-a="sched-edit">일정 수정</button></div><p class="muted small" style="margin:6px 0 0">전시 일정은 한 곳에만 저장돼요. 여기서 고쳐도 상주 시간표 · 초대장에 같이 들어가요.</p>`;
}
function setData(A){
  S.staff = null; S.A = A; S.schedCh = false; S.D = normalize(fromServer(A.guide, X.ex.title), S.works); S.dirty = false;
  const bk = lsGet(draftKey(), null);
  if (bk && bk.d && bk.t > ((A.guide && A.guide.at) || 0)){ S.D = normalize(fromServer(bk.d, X.ex.title), S.works); S.dirty = JSON.stringify(S.D) !== savedJSON(); S.restored = S.dirty; }
  applySched();
  if (!S.dirty) lsSet(draftKey(), null);
}
async function loadTheme(){
  if (S.themeFor === X.exhId) return; S.themeFor = X.exhId;
  try { const p = await call('sjInfo', X.exhId); S.theme = p && p.theme || null; } catch(e){ S.theme = null; }
  const el = $('#design'); if (el) el.innerHTML = designCard();
  const cv = $('#cov'); if (cv){ cv.innerHTML = coverHTML(); loadCoverImg(); }
}
/* 디자인: 전시회마다 상주 시간표 [디자인] 탭에서 포스터에 맞춰 정한 걸 같이 써요 */
const FONT_NAME = { plex: '기본 글꼴', gmarket: 'G마켓 산스', batang: '제목만 고운 바탕' };
function designCard(){
  const t = S.theme, poster = !!(t && t.mode === 'poster');
  const sw = poster ? ['bg', 'ink', 'muted', 'accent'].map(k => `<span class="swc" style="background:${esc(t[k] || '#888')}" title="${esc(t[k] || '')}"></span>`).join('') : '';
  return `<div class="row" style="align-items:flex-start"><div class="grow"><h3 style="margin:0 0 4px">디자인 · ${poster ? '전시 포스터에 맞춤' : '도각도각 기본'}</h3>
    <p class="muted small" style="margin:0">${poster ? `${sw ? `<span class="sws">${sw}</span> ` : ''}${esc(FONT_NAME[t.font] || FONT_NAME.plex)}${t.title ? ' · 포스터 제목 그림' : ''}${t.pattern ? ' · 배경 무늬' : ''}` : '아직 이 전시회의 포스터 디자인을 정하지 않아서 도각도각 기본 디자인으로 보여요.'}</p>
    <p class="muted small" style="margin:6px 0 0">디자인은 전시회마다 따로 정해요. 상주 시간표 [상주 설정 수정] → [디자인]에서 포스터를 올리면 색 · 제목 · 무늬를 뽑아서, 상주 시간표와 관람 안내에 같이 써요.</p></div>
    ${DG.openSangju ? `<button class="btn ghost sm" data-a="design">${poster ? '디자인 바꾸기' : '포스터로 디자인 정하기'}</button>` : ''}</div>`;
}
function render(){ document.title = (X.ex.title || '전시회') + (S.mode === 'place' ? ' · 작품 배치' : ' · 전시 안내서'); main(); }
function main(){
  const tt = root.querySelector('.top .ttl'); if (tt) tt.textContent = S.mode === 'place' ? '임원진 · 작품 배치' : '임원진 · 전시 안내서';
  $('#app').classList.toggle('wide', S.mode === 'place');
  if (S.mode === 'place') return mainPlace();
  const A = S.A, n = S.works.length;
  $('#app').innerHTML = `
  <div class="atop"><h1 style="margin:0">${esc(X.ex.title)}</h1><span class="sp"></span>
    <button class="btn ghost sm" data-a="refresh" hidden>새로고침</button>
    <button class="btn ghost sm" data-a="preview">안내 화면 미리보기</button></div>
  <div id="pcnote"></div>
  <div class="tabs hsteps">
    ${[['intro', '소개'], ['pub', '안내 화면 · 리플렛'], ['inv', '초대장']].map(([k, t], i) => `<button data-t="${k}"><span class="c">${i + 1}</span><span class="hsl">${t}</span></button>`).join('')}
  </div>
  <div id="tab"></div>
  <div id="savebar"></div>`;
  $$('.tabs button').forEach(b => { b.classList.toggle('on', b.dataset.t === S.tab); b.onclick = () => { S.tab = b.dataset.t; S.pick = null; S.multi = false; if (DG.route) DG.route({ v: 'ga', id: X.exhId, tab: S.tab }); main(); }; });
  drawStatus(); drawTab();
}
/* 59판(리뉴얼): 위 상태 칩 대신 — 저장할 게 있을 때만 아래 저장 줄, 지도에 안 놓은 작품 수는 ② 단계 동그라미에, 폰에서는 PC 권장 한 줄 */
function drawStatus(){
  if (!S.A) return;
  const wc = worksChanged() && S.A.guide;
  const sb = $('#savebar');
  if (sb) sb.innerHTML = S.dirty || wc ? `<div class="sbar"><span class="grow">${S.schedCh ? '전시 일정이 바뀌었어요 · 저장하면 반영돼요' : S.dirty ? '저장 안 한 내용 있음' : '출품 기획서가 바뀌었어요 · 저장하면 반영돼요'}</span>
      ${S.restored && S.dirty ? '<button class="btn ghost sm" data-a="discard">버리기</button>' : ''}<button class="btn primary sm" data-a="save">저장하기</button></div>` : '';
  const pc = $('#pcnote'); let off = false; try { off = localStorage.getItem('dg_ga_pc') === '1'; } catch(e){}
  if (pc) pc.innerHTML = !off && !(S.mode === 'place' && S.tab === 'works') && root.host && root.host.getBoundingClientRect().width < 640
    ? `<div class="pcnote"><span class="grow"><b>PC에서 하는 걸 추천해요</b><br><span class="muted small">전시회장 지도를 끌어다 놓는 작업이 있어서 화면이 넓은 게 편해요.</span></span><button class="btn ghost sm" data-a="pc-ok">폰에서 계속</button></div>` : '';
}
function drawTab(){ ({ intro: tabIntro, map: tabMap, works: tabPlace, pub: tabPub, inv: tabInvite })[S.tab](); }
function mainPlace(){
  const mp = S.tab === 'map';
  $('#app').innerHTML = `
  <div class="atop plhead"><span class="pl-k">4단계</span><h1 style="margin:0">${mp ? (S.ordMode ? '관람 순서 정하기' : '전시대 · 벽 그리기') : '작품 배치'}</h1><span class="sp"></span>
    ${mp ? (S.ordMode ? '<button class="btn ghost sm" data-a="go-map">✎ 전시대 · 벽 그리기</button><button class="btn primary sm" data-a="go-place">← 작품 배치로</button>' : '<button class="btn primary sm" data-a="go-place">작품 배치로 →</button>')
      : '<button class="btn ghost sm pl-draw" data-a="go-map">✎ 전시대 · 벽 그리기</button><button class="btn primary sm" data-a="go-order">관람 순서 정하기 →</button>'}</div>
  <div id="pcnote"></div>
  <div id="tab"></div>
  <div id="savebar"></div>`;
  drawStatus(); drawTab();
}

/* ---------- 소개 탭: 표지(포스터로 만든 예시 + 수정하기) · 축사 · 임원진 · 관람 안내 ---------- */
function coverHTML(){
  const D = S.D, t = S.theme && S.theme.mode === 'poster' ? S.theme : null;
  const st = t ? `background:${esc(t.bg)};color:${esc(t.ink)}` : '';
  return `<div class="cov${t ? ' pos' : ''}" style="${st}">
    <div class="covk" style="${t ? `color:${esc(t.muted)}` : ''}">${esc(D.label)}</div>
    ${t && t.title ? `<img class="covti" data-ph="${esc(t.title)}" alt="${esc(X.ex.title)}">` : `<div class="covt">${esc(X.ex.title)}</div>${D.sub ? `<div class="covs">${esc(D.sub)}</div>` : ''}`}
    <div class="covd" style="${t ? `color:${esc(t.muted)}` : ''}">${esc(datesPlace(D))}</div></div>`;
}
function loadCoverImg(){ $$('img[data-ph]:not([src])').forEach(im => photo(im.dataset.ph).then(src => { if (src) im.src = src; else im.remove(); })); }
/* 50판: 작품이 많아 리플렛 작품 표가 두 칸으로 늘어나면 회장 · 동문 축사가 바깥쪽 첫 칸에 함께 들어가요 */
const SP_MAX = 500, SP_ONE = 600, SP_MANY = 25;
const spLen = x => (x && x.b ? x.b.replace(/\s+/g, '').length : 0);
/* 63c판: 작품 수에 따라 글자 수 한도 — 25점 이하면 각자 한 칸(600자), 넘으면 두 글이 한 칸을 나눠 써요(합쳐 500자 · 각 250자) */
const spMany = () => (S.works || []).length > SP_MANY;
const spLim = () => spMany() ? SP_MAX / 2 : SP_ONE;
const spCount = x => { const n = spLen(x), m = spLim(); return `<span class="${n > m ? 'warn' : ''}">${n} / ${m}자</span>`; };
function spHint(){
  const L = ['pres', 'alum'].map(id => spLen(S.D.sections.find(x => x.id === id))), n = L[0] + L[1], W = (S.works || []).length;
  if (!spMany()) return `작품 ${W}점 · 회장 축사 · 동문 축사는 리플렛에서 <b>각자 한 칸</b>이에요. <b>각 ${SP_ONE}자 안쪽</b>이면 글씨가 작아지지 않아요. ${L.some(v => v > SP_ONE) ? '<span class="warn">넘친 글은 줄여 주세요</span> · ' : ''}(띄어쓰기 · 줄 바꿈은 빼고 세요)`;
  return `작품 ${W}점 · 작품 표가 두 칸이라 <b>회장 축사와 동문 축사가 한 칸에 함께</b> 들어가요. <b>둘 합쳐 ${SP_MAX}자 (각 ${SP_MAX / 2}자) 안쪽</b>이면 글씨가 작아지지 않아요. <span class="${n > SP_MAX ? 'warn' : ''}">지금 둘 합쳐 ${n}자${n > SP_MAX ? ` · ${n - SP_MAX}자 줄이면 좋아요` : ''}</span> (띄어쓰기 · 줄 바꿈은 빼고 세요)`;
}
function tabIntro(){
  const D = S.D, pres = D.sections.find(x => x.id === 'pres'), alum = D.sections.find(x => x.id === 'alum');
  const sec = (x, hint) => `<div class="card stack" data-sid="${x.id}"><div class="row"><h2 style="margin:0">${esc(x.t)}</h2><span class="chip">${hint}</span><span class="sp"></span><span class="muted small" data-spn="${x.id}">${x.id === 'pres' || x.id === 'alum' ? spCount(x) : spLen(x) + '자'}</span></div>
      <textarea class="inp" data-fix="b" maxlength="3000" rows="${Math.min(14, Math.max(5, (x.b.match(/\n/g) || []).length + 2))}" placeholder="본문 (줄 바꿈이 리플렛에 그대로 들어가요)">${esc(x.b)}</textarea>
      <input class="inp" data-fix="s" value="${esc(x.s)}" maxlength="80" placeholder="끝에 붙일 이름 (선택) 예: 2026 2학기 목방 회장 39기 ○○○"></div>`;
  $('#tab').innerHTML = `
  <div class="card row prevrow"><div class="grow"><b>지난 전시회에서 불러오기</b><div class="muted small">전시회장 구성(전시대 배치) · 관람 안내 · 초대장 맺음말을 그대로 가져와요. 작품 자리는 비워요.</div></div>
    <button class="btn ghost sm" data-a="prev-open">불러오기</button></div>
  <div id="prevp"></div>
  <div class="card">
    <div class="row"><h2 style="margin:0">표지</h2><span class="sp"></span><button class="btn ${S.covEdit ? 'primary' : 'ghost'} sm" data-a="cov-edit" aria-expanded="${!!S.covEdit}">${S.covEdit ? '수정 닫기' : '수정하기'}</button></div>
    <p class="muted small" style="margin:6px 0 12px">포스터 디자인으로 만든 표지예요. 안내 화면 맨 위, 초대장, 리플렛 표지에 들어가요.</p>
    <div id="cov">${coverHTML()}</div>
    ${S.covEdit ? `<div class="sub stack">
      <div class="grid2"><div><label class="f" for="f-label">위 작은 글씨</label><input class="inp" id="f-label" data-f="label" maxlength="40" value="${esc(D.label)}" placeholder="예: 목방 제40회 전시회"></div>
        <div><label class="f" for="f-sub">부제 <span class="muted">(포스터 제목 그림이 있으면 그림 속 부제로 대신해요)</span></label><input class="inp" id="f-sub" data-f="sub" maxlength="80" value="${esc(D.sub)}" placeholder="예: 차가운 계절에 새긴 따스함"></div></div>
      ${S.sched && S.schedFor === X.exhId ? schedRO('일정 · 장소') : `<div class="grid2"><div><label class="f" for="f-dates">일정 <span class="muted">(줄마다 하나씩)</span></label><textarea class="inp" id="f-dates" data-f="dates" maxlength="400" rows="3" placeholder="12월 24일(목) – 25일(금) 11:00 – 18:00">${esc(D.dates)}</textarea></div>
        <div><label class="f" for="f-place">장소</label><input class="inp" id="f-place" data-f="place" maxlength="100" value="${esc(D.place)}"></div></div>`}
    </div>` : ''}
  </div>
  ${sec(pres, '리플렛에만')}
  ${sec(alum, '리플렛에만')}
  <p class="muted small sphint" id="sphint">${spHint()}</p>
  <div class="card stack"><div class="row"><h2 style="margin:0">임원진 소개</h2><span class="chip">리플렛 · 초대장(고르면)</span></div>
    <p class="muted small" style="margin:0">직책마다 '기수 이름 학과 학번'을 적어요. 빈 칸은 안 나와요. 차장 · 부원은 [+ 더하기]로 사람 수만큼 칸을 늘려요.</p>
    <div class="staff" id="staff">${staffHTML()}</div></div>
  <div class="card stack"><div class="row"><h2 style="margin:0">관람 안내</h2><span class="chip">안내 화면</span></div>
    <textarea class="inp" id="f-notes" data-f="notes" maxlength="1000" rows="3" placeholder="작품은 눈으로만 감상해 주세요.&#10;궁금한 점은 상주 중인 부원에게 물어봐 주세요." aria-label="관람 안내 (줄마다 하나씩)">${esc(D.notes)}</textarea>
    <p class="muted small" style="margin:0">줄마다 하나씩 적어요. 안내 화면의 지도 아래에 나와요.</p></div>
  <details class="card fixed"><summary><b>늘 같은 내용</b> <span class="muted small">— 목방은 어떤 동아리인가요? · 찾아오시는 길</span></summary>
    <p class="muted small">수정할 필요 없이 해마다 그대로 들어가요.</p>
    <div class="fx"><b>목방은 어떤 동아리인가요?</b><span class="muted small">안내 화면 맨 끝 · 리플렛</span><p class="desc">${esc(CLUB_INTRO)}</p></div>
    <div class="fx"><b>찾아오시는 길</b><span class="muted small">초대장 · 리플렛</span><p class="desc">${esc(PLACE)}\n${esc(WAY)}</p></div></details>
  <div class="card" id="design">${designCard()}</div>`;
  loadCoverImg();
}
function staffHTML(){
  const L = S.staff || (S.staff = staffRows(S.D.staff));
  const row = (x, i) => `<div class="srow"><label class="f sr0" for="st-${i}">${x.other && !x.r ? '<input class="inp" data-sr="' + i + '" placeholder="직책" aria-label="직책">' : esc(x.r)}</label>
    <input class="inp" id="st-${i}" data-sv="${i}" value="${esc(x.v)}" maxlength="60" placeholder="예: 39기 홍길동 화학공학부 23학번">${(MULTI.has(x.r) && L.filter(y => y.r === x.r).length > 1) || x.other ? `<button class="btn ghost sm" data-a="staff-del" data-i="${i}" aria-label="이 칸 빼기">×</button>` : ''}</div>`;
  const groups = STAFF_GROUPS.map(G => {
    const rs = G.roles.map(R => R.r), mine = L.map((x, i) => [x, i]).filter(([x]) => !x.other && rs.includes(x.r));
    const adds = G.roles.filter(R => R.multi).map(R => `<button class="btn ghost sm" data-a="staff-add" data-r="${esc(R.r)}">+ ${esc(R.r)} 더하기</button>`).join('');
    return `<div class="sgrp"><div class="sgh">${esc(G.g)}</div>${mine.map(([x, i]) => row(x, i)).join('')}${adds ? `<div class="sadd">${adds}</div>` : ''}</div>`;
  }).join('');
  const others = L.map((x, i) => [x, i]).filter(([x]) => x.other);
  return groups + (others.length ? `<div class="sgrp"><div class="sgh">그 밖에 <span class="muted small">(예전 직책 · 필요 없으면 ×)</span></div>${others.map(([x, i]) => row(x, i)).join('')}</div>` : '');
}
async function openPrev(){
  const el = $('#prevp'); if (!el) return;
  el.innerHTML = `<div class="card"><p class="muted small" style="margin:0">전시회 목록을 불러오는 중…</p></div>`;
  let L = []; try { L = DG.exhList ? await DG.exhList() : []; } catch(e){}
  L = (L || []).filter(e => e.id !== X.exhId).sort((a, b) => (b.at || 0) - (a.at || 0));
  el.innerHTML = `<div class="card stack">${L.length ? `<label class="f" for="prev-sel">어느 전시회에서 가져올까요?</label>
    <select class="inp" id="prev-sel">${L.map(e => `<option value="${esc(e.id)}">${esc(e.title)}</option>`).join('')}</select>
    <p class="muted small" style="margin:0">지금 [전시회장 구성] · [관람 안내] · [초대장 맺음말]은 가져온 걸로 바뀌어요. 표지 · 축사 · 임원진 · 작품은 그대로예요.</p>
    <div class="row"><button class="btn primary sm" data-a="prev-go">가져오기</button><button class="btn ghost sm" data-a="prev-close">닫기</button></div>`
    : `<p class="muted small" style="margin:0">가져올 다른 전시회가 없어요.</p><div><button class="btn ghost sm" data-a="prev-close">닫기</button></div>`}</div>`;
}
async function prevGo(){
  const id = ($('#prev-sel') || {}).value; if (!id) return;
  try {
    const A = await call('gaAdmin', DG.S.pw, id), g = A && A.guide;
    if (!g || !g.map){ return toast('그 전시회에는 아직 만든 전시 안내서가 없어요.'); }
    snap();
    const m = clone(g.map); (m.items || []).forEach(it => { if (it.ws) it.ws = []; });
    S.D.map = Object.assign({ W: 1500, H: 1000, route: true, items: [] }, m); S.D.order = [];
    if (g.notes) S.D.notes = g.notes;
    if (g.inv && g.inv.end) S.D.inv.end = g.inv.end;
    normalize(S.D, S.works); markDirty(); tabIntro();
    toast(`'${(A.ex && A.ex.title) || '지난 전시회'}'의 전시회장 구성과 관람 안내를 가져왔어요`);
  } catch(e){ toast(e.message); }
}

/* ---------- 전시회장 구성 탭 (전시대 배치 · 관람 순서) ---------- */
/* 62c판: 전시대 · 벽 그리기 — 작품 놓는 자리 3개를 크게, 누르고 → 지도에서 놓을 곳 누르기, 고른 것 옆에 작은 단추 */
const TICO = {
  rail: '<path d="M2 7h18" stroke="currentColor" stroke-width="2" stroke-linecap="round"/><path d="M6 7v3M11 7v3M16 7v3" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/><circle cx="6" cy="13" r="2.2" fill="none" stroke="currentColor" stroke-width="1.6"/><circle cx="11" cy="13" r="2.2" fill="none" stroke="currentColor" stroke-width="1.6"/><circle cx="16" cy="13" r="2.2" fill="none" stroke="currentColor" stroke-width="1.6"/>',
  light: '<path d="M8 14.5a5 5 0 1 1 6 0V16H8z" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"/><path d="M8.6 18.5h4.8" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/>',
  stand: '<rect x="5" y="5" width="12" height="12" rx="2" fill="none" stroke="currentColor" stroke-width="2"/>',
  table: '<rect x="2" y="8" width="18" height="7" rx="1.5" fill="none" stroke="currentColor" stroke-width="2"/>',
  hang: '<rect x="2" y="9" width="18" height="4" rx="2" fill="currentColor"/>',
  cone: '<path d="M11 2.5 6.5 9h2.5L5.5 14h3L5 18.5h12L13.5 14h3L13 9h2.5z" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"/><path d="M11 18.5v2" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/>',
  custom: '<path d="M11 4l1.9 4.1 4.4.5-3.3 3 .9 4.4L11 13.8 7.1 16l.9-4.4-3.3-3 4.4-.5z" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round"/>',
  cloth: '<path d="M3 5h16" stroke="currentColor" stroke-width="2" stroke-linecap="round"/><path d="M4 6v11c1.4-1 2.8-1 4.2 0s2.8 1 4.2 0 2.8-1 4.2 0V6" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round"/>',
  wall: '<rect x="7" y="3" width="8" height="13" rx="1" fill="none" stroke="currentColor" stroke-width="1.8"/><path d="M6 19l3-3M16 19l-3-3" stroke="currentColor" stroke-width="1.8"/>',
  door: '<rect x="3" y="15" width="16" height="4" fill="currentColor" opacity=".55"/><path d="M11 4v8M8 9l3 3 3-3" fill="none" stroke="currentColor" stroke-width="1.8"/>',
  exit: '<rect x="3" y="15" width="16" height="4" fill="currentColor" opacity=".35"/><path d="M11 12V4M8 7l3-3 3 3" fill="none" stroke="currentColor" stroke-width="1.8"/>',
  text: '<text x="11" y="16" text-anchor="middle" font-size="13" font-weight="800" fill="currentColor">가</text>',
  zone: '<rect x="3" y="4" width="16" height="14" rx="2" fill="none" stroke="currentColor" stroke-width="1.6" stroke-dasharray="3 2"/>',
  floor: '<circle cx="11" cy="11" r="7.5" fill="none" stroke="currentColor" stroke-width="2.2" stroke-dasharray=".1 3.6" stroke-linecap="round"/><circle cx="11" cy="11" r="1.8" fill="currentColor"/>',
  tv: '<rect x="2" y="5" width="18" height="11" rx="1.5" fill="none" stroke="currentColor" stroke-width="1.8"/><path d="M8 19h6M11 16v3" stroke="currentColor" stroke-width="1.8"/>',
  row: '<rect x="2" y="8" width="5" height="5" fill="none" stroke="currentColor" stroke-width="1.6"/><rect x="8.5" y="8" width="5" height="5" fill="none" stroke="currentColor" stroke-width="1.6"/><rect x="15" y="8" width="5" height="5" fill="none" stroke="currentColor" stroke-width="1.6"/>' };
const tico = (k, s = 22) => `<svg width="${s}" height="${s}" viewBox="0 0 22 22" aria-hidden="true">${TICO[k]}</svg>`;
/* 63r판: 그리는 화면을 단계로 — ① 출입구 → ② 벽 세우기 → ③ 전시대(작품 올리는 것 전부) → ④ 조명 → ⑤ 꾸밈 → ⑥ 작품 배치 */
const STEPS_T = [
  { id: 'door', t: '출입구 정하기', ks: ['door', 'exit'] },
  { id: 'wall', t: '벽 세우기', ks: ['wall', 'cloth'] },
  { id: 'hold', t: '전시대 · 꾸밈', ks: ['stand', 'table', 'hang', 'floor', 'cone', 'custom'], big: true, extra: ['tv', 'text', 'zone'] },   // 63za판: 꾸밈 요소도 여기
  { id: 'light', t: '조명 설치', ks: ['light', 'rail'] }
];
const MAIN_T = STEPS_T[2].ks, DECO_T = STEPS_T.filter(x => !x.big).flatMap(x => x.ks).concat(STEPS_T[2].extra);
const NUMS = ['①', '②', '③', '④', '⑤', '⑥'];
/* ① 출입구는 벽을 세우기 시작하면 접혀요 (머리를 누르면 다시 펼쳐요) */
function doorFolded(){ if (S.doorFold == null) S.doorFold = (S.D.map.items || []).some(it => it.k === 'wall' || it.k === 'cloth'); return S.doorFold; }
function doorSum(){ const it = S.D.map.items || [], d = it.filter(x => x.k === 'door').length, e = it.filter(x => x.k === 'exit').length; return d || e ? `입구 ${d} · 출구 ${e}` : '아직 없어요'; }
function drawDoorFold(){ const b = root.querySelector('[data-a="door-fold"]'), box = root.querySelector('.dt-step[data-step="door"]'); if (!b || !box) return; const f = doorFolded(); box.classList.toggle('folded', f); b.setAttribute('aria-expanded', !f); const sm = b.querySelector('.dt-sum'); if (sm) sm.textContent = f ? doorSum() : ''; }
const SIZE_TXT = { stand: '39.5 × 39.5 cm', wall: '가로 91 cm', rail: '길이 105 cm' };
function tabMap(){
  const D = S.D, M = D.map;
  $('#tab').innerHTML = `
  <div class="card dt${S.ordMode ? ' ord' : ''}">
    <div class="dt-l">${S.ordMode ? '<div id="orderp" class="dt-ord"></div>' : `
      ${STEPS_T.map((st, i) => `<div class="dt-step${st.id === 'door' && doorFolded() ? ' folded' : ''}" data-step="${st.id}">
        ${st.id === 'door' ? `<button class="dt-sec dt-fold" data-a="door-fold" aria-expanded="${!doorFolded()}"><i>${NUMS[i]}</i>${st.t}<span class="dt-sum">${doorFolded() ? doorSum() : ''}</span><span class="dt-car2">▾</span></button>` : `<div class="dt-sec"><i>${NUMS[i]}</i>${st.t}</div>`}
        ${st.big ? `<div class="dt-main">${st.ks.map(k => `<button class="dt-big" data-place="${k}" aria-pressed="false"><span class="dt-ic">${tico(k, 24)}</span><span class="dt-tx"><b>${K[k].name}</b><span>${esc(K[k].hint || '')}</span></span></button>`).join('')}</div>${st.extra ? `<div class="dt-deco open">${st.extra.map(k => `<button class="dt-chip" data-place="${k}" aria-pressed="false" title="${esc(K[k].hint || '')}">${tico(k, 18)}${K[k].name}</button>`).join('')}</div>` : ''}`
          : `<div class="dt-deco open">${st.ks.map(k => `<button class="dt-chip" data-place="${k}" aria-pressed="false" title="${esc(K[k].hint || '')}">${tico(k, 18)}${K[k].name}</button>`).join('')}</div>`}
      </div>`).join('')}
      <div class="dt-step" data-step="works"><div class="dt-sec"><i>${NUMS[STEPS_T.length]}</i>작품 배치</div>
        <button class="dt-go" data-a="go-place">작품 배치하러 가기 →</button></div>
      <div class="dt-hr"></div>
      <button class="dt-clear" data-a="clear-all">전체 지우기</button>`}
    </div>
    <div class="dt-r">
      <div class="row dt-room"><label class="f" style="margin:0">방 크기</label>
        <input class="inp n" type="number" inputmode="decimal" step="0.5" min="2" max="100" data-room="W" value="${M.W / 100}" aria-label="가로 m"><span class="muted small">m ×</span>
        <input class="inp n" type="number" inputmode="decimal" step="0.5" min="2" max="100" data-room="H" value="${M.H / 100}" aria-label="세로 m"><span class="muted small">m</span><span class="sp"></span>${DESK3() ? '<button class="v3open" data-a="v3" title="컴퓨터에서만">입체로 보기</button>' : ''}
</div>
      <div class="mapwrap"><div class="zoom"><button data-z="-1" aria-label="작게">−</button><button data-z="0">맞추기</button><button data-z="1" aria-label="크게">+</button><button data-a="undo" aria-label="되돌리기">↶</button></div>
        <div class="mapbox" id="mapbox"><svg id="map" xmlns="http://www.w3.org/2000/svg"></svg></div>
        <div class="placebar" id="placebar" hidden></div><div class="mapguide" id="mapguide" hidden></div><div class="seltb" id="seltb" hidden></div></div>
      <p class="muted small" id="maphint" style="margin:8px 2px 0"></p>
      <div id="selp"></div>
    </div>
  </div>
  ${S.ordMode ? '' : '<div class="card" id="orderp"></div>'}`;
  drawMap(true); drawSel(); drawOrder();
  $('#mapbox').addEventListener('scroll', () => requestAnimationFrame(drawTb), { passive: true });
}
function drawTools(){
  root.querySelectorAll('[data-place]').forEach(b => { const on = S.place === b.dataset.place; b.classList.toggle('on', on); b.setAttribute('aria-pressed', on); });
  const pb = $('#placebar'); if (pb){ pb.hidden = !S.place;
    if (S.place) pb.innerHTML = `${tico(S.place, 18)}<span><b>${K[S.place].name}</b> · 놓을 곳을 눌러요</span>${dimOf(S.place).w !== dimOf(S.place).h ? `<button data-a="place-rot" class="pb-rot" title="R 키">↻ ${S.placeRot ? '세로' : '가로'}</button>` : ''}<button data-a="place-stop">그만 놓기</button>`; }
  const g = $('#mapguide'); if (g){ const none = !S.D.map.items.some(it => HOLDS(it.k)); g.hidden = !(none && !S.place && !S.pick);
    if (!g.hidden) g.innerHTML = `<b>이렇게 시작해요</b><span><i>1</i>왼쪽 <b>① 출입구</b>부터 차례로 골라요</span><span><i>2</i>지도에서 <b>놓을 곳을 눌러요</b></span><span><i>3</i>놓은 걸 누르면 돌리기 · 복사 · 지우기</span>`; }
}
function drawTb(){
  const tb = $('#seltb'), svg = $('#map'), wrap = root.querySelector('.mapwrap'); if (!tb || !svg || !wrap) return;
  const ms = !S.pick && !S.place ? (S.msel || []).map(id => itemById(S.D, id)).filter(Boolean) : [];
  if (ms.length > 1){   // 62j판: 여러 개 고름 — 같이 옮기기 · 복사 · 지우기
    tb.innerHTML = `<span class="tb-k">${ms.length}개 골랐어요</span><i></i><button data-a="mgap-x" title="가로 간격을 똑같이">↔ 간격</button><button data-a="mgap-y" title="세로 간격을 똑같이">↕ 간격</button><i></i><button data-a="mdup">복사</button><button data-a="mdel" class="red">지우기</button><button data-a="mclear">선택 풀기</button>`;
    tb.dataset.id = 'multi'; tb.hidden = false;
    const m = svg.getScreenCTM(); if (!m) return; const wr = wrap.getBoundingClientRect();
    const x0 = Math.min(...ms.map(i => i.x)), y0 = Math.min(...ms.map(i => i.y)), x1 = Math.max(...ms.map(i => i.x + i.w)), y1 = Math.max(...ms.map(i => i.y + i.h));
    const X0 = x0 * m.a + m.e - wr.left, Y0 = y0 * m.d + m.f - wr.top, X1 = x1 * m.a + m.e - wr.left, Y1 = y1 * m.d + m.f - wr.top;
    const tw = tb.offsetWidth, th = tb.offsetHeight; let top = Y0 - th - 12; if (top < 6) top = Y1 + 12;
    tb.style.left = Math.max(6, Math.min(wrap.clientWidth - tw - 6, (X0 + X1) / 2 - tw / 2)) + 'px'; tb.style.top = Math.max(6, Math.min(wrap.clientHeight - th - 6, top)) + 'px';
    return;
  }
  const it = S.sel && !S.pick && !S.place && itemById(S.D, S.sel);
  if (!it){ tb.hidden = true; tb.innerHTML = ''; tb.dataset.id = ''; return; }
  const focused = tb.contains(root.activeElement);
  if (!focused || tb.dataset.id !== it.id){
    const num = (f, v) => `<input class="tb-n" type="number" inputmode="numeric" min="10" max="5000" step="10" data-it="${f}" value="${v}" aria-label="${f === 'w' ? '가로' : '세로'} cm">`;
    const long = it.w >= it.h ? 'w' : 'h';
    const size = K[it.k].fixed ? `<span class="tb-t">${SIZE_TXT[it.k] || ''} · 고정</span>`
      : it.k === 'cone' ? `<span class="tb-t">지름 ${num('w', it.w)} cm</span>`
      : it.k === 'hang' ? `<span class="tb-t">길이 ${num(long, it[long])} cm</span>`
      : it.k === 'door' || it.k === 'exit' || it.k === 'tv' ? `<span class="tb-t">너비 ${num(long, it[long])} cm</span>`
      : `<span class="tb-t">가로 ${num('w', it.w)} × 세로 ${num('h', it.h)} cm</span>`;
    const canRot = it.k !== 'stand' && it.k !== 'light';
    tb.innerHTML = `<span class="tb-k">${tico(it.k, 16)}${esc(K[it.k].name)}</span>${size}<i></i>`
      + (canRot ? '<button data-a="rot" title="R 키">↻ 돌리기</button>' : '') + (!['door', 'exit', 'hang', 'light'].includes(it.k) ? `<button data-a="tilt" title="누를 때마다 45°씩 · Shift + R">⟳ 기울이기</button>` : '') + '<button data-a="dup">복사</button>'
      + (it.k !== 'wall' && it.k !== 'cloth' && it.k !== 'rail' ? `<button data-a="tb-name">${it.k === 'text' ? '글씨' : '이름'}</button>` : '') + '<button data-a="del" class="red">지우기</button>';
    tb.dataset.id = it.id;
  }
  tb.hidden = false;
  const m = svg.getScreenCTM(); if (!m) return; const wr = wrap.getBoundingClientRect();
  const x0 = it.x * m.a + m.e - wr.left, y0 = it.y * m.d + m.f - wr.top, x1 = (it.x + it.w) * m.a + m.e - wr.left, y1 = (it.y + it.h) * m.d + m.f - wr.top;
  const tw = tb.offsetWidth, th = tb.offsetHeight, W = wrap.clientWidth;
  let top = y0 - th - 12; if (top < 6) top = y1 + 12;
  tb.style.left = Math.max(6, Math.min(W - tw - 6, (x0 + x1) / 2 - tw / 2)) + 'px'; tb.style.top = Math.max(6, top) + 'px';
}
function svgPt(e){ const svg = $('#map'), m = svg && svg.getScreenCTM(); if (!m) return null; const p = svg.createSVGPoint(); p.x = e.clientX; p.y = e.clientY; const q = p.matrixTransform(m.inverse()); return { x: q.x, y: q.y }; }
const placeDim = k => { const d = dimOf(k); return S.placeRot ? { w: d.h, h: d.w } : { w: d.w, h: d.h }; };
function placeRotate(){ if (!S.place) return; S.placeRot = !S.placeRot; drawTools(); const g = $('#map') && $('#map').querySelector('#ghost'); if (g && S.lastPt) ghostMove(S.lastPt); }
function placeAt(pt){
  const k = S.place; if (!k || !pt) return;
  const M = S.D.map; if (pt.x < -20 || pt.y < -20 || pt.x > M.W + 20 || pt.y > M.H + 20) return;
  const it = addItem(k, pt, true);
  if (S.placeRot && it.w !== it.h){ [it.w, it.h] = [it.h, it.w]; it.x = snap10(Math.max(0, Math.min(M.W - it.w, pt.x - it.w / 2))); it.y = snap10(Math.max(0, Math.min(M.H - it.h, pt.y - it.h / 2))); markDirty(); }
  S.sel = null; drawMap(); drawSel();   // 63i판: 방 꾸미기도 [그만 놓기] · Esc 전까지 계속 놓여요
}
function ghostMove(e){
  const svg = $('#map'); if (!S.place || !svg) return; const pt = svgPt(e); if (!pt) return;
  S.lastPt = { clientX: e.clientX, clientY: e.clientY }; const d = placeDim(S.place); let g = svg.querySelector('#ghost');
  if (!g){ g = document.createElementNS('http://www.w3.org/2000/svg', 'rect'); g.id = 'ghost'; g.setAttribute('rx', 3); svg.appendChild(g); }
  g.setAttribute('x', snap10(pt.x - d.w / 2)); g.setAttribute('y', snap10(pt.y - d.h / 2)); g.setAttribute('width', d.w); g.setAttribute('height', d.h);
}
/* 62z판: 그리는 화면은 방 + 방 밖에 놓인 것까지 다 보이게 (맞추기를 누르면 전부 보여요) */
function mapBox(D){ const M = D.map, U = Math.max(M.W, M.H), pad = U * 0.05; let x0 = 0, y0 = 0, x1 = M.W, y1 = M.H;
  M.items.forEach(it => { x0 = Math.min(x0, it.x); y0 = Math.min(y0, it.y); x1 = Math.max(x1, it.x + it.w); y1 = Math.max(y1, it.y + it.h); });
  return { x: x0 - pad, y: y0 - pad, w: x1 - x0 + pad * 2, h: y1 - y0 + pad * 2 }; }
function scale(){ const box = $('#mapbox'), svg = $('#map'); if (!box || !svg) return 1; return svg.clientWidth / mapBox(S.D).w; }
function drawMap(fit){
  const box = $('#mapbox'), svg = $('#map'); if (!box) return;
  const M = S.D.map, U = Math.max(M.W, M.H), B = mapBox(S.D), vbW = B.w, vbH = B.h;
  const baseW = box.clientWidth || 600, w = Math.round(baseW * S.zoom);
  svg.setAttribute('width', w); svg.setAttribute('height', Math.round(w * vbH / vbW));
  const r = mapSVG(S.D, { editor: true, sel: S.sel, pick: S.pick ? new Set(S.pick) : null, minHit: 34 / (w / vbW) });
  const sit = S.sel && !S.pick && !S.place && itemById(S.D, S.sel), hs = 12 / (w / vbW);
  const rsz = sit && !K[sit.k].fixed && sit.k !== 'text' && !sit.r ? `<rect class="rsz" data-id="${sit.id}" x="${sit.x + sit.w - hs / 2}" y="${sit.y + sit.h - hs / 2}" width="${hs}" height="${hs}" rx="${hs / 5}"/>` : '';
  const ms = (S.msel || []).map(id => itemById(S.D, id)).filter(Boolean), mp = 6 / (w / vbW);
  const msv = ms.map(it => `<rect class="msel" x="${it.x - mp}" y="${it.y - mp}" width="${it.w + mp * 2}" height="${it.h + mp * 2}" rx="${mp}"${RT(it)}/>`).join('');
  svg.setAttribute('viewBox', r.vb); svg.innerHTML = r.body + rsz + msv;
  svg.classList.toggle('placing', !!S.place);
  const h = $('#maphint'), c = {}; S.D.map.items.forEach(it => { c[it.k] = (c[it.k] || 0) + 1; });
  const cnt = ['stand', 'table', 'hang', 'wall', 'cloth', 'light', 'rail'].filter(k => c[k]).map(k => k === 'cloth' ? clothTxt() : limTxt(k, c[k])).join(' · ');
  if (h) h.textContent = S.pick ? `보는 순서대로 전시대를 눌러 주세요 (${S.pick.length} / ${S.D.order.length})`
    : S.place ? '계속 누르면 계속 놓여요 · R 키로 가로 · 세로 돌리기 · Esc로 끝'
    : ms.length > 1 ? `${ms.length}개 골랐어요 · 끌면 같이 옮겨져요 · Option(Alt) 누른 채 끌면 복사 · 화살표 키로 조금씩`
    : sit ? '누른 채로 끌면 옮겨져요 · Option(Alt) 누른 채 끌면 복사' + (rsz ? ' · 모서리 □를 끌면 크기가 바뀌어요' : '') + (sit.k !== 'stand' ? ' · R 키로 돌리기 · Shift+R 비스듬히' : '') + ' · 빈 곳을 누르면 선택이 풀려요'
    : (cnt || '아직 아무것도 없어요') + ' · 빈 곳을 끌면 여러 개 골라요 · 숫자는 관람 순서예요';
  drawTools(); requestAnimationFrame(drawTb);
}
function visibleCenter(){
  const box = $('#mapbox'), sc = scale(), B = mapBox(S.D);
  return { x: (box.scrollLeft + box.clientWidth / 2) / sc + B.x, y: (box.scrollTop + Math.min(box.clientHeight, $('#map').clientHeight) / 2) / sc + B.y };
}
const snap10 = v => Math.round(v / 10) * 10;
function addItem(k, at, exact){
  const M = S.D.map, c = at || visibleCenter(), d = dimOf(k);
  let x = snap10(Math.max(0, Math.min(M.W - d.w, c.x - d.w / 2))), y = snap10(Math.max(0, Math.min(M.H - d.h, c.y - d.h / 2)));
  if (!exact) while (M.items.some(it => it.x === x && it.y === y)){ x += 20; y += 20; }
  const it = { id: uid(), k, x, y, w: d.w, h: d.h, lab: '' }; if (HOLDS(k)) it.ws = []; if (k === 'cone'){ it.z = 180; it.tp = 0; }
  snap(); M.items.push(it); S.sel = it.id; markDirty(); drawMap(); drawSel(); drawOrder(); limitWarn(k);
  return it;
}
function drawMulti(){
  const el = $('#multi'); if (!el) return;
  if (!S.multi){ el.innerHTML = ''; return; }
  const m = S.mset || (S.mset = { k: 'stand', n: 10, cols: 5, gx: 120, gy: 150 });
  el.innerHTML = `<div class="sub stack"><b class="small">전시대를 줄 맞춰 여러 개 놓기</b>
    <div class="radio small">${['stand', 'table'].map(k => `<label><input type="radio" name="mk" value="${k}" ${m.k === k ? 'checked' : ''}> ${K[k].name}</label>`).join('')}</div>
    <div class="grid4"><label class="f">몇 개<input class="inp" type="number" min="1" max="60" data-m="n" value="${m.n}"></label><label class="f">한 줄에<input class="inp" type="number" min="1" max="30" data-m="cols" value="${m.cols}"></label>
      <label class="f">옆 간격 cm<input class="inp" type="number" min="0" max="2000" step="10" data-m="gx" value="${m.gx}"></label><label class="f">줄 간격 cm<input class="inp" type="number" min="0" max="2000" step="10" data-m="gy" value="${m.gy}"></label></div>
    <p class="muted small" style="margin:0">간격은 전시대 한가운데에서 옆 전시대 한가운데까지예요. 지금 보이는 곳 가운데부터 놓여요.</p>
    <div class="row"><button class="btn primary sm" data-a="multi-go">놓기</button><button class="btn ghost sm" data-a="multi">닫기</button></div></div>`;
}
function multiGo(){
  const m = S.mset, d = K[m.k], M = S.D.map, n = Math.max(1, Math.min(60, +m.n || 1)), cols = Math.max(1, Math.min(30, +m.cols || 1));
  const rows = Math.ceil(n / cols), c = visibleCenter();
  const x0 = c.x - ((cols - 1) * m.gx) / 2 - d.w / 2, y0 = c.y - ((rows - 1) * m.gy) / 2 - d.h / 2;
  snap();
  for (let i = 0; i < n; i++){
    const it = { id: uid(), k: m.k, x: snap10(x0 + (i % cols) * m.gx), y: snap10(y0 + Math.floor(i / cols) * m.gy), w: d.w, h: d.h, lab: '', ws: [] };
    it.x = Math.max(0, Math.min(M.W - it.w, it.x)); it.y = Math.max(0, Math.min(M.H - it.h, it.y)); M.items.push(it);
  }
  S.multi = false; S.sel = null; markDirty(); drawMulti(); drawMap(); drawSel(); drawOrder(); toast(`${K[m.k].name} ${n}개를 놓았어요`);
}
function drawSel(){
  const el = $('#selp'); if (!el) return;
  const it = S.sel && itemById(S.D, S.sel);
  if (!it || S.pick){ el.innerHTML = ''; return; }
  const n = numOf(S.D, it.id), holds = HOLDS(it.k);
  const ph = { stand: '예: 창가 쪽', table: '예: 소품 테이블', hang: '예: 창문 쪽 벽', floor: '예: 입구 옆', tv: 'TV', door: '입구', exit: '출구', text: '예: 창문 쪽', zone: '예: 38기 작품', wall: '', cloth: '', light: '예: 집게 조명', custom: '예: 거울 · 포토존', cone: '예: 입구 트리' }[it.k];
  el.innerHTML = `<div class="sub stack">
    <div class="row" style="align-items:flex-end;gap:12px">
      ${it.k !== 'wall' && it.k !== 'cloth' && it.k !== 'rail' ? `<div style="flex:1;min-width:160px"><label class="f">${esc(K[it.k].name)}${n ? ` · ${n}번` : ''} · ${it.k === 'text' ? '보일 글씨' : '이름 (선택)'}</label><input class="inp" id="sel-lab" data-it="lab" maxlength="40" value="${esc(it.lab)}" placeholder="${esc(ph)}"></div>` : `<b style="flex:1">${esc(K[it.k].name)}</b>`}
      <div class="nudge"><span class="f">조금씩 옮기기</span><div><button data-nx="-1" aria-label="왼쪽">←</button><button data-ny="-1" aria-label="위">↑</button><button data-ny="1" aria-label="아래">↓</button><button data-nx="1" aria-label="오른쪽">→</button></div></div>
    </div>
    ${(() => { const st = stackOf(it); return st.length > 1 ? `<div><label class="f">겹친 것 <span class="muted">· 위에서부터 · 누르면 그것만 골라요</span></label><div class="stk">${st.map((o, i) => `<button data-stk="${o.id}" aria-pressed="${o.id === it.id}">${tico(o.k, 15)}<b>${esc(K[o.k].name)}</b><i>${i === 0 ? '맨 위' : i === st.length - 1 ? '맨 아래' : '가운데'}</i></button>`).join('')}</div></div>` : ''; })()}
    ${it.k === 'cone' ? `<div class="row" style="gap:12px"><div><label class="f">높이 (cm)</label><input class="inp n" type="number" min="10" max="400" step="5" data-it="z" value="${it.z || 180}"></div></div>` : ''}
    ${holds ? `<div><label class="f">올린 작품 <span class="muted">(${(it.ws || []).length}점 · 고르면 관람 순서에 들어가요)</span></label>${worksPicker(it)}</div>` : ''}
  </div>`;
}
function worksPicker(it){
  if (!S.works.length) return `<p class="muted small" style="margin:0">아직 들어온 출품 기획서가 없어요.</p>`;
  return `<div class="wpick">${S.works.map(w => { const at = whereIs(S.D, w.id), mine = at && at.id === it.id;
    return `<label class="ck"><input type="checkbox" data-w="${esc(w.id)}" ${mine ? 'checked' : ''}><span class="grow"><b>${esc(w.t || '(제목 없음)')}</b> <span class="muted">${esc(whoText(w))}</span></span>${at && !mine ? `<span class="ld">${esc(placeName(S.D, at))}에 있음</span>` : ''}</label>`; }).join('')}</div>`;
}
function drawOrder(){
  const el = $('#orderp'); if (!el) return;
  const D = S.D, wmap = Object.fromEntries(S.works.map(w => [w.id, w]));
  if (S.pick){ el.innerHTML = `<h2>관람 순서 정하는 중</h2><p class="muted small">지도에서 관람객이 볼 순서대로 전시대를 하나씩 눌러 주세요. 다시 누르면 빠져요.</p>
    <ol class="olist">${S.pick.map(id => `<li><b>${esc(placeName(D, itemById(D, id)).replace(/^\d+번/, '') || K[itemById(D, id).k].name)}</b></li>`).join('')}</ol>
    <div class="row"><button class="btn primary sm" data-a="pick-done">다 했어요</button><button class="btn ghost sm" data-a="pick-cancel">그만두기</button></div>`; return; }
  el.innerHTML = `<div class="row"><h2 style="margin:0">관람 순서</h2><span class="sp"></span>
      ${D.order.length > 1 ? `<button class="btn ghost sm" data-a="auto">입구에서 가까운 순서로</button><button class="btn ghost sm" data-a="pick">지도에서 눌러 정하기</button>` : ''}</div>
    ${D.order.length ? `<p class="muted small">작품을 올린 전시대만 번호가 붙어요. 이 순서대로 안내 화면에 나와요.</p>
    <ol class="olist">${D.order.map((id, i) => { const it = itemById(D, id);
      return `<li class="${S.sel === id ? 'sel' : ''}"><span class="no">${i + 1}</span><button class="lk" data-selid="${id}"><b>${esc(it.lab || K[it.k].name)}</b><span class="muted small">${(it.ws || []).map(w => esc((wmap[w] || {}).t || '')).join(' · ')}</span></button>
        <span class="mv"><button data-mv="-1" data-id="${id}" ${i ? '' : 'disabled'} aria-label="앞으로">↑</button><button data-mv="1" data-id="${id}" ${i < D.order.length - 1 ? '' : 'disabled'} aria-label="뒤로">↓</button></span></li>`; }).join('')}</ol>`
    : `<p class="muted small" style="margin:6px 0 0">전시대를 누르고 [올린 작품]에서 작품을 고르면 여기에 순서가 생겨요. 위 [작품 배치로]에서 작품마다 자리를 골라도 돼요.</p>`}`;
}
function autoOrder(){
  const D = S.D, door = D.map.items.find(it => it.k === 'door');
  let p = door ? { x: door.x + door.w / 2, y: door.y + door.h / 2 } : { x: 0, y: D.map.H };
  const left = D.order.map(id => itemById(D, id)), out = [];
  while (left.length){ let bi = 0, bd = Infinity; left.forEach((it, i) => { const d = Math.hypot(it.x + it.w / 2 - p.x, it.y + it.h / 2 - p.y); if (d < bd){ bd = d; bi = i; } });
    const it = left.splice(bi, 1)[0]; out.push(it.id); p = { x: it.x + it.w / 2, y: it.y + it.h / 2 }; }
  snap(); D.order = out; markDirty(); drawMap(); drawOrder(); toast('입구에서 가까운 전시대부터 이어지게 정했어요');
}

/* 지도 위 누르기 · 끌기 */
let drag = null;
function onDown(e){
  const svg = $('#map'); if (!svg || !svg.contains(e.target)) return;
  if (S.place){ placeAt(svgPt(e)); e.preventDefault(); return; }
  const rz = e.target.closest('.rsz');
  if (rz){ const it = itemById(S.D, rz.dataset.id), m = svg.getScreenCTM(); if (!it || !m) return;
    drag = { id: it.id, rs: true, sx: e.clientX, sy: e.clientY, ow: it.w, oh: it.h, k: 1 / m.a, moved: false }; try { svg.setPointerCapture(e.pointerId); } catch(_){} e.preventDefault(); return; }
  const hit = e.target.closest('.hit'), id = hit && hit.dataset.id;
  if (!S.pick){
    const m0 = svg.getScreenCTM(); S.msel = S.msel || [];
    // 62j판: 빈 곳을 끌면 네모로 여러 개 고르기 (마우스)
    if (!id && e.pointerType === 'mouse'){ drag = { box: true, sx: e.clientX, sy: e.clientY, p0: svgPt(e), add: e.shiftKey, moved: false }; try { svg.setPointerCapture(e.pointerId); } catch(_){} e.preventDefault(); return; }
    if (id && e.shiftKey){ const base = S.msel.length ? S.msel.slice() : (S.sel ? [S.sel] : []); const i = base.indexOf(id); i < 0 ? base.push(id) : base.splice(i, 1); setSel(base); return; }
    const group = S.msel.length > 1 && S.msel.includes(id) ? S.msel.slice() : (id && (id === S.sel || e.altKey) ? [id] : null);
    if (group && m0){
      let ids = group, dup = false;
      if (e.altKey){ snap(); dup = true; ids = group.map(g => { const o = itemById(S.D, g), c = Object.assign(clone(o), { id: uid() }); if (c.ws) c.ws = []; S.D.map.items.push(c); return c.id; }); setSel(ids, true); }
      drag = { group: ids, orig: ids.map(g => { const o = itemById(S.D, g); return [o.x, o.y]; }), sx: e.clientX, sy: e.clientY, k: 1 / m0.a, moved: false, snapped: dup, dup };
      try { svg.setPointerCapture(e.pointerId); } catch(_){} e.preventDefault(); return;
    }
    if (id && S.msel.length){ S.msel = []; }
  }
  if (S.pick){ if (!id) return; const it = itemById(S.D, id); if (!it || !(it.ws && it.ws.length)) return toast('작품을 올린 전시대만 고를 수 있어요');
    const i = S.pick.indexOf(id); i < 0 ? S.pick.push(id) : S.pick.splice(i, 1); drawMap(); drawOrder(); if (S.pick.length === S.D.order.length) pickDone(); return; }
  if (!id){ drag = { none: true, sx: e.clientX, sy: e.clientY }; return; }
  if (id !== S.sel){ S.sel = id; drawMap(); drawSel(); drawOrder(); return; }
  const it = itemById(S.D, id), m = svg.getScreenCTM(); if (!m) return;
  drag = { id, sx: e.clientX, sy: e.clientY, ox: it.x, oy: it.y, k: 1 / m.a, moved: false };
  try { svg.setPointerCapture(e.pointerId); } catch(_){}
  e.preventDefault();
}
function onMove(e){
  if (!drag || drag.none) return;
  const dx = (e.clientX - drag.sx) * drag.k, dy = (e.clientY - drag.sy) * drag.k;
  if (!drag.moved && Math.hypot(e.clientX - drag.sx, e.clientY - drag.sy) < 4) return;
  if (drag.box){ drag.moved = true; const p = svgPt(e), q = drag.p0; if (!p || !q) return; let r = svg_mq();
    r.setAttribute('x', Math.min(p.x, q.x)); r.setAttribute('y', Math.min(p.y, q.y)); r.setAttribute('width', Math.abs(p.x - q.x)); r.setAttribute('height', Math.abs(p.y - q.y)); return; }
  if (drag.group){ if (!drag.moved){ if (!drag.snapped) snap(); drag.moved = true; }
    drag.group.forEach((g, i) => { const o = itemById(S.D, g); if (!o) return; o.x = snap10(drag.orig[i][0] + dx); o.y = snap10(drag.orig[i][1] + dy); });
    if (!drag.raf) drag.raf = requestAnimationFrame(() => { if (drag) drag.raf = 0; drawMap(); }); e.preventDefault(); return; }
  if (!drag.moved){ snap(); drag.moved = true; }
  const it = itemById(S.D, drag.id), M = S.D.map;
  if (drag.rs){
    if (it.k === 'hang' || it.k === 'door' || it.k === 'exit' || it.k === 'tv'){ if (it.w >= it.h) it.w = Math.max(30, snap10(drag.ow + dx)); else it.h = Math.max(30, snap10(drag.oh + dy)); }
    else if (it.k === 'cone'){ it.w = it.h = Math.max(20, snap10(drag.ow + Math.max(dx, dy))); }
    else { it.w = Math.max(20, snap10(drag.ow + dx)); it.h = Math.max(20, snap10(drag.oh + dy)); }
    setClothLen(it);
    if (!drag.raf) drag.raf = requestAnimationFrame(() => { if (drag) drag.raf = 0; drawMap(); }); e.preventDefault(); return; }
  it.x = Math.max(-it.w / 2, Math.min(M.W - it.w / 2, snap10(drag.ox + dx))); it.y = Math.max(-it.h / 2, Math.min(M.H - it.h / 2, snap10(drag.oy + dy)));
  if (!drag.raf) drag.raf = requestAnimationFrame(() => { if (drag) drag.raf = 0; drawMap(); });
  e.preventDefault();
}
function svg_mq(){ const svg = $('#map'); let r = svg.querySelector('#mq'); if (!r){ r = document.createElementNS('http://www.w3.org/2000/svg', 'rect'); r.id = 'mq'; svg.appendChild(r); } return r; }
function setSel(ids, keep){ ids = [...new Set(ids)].filter(id => itemById(S.D, id)); S.msel = ids.length > 1 ? ids : []; S.sel = ids.length === 1 ? ids[0] : null; if (!keep) S.pick = null; drawMap(); drawSel(); drawOrder(); }
function onUp(e){
  if (!drag) return; const d = drag; drag = null;
  if (d.box){ const r = $('#map') && $('#map').querySelector('#mq'); if (r) r.remove();
    if (!d.moved || Math.hypot(e.clientX - d.sx, e.clientY - d.sy) < 6){ if ((S.sel || (S.msel || []).length) && !S.pick) setSel([]); return; }
    const p = svgPt(e), q = d.p0; if (!p || !q) return; const x0 = Math.min(p.x, q.x), y0 = Math.min(p.y, q.y), x1 = Math.max(p.x, q.x), y1 = Math.max(p.y, q.y);
    const hitIds = S.D.map.items.filter(it => it.x < x1 && it.x + it.w > x0 && it.y < y1 && it.y + it.h > y0).map(it => it.id);
    const base = d.add ? (S.msel.length ? S.msel : (S.sel ? [S.sel] : [])) : [];
    setSel(base.concat(hitIds)); if (hitIds.length > 1) toast(`${new Set(base.concat(hitIds)).size}개 골랐어요`); return; }
  if (d.group){ if (d.raf) cancelAnimationFrame(d.raf);
    if (d.dup && !d.moved){ S.D.map.items = S.D.map.items.filter(it => !d.group.includes(it.id)); S.undo.pop(); setSel([]); return; }
    if (d.moved){ markDirty(); drawMap(); if (d.dup) toast(`${d.group.length}개 복사했어요`); } return; }
  if (d.none){ if (Math.hypot(e.clientX - d.sx, e.clientY - d.sy) < 6 && S.sel && !S.pick){ S.sel = null; drawMap(); drawSel(); drawOrder(); } return; }
  if (d.moved){ markDirty(); drawMap(); }
}
function pickDone(){ const D = S.D; snap(); D.order = S.pick.concat(D.order.filter(id => !S.pick.includes(id))); S.pick = null; markDirty(); drawMap(); drawSel(); drawOrder(); toast('관람 순서를 정했어요'); }

/* ---------- 작품 탭 ---------- */
/* ---------- 62판: 작품 배치 (전시회 ④단계) — 자리별 목록 + 지도 눌러 자리 열기 ---------- */
const plTitle = (D, it) => { if (it.lab) return it.lab; const same = plHolders(D).filter(x => x.k === it.k && !x.lab); return same.length > 1 ? `${K[it.k].name} ${same.indexOf(it) + 1}` : K[it.k].name; };   // 62r판: 작품 배치는 관람 번호 없이 (관람 순서는 나중에)
const plIc = it => `<span class="pl-no ic">${tico(it.k, 15)}</span>`;
const plAct = it => it.k === 'hang' ? '걸기' : it.k === 'floor' ? '놓기' : '올리기';
function plTile(w){ let h = 0; for (const ch of String(w.id)) h = (h * 31 + ch.charCodeAt(0)) % 997; const c = String(w.t || '?').trim().charAt(0) || '?'; return `<span class="pl-tile t${h % 3}" aria-hidden="true">${esc(c)}</span>`; }
function plHolders(D){ return D.map.items.filter(it => HOLDS(it.k)).sort((a, b) => Math.round(a.y / 50) - Math.round(b.y / 50) || a.x - b.x); }   // 62r판: 지도 위쪽 → 왼쪽부터
const plWorksOf = it => plSorted((it.ws || []).map(id => S.works.find(w => w.id === id)).filter(Boolean));
/* 62q판: 작품 크기 (출품서 mm → cm) · 정렬 */
const cm = v => { const c = Math.round(v) / 10; return String(Math.round(c * 10) / 10); };
const plFoot = w => (w.objs || []).reduce((t, o) => t + (o.w || 0) * (o.d || 0), 0);
function plSize(w){ const os = (w.objs || []).filter(o => o.n || (o.w && o.d && o.h)); if (!os.length) return '';   // 62w판: 오브제 이름 + 크기 (가로×세로×높이 cm)
  const one = o => [o.n, o.w && o.d && o.h ? `${cm(o.w)}×${cm(o.d)}×${cm(o.h)}` : ''].filter(Boolean).join(' ');
  return os.slice(0, 4).map(one).join(' · ') + (os.length > 4 ? ` 외 ${os.length - 4}개` : '') + ' cm'; }
const PL_SORT = [['in', '출품순'], ['big', '큰 것부터'], ['small', '작은 것부터'], ['name', '이름순']];
function plSorted(L){ const k = S.plSort || 'in'; if (k === 'in') return L; const r = L.slice();
  if (k === 'name') return r.sort((a, b) => String(a.t || '').localeCompare(String(b.t || ''), 'ko'));
  return r.sort((a, b) => k === 'big' ? plFoot(b) - plFoot(a) : plFoot(a) - plFoot(b)); }
function plRow(w, act){
  if (act === 'out') return `<div class="pl-row">${plTile(w)}<div class="grow"><b>${esc(w.t || '(제목 없음)')}</b><span class="muted small">${esc(whoText(w))}</span></div><button class="pl-chip red" data-pl="out" data-wid="${esc(w.id)}">빼기</button></div>`;
  /* 62e판: 카드를 끌어서 지도 자리에 놓아요 (휴대폰은 꾹 눌러 들기) · 눌러서 고른 뒤 자리를 눌러도 돼요 */
  return `<div class="pl-row pl-drag${act === 'pick' ? ' todo' : ''}${S.plPick === w.id ? ' picked' : ''}" data-wid="${esc(w.id)}" tabindex="0" role="button" aria-pressed="${S.plPick === w.id}" aria-label="${esc(w.t || '작품')} · 끌어서 자리에 놓기">`
    + `${plTile(w)}<div class="grow"><b>${esc(w.t || '(제목 없음)')}</b><span class="muted small">${esc(whoText(w))}</span>${plSize(w) ? `<span class="pl-sz">${esc(plSize(w))}</span>` : ''}</div><span class="pl-hd" aria-hidden="true">⠿</span></div>`;
}
function tabPlace(){
  const D = S.D, W = S.works, hs = plHolders(D);
  if (!hs.length){ $('#tab').innerHTML = `<div class="card pl-none"><b>먼저 전시대 · 벽 걸이 자리를 그려 주세요</b><p class="muted small" style="margin:6px 0 12px">전시회장 지도에 전시대 · 테이블 · 벽 걸이 · 바닥 자리를 놓으면, 여기서 작품마다 자리를 정해요. 벽 한 곳에 여러 점 걸 수 있어요.</p><button class="btn primary sm" data-a="go-map">✎ 전시대 · 벽 그리기</button></div>`; return; }
  const left = plSorted(W.filter(w => !whereIs(D, w.id))), placed = W.length - left.length, pct = W.length ? Math.round(placed / W.length * 100) : 0;
  const m = mapSVG(D, { hits: true, noRoute: true, minHit: Math.max(D.map.W, D.map.H) / 16, focus: S.plSheet && S.plSheet.h });
  const grp = it => { const n = numOf(D, it.id), ws = plWorksOf(it);
    if (!ws.length) return `<div class="pl-emp" data-drop-h="${it.id}">${plIc(it)}<b>${esc(plTitle(D, it))}</b><span class="muted small">비어 있음</span><span class="sp"></span><button class="pl-add" data-pl="add" data-h="${it.id}">+ ${plAct(it)}</button></div>`;
    return `<div class="pl-gh" data-drop-h="${it.id}">${plIc(it)}<b>${esc(plTitle(D, it))}</b><span class="muted small">${ws.length}점${K[it.k].one ? '' : ' · 여러 점'}</span><span class="sp"></span><button class="pl-add" data-pl="add" data-h="${it.id}">+ ${plAct(it)}</button></div>${ws.map(w => plRow(w, 'move')).join('')}`; };
  $('#tab').innerHTML = `<div class="pl">
    <div class="pl-l"><div class="pl-mapc">${S.plPick ? `<div class="pl-pickbar">${esc((W.find(w => w.id === S.plPick) || {}).t || '작품')} · 놓을 자리를 눌러요<button data-pl="unpick">취소</button></div>` : ''}<svg id="plmap" viewBox="${m.vb}" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="전시회장 지도 · 자리를 누르면 열려요">${m.body}</svg></div>
      <div class="pl-leg"><span><i class="lg-st"></i>전시대 · 테이블</span><span><i class="lg-hg"></i>벽 걸이 자리</span><span><i class="lg-fl"></i>바닥 자리</span><span><i class="lg-has"></i>작품 있음</span>${D.map.items.some(x => x.k === 'light') ? '<span><i class="lg-lt"></i>조명</span>' : ''}${D.map.items.some(x => x.k === 'rail') ? '<span><i class="lg-rl"></i>전구 레일</span>' : ''}</div>
      <p class="muted small" style="margin:4px 4px 0">지도에서 자리를 누르면 그 자리가 열려요</p></div>
    <div class="pl-r">
      <div class="pl-prog"><b>${placed}</b><span class="muted small">/ ${W.length}점 놓음</span><span class="pl-bar"><i style="width:${pct}%"></i></span>${W.length ? (left.length ? `<span class="pl-left">남은 ${left.length}점</span>` : '<span class="pl-done">다 놓았어요</span>') : ''}</div>
      <p class="pl-tip">${S.plPick ? '놓을 자리를 지도에서 눌러요 · 다시 누르면 취소' : '작품을 끌어서 지도 자리에 놓아요 · 눌러서 고른 뒤 자리를 눌러도 돼요'}</p>
      ${W.length > 1 ? `<div class="pl-sort" role="group" aria-label="작품 정렬">${PL_SORT.map(([k, t]) => `<button data-pl="sort" data-s="${k}" aria-pressed="${(S.plSort || 'in') === k}">${t}</button>`).join('')}</div>` : ''}
      <div class="pl-out" data-drop-out="1">${left.length ? `<div class="pl-sec hi">자리 정할 작품 ${left.length}점</div>${left.map(w => plRow(w, 'pick')).join('')}` : `<div class="pl-sec">자리 정할 작품 없음 · 여기로 끌면 자리에서 빠져요</div>`}</div>
    </div>
    <div class="pl-p">
      <div class="pl-sec"><span>놓은 작품 ${placed}점</span><span class="sp"></span><span class="pl-sub">지도 위쪽부터</span></div>
      <div class="pl-gs">${hs.filter(it => (it.ws || []).length).map(it => `<div class="pl-g">${grp(it)}</div>`).join('') || '<p class="muted small" style="margin:4px">아직 놓은 작품이 없어요 · 작품을 지도로 끌어 놓아요</p>'}</div>
      ${(() => { const E = hs.filter(it => !(it.ws || []).length); if (!E.length) return ''; if (E.length <= 3) return E.map(grp).join('');
        return `<button class="pl-emp pl-more" data-a="pl-emp" aria-expanded="${!!S.plEmp}"><span class="pl-no off"></span><b>빈 자리 ${E.length}곳</b><span class="muted small">${E.filter(it => it.k === 'hang').length ? `벽 걸이 ${E.filter(it => it.k === 'hang').length} · ` : ''}전시대 · 테이블 ${E.filter(it => it.k !== 'hang').length}</span><span class="sp"></span><span class="pl-add">${S.plEmp ? '접기 ▴' : '펼치기 ▾'}</span></button>${S.plEmp ? E.map(grp).join('') : ''}`; })()}
      ${W.length ? '' : '<p class="muted small" style="margin:6px 4px">아직 들어온 출품 기획서가 없어요.</p>'}
    </div></div>
  <div class="pl-sheet" id="plsheet" hidden></div>`;
  if (S.plSheet) plSheet(S.plSheet);
}
function plSheet(o){
  S.plSheet = o || null; const el = $('#plsheet'); if (!el) return;
  if (!o){ el.hidden = true; el.innerHTML = ''; return; }
  const D = S.D, W = S.works; let head = '', body = '';
  if (o.k === 'pick'){ const w = W.find(x => x.id === o.wid); if (!w) return plSheet(null); const at = whereIs(D, w.id);
    head = `${plTile(w)}<div class="grow"><b>${esc(w.t || '(제목 없음)')}</b><span class="muted small">${at ? esc(plTitle(D, at)) + '에서 옮기기' : '어디에 놓을까요?'}</span></div>`;
    body = plHolders(D).map(it => { const n = numOf(D, it.id), c = (it.ws || []).length, me = !!at && at.id === it.id;
      return `<button class="pl-opt${me ? ' on' : ''}" data-pl="to" data-h="${it.id}" ${me ? 'disabled' : ''}>${plIc(it)}<b class="grow">${esc(plTitle(D, it))}</b><span class="muted small">${me ? '지금 여기' : K[it.k].one ? (c ? '바꾸기' : '비어 있음 · 한 점') : (c ? c + '점 · 더 놓기' : '비어 있음 · 여러 점')}</span></button>`; }).join('')
      + (at ? `<button class="pl-opt out" data-pl="out" data-wid="${esc(w.id)}">자리에서 빼기</button>` : ''); }
  else if (o.k === 'hold'){ const it = itemById(D, o.h); if (!it) return plSheet(null); const n = numOf(D, it.id), ws = plWorksOf(it);
    head = `${plIc(it)}<div class="grow"><b>${esc(it.lab || K[it.k].name)}</b><span class="muted small">작품 ${ws.length}점 · ${K[it.k].one ? '한 점만' : '여러 점 놓을 수 있어요'}</span></div>`;
    body = (ws.length ? ws.map(w => plRow(w, 'out')).join('') : '<p class="muted small" style="margin:2px 4px">아직 작품이 없어요.</p>')
      + (K[it.k].one && ws.length ? '' : `<button class="btn primary pl-wide" data-pl="add" data-h="${it.id}">+ 작품 ${plAct(it)}</button>`); }
  else if (o.k === 'add'){ const it = itemById(D, o.h); if (!it) return plSheet(null);
    const L = W.slice().sort((a, b) => (whereIs(D, a.id) ? 1 : 0) - (whereIs(D, b.id) ? 1 : 0));
    head = `${plIc(it)}<div class="grow"><b>${esc(plTitle(D, it))}</b><span class="muted small">${it.k === 'hang' ? '걸' : it.k === 'floor' ? '놓을' : '올릴'} 작품을 골라요 · ${K[it.k].one ? '한 점만' : '여러 점 가능'}</span></div>`;
    body = L.length ? L.map(w => { const at = whereIs(D, w.id), me = !!at && at.id === it.id;
      return `<button class="pl-opt${me ? ' on' : ''}" data-pl="choose" data-wid="${esc(w.id)}" ${me ? 'disabled' : ''}>${plTile(w)}<span class="grow"><b>${esc(w.t || '(제목 없음)')}</b><span class="muted small">${esc(whoText(w))}</span></span><span class="small ${me || at ? 'muted' : 'pl-hi'}">${me ? '여기 있음' : at ? esc(plTitle(D, at)) : '자리 없음'}</span></button>`; }).join('')
      : '<p class="muted small">아직 들어온 출품 기획서가 없어요.</p>'; }
  el.hidden = false;
  el.innerHTML = `<div class="pl-bd" data-pl="close"></div><div class="pl-sh" role="dialog" aria-modal="true"><i class="pl-grip"></i><div class="pl-shh">${head}<button class="pl-x" data-pl="close" aria-label="닫기">✕</button></div><div class="pl-shb">${body}</div></div>`;
}
function plMove(wid, hid){
  const D = S.D; snap(); D.map.items.forEach(x => { if (x.ws) x.ws = x.ws.filter(y => y !== wid); });
  const it = hid && itemById(D, hid); if (it){ it.ws = K[it.k].one ? [] : (it.ws || []); it.ws.push(wid); }   // 바닥 자리는 한 점만 (있던 작품은 '자리 정할 작품'으로)
  normalize(D, S.works); markDirty();
}
let plDragJustEnded = false;
function plDrop(wid, hid){
  const D = S.D, it = hid && itemById(D, hid), before = it && K[it.k].one && (it.ws || []).filter(x => x !== wid).length;
  const was = whereIs(D, wid); if (was && it && was.id === it.id){ S.plPick = null; return tabPlace(); }
  plMove(wid, hid || null); S.plPick = null; tabPlace();
  toast(!it ? '자리에서 뺐어요' : before ? `${plTitle(S.D, it)}에 놓았어요 · 있던 작품은 '자리 정할 작품'으로` : `${plTitle(S.D, it)}에 놓았어요`);
}
function plTarget(x, y){
  const el = root.elementFromPoint(x, y); if (!el) return null;
  const hit = el.closest('#plmap .hit'); if (hit) return { h: hit.dataset.id };
  const dh = el.closest('[data-drop-h]'); if (dh) return { h: dh.dataset.dropH, el: dh };
  const out = el.closest('[data-drop-out]'); if (out) return { out: true, el: out };
  return null;
}
function plMark(tg){
  root.querySelectorAll('.drop').forEach(e => e.classList.remove('drop'));
  if (!tg) return;
  if (tg.h){ const r = root.querySelector(`#plmap [data-g="${tg.h}"]`); if (r) r.classList.add('drop'); const l = root.querySelector(`[data-drop-h="${tg.h}"]`); if (l) l.classList.add('drop'); }
  if (tg.el) tg.el.classList.add('drop');
}
let pd = null;
function plDragStart(x, y){
  if (!pd) return; pd.on = true; S.plPick = null;
  const w = S.works.find(v => v.id === pd.wid) || {};
  const g = document.createElement('div'); g.className = 'pl-ghost'; g.innerHTML = `${plTile(w)}<b>${esc(w.t || '작품')}</b>`;
  root.appendChild(g); pd.ghost = g; pd.row.classList.add('lifted'); root.querySelector('.pl') && root.querySelector('.pl').classList.add('dragging');
  if (navigator.vibrate && pd.touch) try { navigator.vibrate(12); } catch(_){}
  plDragMove(x, y);
}
function plDragMove(x, y){
  if (!pd || !pd.on) return; pd.ghost.style.transform = `translate(${x + 12}px, ${y - 24}px)`;
  pd.tg = plTarget(x, y); plMark(pd.tg);
}
function plDragEnd(cancel){
  if (!pd) return; const d = pd; pd = null; clearTimeout(d.timer);
  if (!d.on) return false;
  d.ghost.remove(); d.row.classList.remove('lifted'); const pl = root.querySelector('.pl'); if (pl) pl.classList.remove('dragging'); plMark(null);
  plDragJustEnded = true; setTimeout(() => { plDragJustEnded = false; }, 350);
  if (cancel || !d.tg) return true;
  if (d.tg.out){ if (whereIs(S.D, d.wid)) plDrop(d.wid, null); return true; }
  plDrop(d.wid, d.tg.h); return true;
}
function plWireDrag(){
  root.addEventListener('pointerdown', e => {
    if (e.pointerType !== 'mouse' || e.button !== 0 || S.tab !== 'works') return;
    const row = e.target.closest('.pl-drag'); if (!row) return;
    pd = { wid: row.dataset.wid, row, sx: e.clientX, sy: e.clientY, on: false, touch: false }; e.preventDefault();
  });
  window.addEventListener('pointermove', e => { if (!pd || pd.touch) return;
    if (!pd.on && Math.hypot(e.clientX - pd.sx, e.clientY - pd.sy) > 5) plDragStart(e.clientX, e.clientY); else plDragMove(e.clientX, e.clientY); });
  window.addEventListener('pointerup', e => { if (pd && !pd.touch) plDragEnd(false); });
  root.addEventListener('touchstart', e => {
    if (S.tab !== 'works' || e.touches.length !== 1) return;
    const row = e.target.closest('.pl-drag'); if (!row) return; const t = e.touches[0];
    pd = { wid: row.dataset.wid, row, sx: t.clientX, sy: t.clientY, x: t.clientX, y: t.clientY, on: false, touch: true };
    pd.timer = setTimeout(() => { if (pd && !pd.on) plDragStart(pd.x, pd.y); }, 300);
  }, { passive: true });
  root.addEventListener('touchmove', e => { if (!pd || !pd.touch) return; const t = e.touches[0]; pd.x = t.clientX; pd.y = t.clientY;
    if (!pd.on){ if (Math.hypot(t.clientX - pd.sx, t.clientY - pd.sy) > 8){ clearTimeout(pd.timer); pd = null; } return; }
    e.preventDefault(); plDragMove(t.clientX, t.clientY); }, { passive: false });
  root.addEventListener('touchend', e => { if (pd && pd.touch){ const was = pd.on; plDragEnd(false); if (was) e.preventDefault(); } });
  root.addEventListener('touchcancel', () => { if (pd && pd.touch) plDragEnd(true); });
  root.addEventListener('contextmenu', e => { if (e.target.closest && e.target.closest('.pl-drag')) e.preventDefault(); });
}
function plClick(b){
  const k = b.dataset.pl, w = b.dataset.wid, h = b.dataset.h, o = S.plSheet || {};
  if (k === 'close') return tabPlace(S.plSheet = null);
  if (k === 'pick'){ S.plPick = S.plPick === w ? null : w; return tabPlace(); }
  if (k === 'unpick'){ S.plPick = null; return tabPlace(); }
  if (k === 'sort'){ S.plSort = b.dataset.s; try { localStorage.setItem('dg_pl_sort', S.plSort); } catch (e){} return tabPlace(); }
  if (k === 'add') return plSheet({ k: 'add', h });
  if (k === 'to'){ plMove(o.wid, h); S.plSheet = null; tabPlace(); return toast(`${plTitle(S.D, itemById(S.D, h))}에 놓았어요`); }
  if (k === 'choose'){ plMove(w, o.h); S.plSheet = { k: 'hold', h: o.h }; tabPlace(); return toast(K[(itemById(S.D, o.h) || {}).k || 'stand'].one ? '놓았어요' : '놓았어요 · 더 고르려면 [+ 작품]'); }
  if (k === 'out'){ plMove(w, null); if (o.k !== 'hold') S.plSheet = null; tabPlace(); return toast('자리에서 뺐어요 · 위 "자리 정할 작품"에 있어요'); }
}

/* ---------- 초대장 탭: 전시 전에 보내는 모바일 초대장 (…/invite/) ---------- */
const WD = '일월화수목금토';
function dayLabel(d){ if (!/^\d{4}-\d\d-\d\d$/.test(d || '')) return ''; const t = new Date(d + 'T00:00:00'); return `${t.getMonth() + 1}/${t.getDate()} (${WD[t.getDay()]})`; }
function tabInvite(){ $('#tab').innerHTML = invHTML(); }
function invHTML(){
  const v = S.D.inv, pub = !!(S.A.guide && S.A.guide.inv && S.A.guide.inv.pub);
  return `
  <div class="card stack">
    <div class="row"><h2 style="margin:0">${pub ? '초대장을 보내는 중이에요' : '초대장은 아직 닫혀 있어요'}</h2><span class="sp"></span>
      <button class="btn ghost sm" data-a="inv-preview">초대장 미리보기</button>
      ${pub ? `<button class="btn sm" data-a="inv-copy">초대장 링크 복사</button><button class="btn danger sm" data-a="inv-unpub">초대장 닫기</button>` : `<button class="btn primary sm" data-a="inv-pub">저장하고 초대장 열기</button>`}</div>
    <p class="muted small" style="margin:0">전시 전에 카톡 · 인스타로 보내는 초대장이에요. 안내 화면과 따로 열고 닫아요. ${pub ? '[초대장 링크 복사]로 링크를 보내면 돼요.' : '열고 나면 [초대장 링크 복사]가 생겨요.'}</p>
  </div>
  <div class="card stack">
    <h2>커버와 초대 글</h2>
    <div><label class="f" for="i-hello">커버 초대 문구 <span class="muted">(한 줄)</span></label><input class="inp" id="i-hello" data-inv="hello" maxlength="60" value="${esc(v.hello)}" placeholder="예: 목방 제40회 전시회에 초대합니다"></div>
    <div><label class="f" for="i-text">초대 글 <span class="muted">(전시 소개 멘트 · 빈 줄로 문단을 나눠요)</span></label><textarea class="inp big-ta" id="i-text" data-inv="text" maxlength="3000" rows="12" placeholder="전시를 소개하는 글을 적어 주세요.">${esc(v.text)}</textarea></div>
    <div><label class="f" for="i-end">맺음말</label><input class="inp" id="i-end" data-inv="end" maxlength="300" value="${esc(v.end)}" placeholder="예: 많은 관심 부탁드립니다. 전시장에서 만나요."></div>
  </div>
  <div class="card stack">
    <div class="row"><h2 style="margin:0">전시하는 날</h2><span class="sp"></span>${S.sched && S.schedFor === X.exhId ? '' : '<button class="btn ghost sm" data-a="day-add">+ 날짜 더하기</button>'}</div>
    <p class="muted small" style="margin:0">초대장의 달력, 'D-' 카운트다운, [캘린더에 추가]에 쓰여요.</p>
    ${S.sched && S.schedFor === X.exhId ? schedRO('초대장 날짜') : v.days.length ? v.days.map((x, i) => `<div class="row dayrow"><input class="inp" type="date" data-day="${i}" data-k="d" value="${esc(x.d)}" aria-label="날짜"><span class="muted small dl">${esc(dayLabel(x.d))}</span>
      <input class="inp tm" type="time" data-day="${i}" data-k="o" value="${esc(x.o)}" aria-label="여는 시각"><span class="muted">–</span><input class="inp tm" type="time" data-day="${i}" data-k="c" value="${esc(x.c)}" aria-label="닫는 시각">
      <button class="btn ghost sm" data-a="day-del" data-i="${i}" aria-label="이 날짜 빼기">×</button></div>`).join('') : '<p class="muted small" style="margin:0">아직 날짜가 없어요.</p>'}
  </div>
  <div class="card stack">
    <h2>더 보일 것</h2>
    <label class="ck"><input type="checkbox" data-invck="works" ${v.works ? 'checked' : ''}><span class="grow"><b>전시 작품 제목</b><br><span class="muted small">출품 기획서의 작품 제목만 작게 이어서 보여요. 지금 ${S.works.length}점</span></span></label>
    <label class="ck"><input type="checkbox" data-invck="staff" ${v.staff ? 'checked' : ''}><span class="grow"><b>임원진 소개</b><br><span class="muted small">[소개] 탭의 임원진을 '초대하는 사람들'로 보여요</span></span></label>
  </div>
  <p class="muted small">카톡에 링크를 보낼 때 뜨는 그림(아이보리 봉투에 초록 도장)은 해마다 그대로 써요. 들어와서 보이는 초대장 화면은 그해 포스터 디자인을 따라가요.</p>`;
}
function previewInvite(){
  const D = normalize(clone(S.D), S.works), data = invData(D);
  window.__invPv = data;
  try { localStorage.setItem('dg_ga_ivpv', JSON.stringify({ s: X.exhId, t: Date.now(), data })); } catch(e){}
  const w = $('#pvwrap'); w.hidden = false;
  w.innerHTML = `<div class="pvbar"><b>초대장 미리보기</b><span class="muted small">저장하지 않은 내용도 보여요</span><span class="sp"></span><button class="btn sm" data-a="pv-close">닫기</button></div>
    <div class="pvphone"><iframe src="${esc(inviteUrl())}&pv=1" title="초대장 미리보기"></iframe></div>`;
}

/* ---------- 안내 화면 · 리플렛 탭: 전시장에서 쓰는 것 ---------- */
function tabPub(){
  const pub = !!(S.A.guide && S.A.guide.published);
  $('#tab').innerHTML = `
  <div class="card stack">
    <div class="row"><h2 style="margin:0">${pub ? '안내 화면을 여는 중이에요' : '안내 화면은 아직 닫혀 있어요'}</h2><span class="sp"></span>
      <button class="btn ghost sm" data-a="preview">미리보기</button>
      ${pub ? `<button class="btn sm" data-a="copy">링크 복사</button><button class="btn danger sm" data-a="unpub">안내 화면 닫기</button>` : `<button class="btn primary sm" data-a="publish">저장하고 안내 화면 열기</button>`}</div>
    <p class="muted small" style="margin:0">입구 QR을 찍으면 열리는 화면이에요. 전시장 지도와 순서대로 작품 설명이 나와요. ${pub ? '[저장하기]를 누를 때마다 바로 바뀌어요. 출품 기획서가 바뀌었을 때도 [저장하기]를 한 번 눌러 주세요.' : '전시 직전에 열면 돼요. 그 전에 QR을 찍으면 "준비하고 있어요"가 나와요.'}</p>
  </div>
  <div class="duo2">
    <div class="card stack"><h2>입구 QR 안내판</h2>
      <p class="muted small" style="margin:0">A4 세로 한 장 · 전시회 이름과 안내 화면으로 가는 큰 QR이 들어가요.</p>
      <div class="row" style="margin-top:auto"><button class="btn primary sm" data-a="qr-sheet">보기 · 인쇄 · PDF</button></div></div>
    <div class="card stack"><h2>리플렛</h2>
      <p class="muted small" style="margin:0">A4 가로 3단 접지 · 앞뒤 2쪽. 축사 · 전시장 지도 · 임원진 · 작품 표가 들어가요.</p>
      <p class="muted small" style="margin:0">작품이 많아 작품 표가 한 칸에 안 들어가면 알아서 동문 축사 자리까지 이어지고, 회장 · 동문 축사는 바깥쪽 첫 칸에 함께 들어가요.</p>
      <div class="row" style="margin-top:auto"><button class="btn primary sm" data-a="leaflet">보기 · 인쇄 · PDF</button></div></div>
  </div>
  <div class="card stack"><h2>명패 · 방명록 카드</h2>
    <p class="muted small" style="margin:0">명패 10 × 7 cm (제목 · 기수 이름 · 단체작품은 두 장) · 방명록 카드 A6 가로 14.8 × 10.5 cm (제목 · 설명 · 오브제 크기 · 재료) · 작품 위치 번호 순서</p>
    <div class="row" style="gap:10px;flex-wrap:wrap"><span class="muted small">종이</span><div class="seg" role="radiogroup" aria-label="종이">${[['a4', 'A4에 모아서 (자르기)'], ['card', '카드 크기 종이에 한 장씩']].map(([k, t]) => `<button role="radio" data-a="plate-paper" data-k="${k}" aria-checked="${platePaper() === k}">${t}</button>`).join('')}</div></div>
    <div class="row"><button class="btn primary sm" data-a="plate">명패 보기 · 인쇄 · PDF</button><button class="btn sm" data-a="guest">방명록 카드 보기 · 인쇄 · PDF</button></div></div>`;
}
/* 인쇄 · PDF 공통: 미리보기 창 안 문서(iframe)에서 바로 인쇄하거나, 쪽마다 그림으로 떠서 PDF로 만들어요 */
const PDF_JS = `window.__pdf = function(name, orient, pw, ph, hi){   /* 63zj판: hi = 글자만 있는 카드 — 약 400 dpi PNG(번짐 없음) */
  function ld(src){ return new Promise(function(res, rej){ var s = document.createElement('script'); s.src = src; s.onload = res; s.onerror = function(){ rej(new Error('PDF 도구를 불러오지 못했어요. 인터넷 연결을 확인해 주세요.')); }; document.head.appendChild(s); }); }
  var pages = [].slice.call(document.querySelectorAll('.page')), W = pw || (orient === 'landscape' ? 297 : 210), H = ph || (orient === 'landscape' ? 210 : 297);
  document.body.classList.add('pdfing'); pages.forEach(function(p){ p.style.zoom = 1; });
  var done = function(){ document.body.classList.remove('pdfing'); if (window.__fit) window.__fit(); };
  return (window.html2canvas ? Promise.resolve() : ld('https://cdnjs.cloudflare.com/ajax/libs/html2canvas/1.4.1/html2canvas.min.js'))
    .then(function(){ return window.jspdf ? null : ld('https://cdnjs.cloudflare.com/ajax/libs/jspdf/2.5.1/jspdf.umd.min.js'); })
    .then(function(){ return document.fonts && document.fonts.ready; })
    .then(function(){
      var doc = new window.jspdf.jsPDF({ orientation: orient, unit: 'mm', format: pw ? [W, H] : 'a4', compress: true }), chain = Promise.resolve();
      pages.forEach(function(p, i){ chain = chain.then(function(){ return window.html2canvas(p, { scale: hi ? 4 : 2.6, backgroundColor: '#ffffff', useCORS: true, logging: false }).then(function(c){ if (i) doc.addPage(); doc.addImage(hi ? c : c.toDataURL('image/jpeg', 0.92), hi ? 'PNG' : 'JPEG', 0, 0, W, H, undefined, hi ? 'FAST' : undefined); }); }); });
      return chain.then(function(){ doc.save(name); done(); });
    }).catch(function(e){ done(); throw e; });
};`;
async function qrSignHTML(){
  const url = tourUrl(), D = S.D, title = X.ex.title, src = await qrData(1600);
  if (!src) throw new Error('QR을 만들지 못했어요. 인터넷 연결을 확인해 주세요.');
  return `<!DOCTYPE html><html lang="ko"><head><meta charset="utf-8"><title>${esc(title)} 입구 QR</title>
<link href="https://fonts.googleapis.com/css2?family=Gowun+Batang:wght@700&family=IBM+Plex+Sans+KR:wght@400;600&display=swap" rel="stylesheet">
<style>@page{size:A4;margin:0}*{box-sizing:border-box;-webkit-print-color-adjust:exact;print-color-adjust:exact}body{margin:0;font-family:"IBM Plex Sans KR","Apple SD Gothic Neo",sans-serif;color:#1d2420}
.page{width:210mm;height:297mm;padding:26mm 22mm;display:flex;flex-direction:column;align-items:center;text-align:center;background:#fff;overflow:hidden}
.k{font-size:13pt;letter-spacing:.08em;color:#8a5a35;font-weight:600}.t{font-family:"Gowun Batang",serif;font-size:40pt;line-height:1.15;margin:6mm 0 3mm;word-break:keep-all}
.s{font-size:15pt;color:#5b665e}.q{width:118mm;height:118mm;margin:16mm 0 10mm;image-rendering:pixelated}.q img{width:100%;height:100%}
.m{font-size:17pt;font-weight:600;line-height:1.5;word-break:keep-all}.h{font-size:12pt;color:#5b665e;margin-top:3mm}
.bar{width:28mm;height:2mm;background:#2d5a46;border-radius:1mm;margin-top:6mm}
@media screen{body{background:#7d827c;padding:14px 0}.page{margin:0 auto;box-shadow:0 4px 24px rgba(0,0,0,.25)}}
.pdfing{background:#fff!important;padding:0!important}.pdfing .page{box-shadow:none;margin:0}</style></head><body><div class="page">
<div class="k">${esc(D.label || '목공 동아리 목방 전시회')}</div><div class="t">${esc(title)}</div>${D.sub ? `<div class="s">${esc(D.sub)}</div>` : ''}<div class="bar"></div>
<div class="q"><img src="${src}" alt="QR" style="image-rendering:pixelated"></div><div class="m">QR을 찍으면<br>전시장 지도와 작품 설명을 볼 수 있어요</div>
<div class="h">휴대폰 카메라로 찍어 주세요</div></div>
<script>window.__fit = function(){ var z = Math.min(1, (window.innerWidth - 24) / 794); document.querySelector('.page').style.zoom = matchMedia('print').matches ? 1 : z; }; window.__fit(); addEventListener('resize', window.__fit);
${PDF_JS}<\/script></body></html>`;
}

/* ---------- 리플렛: A4 가로 3단 접지, 앞뒤 2쪽 (37회 '동심' 리플렛 구성) ----------
   바깥쪽 면: [첫 글] [전시장 지도 · 찾아오시는 길 · 임원진 · QR] [표지]
   안쪽 면:   [글]    [작품 소개 표]                                [글]
   글이 3개보다 많으면 길이를 보고 세 칸에 나눠 넣어요. */
async function qrData(size){
  const tmp = document.createElement('div'); tmp.style.cssText = 'position:fixed;left:-9999px;top:0'; document.body.appendChild(tmp);
  const src = await new Promise(res => { if (!DG.drawQR) return res(''); try { DG.drawQR(tmp, tourUrl(), size, ''); } catch(e){ return res(''); } let n = 0; const t = setInterval(() => { const c = tmp.querySelector('canvas'), im = tmp.querySelector('img');
    const s = im && im.src && im.src.startsWith('data:') ? im.src : c ? (() => { try { return c.toDataURL('image/png'); } catch(e){ return ''; } })() : '';
    if (s || ++n > 30){ clearInterval(t); res(s); } }, 100); });
  tmp.remove(); return src;
}
async function photo(id){ if (!id) return ''; S.ph = S.ph || {}; if (S.ph[id]) return S.ph[id]; try { const d = await call('sjPhoto', X.exhId, id); if (typeof d === 'string' && d.startsWith('data:')) return S.ph[id] = d; } catch(e){} return ''; }
function splitSecs(secs){
  // 순서를 지키면서 세 칸의 글 길이가 비슷해지게 나눠요
  const n = secs.length, len = x => (x.t.length + x.b.length + x.s.length + 60);
  if (n <= 3) return [secs.slice(0, 1), secs.slice(1, 2), secs.slice(2, 3)];
  let best = null;
  for (let i = 1; i < n - 1; i++) for (let j = i + 1; j < n; j++){
    const parts = [secs.slice(0, i), secs.slice(i, j), secs.slice(j)], m = Math.max(...parts.map(p => p.reduce((a, x) => a + len(x), 0)));
    if (!best || m < best.m) best = { m, parts };
  }
  return best.parts;
}
/* 63b판: 작품 발표 순서 — 기수 낮은 순 → 같은 기수는 이름 가나다 → 단체작품은 맨 뒤.
   공동작품은 가장 낮은 기수 사람 자리 · 같은 사람 작품은 붙어서 · 25점 이상이면 앞 5 : 뒤 4 사이에 쉬는 시간 */
function presOrder(D){
  const loc = {}; D.order.forEach((id, i) => { const it = itemById(D, id); (it && it.ws || []).forEach(w => { if (!loc[w]) loc[w] = String(i + 1); }); });
  const grp = new Set(D.grp || []), gn = p => { const g = Number(p && p.g); return g > 0 ? g : 999; };
  const L = S.works.map((w, i) => { const who = (w.who || []).map((p, k) => ({ p, k })).sort((a, b) => gn(a.p) - gn(b.p) || a.k - b.k).map(x => x.p), lead = who[0] || {};
    return { w, i, g: grp.has(w.id), who, lg: gn(lead), ln: String(lead.n || ''), loc: loc[w.id] || '–' }; });
  L.sort((x, y) => (x.g - y.g) || (x.lg - y.lg) || x.ln.localeCompare(y.ln, 'ko') || (x.i - y.i));
  let cut = -1;
  if (L.length >= 25){ cut = Math.round(L.length * 5 / 9); while (cut > 0 && cut < L.length && !L[cut].g && !L[cut - 1].g && L[cut].ln === L[cut - 1].ln && L[cut].lg === L[cut - 1].lg) cut--; }
  return { L, cut };
}
async function leafletHTML(){
  const D = normalize(clone(S.D), S.works), t = S.theme && S.theme.mode === 'poster' ? Object.assign({ titleW: 72 }, S.theme) : null;
  const [ti, pat, qr] = await Promise.all([photo(t && t.title), photo(t && t.pattern), qrData(900)]);
  const dark = t ? lum(t.bg) < 0.35 : true;
  const coverBg = t ? t.bg : '#1f3a2c', coverInk = t ? t.ink : '#f1efe6', coverMuted = t ? (t.muted || t.ink) : '#c9d2c6';
  const head = t ? (lum(t.bg) < 0.3 ? t.bg : mix(t.ink, '#000000', 0.3)) : '#244a38';
  const deco = t ? (contrastOK(t.accent) ? t.accent : head) : '#2d5a46';
  const slot = id => D.sections.filter(x => x.id === id && (x.b || '').trim());
  const A = slot('pres'), B = slot('club'), C = slot('alum');   // 49판: 자리 고정 (회장 축사 | 동아리 소개 | 동문 축사)
  const secBlock = L => L.map(x => `<section class="tx">${x.t ? `<h2>${esc(x.t)}</h2>` : ''}<div class="b">${esc(x.b.trim())}</div>${x.s ? `<div class="sg">${esc(x.s)}</div>` : ''}</section>`).join('');
  let prevR = null;
  const staff = (D.staff || '').split('\n').map(l => l.trim()).filter(Boolean).map(l => { const m = l.match(/^([^:：]{1,12})\s*[:：]\s*(.*)$/); const r = m ? m[1].trim() : '', v = m ? m[2] : l, same = r && r === prevR; prevR = r; return `<div class="st${same ? ' same' : ''}"><span class="r">${esc(r)}</span><span>${esc(v)}</span></div>`; }).join('');
  const map = D.map.items.length ? mapSVG(D, { bs: 1.25, guest: true }) : null;
  const PO = presOrder(D), matOf = x => [...new Set((x.g ? (x.w.objs || []).slice(0, 1) : (x.w.objs || [])).flatMap(o => String(o.m || '').split(/[,、·]/)).map(v => v.trim()).filter(Boolean))].join(', ');
  const rows = PO.L.map((x, k) => (k === PO.cut ? '<tr class="rest"><td colspan="4">쉬는 시간</td></tr>' : '')
    + `<tr><td class="who">${x.g ? '단체작품' : x.who.map(p => esc((p.g ? p.g + '기 ' : '') + p.n)).join('<br>')}</td><td class="wt">${esc(x.w.t || '')}</td><td class="mt">${esc(matOf(x))}</td><td class="no">${esc(x.loc)}</td></tr>`).join('');
  const title = X.ex.title || '';
  return `<!DOCTYPE html><html lang="ko"><head><meta charset="utf-8"><title>${esc(title)} 리플렛</title>
<link href="https://fonts.googleapis.com/css2?family=Nanum+Myeongjo:wght@400;700;800&family=Gowun+Batang:wght@700&display=swap" rel="stylesheet">
<style>
${t && t.font === 'gmarket' ? ['Light', 'Medium', 'Bold'].map((w, i) => `@font-face{font-family:"GmarketSans";font-weight:${[300, 500, 700][i]};src:local("GmarketSans${w}"),url("https://fastly.jsdelivr.net/gh/projectnoonnu/noonfonts_2001@1.1/GmarketSans${w}.woff") format("woff")}`).join('') : ''}
@page{size:A4 landscape;margin:0}
*{box-sizing:border-box;-webkit-print-color-adjust:exact;print-color-adjust:exact}
body{margin:0;font-family:"Nanum Myeongjo","Gowun Batang","AppleMyungjo",serif;color:#1e221f;word-break:keep-all;--head:${head};--deco:${deco}}
.page{width:297mm;height:210mm;display:grid;grid-template-columns:99mm 99mm 99mm;background:#fff;position:relative;overflow:hidden;break-after:page;page-break-after:always}
.page:last-child{break-after:auto;page-break-after:auto}
.pn{height:210mm;padding:12mm 10mm 11mm;overflow:hidden;position:relative;display:flex;flex-direction:column}
.fit{font-size:10.2pt}
h2{font-family:"Nanum Myeongjo",serif;font-weight:800;color:var(--head);font-size:1.62em;text-align:center;margin:0 0 .85em;letter-spacing:-.01em;line-height:1.25}
.tx+.tx{margin-top:1.6em}
.b{white-space:pre-line;line-height:1.95;font-size:1em}
.sg{margin-top:1.2em;font-weight:700;color:var(--head)}
.mapb{border:.3mm solid #cfd3cc;border-radius:2mm;padding:1.5mm;background:#fff}.mapcap{margin:1.2mm 0 0;font-size:7.5pt;color:#6b706a}
.mapb svg{display:block;width:100%;height:auto}
svg .floor{fill:#fff;stroke:#2a2f2b}svg .cust{fill:#f1f3f1;stroke:none}svg .cl{fill:#2a2f2b;font-family:sans-serif;font-weight:700}svg .zone{fill:#eef0ec;stroke:#a9aea7}svg .zl{fill:#6a706a;font-family:sans-serif;font-weight:600}
svg .wall{fill:#2a2f2b}svg .lgt{fill:#ffd54a;fill-opacity:.22;stroke:#e0a400}svg .lgd{fill:#ffc21a;stroke:#fff}svg .lgl{fill:#9a7000;font-weight:700;font-family:sans-serif}svg .rail{fill:#c99700}svg .door{fill:var(--deco)}svg .door.exit{fill:#9aa29e}svg .dl{fill:#2a2f2b;font-weight:700;font-family:sans-serif}svg .tx{fill:#6a706a;font-family:sans-serif}
svg .hold{fill:#fff;stroke:#a9aea7}svg .hold.has{stroke:#2a2f2b;fill:#eef0ec}svg .hold.hang{fill:#d6dbd6;stroke:none}svg .hold.hang.has{fill:#9dbaa8}svg .hold.floor{fill:#fff;stroke:#8f968f;stroke-dasharray:.1 9;stroke-linecap:round}svg .hold.floor.has{fill:#eef0ec;stroke:#2a2f2b}svg .fdot{fill:#a9aea7}svg .cic{fill:none;stroke:#2a2f2b;stroke-width:1.8;stroke-linejoin:round;stroke-linecap:round}svg .tv{fill:#2a2f2b}svg .route{stroke:var(--deco);opacity:.8;stroke-linecap:round}svg .arw{fill:var(--deco)}
svg .badge circle{fill:var(--head)}svg .badge text{fill:#fff;font-weight:700;font-family:sans-serif}
.where{display:flex;align-items:center;gap:2.2mm;justify-content:center;margin:2.6mm 0 0;font-size:.95em}
.where i{width:3.4mm;height:3.4mm;border-radius:50%;background:var(--head);display:inline-block;flex:none}
.way{white-space:pre-line;text-align:center;font-size:.88em;color:#555b56;margin-top:1mm;line-height:1.6}
.hr{height:.5mm;background:var(--head);margin:4.5mm 0 4mm}
.st.same .r{visibility:hidden}.st{display:grid;grid-template-columns:auto 1fr;gap:0 .5em;line-height:1.85;font-size:.95em}.st .r{white-space:nowrap}.st .r:not(:empty)::after{content:" :"}
.qr{margin-top:auto;display:flex;align-items:center;gap:3mm;padding-top:3mm;font-size:.85em;color:#555b56;line-height:1.5}
.qr img{width:17mm;height:17mm;flex:none;image-rendering:pixelated}
.cover{background:${coverBg};color:${coverInk};padding:0;position:relative}
.cover .pat{position:absolute;right:0;bottom:0;width:100%;opacity:.95}
.cover .in{position:relative;height:100%;display:flex;flex-direction:column;padding:12mm 10mm 11mm}
.cover .ti{width:${Math.min(100, (t && t.titleW ? t.titleW : 72) + 22)}%;margin:2mm 0 0 -2mm}
.cover .tt{font-family:${t && t.font === 'gmarket' ? '"GmarketSans",sans-serif' : '"Gowun Batang","Nanum Myeongjo",serif'};font-size:40pt;font-weight:700;line-height:1.08;text-align:right;letter-spacing:-.02em;margin-top:4mm;word-break:keep-all}
.cover .sb{text-align:right;margin-top:3mm;font-size:11.5pt;color:${coverMuted}}
.cover .ft{margin-top:auto;text-align:right}
.cover .ft .d{font-size:7.6pt;line-height:1.7;white-space:pre-line;color:${coverMuted}}
.cover .ft .l{font-size:17pt;font-weight:800;margin-top:2mm;letter-spacing:-.01em}
.wk h2{margin-bottom:.6em}
.wk2[hidden]{display:none}.p3.two{padding-top:12mm}.p1 .alumslot .tx{margin-top:1.6em}.p1 .alumslot:empty{display:none}
table{width:100%;border-collapse:collapse;font-size:.74em;line-height:1.35}
th,td{border:.25mm solid #9aa09a;padding:1.1mm 1.2mm;text-align:center;vertical-align:middle}
th{font-weight:700;background:#f1f3ef;color:var(--head)}
td.no{font-weight:800;color:var(--head);width:10mm;text-align:center}tr.rest td{text-align:center;font-weight:800;letter-spacing:.25em;background:#f1efe8;color:var(--head)}
td.who{width:22mm}td.mt{width:23mm;color:#3e443f}
.empty{color:#9aa09a;text-align:center;margin-top:30mm;font-size:.9em;line-height:1.7}
.tick{position:absolute;width:.25mm;height:3mm;background:#c8ccc6}
@media screen{
  body{background:#7d827c;padding:14px 0}
  .page{margin:0 auto 16px;box-shadow:0 4px 24px rgba(0,0,0,.25)}
  .page::before,.page::after{content:"";position:absolute;top:0;bottom:0;border-left:.3mm dashed rgba(120,128,120,.55);pointer-events:none;z-index:3}
  .page::before{left:99mm}.page::after{left:198mm}
  .cap{color:#fff;font:600 12px/1.4 sans-serif;text-align:center;margin:0 0 8px}
}
@media print{ .cap{display:none} }
.pdfing{background:#fff!important;padding:0!important}.pdfing .cap{display:none}.pdfing .page{box-shadow:none!important;margin:0!important}.pdfing .page::before,.pdfing .page::after{display:none!important}
</style></head><body>
<div class="cap">바깥쪽 면 (1쪽)</div>
<div class="page">
  <div class="pn fit p1"><div class="pres">${secBlock(A) || `<div class="empty">[소개] 탭의 회장 축사가<br>여기에 들어가요</div>`}</div><div class="alumslot"></div></div>
  <div class="pn fit">
    ${map ? `<h2>전시장 지도</h2><div class="mapb"><svg xmlns="http://www.w3.org/2000/svg" viewBox="${map.vb}">${map.body}</svg></div>${D.order.length ? '<p class="mapcap">숫자 순서대로 둘러보면 좋아요</p>' : ''}` : '<h2>찾아오시는 길</h2>'}
    ${D.place ? `<div class="where"><i></i><span>${esc(D.place)}</span></div>` : ''}${D.way ? `<div class="way">${esc(D.way)}</div>` : ''}
    ${staff ? `<div class="hr"></div><h2>임원진 소개</h2>${staff}` : ''}
    ${qr ? `<div class="qr"><img src="${qr}" alt="" style="image-rendering:pixelated"><div>휴대폰 카메라로 찍으면<br>작품 설명과 관람 순서를 볼 수 있어요</div></div>` : ''}
  </div>
  <div class="pn cover">${pat ? `<img class="pat" src="${pat}" alt="">` : ''}<div class="in">
    ${ti ? `<img class="ti" src="${ti}" alt="${esc(title)}">` : `<div class="tt">${esc(title)}</div>${D.sub ? `<div class="sb">${esc(D.sub)}</div>` : ''}`}
    <div class="ft">${D.dates || D.place ? `<div class="d">${esc(datesPlace(D))}</div>` : ''}${D.label ? `<div class="l">${esc(D.label)}</div>` : ''}</div></div></div>
  <span class="tick" style="left:99mm;top:0"></span><span class="tick" style="left:198mm;top:0"></span><span class="tick" style="left:99mm;bottom:0"></span><span class="tick" style="left:198mm;bottom:0"></span>
</div>
<div class="cap">안쪽 면 (2쪽) · 양면 인쇄는 짧은 쪽으로 넘기기</div>
<div class="page">
  <div class="pn fit">${secBlock(B)}</div>
  <div class="pn fit wk"><h2>작품 발표 순서</h2>${rows ? `<table><thead><tr><th>이름 (기수)</th><th>작품 이름</th><th>재료</th><th>작품 위치</th></tr></thead><tbody class="t1">${rows}</tbody></table>` : '<div class="empty">출품 기획서가 들어오면<br>여기에 작품 표가 생겨요</div>'}</div>
  <div class="pn fit p3"><div class="alum">${secBlock(C) || `<div class="empty">[소개] 탭의 동문 축사가<br>여기에 들어가요</div>`}</div>
    <div class="wk2" hidden><table><thead><tr><th>이름 (기수)</th><th>작품 이름</th><th>재료</th><th>작품 위치</th></tr></thead><tbody class="t2"></tbody></table></div></div>
  <span class="tick" style="left:99mm;top:0"></span><span class="tick" style="left:198mm;top:0"></span><span class="tick" style="left:99mm;bottom:0"></span><span class="tick" style="left:198mm;bottom:0"></span>
</div>
<script>
(function(){
  var MODE = 'auto';   // 50판: 늘 자동 (작품 표가 한 칸에 안 들어갈 때만 두 칸)
  var over = function(p){ return p.scrollHeight > p.clientHeight + 1; };
  function fitOne(p){
    var min = p.classList.contains('wk') ? 6.6 : 7.4, f = 10.2; p.style.fontSize = f + 'pt';
    while (over(p) && f > min){ f = Math.round((f - 0.2) * 10) / 10; p.style.fontSize = f + 'pt'; }
    p.dataset.over = over(p) ? '1' : '';
  }
  /* 50판: 작품 표가 한 칸에 안 들어가면(또는 '두 칸'을 고르면) 동문 축사를 첫 칸으로 옮기고 표를 셋째 칸까지 이어요 */
  function layout(two){
    var t1 = document.querySelector('.t1'), t2 = document.querySelector('.t2'), al = document.querySelector('.alum'), slot = document.querySelector('.p1 .alumslot'), wk2 = document.querySelector('.wk2'), p3 = document.querySelector('.p3');
    if (!t1 || !t2 || !al || !slot) return false;
    while (t2.firstChild) t1.appendChild(t2.firstChild);
    if (!two){ if (al.parentNode !== p3) p3.insertBefore(al, wk2); wk2.hidden = true; p3.classList.remove('two'); return false; }
    slot.appendChild(al); wk2.hidden = false; p3.classList.add('two');
    var wk = document.querySelector('.wk');
    for (var f = 10.2; f >= 6.6; f = Math.round((f - 0.2) * 10) / 10){
      wk.style.fontSize = p3.style.fontSize = f + 'pt';
      while (t2.firstChild) t1.appendChild(t2.firstChild);
      while (over(wk) && t1.children.length > 1) t2.insertBefore(t1.lastElementChild, t2.firstChild);
      if (!over(p3)) break;
    }
    wk.dataset.over = over(wk) ? '1' : ''; p3.dataset.over = over(p3) ? '1' : '';
    return true;
  }
  function fit(){
    var two = MODE === 'two';
    layout(false);
    if (!two){ document.querySelectorAll('.fit').forEach(fitOne); var wk = document.querySelector('.wk'); two = MODE === 'auto' && wk && wk.dataset.over === '1' && document.querySelector('.t1') && document.querySelector('.t1').children.length > 1; }
    if (two){ layout(true); document.querySelectorAll('.fit').forEach(function(p){ if (!p.classList.contains('wk') && !p.classList.contains('p3')) fitOne(p); }); }
    window.__two = two;
    var z = Math.min(1, (window.innerWidth - 24) / 1123); document.querySelectorAll('.page').forEach(function(pg){ pg.style.zoom = matchMedia('print').matches ? 1 : z; });
    window.__over = [].slice.call(document.querySelectorAll('.fit[data-over="1"]')).length;
  }
  window.__fit = fit;
  (document.fonts && document.fonts.ready ? document.fonts.ready : Promise.resolve()).then(function(){ setTimeout(fit, 50); });
  window.addEventListener('resize', fit);
  window.addEventListener('beforeprint', function(){ document.querySelectorAll('.page').forEach(function(pg){ pg.style.zoom = 1; }); });
  window.addEventListener('afterprint', fit);
})();
${PDF_JS}
<\/script></body></html>`;
}
function contrastOK(c){ try { const a = lum(c); return a < 0.4; } catch(e){ return false; } }
/* 63zd판: 명패 · 방명록 — 10 × 7 cm 카드. 가운데 정렬 · 굵은 제목 + 아래 작게 (명패: 기수 이름 / 방명록: 작품 설명)
   단체작품 명패는 두 장 (제목 한 장 · 이름 한 장). 순서는 작품 위치 번호대로 (자리 없는 작품은 맨 뒤)
   종이: A4에 8장씩(자르는 선) 또는 10 × 7 cm 종이에 한 장씩 */
const PLATE_LS = 'dg_plate_paper';
const platePaper = () => { try { return localStorage.getItem(PLATE_LS) === 'card' ? 'card' : 'a4'; } catch(e){ return 'a4'; } };
/* 63zf판: 방명록 카드는 A6 가로(14.8 × 10.5 cm) · 제목 · 설명 · 오브제마다 크기(cm)와 재료 */
const PLATE_G = { plate: { w: 100, h: 70, n: 8, cols: 2, pw: 210, ph: 297 }, guest: { w: 148, h: 105, n: 4, cols: 2, pw: 297, ph: 210 } };
const cmTxt = v => { const n = Number(v) || 0; return String(Math.round(n) / 10).replace(/\.0$/, ''); };
const objSize = o => o.w || o.d || o.h ? `${[o.w, o.d, o.h].map(cmTxt).join(' × ')} cm` : '';
function plateCards(kind){
  const D = normalize(clone(S.D), S.works), { L } = presOrder(D), num = v => { const n = parseInt(v, 10); return isNaN(n) ? 1e9 : n; };
  const rows = L.slice().sort((a, b) => num(a.loc) - num(b.loc) || L.indexOf(a) - L.indexOf(b));
  const nm = p => `${p.g ? p.g + '기 ' : ''}${p.n}`, out = [];
  rows.forEach(x => { const t = x.w.t || '(제목 없음)';
    if (kind === 'guest') out.push({ t, s: x.w.d || '', long: 1, o: (x.w.objs || []).map(o => [o.n, objSize(o), o.m].filter(Boolean).join(' · ')).filter(Boolean) });
    else if (x.g){ out.push({ t, s: '' }); out.push({ t: '', s: x.who.map(nm).join(' · '), names: 1 }); }
    else out.push({ t, s: x.who.map(nm).join(' · ') }); });
  return { cards: out, grp: rows.filter(x => x.g).length };
}
function plateHTML(kind){
  const paper = platePaper(), G = PLATE_G[kind] || PLATE_G.plate, { cards } = plateCards(kind), title = X.ex.title || '목방 전시회';
  const card = c => `<div class="c${c.names ? ' nm' : ''}${c.long ? ' lg' : ''}"><div class="in fit">${c.t ? `<div class="t">${esc(c.t)}</div>` : ''}${c.s ? `<div class="s">${esc(c.s)}</div>` : ''}${c.o && c.o.length ? `<div class="o">${c.o.map(v => `<span>${esc(v)}</span>`).join('')}</div>` : ''}</div></div>`;
  /* 63zg판: 카드를 한 장씩 그린 뒤 iframe에서 설명이 넘치면 다음 카드로 이어 쓰고(이어서), 그다음 A4로 묶어요 */
  const pages = cards.map(c => `<div class="page one">${card(c)}</div>`).join('');
  const padV = (G.ph - Math.ceil(G.n / G.cols) * G.h) / 2, padH = (G.pw - G.cols * G.w) / 2;
  return `<!DOCTYPE html><html lang="ko"><head><meta charset="utf-8"><title>${esc(title)} ${kind === 'guest' ? '방명록' : '명패'}</title>
<link href="https://fonts.googleapis.com/css2?family=IBM+Plex+Sans+KR:wght@400;700&display=swap" rel="stylesheet">
<style>@page{size:${paper === 'card' ? `${G.w}mm ${G.h}mm` : `${G.pw}mm ${G.ph}mm`};margin:0}*{box-sizing:border-box;-webkit-print-color-adjust:exact;print-color-adjust:exact}
body{margin:0;font-family:"IBM Plex Sans KR","Apple SD Gothic Neo",sans-serif;color:#1d2420;background:#e9ebe7}
.page{background:#fff;margin:0 auto 6mm;overflow:hidden}.page.one{width:${G.w}mm;height:${G.h}mm}.page.a4{width:${G.pw}mm;height:${G.ph}mm;padding:${padV}mm ${padH}mm}
.grid{display:grid;grid-template-columns:repeat(${G.cols},${G.w}mm);grid-auto-rows:${G.h}mm}
.c{width:${G.w}mm;height:${G.h}mm;padding:${kind === 'guest' ? '8mm 11mm' : '7mm 8mm'};display:flex;align-items:center;justify-content:center;text-align:center}
.page.a4{position:relative}.cut{position:absolute;background:#d3d7d1}.cut.v{top:0;bottom:0;width:.25mm;margin-left:-.125mm}.cut.h{left:0;right:0;height:.25mm;margin-top:-.125mm}
.c{overflow:hidden}.in{width:100%;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:3.2mm;overflow:hidden;word-break:keep-all;overflow-wrap:anywhere}
.t{font-weight:700;font-size:20pt;line-height:1.25}.s{font-size:10.5pt;line-height:1.5;color:#333}
.nm .s{font-size:12pt;line-height:1.65}.lg .t{font-size:18pt}.lg .s{font-size:11pt;line-height:1.6;text-align:center;white-space:pre-line}
.t small{display:block;font-size:.5em;font-weight:400;color:#7b857e;margin-top:1mm}.o{display:flex;flex-direction:column;gap:.6mm;font-size:8.5pt;line-height:1.45;color:#5b665e;padding-top:3mm;border-top:.25mm solid #d5d9d3;min-width:40%}
@media print{body{background:#fff}.page{margin:0;break-after:page}.page:last-child{break-after:auto}}
body.pdfing{background:#fff}body.pdfing .page{margin:0}
</style></head><body>${pages || '<p style="padding:20mm">아직 작품이 없어요.</p>'}
<script>
/* 설명이 길면 다음 카드로 이어 쓰고 → 그래도 넘치면 글씨를 줄이고 → A4로 묶어요 (한 번만) */
var PAPER = '${paper}', PER = ${G.n}, GM = { w: ${G.w}, h: ${G.h}, cols: ${G.cols}, pw: ${G.pw}, ph: ${G.ph}, px: ${padH}, py: ${padV} };
function avail(c){ var cs = getComputedStyle(c); return c.clientHeight - parseFloat(cs.paddingTop) - parseFloat(cs.paddingBottom); }
function fits(c){ var el = c.querySelector('.in'); return el.offsetHeight <= avail(c) + 0.5 && el.scrollWidth <= el.clientWidth + 1; }
function contCard(c, txt, o){ var t = c.querySelector('.t'), n = c.parentNode.cloneNode(true), nc = n.querySelector('.c'), nt = nc.querySelector('.t'), ns = nc.querySelector('.s'), no = nc.querySelector('.o');
  nc.classList.add('cont'); if (nt){ nt.innerHTML = ''; nt.textContent = (c.dataset.title || (t ? t.textContent : '')); var sm = document.createElement('small'); sm.textContent = '(이어서)'; nt.appendChild(sm); }
  if (ns){ if (txt) ns.textContent = txt; else ns.remove(); } if (no) no.remove(); if (o) nc.querySelector('.in').appendChild(o);
  c.parentNode.parentNode.insertBefore(n, c.parentNode.nextSibling); return nc; }
function flow(c){ if (fits(c)) return; var s = c.querySelector('.s'), o = c.querySelector('.o'), t = c.querySelector('.t');
  if (t && !c.dataset.title) c.dataset.title = t.firstChild ? t.firstChild.textContent : t.textContent;
  if (o){ o.remove(); if (fits(c)){ contCard(c, '', o); return; } }
  if (!s){ if (o) c.querySelector('.in').appendChild(o); return; }
  var full = s.textContent, lo = 0, hi = full.length;
  while (lo < hi){ var mid = Math.ceil((lo + hi) / 2); s.textContent = full.slice(0, mid); if (fits(c)) lo = mid; else hi = mid - 1; }
  if (lo < 20){ s.textContent = full; if (o) c.querySelector('.in').appendChild(o); return; }
  var k = lo, cut = Math.max(full.lastIndexOf('\\n', k), full.lastIndexOf('. ', k - 1) + 1, full.lastIndexOf(' ', k));
  if (cut > lo * 0.6) k = cut;
  s.textContent = full.slice(0, k).replace(/\\s+$/, '');
  var rest = full.slice(k).replace(/^\\s+/, ''); contCard(c, rest, o); }
window.__fit = function(){ if (window.__done) return; window.__done = true; var over = 0;
  for (var i = 0; i < 400; i++){ var cs = document.querySelectorAll('.c.lg'); if (i >= cs.length) break; flow(cs[i]); }
  [].slice.call(document.querySelectorAll('.c')).forEach(function(c){ var k = 0, xs = [].slice.call(c.querySelectorAll('.t, .s, .o'));
    while (!fits(c) && k < 40){ k++; xs.forEach(function(x){ var f = parseFloat(getComputedStyle(x).fontSize); x.style.fontSize = Math.max(f * 0.94, 6) + 'px'; }); }
    if (!fits(c)) over++; });
  var all = [].slice.call(document.querySelectorAll('.c')); window.__n = all.length; window.__cont = document.querySelectorAll('.c.cont').length; window.__over = over;
  if (PAPER === 'a4'){ var ones = [].slice.call(document.querySelectorAll('.page.one')), body = document.body, first = ones[0];
    for (var j = 0; j < all.length; j += PER){ var pg = document.createElement('div'); pg.className = 'page a4'; var g = document.createElement('div'); g.className = 'grid'; pg.appendChild(g);
      all.slice(j, j + PER).forEach(function(c){ g.appendChild(c); }); body.insertBefore(pg, first);
      /* 63zi판: 자르는 선 — 연한 회색 실선을 종이 끝까지 (자로 대고 쭉 자르기) · 종이 가장자리 선은 빼요 */
      var rows = Math.ceil(Math.min(PER, all.length - j) / GM.cols), line = function(cls, prop, v){ if (v < 0.5 || v > (cls === 'v' ? GM.pw : GM.ph) - 0.5) return; var d = document.createElement('i'); d.className = 'cut ' + cls; d.style[prop] = v + 'mm'; pg.appendChild(d); };
      for (var x = 0; x <= GM.cols; x++) line('v', 'left', GM.px + x * GM.w);
      for (var y = 0; y <= rows; y++) line('h', 'top', GM.py + y * GM.h); }
    ones.forEach(function(x){ x.remove(); }); } };
(document.fonts ? document.fonts.ready : Promise.resolve()).then(function(){ window.__fit(); });
${PDF_JS}
</script></body></html>`;
}
async function openSheet(kind){
  const w = $('#lfwrap'); w.hidden = false; S.sheet = kind;
  const name = kind === 'qr' ? '입구 QR 안내판' : kind === 'plate' ? '명패' : kind === 'guest' ? '방명록 카드' : '리플렛';
  w.innerHTML = `<div class="lfbar"><b>${name}</b><span class="muted small" id="lfmsg">만드는 중…</span><span class="sp"></span><button class="btn primary sm" data-a="lf-print" disabled>인쇄하기</button><button class="btn sm" data-a="lf-pdf" disabled>PDF 만들기</button><button class="btn sm" data-a="lf-close">닫기</button></div><div class="lfframe"><iframe title="${name}" id="lfif"></iframe></div>`;
  let html; try { html = kind === 'qr' ? await qrSignHTML() : kind === 'plate' || kind === 'guest' ? plateHTML(kind) : await leafletHTML(); } catch(e){ const m = $('#lfmsg'); if (m) m.textContent = e.message; return; }
  const f = $('#lfif'); if (!f) return;
  f.srcdoc = html;
  f.onload = () => setTimeout(() => {
    $$('[data-a="lf-print"],[data-a="lf-pdf"]').forEach(b => b.disabled = false);
    let over = 0, two = false; try { f.contentWindow.__fit && f.contentWindow.__fit(); over = f.contentWindow.__over || 0; two = !!f.contentWindow.__two; } catch(e){}
    const m = $('#lfmsg'); if (m && (kind === 'plate' || kind === 'guest')){ const P = plateCards(kind), G = PLATE_G[kind]; let n = P.cards.length, cont = 0; try { n = f.contentWindow.__n || n; cont = f.contentWindow.__cont || 0; } catch(e){} m.textContent = `${n}장${cont ? ` (설명이 길어 이어 쓴 카드 ${cont}장 포함)` : ''} · ${cmTxt(G.w)} × ${cmTxt(G.h)} cm · ${platePaper() === 'card' ? '카드 크기 종이에 한 장씩' : `A4에 ${G.n}장씩 (연한 선대로 잘라요)`}${kind === 'plate' && P.grp ? ` · 단체작품 ${P.grp}개는 두 장씩 (제목 · 이름)` : ''}${over ? ` · 글이 넘치는 카드 ${over}장` : ''}`; return; }
    if (m) m.textContent = kind === 'qr' ? 'A4 세로 한 장' : (over ? `글이 넘치는 칸이 ${over}곳 있어요. 글을 조금 줄여 주세요.` : 'A4 가로 · 양면 인쇄(짧은 쪽으로 넘기기) · 3단 접기') + (two ? ' · 작품이 많아 작품 표를 두 칸에 싣고, 회장 · 동문 축사는 첫 칸에 함께 넣었어요.' : '');
  }, 400);
}
const openLeaflet = () => openSheet('leaflet');
function printLeaflet(){
  const f = $('#lfif'); if (!f) return;
  try { f.contentWindow.focus(); f.contentWindow.print(); } catch(e){ toast('인쇄 창을 열지 못했어요. 컴퓨터 브라우저에서 다시 해 주세요.'); }
}
async function pdfSheet(){
  const f = $('#lfif'), b = $('[data-a="lf-pdf"]'); if (!f || !f.contentWindow.__pdf) return;
  const kind = S.sheet, name = `${X.ex.title || '목방 전시회'} ${kind === 'qr' ? '입구 QR' : kind === 'plate' ? '명패' : kind === 'guest' ? '방명록 카드' : '리플렛'}.pdf`;
  if (b){ b.disabled = true; b.textContent = 'PDF 만드는 중…'; }
  try { const card = (kind === 'plate' || kind === 'guest') && platePaper() === 'card'; const G = PLATE_G[kind]; const hi = true;   /* 63zk판: QR · 리플렛까지 모두 약 384 dpi PNG */ await (card ? f.contentWindow.__pdf(name, 'landscape', G.w, G.h, true) : f.contentWindow.__pdf(name, kind === 'leaflet' || kind === 'guest' ? 'landscape' : 'portrait', 0, 0, hi)); toast('PDF를 만들었어요. 받은 파일을 확인해 주세요'); }
  catch(e){ toast(e.message || 'PDF를 만들지 못했어요'); }
  finally { if (b){ b.disabled = false; b.textContent = 'PDF 만들기'; } }
}
function closeLf(){ const w = $('#lfwrap'); w.hidden = true; w.innerHTML = ''; }

/* ---------- 미리보기: 관람객 화면을 저장 전 내용 그대로 보여 줘요 ---------- */
function preview(){
  const D = normalize(clone(S.D), S.works);
  const data = { ex: { id: X.exhId, title: X.ex.title }, ready: true, guide: pubGuide(D), works: S.works, theme: S.theme || { mode: 'default' }, at: Date.now() };
  try { localStorage.setItem('dg_ga_pv', JSON.stringify({ s: X.exhId, t: Date.now(), data })); } catch(e){ return toast('미리보기를 열지 못했어요. 저장 공간이 꽉 찼을 수 있어요.'); }
  const w = $('#pvwrap'); w.hidden = false;
  w.innerHTML = `<div class="pvbar"><b>안내 화면 미리보기</b><span class="muted small">저장하지 않은 내용도 보여요</span><span class="sp"></span><button class="btn sm" data-a="pv-close">닫기</button></div>
    <div class="pvphone"><iframe src="${esc(tourUrl())}&pv=1" title="안내 화면 미리보기"></iframe></div>`;
}

/* ---------- 저장 ---------- */
async function save(publish, invPub){
  if (S.saving) return; S.saving = true;
  const D = normalize(clone(S.D), S.works);
  D.published = publish === undefined ? !!(S.A.guide && S.A.guide.published) : !!publish;
  D.inv.pub = invPub === undefined ? !!(S.A.guide && S.A.guide.inv && S.A.guide.inv.pub) : !!invPub;
  const btns = $$('[data-a="save"],[data-a="publish"],[data-a="unpub"],[data-a="inv-pub"],[data-a="inv-unpub"]'); btns.forEach(b => b.disabled = true);
  try {
    const A = await call('gaSave', DG.S.pw, X.exhId, D, X.list);
    S.A = A; S.D = normalize(fromServer(A.guide, X.ex.title), S.works); S.dirty = false; S.restored = false; lsSet(draftKey(), null);
    if (DG.cacheSet) DG.cacheSet(DG.PWK, 'dg_ga_adm_' + X.exhId, A);
    main(); toast(invPub === true ? '저장하고 초대장을 열었어요' : invPub === false ? '초대장을 닫았어요' : publish === true ? '저장하고 안내 화면을 열었어요' : publish === false ? '안내 화면을 닫았어요' : '저장했어요');
  } catch(e){ toast(e.message); btns.forEach(b => b.disabled = false); }
  finally { S.saving = false; }
}
async function refresh(){
  try {
    if (S.dirty && !confirmDiscard()) return;
    const [A, d] = await Promise.all([call('gaAdmin', DG.S.pw, X.exhId), TUTON() ? Promise.resolve(null) : DG.api('exhDetail', DG.S.pw, X.exhId).catch(() => null)]);
    if (d && d.list){ X.list = d.list; S.works = pubWorks(d.list); if (DG.setExhDetail) DG.setExhDetail(X.exhId, d); }
    lsSet(draftKey(), null); setData(A); main(); toast('새로 불러왔어요');
  } catch(e){ toast(e.message); }
}
function confirmDiscard(){ if (!S.discardArm){ S.discardArm = true; setTimeout(() => S.discardArm = false, 3000); toast('저장 안 한 내용이 있어요. 한 번 더 누르면 버리고 새로 불러와요'); return false; } S.discardArm = false; return true; }
function back(){ const lf = $('#lfwrap'); if (lf && !lf.hidden){ closeLf(); return; } const w = $('#pvwrap'); if (w && !w.hidden){ closePv(); return; } DG.openExhDetail(X.exhId); }
function closePv(){ const w = $('#pvwrap'); w.hidden = true; w.innerHTML = ''; }

/* ---------- 누르기 · 적기 (한곳에서 받아요) ---------- */
function wire(){
  root.addEventListener('click', e => {
    const t = e.target;
    const a = t.closest('[data-a]'); if (a){ const k = a.dataset.a;
      if (k === 'back') return back();
      if (k === 'save') return save();
      if (k === 'publish') return save(true);
      if (k === 'unpub'){ if (!a.classList.contains('armed')){ a.classList.add('armed'); a.textContent = '한 번 더 누르면 공개를 내려요'; setTimeout(() => { if (a.isConnected){ a.classList.remove('armed'); a.textContent = '공개 내리기'; } }, 3000); return; } return save(false); }
      if (k === 'refresh') return refresh();
      if (k === 'pl-emp'){ S.plEmp = !S.plEmp; return tabPlace(); }
      if (k === 'go-order'){ S.tab = 'map'; S.ordMode = true; S.sel = null; S.pick = null; S.multi = false; S.plSheet = null; S.place = null; if (DG.route) DG.route({ v: 'ga', id: X.exhId, tab: S.tab }); main(); window.scrollTo(0, 0); return; }   // 62w판: 관람 순서 모드
      if (k === 'go-map' || k === 'go-place'){ S.tab = k === 'go-map' ? 'map' : 'works'; S.ordMode = false; S.sel = null; S.pick = null; S.multi = false; S.plSheet = null; if (DG.route) DG.route({ v: 'ga', id: X.exhId, tab: S.tab }); main(); window.scrollTo(0, 0); return; }
      if (k === 'sched-edit'){ S.schedEd = JSON.parse(JSON.stringify({ days: S.sched.days, place: S.sched.place || S.D.place || '' })); return drawTab(); }
      if (k === 'sed-cancel'){ S.schedEd = null; return drawTab(); }
      if (k === 'sed-add'){ sedRead(); const E = S.schedEd, l = E.days[E.days.length - 1]; let nd = '';
        if (l && /^\d{4}-\d\d-\d\d$/.test(l.d)){ const t = new Date(l.d + 'T00:00:00'); t.setDate(t.getDate() + 1); nd = `${t.getFullYear()}-${String(t.getMonth() + 1).padStart(2, '0')}-${String(t.getDate()).padStart(2, '0')}`; }
        E.days.push({ d: nd, o: l ? l.o : '11:00', c: l ? l.c : '18:00' }); return drawTab(); }
      if (k === 'sed-del'){ sedRead(); S.schedEd.days.splice(+a.dataset.i, 1); return drawTab(); }
      if (k === 'sed-save'){ sedRead(); const E = S.schedEd, nd = window.dgNormDate || (x => x), nt = window.dgNormTime || (x => x);
        const days = E.days.map(x => ({ d: nd(x.d), o: nt(x.o), c: nt(x.c) }));
        if (days.some(x => !x.d || !x.o || !x.c)) return toast('날짜 · 시간을 다시 확인해 주세요');
        if (!DG.saveSched) return toast('일정 저장을 못 하는 판이에요');
        a.disabled = true;
        DG.saveSched(X.exhId, { days, place: E.place || '', ev: (S.sched && S.sched.ev) || null }).then(sc => { S.sched = sc; S.schedFor = X.exhId; S.schedEd = null; applySched(); drawTab(); drawStatus(); toast('일정 수정 완료 · 아래 [저장하기]로 안내서에도 반영돼요'); })
          .catch(e => { a.disabled = false; toast(e.message); });
        return; }
      if (k === 'pc-ok'){ try { localStorage.setItem('dg_ga_pc', '1'); } catch(e){} return drawStatus(); }
      if (k === 'discard'){ lsSet(draftKey(), null); setData(S.A); S.restored = false; main(); return toast('마지막으로 저장한 내용으로 돌아왔어요'); }
      if (k === 'preview') return preview();
      if (k === 'pv-close') return closePv();
      if (k === 'copy') return copyText(tourUrl(), '안내 화면 링크를 복사했어요');
      if (k === 'day-add'){ const L = S.D.inv.days, last = L[L.length - 1]; let d = ''; if (last && last.d){ const t = new Date(last.d + 'T00:00:00'); t.setDate(t.getDate() + 1); d = t.getFullYear() + '-' + String(t.getMonth() + 1).padStart(2, '0') + '-' + String(t.getDate()).padStart(2, '0'); } L.push({ d, o: last ? last.o : '11:00', c: last ? last.c : '18:00' }); markDirty(); tabInvite(); return; }
      if (k === 'day-del'){ S.D.inv.days.splice(+a.dataset.i, 1); markDirty(); tabInvite(); return; }
      if (k === 'ev-del'){ S.D.inv.ev = null; markDirty(); tabInvite(); return; }
      if (k === 'ev-add'){ const L = S.D.inv.days, last = L[L.length - 1]; S.D.inv.ev = { d: last ? last.d : '', o: last ? last.c : '17:00', c: '', t: '발표회' }; markDirty(); tabInvite(); return; }
      if (k === 'inv-pub') return save(undefined, true);
      if (k === 'inv-unpub'){ if (!a.classList.contains('armed')){ a.classList.add('armed'); a.textContent = '한 번 더 누르면 초대장을 닫아요'; setTimeout(() => { if (a.isConnected){ a.classList.remove('armed'); a.textContent = '초대장 닫기'; } }, 3000); return; } return save(undefined, false); }
      if (k === 'inv-copy') return copyText(inviteUrl(), '초대장 링크를 복사했어요');
      if (k === 'inv-preview') return previewInvite();
      if (k === 'cov-edit'){ S.covEdit = !S.covEdit; tabIntro(); return; }
      if (k === 'staff-add'){ const r = a.dataset.r; let j = -1; S.staff.forEach((y, n) => { if (y.r === r && !y.other) j = n; }); S.staff.splice(j + 1, 0, { r, v: '' }); $('#staff').innerHTML = staffHTML(); const f = $('#st-' + (j + 1)); if (f) f.focus(); return; }
      if (k === 'staff-del'){ S.staff.splice(+a.dataset.i, 1); S.D.staff = staffText(S.staff); markDirty(); $('#staff').innerHTML = staffHTML(); return; }
      if (k === 'prev-open') return openPrev();
      if (k === 'prev-close'){ $('#prevp').innerHTML = ''; return; }
      if (k === 'prev-go') return prevGo();
      if (k === 'leaflet') return openLeaflet();
      if (k === 'lf-print') return printLeaflet();
      if (k === 'lf-close') return closeLf();
      if (k === 'lf-pdf') return pdfSheet();
      if (k === 'qr-sheet') return openSheet('qr');
      if (k === 'plate' || k === 'guest') return openSheet(k);
      if (k === 'plate-paper'){ try { localStorage.setItem(PLATE_LS, a.dataset.k); } catch(e){} return tabPub(); }
      if (k === 'design'){ if (S.dirty) toast('쓰던 내용은 이 기기에 남아 있어요'); return DG.openSangju('design'); }
      if (k === 'undo') return undo();
      if (k === 'v3') return open3D();
      if (k === 'clear-all'){   // 62h판: 지도 안 전체 지우기 (입구 · 출구는 남김 · 두 번 눌러야 지워짐 · ↶ 되돌리기)
        const M = S.D.map, n = M.items.filter(it => it.k !== 'door' && it.k !== 'exit').length;
        if (!n) return toast('지울 게 없어요');
        if (!S.clearArm){ S.clearArm = true; a.classList.add('arm'); a.textContent = `정말 ${n}개 다 지울까요? 한 번 더 누르기`; clearTimeout(S.clearT); S.clearT = setTimeout(() => { S.clearArm = false; a.classList.remove('arm'); a.textContent = '전체 지우기'; }, 4000); return; }
        clearTimeout(S.clearT); S.clearArm = false; a.classList.remove('arm'); a.textContent = '전체 지우기';
        snap(); M.items = M.items.filter(it => it.k === 'door' || it.k === 'exit'); S.D.order = []; S.sel = null; S.msel = []; S.place = null; S.pick = null;
        normalize(S.D, S.works); markDirty(); drawMap(); drawSel(); drawOrder();
        return toast(`${n}개 지웠어요 · 입구 · 출구는 남겼어요 · ↶로 되돌려요`);
      }
      if (k === 'multi'){ S.multi = !S.multi; a.setAttribute('aria-expanded', S.multi); return drawMulti(); }
      if (k === 'door-fold'){ S.doorFold = !doorFolded(); return drawDoorFold(); }
      if (k === 'deco'){ S.decoOpen = !S.decoOpen; a.setAttribute('aria-expanded', S.decoOpen); const dd = root.querySelector('.dt-deco'); if (dd) dd.classList.toggle('open', S.decoOpen); return; }
      if (k === 'place-stop'){ S.place = null; return drawMap(); }
      if (k === 'place-rot') return placeRotate();
      if (k === 'mclear') return setSel([]);
      if (k === 'mgap-x' || k === 'mgap-y'){   // 62k판: 간격 맞추기 — 양 끝은 그대로, 사이 간격을 똑같이
        const ax = k === 'mgap-x' ? 'x' : 'y', sz = ax === 'x' ? 'w' : 'h';
        const ms = (S.msel || []).map(id => itemById(S.D, id)).filter(Boolean).sort((p, q) => (p[ax] + p[sz] / 2) - (q[ax] + q[sz] / 2));
        if (ms.length < 3) return toast('3개 이상 고르면 간격을 맞춰요');
        const a0 = ms[0][ax], a1 = ms[ms.length - 1][ax] + ms[ms.length - 1][sz], gap = (a1 - a0 - ms.reduce((t, it) => t + it[sz], 0)) / (ms.length - 1);
        snap(); let cur = a0; ms.forEach(it => { it[ax] = Math.round(cur * 10) / 10; cur += it[sz] + gap; });
        markDirty(); drawMap(); drawSel();
        return toast(gap >= 0 ? `${ax === 'x' ? '가로' : '세로'} 간격 ${Math.round(gap * 10) / 10} cm로 맞췄어요` : '겹친 채로 맞췄어요 · 끝을 더 벌려 보세요'); }
      if (k === 'mdup' || k === 'mdel'){ const ids = (S.msel || []).filter(id => itemById(S.D, id)); if (!ids.length) return; snap();
        if (k === 'mdel'){ S.D.map.items = S.D.map.items.filter(it => !ids.includes(it.id)); normalize(S.D, S.works); markDirty(); setSel([]); return toast(`${ids.length}개 지웠어요 · ↶로 되돌려요`); }
        const cs = ids.map(g => { const o = itemById(S.D, g), c = Object.assign(clone(o), { id: uid(), x: o.x + 20, y: o.y + 20 }); if (c.ws) c.ws = []; S.D.map.items.push(c); return c.id; });
        markDirty(); setSel(cs); return toast(`${cs.length}개 복사했어요 · 끌어서 옮기세요`); }
      if (k === 'tb-name'){ const l = $('#sel-lab'); if (l){ l.scrollIntoView({ block: 'center', behavior: 'smooth' }); setTimeout(() => l.focus(), 250); } return; }
      if (k === 'multi-go') return multiGo();
      if (k === 'auto') return autoOrder();
      if (k === 'pick'){ S.pick = []; S.sel = null; drawMap(); drawSel(); drawOrder(); $('#mapbox').scrollIntoView({ block: 'nearest', behavior: 'smooth' }); return; }
      if (k === 'pick-done') return S.pick && S.pick.length ? pickDone() : (S.pick = null, drawMap(), drawOrder());
      if (k === 'pick-cancel'){ S.pick = null; drawMap(); drawOrder(); return; }
      const it = S.sel && itemById(S.D, S.sel);
      if (k === 'tilt' && it){ snap();   // 62t판: 누를 때마다 45°씩 돌아요 (0 → 45 → 90 → 135 → 처음)
        if (it.r && it.r !== 45) delete it.r;   // 예전 판(⟋ = 315°)은 다음이 똑바로
        else if (it.r){ const cx0 = it.x + it.w / 2, cy0 = it.y + it.h / 2; delete it.r; [it.w, it.h] = [it.h, it.w]; it.x = cx0 - it.w / 2; it.y = cy0 - it.h / 2; } else it.r = 45;
        markDirty(); drawMap(); drawSel(); return; }
      if (k === 'rot' && it){ snap(); const cx = it.x + it.w / 2, cy = it.y + it.h / 2; [it.w, it.h] = [it.h, it.w]; it.x = snap10(cx - it.w / 2); it.y = snap10(cy - it.h / 2); markDirty(); drawMap(); drawSel(); return; }
      if (k === 'dup' && it){ snap(); const c = Object.assign(clone(it), { id: uid(), x: it.x + 20, y: it.y + 20 }); if (c.ws) c.ws = []; S.D.map.items.push(c); S.sel = c.id; markDirty(); drawMap(); drawSel(); drawOrder(); limitWarn(c.k); return; }
      if (k === 'del' && it){ snap(); S.D.map.items = S.D.map.items.filter(x => x.id !== it.id); S.sel = null; normalize(S.D, S.works); markDirty(); drawMap(); drawSel(); drawOrder(); toast('지웠어요. ↶ 단추로 되돌릴 수 있어요'); return; }
      return;
    }
    const plb = t.closest('[data-pl]'); if (plb) return plClick(plb);
    const ph = t.closest('#plmap .hit'); if (ph){ if (S.plPick) return plDrop(S.plPick, ph.dataset.id); S.plSheet = { k: 'hold', h: ph.dataset.id }; return tabPlace(); }
    const pr = t.closest('.pl-drag'); if (pr){ if (plDragJustEnded) return; S.plPick = S.plPick === pr.dataset.wid ? null : pr.dataset.wid; return tabPlace(); }
    const dh = S.plPick && t.closest('[data-drop-h]'); if (dh && !t.closest('[data-pl]')) return plDrop(S.plPick, dh.dataset.dropH);
    const pl = t.closest('[data-place]'); if (pl){ const k = pl.dataset.place; if (S.place !== k) S.placeRot = false; if ((k === 'wall' || k === 'cloth') && !doorFolded()){ S.doorFold = true; drawDoorFold(); } S.place = S.place === k ? null : k; S.sel = null; S.msel = []; S.pick = null; drawMap(); drawSel(); return; }
    const add = t.closest('[data-add]'); if (add){ addItem(add.dataset.add); if (HOLDS(add.dataset.add)) toast('놓았어요. 작품은 [작품 배치로]에서 골라도 돼요'); return; }
    const z = t.closest('[data-z]'); if (z){ const box = $('#mapbox'), v = +z.dataset.z, old = S.zoom, cxr = (box.scrollLeft + box.clientWidth / 2) / (box.scrollWidth || 1), cyr = (box.scrollTop + box.clientHeight / 2) / (box.scrollHeight || 1);
      S.zoom = v === 0 ? 1 : Math.max(1, Math.min(6, +(old * (v > 0 ? 1.5 : 1 / 1.5)).toFixed(2))); drawMap();
      box.scrollLeft = cxr * box.scrollWidth - box.clientWidth / 2; box.scrollTop = cyr * box.scrollHeight - box.clientHeight / 2; return; }
    const sk = t.closest('[data-stk]'); if (sk){ S.msel = []; S.sel = sk.dataset.stk; drawMap(); drawSel(); drawOrder(); return; }
    const nb = t.closest('[data-nx],[data-ny]'); if (nb){ const it = itemById(S.D, S.sel); if (!it) return; snap(); it.x += 10 * (+nb.dataset.nx || 0); it.y += 10 * (+nb.dataset.ny || 0); markDirty(); drawMap(); return; }
    const mv = t.closest('[data-mv]'); if (mv){ const o = S.D.order, i = o.indexOf(mv.dataset.id), j = i + +mv.dataset.mv; if (i < 0 || j < 0 || j >= o.length) return; snap(); [o[i], o[j]] = [o[j], o[i]]; markDirty(); drawMap(); drawOrder(); return; }
    const sl = t.closest('[data-selid]'); if (sl){ S.sel = sl.dataset.selid; drawMap(); drawSel(); drawOrder(); $('#mapbox').scrollIntoView({ block: 'nearest', behavior: 'smooth' }); return; }
  });
  root.addEventListener('input', e => {
    const t = e.target;
    if (t.dataset.f){ S.D[t.dataset.f] = t.value; markDirty(); if (['label', 'sub', 'dates', 'place'].includes(t.dataset.f) && $('#cov')){ $('#cov').innerHTML = coverHTML(); loadCoverImg(); } return; }
    if (t.dataset.fix){ const x = S.D.sections.find(y => y.id === t.closest('[data-sid]').dataset.sid); if (!x) return;
      if (t.dataset.fix === 'b' && (x.id === 'pres' || x.id === 'alum')){   // 63c판: 한도를 넘으면 더 못 써요 (지우기는 돼요)
        const lim = spLim(), now = spLen({ b: t.value }), was = spLen(x);
        if (now > lim && now > was){ let v = t.value;
          if (was >= lim) v = x.b; else { let k = 0, i = 0; for (; i < v.length; i++){ if (!/\s/.test(v[i])) k++; if (k > lim) break; } v = v.slice(0, i); }
          const pos = Math.min(t.selectionStart, v.length); t.value = v; try { t.setSelectionRange(pos, pos); } catch(_){} toast(`${x.t}는 ${lim}자까지예요`); } }
      x[t.dataset.fix] = t.value; markDirty();
      const c = $(`[data-spn="${x.id}"]`); if (c) c.innerHTML = x.id === 'pres' || x.id === 'alum' ? spCount(x) : spLen(x) + '자'; const h = $('#sphint'); if (h) h.innerHTML = spHint(); return; }
    if (t.dataset.sv !== undefined){ S.staff[+t.dataset.sv].v = t.value; S.D.staff = staffText(S.staff); markDirty(); return; }
    if (t.dataset.sr !== undefined){ S.staff[+t.dataset.sr].r = t.value.replace(/[:：]/g, '').slice(0, 12); S.D.staff = staffText(S.staff); markDirty(); return; }
    if (t.dataset.inv){ S.D.inv[t.dataset.inv] = t.value; markDirty(); return; }
    if (t.dataset.day !== undefined && t.dataset.k){ const x = S.D.inv.days[+t.dataset.day]; if (!x) return; x[t.dataset.k] = t.value; markDirty(); return; }
    if (t.dataset.ev){ S.D.inv.ev = S.D.inv.ev || { d: '', o: '', c: '', t: '발표회' }; S.D.inv.ev[t.dataset.ev] = t.value; markDirty(); return; }
    if (t.dataset.it){ const it = itemById(S.D, S.sel); if (!it) return; if (!S.typingSnap){ snap(); S.typingSnap = true; }
      if (t.dataset.it === 'lab') it.lab = t.value.slice(0, 40); else { const v = Math.round(+t.value); if (v >= (t.dataset.it === 'tp' ? 0 : 5) && v <= 10000){ it[t.dataset.it] = v; if (it.k === 'cone' && t.dataset.it === 'w') it.h = v; setClothLen(it); } else return; }
      markDirty(); drawMap(); if (t.dataset.it === 'lab') drawOrder(); return; }
    if (t.dataset.m){ S.mset[t.dataset.m] = +t.value; return; }
  });
  root.addEventListener('change', e => {
    const t = e.target; S.typingSnap = false;
    if (t.dataset.room){ const v = Math.round(+t.value * 100); if (!(v >= 200 && v <= 10000)) { t.value = S.D.map[t.dataset.room] / 100; return toast('2m에서 100m 사이로 적어 주세요'); } snap(); S.D.map[t.dataset.room] = v; markDirty(); drawMap(); return; }
    if (t.dataset.day !== undefined && t.dataset.k === 'd'){ tabInvite(); return; }
    if (t.dataset.invck){ S.D.inv[t.dataset.invck] = t.checked; markDirty(); return; }
    if (t.dataset.a === 'route'){ S.D.map.route = t.checked; markDirty(); drawMap(); return; }
    if (t.name === 'mk'){ S.mset.k = t.value; return; }
    if (t.dataset.w){ const it = itemById(S.D, S.sel); if (!it) return; snap(); const wid = t.dataset.w;
      S.D.map.items.forEach(x => { if (x.ws) x.ws = x.ws.filter(y => y !== wid); }); if (t.checked) it.ws.push(wid);
      normalize(S.D, S.works); markDirty(); drawMap(); drawSel(); drawOrder(); return; }
    if (t.dataset.leafmode !== undefined){ S.D.leafMode = t.value; markDirty(); return; }
    if (t.dataset.grp !== undefined){ const id = t.dataset.grp; S.D.grp = S.D.grp.filter(x => x !== id); if (t.checked) S.D.grp.push(id); markDirty(); return; }
    if (t.dataset.place !== undefined){ snap(); const wid = t.dataset.place; S.D.map.items.forEach(x => { if (x.ws) x.ws = x.ws.filter(y => y !== wid); });
      const it = t.value && itemById(S.D, t.value); if (it) it.ws.push(wid); normalize(S.D, S.works); markDirty(); tabPlace(); return; }
  });
  root.addEventListener('pointerdown', onDown);
  root.addEventListener('pointermove', e => { if (S.place) ghostMove(e); else onMove(e); });
  root.addEventListener('pointerup', onUp);
  plWireDrag();
  root.addEventListener('pointercancel', () => { drag = null; });
  document.addEventListener('keydown', e => {
    if (S.v3) return;   // 63k판: 입체 화면이 열려 있으면 그쪽 단추만
    if (host && !host.hidden && S.plSheet && e.key === 'Escape'){ S.plSheet = null; return tabPlace(); }
    if (host && !host.hidden && S.tab === 'works' && S.plPick && e.key === 'Escape'){ S.plPick = null; return tabPlace(); }
    if (host && !host.hidden && S.tab === 'works' && e.key === 'Enter' && root.activeElement && root.activeElement.classList && root.activeElement.classList.contains('pl-drag')){ e.preventDefault(); root.activeElement.click(); return; }
    if (host && !host.hidden && S.tab === 'map' && S.place && e.key === 'Escape'){ S.place = null; return drawMap(); }
    // 62i판: R(한글 자판 ㄱ) = 가로 · 세로 돌리기 — 놓는 중이면 다음에 놓을 것, 고른 게 있으면 그것
    if (host && !host.hidden && S.tab === 'map' && e.code === 'KeyR' && !e.metaKey && !e.ctrlKey && !e.altKey){
      const ae = root.activeElement; if (ae && /^(INPUT|TEXTAREA|SELECT)$/.test(ae.tagName)) return;
      if (S.place){ e.preventDefault(); return placeRotate(); }
      if (S.sel && e.shiftKey){ const b = $('#seltb [data-a="tilt"]'); if (b){ e.preventDefault(); b.click(); } return; }   // 62t판: Shift + R = 45° 더
      if (S.sel){ const b = $('#seltb [data-a="rot"]'); if (b){ e.preventDefault(); b.click(); } return; }
    }
    if (host && !host.hidden && S.tab === 'map' && !S.place && !S.pick){
      const ae = root.activeElement, typing = ae && /^(INPUT|TEXTAREA|SELECT)$/.test(ae.tagName);
      if (!typing && (e.metaKey || e.ctrlKey) && e.code === 'KeyA'){ e.preventDefault(); setSel(S.D.map.items.map(it => it.id)); return toast('모두 골랐어요 · 끌면 같이 옮겨져요'); }
      const ms = (S.msel || []).filter(id => itemById(S.D, id));
      if (!typing && ms.length > 1){
        const dd = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key];
        if (dd){ e.preventDefault(); snap(); ms.forEach(id => { const o = itemById(S.D, id); o.x += dd[0] * 10; o.y += dd[1] * 10; }); markDirty(); drawMap(); return; }
        if (e.key === 'Delete' || e.key === 'Backspace'){ e.preventDefault(); const b = $('[data-a="mdel"]'); if (b) b.click(); return; }
        if (e.key === 'Escape'){ return setSel([]); }
        if ((e.metaKey || e.ctrlKey) && e.key === 'z'){ e.preventDefault(); return undo(); }
        return;
      }
    }
    if (!host || host.hidden || S.tab !== 'map' || !S.sel) return;
    const a = root.activeElement; if (a && /^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName)) return;
    const d = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key];
    if (d){ const it = itemById(S.D, S.sel); if (!it) return; e.preventDefault(); snap(); it.x += d[0] * 10; it.y += d[1] * 10; markDirty(); drawMap(); }
    if (e.key === 'Delete' || e.key === 'Backspace'){ const b = $('[data-a="del"]'); if (b){ e.preventDefault(); b.click(); } }
    if ((e.metaKey || e.ctrlKey) && e.key === 'z'){ e.preventDefault(); undo(); }
  });
  let rt = 0; window.addEventListener('resize', () => { clearTimeout(rt); rt = setTimeout(() => { if (host && !host.hidden && S.tab === 'map') drawMap(); }, 150); });
}

/* ---------- 미리보기 · 튜토리얼용 가짜 서버 (config.js의 서버 주소가 비었을 때만 써요) ---------- */
const Mock = {
  key: 'dg_ga_demo_v1',
  db(){ return (TUTON() ? (Mock.mem = Mock.mem || {}) : lsGet(this.key, null)) || {}; },
  put(db){ if (TUTON()) Mock.mem = db; else lsSet(this.key, db); },
  gaAdmin(pw, exhId){ const db = this.db(), e = db[exhId] || {}; return { ex: { id: exhId, title: (X.ex && X.ex.title) || '' }, guide: e.guide || null, works: e.works || [], theme: { mode: 'default' }, url: '' }; },
  gaSave(pw, exhId, guide, list){ const db = this.db(), ws = pubWorks(list), g = normalize(fromServer(guide, ''), ws); g.at = Date.now(); db[exhId] = { guide: g, works: ws }; this.put(db); return this.gaAdmin(pw, exhId); },
};

/* index.html과 튜토리얼이 부르는 것들 */
function peek(){ return { exhId: X.exhId, tab: S.tab, D: S.D, A: S.A, sel: S.sel, dirty: S.dirty, root }; }
function reset(){ Object.assign(S, { A: null, D: null, sel: null, pick: null, undo: [], dirty: false, restored: false, multi: false }); Object.assign(X, { exhId: '', ex: null, list: [] }); S.themeFor = null; }
window.dgAnnae = { admin, peek, reset, mapSVG, pubWorks, invData: () => invData(normalize(clone(S.D), S.works)) };

/* ---------- 63k판: 입체로 보기 · 고치기 (컴퓨터에서만) ---------- */
/* 높이 (cm) — 입간판 · 천 2 m · 전시대 89 cm · 긴 테이블 70 cm · 전구 레일은 입간판 위 */
const DESK3 = () => { try { return matchMedia('(hover: hover) and (pointer: fine)').matches && innerWidth >= 900; } catch(_){ return false; } };
const THREE_URLS = ['https://cdn.jsdelivr.net/npm/three@0.170.0/build/three.module.min.js', 'https://unpkg.com/three@0.170.0/build/three.module.min.js'];
let T3 = null;
async function loadThree(){ if (T3) return T3; let err; for (const u of THREE_URLS){ try { T3 = await import(u); return T3; } catch(e){ err = e; } } throw err; }
const H3 = { wall: 200, cloth: 200, rail: 200, stand: 89, table: 70 };
const H3TXT = { wall: '높이 2 m', cloth: '높이 2 m', stand: '높이 89 cm', table: '높이 70 cm', rail: '입간판 위 (2 m)' };
const C3 = { stand: '#e8e2d6', table: '#d8c3a5', wall: '#cdd3cf', cloth: '#2b2f2c', rail: '#c99700', tv: '#1d211f', hang: '#bcd3c1', floor: '#cfd8d1', custom: '#ffe1b8', door: '#5d7d68', exit: '#9aa29e', zone: '#dde4dd', has: '#7fb08f' };
const V3 = {};
/* 63l판: 올린 작품의 오브제를 기획서 크기(mm → cm)대로 — 바닥 자리는 바닥에서, 전시대 89 · 테이블 70 cm 위에 */
const BASE3 = { stand: 89, table: 70, floor: 1.2, custom: 120, hang: 110, cone: 120 };
const base3 = it => it.k === 'cone' ? (it.z || 120) : BASE3[it.k];
const WOOD3 = ['#b07a4f', '#8a5a35', '#c9a06e', '#6f4a2e', '#a3683b', '#d1b48a'];
function v3Objs(it){
  const out = []; (it.ws || []).forEach((wid, wi) => { const w = S.works.find(x => x.id === wid); if (!w) return;
    const os = (w.objs || []).filter(o => o.n || o.w || o.h); (os.length ? os : [{}]).forEach(o => out.push({ w: o.w ? o.w / 10 : 10, d: o.d ? o.d / 10 : 10, h: o.h ? o.h / 10 : 10, guess: !(o.w && o.d && o.h), c: WOOD3[wi % WOOD3.length], t: w.t, n: o.n })); });
  return out;
}
function v3Pack(objs, W, D){
  const gap = 3, rows = []; let row = { items: [], w: 0, d: 0 };
  objs.forEach(o => { if (row.items.length && row.w + gap + o.w > W){ rows.push(row); row = { items: [], w: 0, d: 0 }; } row.w += (row.items.length ? gap : 0) + o.w; row.items.push(o); row.d = Math.max(row.d, o.d); });
  if (row.items.length) rows.push(row);
  const totD = rows.reduce((a, r) => a + r.d, 0) + gap * Math.max(0, rows.length - 1); let z = -totD / 2; const out = [];
  rows.forEach(r => { let x = -r.w / 2; r.items.forEach(o => { out.push({ o, x: x + o.w / 2, z: z + r.d / 2 }); x += o.w + gap; }); z += r.d + gap; });
  return { out, over: rows.some(r => r.w > W + 0.5) || totD > D + 0.5 };
}
/* 63p판: 벽 걸이는 입간판 · 천 겉면(방 가운데 쪽)에 붙여요 — 예전엔 천 안에 묻혀 안 보였어요 */
function v3HangFace(it){
  const long = it.w >= it.h, b = bbox(it), M = S.D.map, hc = long ? it.y + it.h / 2 : it.x + it.w / 2, rc = long ? M.H / 2 : M.W / 2;
  const ws = M.items.filter(o => (o.k === 'wall' || o.k === 'cloth') && (q => q.x0 < b.x1 + 4 && q.x1 > b.x0 - 4 && q.y0 < b.y1 + 4 && q.y1 > b.y0 - 4)(bbox(o)));
  // 평면도에서 벽 걸이를 벽 한쪽으로 조금 비켜 그리면 그쪽 면에 · 딱 가운데면 방 가운데 쪽 면에
  const oc0 = ws.length ? ws.reduce((a, o) => { const q = bbox(o); return a + (long ? (q.y0 + q.y1) / 2 : (q.x0 + q.x1) / 2); }, 0) / ws.length : hc;
  const sg = Math.abs(hc - oc0) >= 2 ? (hc > oc0 ? 1 : -1) : (rc >= hc ? 1 : -1);
  let off = null;
  ws.forEach(o => { const q = bbox(o);
    const th = (Math.min(o.w, o.h) + (o.k === 'cloth' ? 6 : 0)) / 2, oc = long ? (q.y0 + q.y1) / 2 : (q.x0 + q.x1) / 2, f = (oc - hc) + sg * th; if (off == null || f * sg > off * sg) off = f; });
  return { long, sg, off: off == null ? 0 : off, on: off != null };
}
function hangStack(objs, base){   // 63q판: 벽 걸이는 위로 쌓기 · 2 m 넘으면 옆 줄로
  const gap = 3, top = 200, cols = []; let c = { items: [], y: base, w: 0 };
  objs.forEach(o => { if (c.items.length && c.y + o.h > top){ cols.push(c); c = { items: [], y: base, w: 0 }; } c.items.push({ o, y: c.y }); c.y += o.h + gap; c.w = Math.max(c.w, o.w); });
  if (c.items.length) cols.push(c);
  const tw = cols.reduce((a, k) => a + k.w, 0) + gap * Math.max(0, cols.length - 1); let x = -tw / 2; const out = [];
  cols.forEach(k => { k.items.forEach(p => out.push({ o: p.o, a: x + k.w / 2, y: p.y })); x += k.w + gap; });
  return out;
}
function v3PutObjs(g, it){
  const objs = v3Objs(it); if (!objs.length || BASE3[it.k] == null) return;
  const base = base3(it);
  if (it.k === 'cone'){   // 63o판: 트리 — 30 cm 안쪽 작은 오브제는 트리에 걸고, 큰 건 트리 아래 바닥에 빙 둘러요
    const z = it.z || 180, R = it.w / 2, b0 = Math.min(25, z * 0.15) * 0.6, small = objs.filter(o => Math.max(o.w, o.d, o.h) <= 30), big = objs.filter(o => Math.max(o.w, o.d, o.h) > 30);
    small.forEach((o, i) => { const t = (i + 0.5) / small.length, y = b0 + 15 + (z - b0 - 40) * t, rr = R * (1 - (y - b0) / (z - b0)) * 0.9 + 3, a = i * 2.4;
      v3Box(g, o.w, o.h, o.d, y - o.h / 2, v3Mat(o.c, o.guess ? { transparent: true, opacity: 0.55 } : {}), it.id, Math.cos(a) * rr, Math.sin(a) * rr * (it.h / it.w)); });
    big.forEach((o, i) => { const a = i / big.length * Math.PI * 2 + 0.4, rr = R + Math.max(o.w, o.d) / 2 + 4;
      v3Box(g, o.w, o.h, o.d, 0, v3Mat(o.c, o.guess ? { transparent: true, opacity: 0.55 } : {}), it.id, Math.cos(a) * rr, Math.sin(a) * rr); });
    return;
  }
  if (it.k === 'hang'){   // 벽에 걸어요 · 63p판: 벽(천) 겉면에 · 63q판: 위로 쌓기
    const f = v3HangFace(it);
    hangStack(objs, base).forEach(p => { const o = p.o, n = f.on ? f.off + f.sg * (o.d / 2 + 1.2) : 0;
      v3Box(g, f.long ? o.w : o.d, o.h, f.long ? o.d : o.w, p.y, v3Mat(o.c, o.guess ? { transparent: true, opacity: 0.55 } : {}), it.id, f.long ? p.a : n, f.long ? n : p.a); });
    return;
  }
  const pw = it.k === 'cone' ? Math.max(it.tp || 0, 10) : it.w, pd = it.k === 'cone' ? pw : it.h;
  v3Pack(objs, pw, pd).out.forEach(p => v3Box(g, p.o.w, p.o.h, p.o.d, base, v3Mat(p.o.c, p.o.guess ? { transparent: true, opacity: 0.55 } : {}), it.id, p.x, p.z));
}
async function open3D(){
  if (!DESK3()) return toast('입체로 보기는 컴퓨터에서 열 수 있어요');
  if (S.v3) return;
  S.place = null; S.pick = null; S.msel = []; S.sel = null; S.v3 = true; drawMap(); drawSel();
  const ov = document.createElement('div'); ov.className = 'v3'; ov.id = 'v3';
  ov.innerHTML = `<div class="v3-top"><b>입체로 보기</b><span class="v3-h">입간판 · 천 2 m · 전시대 89 cm · 긴 테이블 70 cm · 전구 레일은 입간판 위</span><span class="sp"></span>
    <div class="v3-vw"><button data-v3="iso" aria-pressed="true">비스듬히</button><button data-v3="top" aria-pressed="false">위에서</button><button data-v3="eye" aria-pressed="false">입구에서</button></div>
    <button data-v3="works" aria-pressed="true" title="올린 작품 보이기 · 숨기기">작품 보이기</button><button data-v3="edit" aria-pressed="false" class="v3-ed">✎ 수정하기</button><button data-v3="undo" title="Cmd/Ctrl + Z" hidden>↶ 되돌리기</button><button data-v3="share" title="둘러보기만 되는 링크 · 링크 받은 사람만">🔗 공유 링크</button><button data-v3="close" class="v3-x">닫기</button></div>
    <div class="v3-cv" id="v3cv"><p class="v3-load">불러오는 중…</p></div>
    <div class="v3-sel" id="v3sel" hidden></div>
    <p class="v3-tip" id="v3tip"></p>`;
  root.appendChild(ov); V3.edit = false; V3.works = true; V3.ov = ov; v3Tip();
  ov.addEventListener('click', v3Click);
  ov.addEventListener('change', e => { const sel = e.target.closest('[data-v3add]'); if (!sel || !sel.value || !S.sel) return; const it = itemById(S.D, S.sel), before = it && K[it.k].one && (it.ws || []).length; plMove(sel.value, S.sel); toast(before ? '놓았어요 · 있던 작품은 자리에서 빠졌어요' : '놓았어요'); v3Build(); });
  V3.key = v3Key; window.addEventListener('keydown', V3.key, true);
  let T; try { T = await loadThree(); } catch(e){ const l = ov.querySelector('.v3-load'); if (l) l.textContent = '입체 화면을 불러오지 못했어요 · 인터넷 연결을 확인해 주세요'; return; }
  if (!S.v3) return;
  const cv = ov.querySelector('#v3cv'); cv.innerHTML = '';
  const rd = new T.WebGLRenderer({ antialias: true }); rd.setPixelRatio(Math.min(2, devicePixelRatio || 1)); cv.appendChild(rd.domElement);
  const sc = new T.Scene(); sc.background = new T.Color('#eef0ec');
  const cam = new T.PerspectiveCamera(45, 1, 5, 40000);
  sc.add(new T.HemisphereLight(0xffffff, 0xaab0a8, 2.2));
  const sun = new T.DirectionalLight(0xffffff, 1.6); sun.position.set(-700, 1400, 900); sc.add(sun);
  const world = new T.Group(); sc.add(world);
  Object.assign(V3, { T, rd, sc, cam, world, cv, ov, pick: [], groups: {}, ray: new T.Raycaster(), gp: new T.Plane(new T.Vector3(0, 1, 0), 0), orb: { th: 0, ph: 1, r: 1000, tx: 0, ty: 0, tz: 0 } });
  const el = rd.domElement;
  el.addEventListener('pointerdown', v3Down); el.addEventListener('pointermove', v3Move); el.addEventListener('pointerup', v3Up); el.addEventListener('pointercancel', () => { V3.pd = null; });
  el.addEventListener('wheel', e => { e.preventDefault(); const o = V3.orb; o.r = Math.max(80, Math.min(9000, o.r * Math.exp(e.deltaY * 0.0012))); v3Cam(); }, { passive: false });
  el.addEventListener('contextmenu', e => e.preventDefault());
  el.addEventListener('dblclick', e => { const g = v3Ground(e); if (!g) return; const o = V3.orb; o.tx = g.x; o.tz = g.z; o.ty = 40; o.r = Math.min(o.r, 450); o.ph = Math.min(1.25, Math.max(o.ph, 0.95)); v3Press(''); v3Cam(); });   // 63m판: 두 번 누른 곳으로 다가가기
  V3.ro = new ResizeObserver(v3Resize); V3.ro.observe(cv);
  v3Build(); v3View('iso'); v3Resize();
}
function close3D(){
  if (!S.v3) return; S.v3 = false;
  window.removeEventListener('keydown', V3.key, true);
  try { V3.ro && V3.ro.disconnect(); } catch(_){}
  if (V3.world) v3Clear();
  try { if (V3.rd){ V3.rd.dispose(); V3.rd.forceContextLoss(); } } catch(_){}
  const ov = root.querySelector('#v3'); if (ov) ov.remove();
  for (const k of Object.keys(V3)) delete V3[k];
  drawMap(); drawSel(); drawOrder();
}
function v3Resize(){ if (!V3.rd) return; const r = V3.cv.getBoundingClientRect(); if (!r.width || !r.height) return; V3.rd.setSize(r.width, r.height, false); V3.cam.aspect = r.width / r.height; V3.cam.updateProjectionMatrix(); v3Draw(); }
function v3Draw(){ if (!V3.rd || V3.raf) return; V3.raf = requestAnimationFrame(() => { V3.raf = 0; if (V3.rd) V3.rd.render(V3.sc, V3.cam); }); }
function v3Cam(){ const o = V3.orb, s = Math.sin(o.ph); V3.cam.position.set(o.tx + o.r * s * Math.sin(o.th), o.ty + o.r * Math.cos(o.ph), o.tz + o.r * s * Math.cos(o.th)); V3.cam.lookAt(o.tx, o.ty, o.tz); v3Draw(); }
function v3From(px, py, pz, tx, ty, tz){ const dx = px - tx, dy = py - ty, dz = pz - tz, r = Math.hypot(dx, dy, dz) || 1; Object.assign(V3.orb, { tx, ty, tz, r, ph: Math.acos(Math.max(-1, Math.min(1, dy / r))), th: Math.atan2(dx, dz) }); v3Cam(); }
function v3View(v){
  const M = S.D.map, cx = M.W / 2, cz = M.H / 2, big = Math.max(M.W, M.H);
  if (v === 'top') Object.assign(V3.orb, { tx: cx, ty: 0, tz: cz, r: big * 1.25, ph: 0.02, th: 0 });
  else if (v === 'eye'){
    const d = M.items.find(it => it.k === 'door');
    if (!d){ toast('지도에 입구가 없어요'); return v3View('iso'); }
    let px = d.x + d.w / 2, pz = d.y + d.h / 2; const k = Math.hypot(cx - px, cz - pz) || 1; px += (cx - px) / k * 40; pz += (cz - pz) / k * 40;
    return v3From(px, 160, pz, cx, 90, cz), v3Press('eye');
  }
  else Object.assign(V3.orb, { tx: cx, ty: 40, tz: cz, r: big * 0.95, ph: 0.92, th: 0.35 });
  v3Press(v); v3Cam();
}
function v3Press(v){ V3.ov && V3.ov.querySelectorAll('.v3-vw [data-v3]').forEach(b => b.setAttribute('aria-pressed', b.dataset.v3 === v)); }
function v3Clear(){ const w = V3.world; while (w.children.length){ const c = w.children.pop(); c.traverse(o => { if (o.geometry) o.geometry.dispose(); if (o.material) [].concat(o.material).forEach(m => m.dispose()); }); } V3.pick = []; V3.groups = {}; }
function v3Mat(c, o){ return new V3.T.MeshStandardMaterial(Object.assign({ color: c, roughness: 0.88, metalness: 0 }, o || {})); }
function v3Box(g, w, h, d, y, mat, id, x, z){ const m = new V3.T.Mesh(new V3.T.BoxGeometry(Math.max(w, 0.5), Math.max(h, 0.5), Math.max(d, 0.5)), mat); m.position.set(x || 0, y + h / 2, z || 0); if (id) { m.userData.id = id; V3.pick.push(m); } g.add(m); return m; }
function v3Build(){
  const T = V3.T, M = S.D.map; v3Clear();
  // 바닥 · 칸 · 방 테두리
  const room = new T.Group(); V3.world.add(room);
  v3Box(room, M.W, 2, M.H, -2, v3Mat('#f8f7f2'), null, M.W / 2, M.H / 2);
  const pts = []; for (let x = 100; x < M.W; x += 100) pts.push(x, 0.3, 0, x, 0.3, M.H); for (let z = 100; z < M.H; z += 100) pts.push(0, 0.3, z, M.W, 0.3, z);
  const lg = new T.BufferGeometry(); lg.setAttribute('position', new T.Float32BufferAttribute(pts, 3)); room.add(new T.LineSegments(lg, new T.LineBasicMaterial({ color: 0xdadfd8 })));
  const sk = v3Mat('#3b403c'); v3Box(room, M.W + 8, 8, 4, 0, sk, null, M.W / 2, -2); v3Box(room, M.W + 8, 8, 4, 0, sk, null, M.W / 2, M.H + 2); v3Box(room, 4, 8, M.H, 0, sk, null, -2, M.H / 2); v3Box(room, 4, 8, M.H, 0, sk, null, M.W + 2, M.H / 2);
  M.items.forEach(it => {
    if (it.k === 'text') return;
    const g = new T.Group(); g.position.set(it.x + it.w / 2, 0, it.y + it.h / 2); if (it.r) g.rotation.y = -it.r * Math.PI / 180;
    const w = it.w, d = it.h, id = it.id, has = (it.ws || []).length > 0;
    switch (it.k){
      case 'stand': v3Box(g, w, 89, d, 0, v3Mat(C3.stand), id); if (has) v3Box(g, w + 0.6, 1.2, d + 0.6, 89, v3Mat(C3.has), id); break;
      case 'table': { const tm = v3Mat(C3.table); v3Box(g, w, 4, d, 66, tm, id); const lx = w / 2 - 6, lz = d / 2 - 6; [[-1, -1], [1, -1], [-1, 1], [1, 1]].forEach(([a, b]) => v3Box(g, 4, 66, 4, 0, tm, id, a * lx, b * lz)); if (has) v3Box(g, w - 4, 0.8, d - 4, 70, v3Mat(C3.has), id); break; }
      case 'floor': { const m = new T.Mesh(new T.CylinderGeometry(w / 2, w / 2, 1.2, 40), v3Mat(has ? C3.has : C3.floor)); m.scale.z = d / w; m.position.y = 0.6; m.userData.id = id; V3.pick.push(m); g.add(m); break; }
      case 'hang': { const f = v3HangFace(it), n = f.on ? f.off + f.sg * 0.6 : 0, mt = v3Mat(has ? C3.has : C3.hang);   // 63p판: 벽(천) 겉면에 얇은 띠
        if (f.on) v3Box(g, f.long ? w : 1, 60, f.long ? 1 : d, 110, mt, id, f.long ? 0 : n, f.long ? n : 0); else v3Box(g, w, 60, Math.max(d, 2), 110, mt, id); break; }
      case 'cone': { const z = it.z || 180, R = w / 2, green = v3Mat('#2f6b45', { roughness: 0.95 }), sx = d / w;   // 63o판: 크리스마스 트리 = 줄기 + 잎 3단 + 별
        const tr = new T.Mesh(new T.CylinderGeometry(5, 6, Math.min(25, z * 0.15), 12), v3Mat('#6f4a2e')); tr.position.y = Math.min(25, z * 0.15) / 2; tr.userData.id = id; V3.pick.push(tr); g.add(tr);
        const b0 = Math.min(25, z * 0.15) * 0.6, span = z - b0;
        [[0, 0.55, 1], [0.3, 0.8, 0.78], [0.58, 1, 0.55]].forEach(([a, c, rk]) => { const h0 = b0 + span * a, h1 = b0 + span * c, m = new T.Mesh(new T.ConeGeometry(R * rk, h1 - h0, 28), green); m.scale.z = sx; m.position.y = (h0 + h1) / 2; m.userData.id = id; V3.pick.push(m); g.add(m); });
        const st = new T.Mesh(new T.OctahedronGeometry(7), v3Mat('#ffc21a', { emissive: '#ffc21a', emissiveIntensity: 0.7 })); st.position.y = z + 4; g.add(st);
        if (has) { const ring = new T.Mesh(new T.CylinderGeometry(R + 2, R + 2, 1, 40), v3Mat(C3.has)); ring.scale.z = sx; ring.position.y = 0.5; ring.userData.id = id; V3.pick.push(ring); g.add(ring); }
        break; }
      case 'custom': v3Box(g, w, 120, d, 0, v3Mat(C3.custom, { transparent: true, opacity: 0.9 }), id); if (has) v3Box(g, w + 0.6, 1.2, d + 0.6, 120, v3Mat(C3.has), id); break;
      case 'wall': v3Box(g, w, 200, d, 0, v3Mat(C3.wall), id); break;
      case 'cloth': v3Box(g, w + 2, 201, d + 6, 0, v3Mat(C3.cloth, { roughness: 1 }), id); break;   // 입간판 위에 씌워요
      case 'rail': { const rm = v3Mat(C3.rail, { metalness: 0.3, roughness: 0.5 }); const long = w >= d, L = long ? w : d; v3Box(g, long ? w : 4, 4, long ? 4 : d, 201, rm, id);
        const n = Math.max(2, Math.round(L / 35)), hm = v3Mat('#3a3a36', { emissive: '#ffcc55', emissiveIntensity: 0.25 });
        for (let i = 0; i < n; i++){ const t = -L / 2 + L * (i + 0.5) / n; v3Box(g, 6, 10, 6, 191, hm, id, long ? t : 0, long ? 0 : t); } break; }
      case 'light': { const b = new T.Mesh(new T.SphereGeometry(7, 20, 14), v3Mat('#ffc21a', { emissive: '#ffc21a', emissiveIntensity: 0.9 })); b.position.y = 192; g.add(b);
        const hit = new T.Mesh(new T.SphereGeometry(22, 10, 8), new T.MeshBasicMaterial({ visible: false })); hit.position.y = 192; hit.userData.id = id; V3.pick.push(hit); g.add(hit);
        const c = new T.Mesh(new T.CylinderGeometry(4, w / 2, 186, 32, 1, true), new T.MeshBasicMaterial({ color: 0xffd54a, transparent: true, opacity: 0.13, depthWrite: false, side: T.DoubleSide })); c.scale.z = d / w; c.position.y = 93; g.add(c); break; }
      case 'tv': v3Box(g, w, 70, Math.max(d, 4), 100, v3Mat(C3.tv, { roughness: 0.4 }), id); break;
      case 'door': case 'exit': v3Box(g, w, 1, d, 0, v3Mat(C3[it.k]), id); break;
      case 'zone': v3Box(g, w, 0.4, d, 0, v3Mat(C3.zone, { transparent: true, opacity: 0.55 })); break;
    }
    if (has && V3.works !== false) v3PutObjs(g, it);
    V3.world.add(g); V3.groups[id] = g;
  });
  v3Mark(); v3Panel(); v3Draw();
}
function v3Mark(){
  const T = V3.T; if (V3.hl){ V3.world.remove(V3.hl); V3.hl.geometry.dispose(); V3.hl.material.dispose(); V3.hl = null; }
  const g = S.sel && V3.groups[S.sel]; if (!g) return;
  V3.hl = new T.BoxHelper(g, 0x2f8a5a); V3.world.add(V3.hl);
}
function v3Panel(){
  const el = V3.ov && V3.ov.querySelector('#v3sel'); if (!el) return;
  const it = S.sel && itemById(S.D, S.sel); if (!it){ el.hidden = true; el.innerHTML = ''; return; }
  const canRot = it.k !== 'stand' && it.k !== 'light', canTilt = !['door', 'exit', 'hang', 'light'].includes(it.k), st = stackOf(it);
  el.innerHTML = `<div class="v3-s1">${tico(it.k, 16)}<b>${esc(K[it.k].name)}${it.lab ? ' · ' + esc(it.lab) : ''}</b><span>${it.k === 'cone' ? `지름 ${Math.round(it.w)} cm · 높이 ${it.z || 180} cm` : `${Math.round(it.w)} × ${Math.round(it.h)} cm${H3TXT[it.k] ? ' · ' + H3TXT[it.k] : ''}`}</span></div>
    <div class="v3-b">${canRot ? '<button data-v3="rot" title="R 키">↻ 돌리기</button>' : ''}${canTilt ? '<button data-v3="tilt" title="Shift + R">⟳ 기울이기</button>' : ''}<button data-v3="dup">복사</button><button data-v3="del" class="red">지우기</button></div>
    ${(() => { if (!HOLDS(it.k) || !(it.ws || []).length) return ''; const os = v3Objs(it), hi = Math.max(...os.map(o => o.h)), over = it.k !== 'hang' && it.k !== 'cone' && v3Pack(os, it.w, it.h).over, guess = os.some(o => o.guess);
      return `<div class="v3-wk">${V3.edit ? '' : (it.ws || []).map(id => S.works.find(w => w.id === id)).filter(Boolean).map(w => `<span>${esc(w.t || '(제목 없음)')}</span>`).join('')}<i>오브제 ${os.length}개 · 제일 높은 것 ${r1(hi)} cm${it.k === 'cone' ? ' · 30 cm 안쪽은 트리에 걸고 큰 건 트리 아래' : ''}${it.k !== 'cone' && base3(it) >= 2 ? ` · 바닥에서 맨 위까지 ${r1(base3(it) + hi)} cm` : ''}</i>${over ? '<b>⚠ 자리보다 넓어요</b>' : ''}${guess ? '<i>흐린 것 = 크기 안 적힘 (10 cm로)</i>' : ''}</div>`; })()}
    ${V3.edit && HOLDS(it.k) ? (() => { const ws = (it.ws || []).map(id => S.works.find(w => w.id === id)).filter(Boolean);
      const opts = S.works.filter(w => !(it.ws || []).includes(w.id)).map(w => { const at = whereIs(S.D, w.id); return [at ? 1 : 0, `<option value="${esc(w.id)}">${esc(w.t || '(제목 없음)')}${at ? ' · ' + esc(placeName(S.D, at)) + '에 있음' : ' · 자리 없음'}</option>`]; }).sort((a, b) => a[0] - b[0]).map(x => x[1]).join('');
      return `<div class="v3-pl">${ws.map(w => `<div class="v3-pw"><b>${esc(w.t || '(제목 없음)')}</b><button data-v3m="${esc(w.id)}">옮기기</button><button data-v3x="${esc(w.id)}">빼기</button></div>`).join('')}${opts ? `<select data-v3add><option value="">+ 작품 ${plAct(it)}</option>${opts}</select>` : ''}</div>`; })() : ''}
    ${st.length > 1 ? `<div class="v3-st"><span>겹친 것 · 위에서부터</span>${st.map((o, i) => `<button data-v3s="${o.id}" aria-pressed="${o.id === it.id}">${tico(o.k, 14)}${esc(K[o.k].name)}<i>${i === 0 ? '맨 위' : i === st.length - 1 ? '맨 아래' : '가운데'}</i></button>`).join('')}</div>` : ''}`;
  el.hidden = false;
}
/* 63m판: [✎ 수정하기]를 안 누르면 둘러보기만 — 어디를 끌어도 돌려 보기 */
const V3TIP = { view: '끌기 = 돌려 보기 · 오른쪽 끌기 = 밀어 보기 · 휠 = 확대 · 두 번 누르기 = 그곳으로 · 키보드 W A S D 움직이기 · Q E 돌리기', edit: '수정 중 · 끌어서 옮기기 · 빈 곳 끌기 = 돌려 보기 · 같은 곳 한 번 더 = 아래 것 · Esc = 수정 끝' };
function v3Tip(){ const t = V3.ov && V3.ov.querySelector('#v3tip'); if (t) t.textContent = V3.mv ? '작품을 옮길 자리(전시대 · 테이블 · 벽 걸이 · 바닥 자리 · 트리)를 눌러요 · Esc = 그만' : V3TIP[V3.edit ? 'edit' : 'view']; }
function v3Edit(on){ V3.edit = !!on; const b = V3.ov.querySelector('[data-v3="edit"]'); if (b){ b.setAttribute('aria-pressed', V3.edit); b.textContent = V3.edit ? '✓ 수정 끝' : '✎ 수정하기'; }
  const u = V3.ov.querySelector('[data-v3="undo"]'); if (u) u.hidden = !V3.edit; V3.ov.classList.toggle('editing', V3.edit); if (!V3.edit){ S.sel = null; V3.mv = null; } v3Tip(); if (V3.T){ v3Mark(); v3Panel(); v3Draw(); } }
function v3Walk(dx, dz, dth, dr){ const o = V3.orb, k = o.r * 0.06; o.tx += (Math.cos(o.th) * dx + Math.sin(o.th) * dz) * k; o.tz += (-Math.sin(o.th) * dx + Math.cos(o.th) * dz) * k; o.th += dth; o.r = Math.max(80, Math.min(9000, o.r * (dr || 1))); v3Press(''); v3Cam(); }
function v3Select(id){ S.sel = id || null; v3Mark(); v3Panel(); v3Draw(); }
function v3Changed(){ markDirty(); v3Build(); }
function v3Act(k){
  const it = S.sel && itemById(S.D, S.sel); if (!it) return;
  if (k === 'rot'){ if (it.k === 'stand' || it.k === 'light') return; snap(); const cx = it.x + it.w / 2, cy = it.y + it.h / 2; [it.w, it.h] = [it.h, it.w]; it.x = snap10(cx - it.w / 2); it.y = snap10(cy - it.h / 2); return v3Changed(); }
  if (k === 'tilt'){ if (['door', 'exit', 'hang', 'light'].includes(it.k)) return; snap();
    if (it.r && it.r !== 45) delete it.r;
    else if (it.r){ const cx0 = it.x + it.w / 2, cy0 = it.y + it.h / 2; delete it.r; [it.w, it.h] = [it.h, it.w]; it.x = cx0 - it.w / 2; it.y = cy0 - it.h / 2; } else it.r = 45;
    return v3Changed(); }
  if (k === 'dup'){ snap(); const c = Object.assign(clone(it), { id: uid(), x: it.x + 20, y: it.y + 20 }); if (c.ws) c.ws = []; S.D.map.items.push(c); S.sel = c.id; v3Changed(); limitWarn(c.k); return; }
  if (k === 'del'){ snap(); S.D.map.items = S.D.map.items.filter(x => x.id !== it.id); S.sel = null; normalize(S.D, S.works); v3Changed(); toast('지웠어요 · ↶로 되돌릴 수 있어요'); return; }
}
function v3Click(e){
  e.stopPropagation();
  const s = e.target.closest('[data-v3s]'); if (s) return v3Select(s.dataset.v3s);
  const mv = e.target.closest('[data-v3m]'); if (mv){ V3.mv = mv.dataset.v3m; const w = S.works.find(x => x.id === V3.mv); v3Tip(); toast(`'${(w && w.t) || '작품'}' 옮길 자리를 눌러요`); return; }
  const rm = e.target.closest('[data-v3x]'); if (rm){ plMove(rm.dataset.v3x, null); toast('자리에서 뺐어요 · 작품 배치에서 다시 놓을 수 있어요'); return v3Build(); }
  const b = e.target.closest('[data-v3]'); if (!b) return; const k = b.dataset.v3;
  if (k === 'close') return close3D();
  if (k === 'share') return copyText(DG.SITE + 'view3d/?s=' + encodeURIComponent(X.exhId), S.dirty ? '링크를 복사했어요 · [저장하기]를 눌러야 바뀐 배치가 보여요' : '입체 보기 링크를 복사했어요 · 둘러보기만 돼요');   // 63q판
  if (k === 'edit') return v3Edit(!V3.edit);
  if (k === 'works'){ V3.works = V3.works === false; b.setAttribute('aria-pressed', V3.works); b.textContent = V3.works ? '작품 보이기' : '작품 숨김'; if (V3.T) v3Build(); return; }
  if (k === 'iso' || k === 'top' || k === 'eye') return v3View(k);
  if (k === 'undo'){ undo(); if (S.v3 && V3.T) v3Build(); return; }
  v3Act(k);
}
function v3Key(e){
  if (!S.v3) return;
  const k = e.key; let done = true;
  if (!V3.edit){
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    const c = e.code;
    if (k === 'Escape') close3D();
    else if (c === 'KeyW' || k === 'ArrowUp') v3Walk(0, -1, 0);
    else if (c === 'KeyS' || k === 'ArrowDown') v3Walk(0, 1, 0);
    else if (c === 'KeyA' || k === 'ArrowLeft') v3Walk(-1, 0, 0);
    else if (c === 'KeyD' || k === 'ArrowRight') v3Walk(1, 0, 0);
    else if (c === 'KeyQ') v3Walk(0, 0, 0.08);
    else if (c === 'KeyE') v3Walk(0, 0, -0.08);
    else if (k === '+' || k === '=') v3Walk(0, 0, 0, 0.85);
    else if (k === '-' || k === '_') v3Walk(0, 0, 0, 1.18);
    else return;
    e.preventDefault(); e.stopPropagation(); return;
  }
  if (k === 'Escape'){ if (V3.mv){ V3.mv = null; v3Tip(); } else if (S.sel) v3Select(null); else v3Edit(false); }
  else if ((e.metaKey || e.ctrlKey) && e.code === 'KeyZ'){ undo(); if (S.v3 && V3.T) v3Build(); }
  else if (e.metaKey || e.ctrlKey || e.altKey) done = false;
  else if (k === 'Delete' || k === 'Backspace') v3Act('del');
  else if (e.code === 'KeyR') v3Act(e.shiftKey ? 'tilt' : 'rot');
  else if (k.startsWith('Arrow') && S.sel){ const it = itemById(S.D, S.sel); if (it){ snap(); it.x += k === 'ArrowLeft' ? -10 : k === 'ArrowRight' ? 10 : 0; it.y += k === 'ArrowUp' ? -10 : k === 'ArrowDown' ? 10 : 0; v3Changed(); } }
  else done = false;
  if (done){ e.preventDefault(); e.stopPropagation(); }
}
function v3Ndc(e){ const r = V3.rd.domElement.getBoundingClientRect(); return new V3.T.Vector2(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1); }
function v3Hits(e){ V3.ray.setFromCamera(v3Ndc(e), V3.cam); const out = []; V3.ray.intersectObjects(V3.pick, false).forEach(h => { const id = h.object.userData.id; if (id && !out.includes(id)) out.push(id); }); return out; }
function v3Ground(e){ V3.ray.setFromCamera(v3Ndc(e), V3.cam); const p = new V3.T.Vector3(); return V3.ray.ray.intersectPlane(V3.gp, p) ? p : null; }
function v3Down(e){
  if (!V3.rd) return; try { V3.rd.domElement.setPointerCapture(e.pointerId); } catch(_){}
  const ids = V3.edit && e.button === 0 && !e.shiftKey ? v3Hits(e) : [];
  V3.pd = { x: e.clientX, y: e.clientY, lx: e.clientX, ly: e.clientY, pan: e.button === 2 || e.shiftKey, ids, cand: V3.mv ? null : ids.includes(S.sel) ? S.sel : ids[0], moved: false, drag: null };
}
function v3Move(e){
  const p = V3.pd; if (!p) return;
  if (!p.moved && Math.hypot(e.clientX - p.x, e.clientY - p.y) < 4) return;
  const dx = e.clientX - p.lx, dy = e.clientY - p.ly; p.lx = e.clientX; p.ly = e.clientY;
  if (!p.moved){ p.moved = true;
    if (p.cand){ const it = itemById(S.D, p.cand), g0 = v3Ground(e); if (it && g0){ if (S.sel !== it.id) v3Select(it.id); snap(); p.drag = { it, ox: it.x + it.w / 2 - g0.x, oz: it.y + it.h / 2 - g0.z }; V3.rd.domElement.style.cursor = 'grabbing'; } } }
  if (p.drag){ const g = v3Ground(e); if (!g) return; const it = p.drag.it; it.x = snap10(g.x + p.drag.ox - it.w / 2); it.y = snap10(g.z + p.drag.oz - it.h / 2);
    const grp = V3.groups[it.id]; if (grp){ grp.position.x = it.x + it.w / 2; grp.position.z = it.y + it.h / 2; } if (V3.hl) V3.hl.update(); return v3Draw(); }
  const o = V3.orb;
  if (p.pan){ const k = o.r * 0.0016; o.tx += (-Math.cos(o.th) * dx - Math.sin(o.th) * dy) * k; o.tz += (Math.sin(o.th) * dx - Math.cos(o.th) * dy) * k; }
  else { o.th -= dx * 0.006; o.ph = Math.max(0.02, Math.min(1.52, o.ph - dy * 0.006)); }
  v3Press(''); v3Cam();
}
function v3Up(){
  const p = V3.pd; V3.pd = null; if (!p || !V3.rd) return; V3.rd.domElement.style.cursor = '';
  if (p.drag){ markDirty(); v3Build(); return; }
  if (p.moved || !V3.edit) return;
  if (V3.mv){ const wid = V3.mv, tid = p.ids.find(id => { const o = itemById(S.D, id); return o && HOLDS(o.k); }); V3.mv = null; v3Tip();
    if (!tid) return toast('작품을 놓을 수 있는 자리가 아니에요 · 다시 [옮기기]를 눌러 주세요');
    const t = itemById(S.D, tid), before = K[t.k].one && (t.ws || []).filter(x => x !== wid).length; plMove(wid, tid); S.sel = tid; v3Build(); return toast(`${plTitle(S.D, t)}에 놓았어요${before ? ' · 있던 작품은 자리에서 빠졌어요' : ''}`); }
  if (!p.ids.length) return v3Select(null);
  const i = p.ids.indexOf(S.sel); v3Select(i >= 0 ? p.ids[(i + 1) % p.ids.length] : p.ids[0]);   // 같은 곳을 한 번 더 누르면 아래 것
}

const CSS = `*{box-sizing:border-box;-webkit-tap-highlight-color:transparent}
:host{display:block;margin:0;background:var(--bg);color:var(--ink);font-family:"Gothic A1","IBM Plex Sans KR","Apple SD Gothic Neo","Malgun Gothic",sans-serif;font-size:14px;line-height:1.55;word-break:keep-all;min-height:100vh;position:relative;text-align:left;color-scheme:var(--scheme)}
button,input,select,textarea{font:inherit;color:inherit}
a{color:inherit}
.top{background:var(--bg);padding:16px 22px 12px;position:sticky;top:0;z-index:20}
.top .in{max-width:880px;margin:0 auto;display:flex;align-items:center;gap:12px;font-size:11.5px;color:var(--muted)}
.top .mk{width:30px;height:26px;flex:none;cursor:pointer;background:none;border:none;padding:0}
.top .mk img{width:100%;height:100%;display:block;object-fit:contain;filter:var(--logo-filter)}
.top .ln{flex:1;height:1px;background:var(--dim);min-width:20px}
.top .ttl{white-space:nowrap}
.top .back{background:none;border:1px solid var(--line);color:var(--ink);border-radius:999px;padding:3px 12px;font-size:11.5px;cursor:pointer;flex:none}
.main{max-width:880px;margin:0 auto;padding:10px 22px 60px}
h1{font-family:"Gothic A1",sans-serif;letter-spacing:-.02em;font-size:20px;line-height:1.3;letter-spacing:-.02em;font-weight:700}
h2{font-family:"Gothic A1",sans-serif;letter-spacing:-.015em;font-size:16.5px;margin:0 0 8px;font-weight:700}
h3{font-size:14px;margin:0 0 6px}
.muted{color:var(--muted)}.small{font-size:12px}.grow{flex:1;min-width:0}.sp{flex:1}
.card{background:var(--card);border:1px solid var(--line);border-radius:10px;padding:16px;margin:0 0 14px}
.sub{border-top:1px solid var(--line);margin-top:12px;padding-top:12px}
.chip{display:inline-flex;align-items:center;gap:6px;border-radius:999px;padding:2px 10px;font-size:11.5px;font-weight:500;border:1px solid var(--line);color:var(--muted);white-space:nowrap}
.chip.on{border-color:var(--accent);color:var(--accent)}.chip.on::before{content:"";width:6px;height:6px;border-radius:50%;background:var(--accent)}
.chip.warn{border-color:var(--warm);color:var(--warm)}
.btn{display:inline-flex;align-items:center;justify-content:center;gap:8px;border:1px solid var(--dim);background:transparent;color:var(--ink);border-radius:8px;padding:10px 16px;font-weight:500;cursor:pointer;min-height:44px}
.btn.primary{background:var(--accent);border-color:var(--accent);color:var(--on-accent);font-weight:700}
.btn.ghost{border-color:var(--line)}
.btn.danger{border-color:var(--red);color:var(--red)}.btn.danger.armed{background:var(--red);color:#fff}
.btn.sm{min-height:36px;padding:6px 12px;font-size:12.5px}
.btn:disabled{opacity:.4;cursor:default}
.btn:focus-visible,.inp:focus-visible,.tl:focus-visible,.tabs button:focus-visible{outline:2px solid var(--hi);outline-offset:2px}
.row{display:flex;gap:8px;flex-wrap:wrap;align-items:center}
.stack>*+*{margin-top:12px}
label.f,span.f{display:block;font-size:11.5px;font-weight:500;margin:0 0 5px;color:var(--muted)}
label.f .inp{margin-top:5px}
.inp{width:100%;border:1px solid var(--line);border-radius:8px;padding:9px 11px;background:var(--bg);color:var(--ink);min-height:42px;font-size:15px}
.inp:focus{outline:none;border-color:var(--ink)}
.inp::placeholder{color:var(--dim)}
.inp.n{width:74px;min-height:36px;padding:5px 8px;font-size:14px}
textarea.inp{resize:vertical;line-height:1.6}
.big-ta{min-height:220px}
select.inp{appearance:auto}
.grid2{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);gap:12px}
.grid4{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:10px;align-items:end}
.atop{display:flex;align-items:center;gap:8px;flex-wrap:wrap;margin:4px 0 8px}
.status{display:flex;gap:6px;flex-wrap:wrap;align-items:center;margin:0 0 10px;min-height:36px}
.part{margin:22px 2px 8px;font-size:16px;display:flex;gap:8px;align-items:baseline}
#tab>.part:first-child{margin-top:4px}
.tabs{display:flex;gap:2px;border-bottom:1px solid var(--line);margin:0 0 14px;overflow-x:auto}
.tabs button{flex:1;border:none;background:none;padding:10px 8px 11px;font-weight:500;cursor:pointer;white-space:nowrap;color:var(--dim);border-bottom:2px solid transparent;margin-bottom:-1px}
.tabs button.on{color:var(--ink);border-bottom-color:var(--ink);font-weight:700}
.ck{display:flex;align-items:center;gap:10px;padding:7px 4px;border-radius:8px;cursor:pointer}
.ck:hover{background:var(--soft)}
.ck input{width:20px;height:20px;accent-color:var(--accent);flex:none}
.ck.sm{font-size:12.5px;padding:4px}
.ck .ld{margin-left:auto;font-size:11px;color:var(--warm);white-space:nowrap}
.radio{display:flex;gap:8px;flex-wrap:wrap}
.radio label{display:flex;align-items:center;gap:6px;border:1px solid var(--line);border-radius:8px;padding:6px 12px;cursor:pointer}
.radio label:has(input:checked){border-color:var(--accent);box-shadow:inset 0 0 0 1px var(--accent)}
.radio input{accent-color:var(--accent)}
.tools{display:flex;gap:6px;flex-wrap:wrap;margin:12px 0 10px}
/* 62c판: 전시대 · 벽 그리기 */
.card.dt{display:grid;grid-template-columns:270px minmax(0,1fr);gap:24px;align-items:start}
.dt-l{display:flex;flex-direction:column;gap:12px;position:sticky;top:64px}
.dt-sec{font-size:12px;font-weight:800;letter-spacing:.08em;color:var(--muted)}
.dt-fold{border:0;background:none;padding:0;text-align:left;cursor:pointer;font-family:inherit;display:flex;align-items:center;gap:4px;min-height:28px}
.dt-car{display:none}
.dt-step{display:flex;flex-direction:column;gap:10px}.dt-step+.dt-step{border-top:1px solid var(--line);padding-top:14px}
.dt-sec i{font-style:normal;color:var(--accent);margin-right:5px;font-size:13px}
.dt-fold{width:100%}.dt-sum{margin-left:auto;font-weight:600;letter-spacing:0;color:var(--muted);font-size:12px}.dt-car2{margin-left:6px;transition:transform .15s}
.dt-step.folded .dt-car2{transform:rotate(-90deg)}.dt-step.folded>:not(.dt-fold){display:none}
.dt-go{border:0;border-radius:12px;background:var(--accent);color:var(--on-accent);font:inherit;font-size:14px;font-weight:700;padding:11px 14px;cursor:pointer;text-align:left}
.dt-main{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px}
.dt-main .dt-big{flex-direction:column;align-items:flex-start;gap:6px;padding:10px 12px}.dt-main .dt-big .dt-ic{width:34px;height:34px}.dt-main .dt-big .dt-tx span{display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden;font-size:11.5px}
.dt-big{display:flex;align-items:center;gap:12px;width:100%;text-align:left;border:0;border-radius:18px;padding:10px 14px 10px 10px;background:var(--card);color:var(--ink);box-shadow:0 5px 16px var(--shd),0 0 0 1px var(--line);cursor:pointer;font:inherit}
.dt-big .dt-ic{flex:none;width:40px;height:40px;border-radius:12px;background:var(--soft);display:grid;place-items:center}
.dt-big .dt-tx{display:flex;flex-direction:column;gap:1px;min-width:0}.dt-big b{font-size:15px}.dt-big .dt-tx span{font-size:12px;color:var(--muted)}
.dt-big.on{background:var(--accent);color:var(--on-accent);box-shadow:0 8px 18px color-mix(in srgb,var(--accent) 35%,transparent)}.dt-big.on .dt-ic{background:rgba(255,255,255,.16)}.dt-big.on .dt-tx span{color:inherit;opacity:.8}
.dt-link{display:inline-flex;align-items:center;gap:7px;border:0;background:none;color:var(--accent);font:inherit;font-size:13.5px;font-weight:700;cursor:pointer;padding:4px 2px;align-self:flex-start;min-height:32px}
.dt-hr{height:1px;background:var(--line)}
.dt-clear{align-self:flex-start;border:0;background:none;color:var(--red);font:inherit;font-size:13px;font-weight:700;cursor:pointer;padding:6px 2px;min-height:32px}.dt-clear.arm{background:color-mix(in srgb,var(--red) 10%,transparent);border-radius:10px;padding:6px 10px}
.dt-deco{display:flex;gap:8px;flex-wrap:wrap}
.dt-chip{display:inline-flex;align-items:center;gap:6px;border:0;border-radius:999px;padding:7px 13px 7px 10px;background:var(--card);color:var(--ink);box-shadow:0 0 0 1px var(--line);font:inherit;font-size:13px;font-weight:600;cursor:pointer;min-height:34px}
.dt-chip.on{background:var(--accent);color:var(--on-accent);box-shadow:none}
.dt-r{min-width:0;display:flex;flex-direction:column;gap:10px}
.dt-room{gap:6px;flex-wrap:wrap}
#map.placing{cursor:crosshair}
svg .msel{fill:none;stroke:var(--plhi);stroke-width:2;stroke-dasharray:5 3;vector-effect:non-scaling-stroke;pointer-events:none}
#mq{fill:color-mix(in srgb,var(--plhi) 10%,transparent);stroke:var(--plhi);stroke-width:1.5;stroke-dasharray:4 3;vector-effect:non-scaling-stroke;pointer-events:none}
#ghost{fill:color-mix(in srgb,var(--accent) 14%,transparent);stroke:var(--accent);stroke-width:2;stroke-dasharray:6 4;pointer-events:none;vector-effect:non-scaling-stroke}
svg .rsz{fill:#fff;stroke:var(--plhi);stroke-width:2;vector-effect:non-scaling-stroke;cursor:nwse-resize;touch-action:none}
.placebar{position:absolute;left:50%;top:10px;transform:translateX(-50%);z-index:3;display:flex;align-items:center;gap:10px;background:var(--ink);color:var(--bg);border-radius:999px;padding:6px 6px 6px 16px;font-size:13.5px;white-space:nowrap;box-shadow:0 10px 24px rgba(0,0,0,.18)}
.placebar[hidden],.mapguide[hidden],.seltb[hidden]{display:none}
.placebar button.pb-rot{background:transparent;color:var(--bg);box-shadow:inset 0 0 0 1.5px color-mix(in srgb,var(--bg) 55%,transparent)}
.placebar button{border:0;border-radius:999px;background:var(--bg);color:var(--ink);font:inherit;font-size:12.5px;font-weight:700;padding:6px 13px;cursor:pointer;min-height:32px}
.mapguide{position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);z-index:2;pointer-events:none;background:var(--card);border-radius:20px;box-shadow:0 12px 30px rgba(30,45,38,.14);padding:18px 22px;display:flex;flex-direction:column;gap:9px;font-size:14px;color:var(--ink);max-width:calc(100% - 24px)}
.mapguide span{display:flex;gap:8px;align-items:flex-start;line-height:1.45}.mapguide i{flex:none;width:20px;height:20px;border-radius:50%;background:var(--accent);color:var(--on-accent);font-size:11px;font-style:normal;font-weight:800;display:grid;place-items:center;margin-top:1px}
.seltb{position:absolute;z-index:4;display:flex;align-items:center;flex-wrap:nowrap;background:var(--card);border-radius:14px;box-shadow:0 10px 28px rgba(30,45,38,.2),0 0 0 1px var(--line);padding:3px 4px;flex-wrap:wrap;max-width:min(580px,calc(100% - 12px))}
.seltb .tb-k{display:inline-flex;align-items:center;gap:5px;font-size:12.5px;font-weight:700;padding:0 8px 0 6px;color:var(--ink)}
.seltb .tb-t{display:inline-flex;align-items:center;gap:4px;font-size:12.5px;color:var(--muted);padding:0 6px}
.seltb i{width:1px;height:20px;background:var(--line);margin:0 2px}
.seltb button{border:0;background:none;font:inherit;font-size:13px;font-weight:700;color:var(--ink);padding:8px 10px;cursor:pointer;min-height:36px}.seltb button.red{color:var(--red)}
.tb-n{width:58px;border:0;border-radius:8px;background:var(--soft);padding:6px 6px;font:inherit;font-size:13px;font-weight:700;color:var(--ink);text-align:center}
@media (max-width:860px){ .card.dt{grid-template-columns:minmax(0,1fr);gap:12px} .dt-l{position:static} .dt-main{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:6px} .dt-big{flex-direction:column;gap:4px;padding:10px 4px 9px;text-align:center;justify-content:center} .dt-big .dt-ic{width:auto;height:auto;background:none!important} .dt-big .dt-tx span{display:none} .dt-big b{font-size:12.5px} .dt-car{display:inline} .dt-deco{display:flex} .dt-hr{display:none} }
@container (max-width:860px){ .card.dt{grid-template-columns:minmax(0,1fr);gap:12px} .dt-l{position:static} .dt-main{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:6px} .dt-big{flex-direction:column;gap:4px;padding:10px 4px 9px;text-align:center;justify-content:center} .dt-big .dt-ic{width:auto;height:auto;background:none!important} .dt-big .dt-tx span{display:none} .dt-big b{font-size:12.5px} .dt-car{display:inline} .dt-deco{display:flex} .dt-hr{display:none} }
.tl{border:1px solid var(--line);background:var(--bg);border-radius:999px;padding:6px 12px;font-size:12.5px;cursor:pointer;min-height:34px}
.tl:hover{border-color:var(--ink)}
.tl[aria-expanded="true"]{background:var(--soft);border-color:var(--ink)}
.mapwrap{position:relative}
.mapbox{overflow:auto;max-height:68vh;border:1px solid var(--line);border-radius:8px;background:var(--bg);-webkit-overflow-scrolling:touch}
.mapbox svg{display:block;touch-action:pan-x pan-y;user-select:none;-webkit-user-select:none}
.zoom{position:absolute;right:8px;top:8px;z-index:2;display:flex;background:var(--card);border:1px solid var(--line);border-radius:8px;overflow:hidden;box-shadow:0 1px 4px rgba(0,0,0,.08)}
.zoom button{border:none;background:none;min-width:36px;height:34px;cursor:pointer;font-size:15px;padding:0 8px}
.zoom button+button{border-left:1px solid var(--line)}
.zoom button[data-z="0"]{font-size:11.5px}
svg .floor{fill:var(--card);stroke:var(--ink)}
svg .grid{stroke:var(--line)}
svg .zone{fill:var(--soft);stroke:var(--dim);fill-opacity:.6}
svg .zl{fill:var(--muted);font-weight:600}
.tb-tilt{display:inline-flex;gap:2px}.tb-tilt button{min-width:34px;font-size:16px}.tb-tilt button[aria-pressed="true"]{background:var(--accent);color:var(--on-accent)}
svg .wall{fill:#a9b0ac}svg .lgt{fill:#ffd54a;fill-opacity:.22;stroke:#e0a400}svg .lgd{fill:#ffc21a;stroke:#fff}svg .lgl{fill:#9a7000;font-weight:700;font-family:sans-serif}svg .rail{fill:#c99700}
svg .cloth{fill:var(--ink)}
svg .cust{fill:#fff0da;stroke:none}svg .cust.focus{stroke:var(--plhi);stroke-width:6px;vector-effect:non-scaling-stroke}svg .cust.drop{stroke:var(--plhi)!important;stroke-width:8px!important;vector-effect:non-scaling-stroke}svg .cl{fill:#a0601a;font-weight:800;font-family:inherit}svg .cic{fill:none;stroke:#a0601a;stroke-width:1.8;stroke-linejoin:round;stroke-linecap:round}
svg .fdot{fill:#a9b5ae}svg .cone-top{fill:none;stroke:var(--dim);pointer-events:none}svg .hold.cone.has+.cone-top{stroke:var(--ink)}
svg .door{fill:var(--accent)}svg .door.exit{fill:color-mix(in srgb,var(--ink) 38%,var(--bg))}
svg .dl{fill:var(--ink);font-weight:700}
svg .tx{fill:var(--muted);font-weight:500}
svg .hold{fill:var(--bg);stroke:var(--dim)}svg .hold.has{stroke:var(--ink);fill:var(--soft)}
svg .empty{fill:var(--dim)}
svg .route{stroke:var(--accent);opacity:.75;stroke-linecap:round}
svg .arw{fill:var(--accent)}
svg .badge circle{fill:var(--accent)}svg .badge text{fill:var(--on-accent);font-weight:700;font-family:"IBM Plex Sans KR",sans-serif}
svg .picked{fill:none;stroke:var(--warm);stroke-width:6}
svg .selbox{fill:none;stroke:var(--warm)}
svg .hit{fill:transparent;cursor:pointer}svg .hit.sel{cursor:move;touch-action:none}
svg .hold.hang{fill:var(--line);stroke:none}svg .hold.hang.has{fill:var(--hang)}svg .hold.floor{fill:#fff;stroke:#a9b5ae;stroke-width:2.2px;stroke-dasharray:.1 6;stroke-linecap:round;vector-effect:non-scaling-stroke}svg .hold.floor.has{fill:color-mix(in srgb,var(--accent) 12%,#fff);stroke:var(--accent)}svg .tv{fill:var(--ink)}
.lg-fl{display:inline-block;width:12px;height:12px;border-radius:50%;border:2px dotted var(--ink)}svg .hold.focus{stroke:var(--plhi);stroke-width:6}svg .hold.hang.focus{fill:var(--plhi)}
.main.wide{max-width:1180px}
.pl-k{font-size:12px;font-weight:800;letter-spacing:.12em;color:var(--accent)}
.pl-draw{border-radius:999px;background:var(--card);border-color:transparent;box-shadow:0 5px 16px var(--shd)}
/* 62f판: PC는 왼쪽 사이드바(작품 목록) + 오른쪽 큰 지도 — 전시대 · 벽 그리기와 같은 틀 */
.pl{display:grid;grid-template-columns:330px minmax(0,1fr);grid-template-areas:'side map' 'side placed';gap:24px;align-items:start;margin-top:6px;background:var(--card);border-radius:24px;padding:20px;box-shadow:0 8px 26px var(--shd),0 0 0 1px var(--line)}
.pl-l{grid-area:map;min-width:0}
.pl-p{grid-area:placed;display:flex;flex-direction:column;gap:9px;min-width:0}.pl-gs{display:grid;grid-template-columns:repeat(auto-fill,minmax(260px,1fr));gap:12px;align-items:start}.pl-g{display:flex;flex-direction:column;gap:8px;min-width:0}
.pl-mapc{background:var(--card);border-radius:22px;padding:12px;box-shadow:0 8px 24px var(--shd)}
#plmap{display:block;width:100%;height:auto}
.pl-leg{display:flex;gap:14px;flex-wrap:wrap;font-size:12px;color:var(--muted);margin:12px 4px 0}.pl-leg span{display:inline-flex;align-items:center;gap:6px}
.lg-st{display:inline-block;width:12px;height:12px;border-radius:3px;background:var(--soft);box-shadow:inset 0 0 0 1.2px var(--ink)}.lg-hg{display:inline-block;width:18px;height:5px;border-radius:3px;background:var(--hang)}
.lg-no{display:inline-grid;place-items:center;width:15px;height:15px;border-radius:50%;background:var(--accent);color:var(--on-accent);font-size:9px;font-style:normal;font-weight:800}
.pl-r{grid-area:side;position:sticky;top:64px;display:flex;flex-direction:column;gap:9px;min-width:0;max-height:calc(100vh - 90px);overflow:auto;padding:2px 6px 10px 2px;margin:-2px}
.pl .pl-row{box-shadow:0 4px 14px var(--shd),0 0 0 1px var(--line)}
.pl-mapc svg .hold{fill:#fff}.pl-mapc svg .hold.has{fill:color-mix(in srgb,var(--accent) 42%,#fff);stroke:var(--accent)}.pl-mapc svg .hold.hang.has{fill:var(--accent);stroke:var(--accent)}.pl-mapc svg .cust.has{fill:#f7c98a}
.lg-rl{display:inline-block;width:16px;height:5px;border-radius:3px;background:#c99700;vertical-align:middle}.lg-lt{display:inline-block;width:12px;height:12px;border-radius:50%;background:#ffe58a;border:1.5px solid #e0a400}.lg-has{display:inline-block;width:12px;height:12px;border-radius:3px;background:color-mix(in srgb,var(--accent) 42%,#fff);border:1.5px solid var(--accent)}
.pl .pl-mapc{background:color-mix(in srgb,var(--soft) 30%,var(--bg));box-shadow:inset 0 0 0 1px var(--line)}
.pl-prog{display:flex;align-items:center;gap:6px;min-height:28px}.pl-prog>b{font-size:17px}
.pl-bar{flex:1;height:8px;border-radius:4px;background:var(--line);margin:0 10px 0 8px;min-width:40px}.pl-bar i{display:block;height:100%;border-radius:4px;background:var(--accent);position:relative;min-width:8px}
.pl-bar i::after{content:"";position:absolute;right:-8px;top:50%;width:16px;height:16px;margin-top:-8px;border-radius:50%;background:var(--card);box-shadow:0 0 0 3px var(--accent),0 2px 6px rgba(0,0,0,.15)}
.pl-left,.pl-hi{color:var(--plhi);font-weight:700}.pl-left{font-size:12.5px}.pl-done{color:var(--accent);font-weight:700;font-size:12.5px}
.pl-sz{display:block;margin-top:2px;font-size:12px;font-weight:600;color:var(--accent);line-height:1.45}
.dt-ord h2{font-size:17px}.dt-ord .olist{max-height:calc(100vh - 260px);overflow:auto}
@media (max-width:860px){ .dt.ord .dt-r{order:-1} }
.pl-sort{display:flex;flex-wrap:wrap;gap:6px;margin:2px 2px 0}.pl-sort button{border:0;background:var(--card);box-shadow:0 0 0 1px var(--line);border-radius:999px;padding:6px 12px;font:inherit;font-size:12.5px;font-weight:700;color:var(--muted);cursor:pointer}.pl-sort button[aria-pressed="true"]{background:var(--accent);color:var(--on-accent,#fff);box-shadow:none}
.pl-sec{display:flex;align-items:center;gap:8px;font-size:12px;font-weight:800;letter-spacing:.08em;color:var(--muted);margin:12px 4px 0}.pl-sec.hi{color:var(--plhi)}.pl-sub{font-weight:500;letter-spacing:0}
.pl-row{display:flex;align-items:center;gap:11px;background:var(--card);border-radius:18px;padding:10px 12px;box-shadow:0 5px 16px var(--shd)}
.pl-row .grow b,.pl-opt .grow b{display:block;font-size:14.5px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.pl-row .grow .muted,.pl-opt .grow .muted{display:block}
.pl-tile{flex:none;width:38px;height:38px;border-radius:11px;display:grid;place-items:center;font-weight:800;font-size:18px;line-height:1}
.pl-tile.t0{background:#e3eee7;color:#4f6b5d}.pl-tile.t1{background:#e6eaf0;color:#56657a}.pl-tile.t2{background:#edf1ee;color:#6f7f75}
.pl-chip{flex:none;border:0;border-radius:999px;padding:6px 12px;font-size:12px;font-weight:700;background:var(--soft);color:var(--accent);cursor:pointer;min-height:32px;white-space:nowrap}
.pl-chip.hi{background:none;color:var(--plhi);border:1.5px dashed var(--plhi)}.pl-chip.red{background:none;color:var(--red)}
.pl-gh{display:flex;align-items:center;gap:9px;margin:10px 4px 0}.pl-gh b{font-size:15px}
.pl-no{flex:none;width:28px;height:28px;border-radius:50%;background:var(--accent);color:var(--on-accent);font-weight:800;font-size:13px;display:grid;place-items:center}.pl-no.off{background:var(--line);color:var(--muted)}
.pl-add{border:0;background:none;color:var(--accent);font-weight:700;font-size:12.5px;cursor:pointer;padding:6px 4px;min-height:32px;white-space:nowrap}
.pl-emp{display:flex;align-items:center;gap:9px;border:1.5px dashed var(--line);border-radius:18px;padding:9px 12px;margin-top:6px}
.pl-sheet{position:fixed;inset:0;z-index:60}.pl-sheet[hidden]{display:none}.pl-bd{position:absolute;inset:0;background:rgba(20,26,23,.35);animation:plf .15s}
.pl-sh{position:absolute;left:0;right:0;bottom:0;margin:0 auto;max-width:520px;max-height:80vh;display:flex;flex-direction:column;background:var(--bg);border-radius:24px 24px 0 0;box-shadow:0 -12px 34px rgba(0,0,0,.18);padding:8px 16px calc(16px + env(safe-area-inset-bottom));animation:plu .18s ease-out}
@keyframes plu{from{transform:translateY(24px);opacity:.4}}@keyframes plf{from{opacity:0}}
.pl-grip{display:block;width:38px;height:4px;border-radius:2px;background:var(--line);margin:0 auto 10px}
.pl-shh{display:flex;align-items:center;gap:10px;margin:0 2px 10px}.pl-shh b{display:block;font-size:16px}
.pl-x{flex:none;border:0;background:none;font-size:16px;color:var(--muted);cursor:pointer;width:40px;height:40px}
.pl-shb{overflow:auto;display:flex;flex-direction:column;gap:8px;padding:2px 2px 6px}
.pl-opt{display:flex;align-items:center;gap:10px;width:100%;text-align:left;border:0;background:var(--card);border-radius:16px;padding:10px 12px;box-shadow:0 4px 14px var(--shd);cursor:pointer;color:var(--ink);min-height:50px;font:inherit}
.pl-opt.on{opacity:.5;cursor:default}.pl-opt.out{justify-content:center;color:var(--red);font-weight:700;box-shadow:none;background:none}
.pl-wide{width:100%;margin-top:4px;border-radius:16px}
.pl-none{text-align:center;padding:28px 18px}
.pl-no.ic{background:var(--soft,#eef2ef);color:var(--ink)}
.pl-next{display:flex;align-items:center;gap:12px;margin-top:14px;padding:14px 16px;border-radius:18px;background:color-mix(in srgb,var(--accent) 8%,var(--card));}.pl-next .grow b{display:block;font-size:14px}.pl-next .grow .muted{display:block}
.pl-more{width:100%;text-align:left;background:none;cursor:pointer;color:var(--ink);font:inherit}
.pl-drag{cursor:grab;-webkit-user-select:none;user-select:none;-webkit-touch-callout:none;transition:box-shadow .12s,transform .12s}
.pl-drag:hover{box-shadow:0 8px 22px var(--shd),0 0 0 1px var(--line)}
.pl-drag.todo{box-shadow:0 5px 16px var(--shd),inset 0 0 0 1.5px color-mix(in srgb,var(--plhi) 45%,transparent)}
.pl-drag.picked{box-shadow:0 0 0 2.5px var(--plhi),0 8px 20px var(--shd)}
.pl-drag.lifted{opacity:.35}
.pl-hd{flex:none;color:var(--muted);font-size:18px;letter-spacing:-2px;padding:0 2px}
.pl-tip{margin:4px 4px 0;font-size:12.5px;color:var(--muted)}
.pl-out{display:flex;flex-direction:column;gap:9px;border-radius:20px;transition:background .12s}
.pl-out.drop{background:color-mix(in srgb,var(--plhi) 10%,transparent);outline:2px dashed var(--plhi);outline-offset:4px}
.pl-gh.drop,.pl-emp.drop{background:color-mix(in srgb,var(--plhi) 12%,transparent);border-radius:14px;outline:2px solid var(--plhi)}
svg .hold.drop{stroke:var(--plhi)!important;stroke-width:8!important;fill:color-mix(in srgb,var(--plhi) 25%,transparent)!important}
.pl-ghost{position:fixed;left:0;top:0;z-index:90;pointer-events:none;display:flex;align-items:center;gap:9px;background:var(--card);border-radius:16px;padding:8px 14px 8px 8px;box-shadow:0 16px 36px rgba(20,30,25,.28);max-width:260px;font-size:14px}
.pl-ghost b{white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.pl-mapc{position:relative}
.pl-pickbar{position:absolute;left:50%;top:10px;transform:translateX(-50%);z-index:2;display:flex;align-items:center;gap:10px;background:var(--ink);color:var(--bg);border-radius:999px;padding:5px 5px 5px 14px;font-size:13px;white-space:nowrap;max-width:calc(100% - 20px);overflow:hidden}
.pl-pickbar button{border:0;border-radius:999px;background:var(--bg);color:var(--ink);font:inherit;font-size:12px;font-weight:700;padding:5px 12px;cursor:pointer}

.pl-more b{white-space:nowrap}.pl-more .muted{min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.main.wide .sbar{max-width:440px}
@media (min-width:900px){ .pl-sh{bottom:auto;top:50%;transform:translateY(-50%);border-radius:24px;animation:plf .15s;padding-top:16px} .pl-grip{display:none} }
@media (max-width:860px){ .pl{grid-template-columns:minmax(0,1fr);grid-template-areas:'map' 'side' 'placed';gap:12px;padding:0;background:none;box-shadow:none} .pl-l{position:sticky;top:56px;z-index:5;background:var(--bg);padding-bottom:6px} .pl-r{position:static;max-height:none;overflow:visible} .pl-gs{display:flex;flex-direction:column} }@container (max-width:860px){ .pl{grid-template-columns:minmax(0,1fr);grid-template-areas:'map' 'side' 'placed';gap:12px;padding:0;background:none;box-shadow:none} .pl-l{position:sticky;top:56px;z-index:5;background:var(--bg);padding-bottom:6px} .pl-r{position:static;max-height:none;overflow:visible} .pl-gs{display:flex;flex-direction:column} }
.stk{display:flex;flex-wrap:wrap;gap:6px;margin-top:6px}.stk button{display:inline-flex;align-items:center;gap:6px;border:1px solid var(--line);background:var(--bg);border-radius:10px;padding:8px 12px;font:inherit;font-size:13px;cursor:pointer;color:var(--ink)}.stk button i{font-style:normal;font-size:11px;color:var(--muted)}.stk button[aria-pressed="true"]{border-color:var(--accent);background:color-mix(in srgb,var(--accent) 14%,var(--bg))}
.v3open{font:inherit;font-size:13px;font-weight:600;border:1px solid var(--accent);color:var(--accent);background:var(--bg);border-radius:9px;padding:7px 12px;cursor:pointer}
.v3{position:fixed;inset:0;z-index:70;background:var(--bg);display:flex;flex-direction:column}
.v3-top{display:flex;align-items:center;gap:10px;padding:10px 16px;border-bottom:1px solid var(--line);background:var(--card);flex-wrap:wrap}.v3-top b{font-size:15px}.v3-h{font-size:12px;color:var(--muted)}.v3-top .sp{flex:1}
.v3 button{font:inherit;font-size:13px;border:1px solid var(--line);background:var(--bg);color:var(--ink);border-radius:9px;padding:7px 12px;cursor:pointer;display:inline-flex;align-items:center;gap:5px}
.v3 button[aria-pressed="true"]{background:var(--accent);color:var(--on-accent);border-color:var(--accent)}.v3-vw{display:inline-flex;gap:4px}
.v3 .v3-x{background:var(--ink);color:var(--bg);border-color:var(--ink)}.v3 button.red{color:#b3402f}
.v3-cv{flex:1;position:relative;min-height:0;overflow:hidden}.v3-cv canvas{display:block;width:100%;height:100%;cursor:grab}.v3-cv canvas:active{cursor:grabbing}.v3.editing .v3-cv canvas{cursor:default}.v3 .v3-ed{font-weight:700}.v3.editing .v3-top{background:color-mix(in srgb,var(--accent) 10%,var(--card))}
.v3-load{position:absolute;inset:0;display:grid;place-items:center;color:var(--muted);margin:0}
.v3-sel{position:absolute;left:16px;bottom:44px;background:var(--card);border-radius:14px;box-shadow:0 10px 30px rgba(20,30,25,.18);padding:12px 14px;display:flex;flex-direction:column;gap:9px;max-width:440px}.v3-sel[hidden]{display:none}
.v3-s1{display:flex;align-items:center;gap:8px;flex-wrap:wrap}.v3-s1 span{font-size:12px;color:var(--muted)}.v3-b{display:flex;gap:6px;flex-wrap:wrap}
.v3-wk{display:flex;flex-wrap:wrap;gap:4px 10px;font-size:13px}.v3-wk span{font-weight:600}.v3-wk i{font-style:normal;color:var(--muted);font-size:12px;width:100%}.v3-wk b{color:#b3402f;font-size:12px;width:100%}
.v3-pl{display:flex;flex-direction:column;gap:6px}.v3-pw{display:flex;align-items:center;gap:6px}.v3-pw b{flex:1;font-size:13px}.v3 .v3-pw button{padding:5px 10px;font-size:12px}.v3-pl select{font:inherit;font-size:13px;border:1px solid var(--line);border-radius:9px;padding:7px 10px;background:var(--bg);color:var(--ink)}
.v3-st{display:flex;gap:6px;flex-wrap:wrap;align-items:center}.v3-st>span{font-size:12px;color:var(--muted);width:100%}.v3-st i{font-style:normal;font-size:11px;opacity:.7}
.v3-tip{position:absolute;left:0;right:0;bottom:0;margin:0;padding:10px 16px;font-size:12px;color:var(--muted);text-align:center;pointer-events:none}
.nudge>div{display:flex;gap:4px}
.nudge button{flex:1;min-height:42px;border:1px solid var(--line);background:var(--bg);border-radius:8px;cursor:pointer}
.sws{display:inline-flex;gap:3px;vertical-align:-2px}.swc{width:14px;height:14px;border-radius:50%;border:1px solid var(--line);display:inline-block}
.sec{border-top:1px solid var(--line);padding:12px 0 2px;margin-top:12px}.sec>*+*{margin-top:8px}
.sec .sect{flex:1;min-width:160px;font-weight:700}.sec .secat{width:auto;flex:none}
.sec .mv{display:flex;gap:4px}.sec .mv button{min-width:36px;height:40px;border:1px solid var(--line);background:var(--bg);border-radius:8px;cursor:pointer;padding:0 8px}.sec .mv button:disabled{opacity:.3}.sec .mv button.armed{background:var(--red);color:#fff;border-color:var(--red)}
.lfwrap{position:fixed;inset:0;z-index:55;background:rgba(10,14,12,.6);display:flex;flex-direction:column;padding:12px}
.lfwrap[hidden]{display:none}
.lfbar{display:flex;align-items:center;gap:10px;background:var(--card);border-radius:10px;padding:8px 10px 8px 14px;margin:0 auto 10px;width:min(1100px,100%);flex-wrap:wrap}
.lfframe{flex:1;width:min(1100px,100%);margin:0 auto;border-radius:10px;overflow:hidden;background:#8a8f88}.lfframe iframe{width:100%;height:100%;border:0;display:block}
.tips{margin:0;padding-left:18px}
.duo2{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);gap:14px}.duo2>.card{display:flex;flex-direction:column}
@media (max-width:560px){.duo2{grid-template-columns:minmax(0,1fr)}}@container (max-width:560px){.duo2{grid-template-columns:minmax(0,1fr)}}
.cov{border-radius:10px;padding:22px 20px;background:var(--soft);text-align:center;max-width:420px;margin:0 auto}
.covk{font-size:12px;color:var(--muted)}.covt{font-family:"Gowun Batang",serif;font-size:34px;font-weight:700;line-height:1.1;margin-top:10px}.covs{margin-top:6px;color:var(--muted);font-size:13px}
.covti{display:block;width:88%;margin:12px auto 0}.covd{white-space:pre-line;margin-top:14px;font-size:12.5px;line-height:1.6}
.sgrp{margin-top:10px}.sgrp:first-child{margin-top:2px}.sgh{font-weight:700;font-size:14px;margin:0 0 2px;padding-top:8px;border-top:1px dashed var(--line)}.sgrp:first-child .sgh{border-top:0;padding-top:0}.sadd{display:flex;gap:6px;flex-wrap:wrap;margin-top:6px}
.sphint{margin:-4px 2px 4px;line-height:1.6}.sphint .warn,[data-spn] .warn{color:#b5553a;font-weight:700}
.grpck{display:inline-flex;gap:6px;align-items:center;margin-top:6px;font-size:13.5px;cursor:pointer}.grpck input{margin:0}
.srow{display:grid;grid-template-columns:84px minmax(0,1fr) auto;gap:8px;align-items:center;margin-top:6px}.srow .sr0{margin:0}.srow .sr0 .inp{min-height:38px;font-size:13px;padding:6px 8px}
.prevrow{align-items:center}
details.fixed>summary{cursor:pointer;color:var(--ink);font-size:14px;padding:0}
.fx{border-top:1px solid var(--line);padding-top:10px;margin-top:10px;display:flex;flex-direction:column;gap:2px}
.dayrow{flex-wrap:wrap}.dayrow .inp{width:auto;min-height:40px;font-size:14px;padding:6px 10px}.dayrow .tm{width:112px}.dayrow .dl{min-width:62px}.dayrow .evn{width:110px}
.secw{margin-top:6px}.secw .ck{padding:2px 4px}.tips li{margin:2px 0}
.wpick{max-height:300px;overflow:auto;border:1px solid var(--line);border-radius:8px;padding:4px}
.olist{list-style:none;margin:8px 0 0;padding:0;counter-reset:o}
.olist li{display:flex;align-items:center;gap:10px;padding:8px 0;border-top:1px solid var(--line)}
.olist li.sel{background:var(--soft);border-radius:8px}
.olist .no{width:28px;height:28px;border-radius:50%;background:var(--accent);color:var(--on-accent);display:flex;align-items:center;justify-content:center;font-weight:700;font-size:12.5px;flex:none}
.olist .lk{flex:1;min-width:0;text-align:left;background:none;border:none;padding:0;cursor:pointer;display:flex;flex-direction:column}
.olist .lk .small{white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.olist .mv{display:flex;gap:4px}
.olist .mv button{width:36px;height:36px;border:1px solid var(--line);background:var(--bg);border-radius:8px;cursor:pointer}
.olist .mv button:disabled{opacity:.3}
ol.olist:not(:has(.no)) li::before{counter-increment:o;content:counter(o);width:26px;height:26px;border-radius:50%;background:var(--warm);color:#fff;display:flex;align-items:center;justify-content:center;font-weight:700;font-size:12px}
.wcard .wt{font-size:15px}
.wcard .place{width:auto;max-width:48%;min-height:38px;font-size:13px;padding:5px 8px}
.objs{margin-top:8px;color:var(--muted)}
.desc{white-space:pre-wrap;margin:6px 0 0;font-size:13px}
details>summary{cursor:pointer;color:var(--muted);font-size:12.5px;padding:6px 0 0}
.qrrow{display:flex;gap:18px;align-items:flex-start;flex-wrap:wrap}
.qrrow>.stack{min-width:220px}
.qr{width:196px;height:196px;background:#fff;padding:8px;border-radius:8px;border:1px solid var(--line);flex:none;display:flex;align-items:center;justify-content:center;font-size:12px;color:#5b665e;text-align:center}
.qr img,.qr canvas{width:180px!important;height:180px!important}
.url{font-size:12.5px;word-break:break-all;background:var(--bg);border:1px solid var(--line);border-radius:8px;padding:8px 10px}
.toast{position:fixed;left:50%;bottom:24px;transform:translateX(-50%) translateY(20px);background:var(--ink);color:var(--bg);padding:11px 18px;border-radius:10px;font-size:13px;font-weight:500;opacity:0;transition:.2s;pointer-events:none;z-index:80;max-width:90vw;text-align:center}
.toast.show{opacity:1;transform:translateX(-50%) translateY(0)}
.pvwrap{position:fixed;inset:0;z-index:50;background:rgba(10,14,12,.55);display:flex;flex-direction:column;align-items:center;padding:12px}
.pvwrap[hidden]{display:none}
.pvbar{display:flex;align-items:center;gap:10px;background:var(--card);border-radius:10px;padding:8px 10px 8px 14px;width:min(430px,100%);margin-bottom:10px;flex-wrap:wrap}
.pvphone{flex:1;width:min(430px,100%);border-radius:18px;overflow:hidden;background:#fff;box-shadow:0 10px 40px rgba(0,0,0,.3)}
.pvphone iframe{width:100%;height:100%;border:0;display:block}
@media (max-width:560px){ .grid2{grid-template-columns:minmax(0,1fr)} .grid4{grid-template-columns:repeat(2,minmax(0,1fr))} .main{padding:8px 16px 60px} .top{padding:14px 16px 10px} .wcard .place{max-width:100%;width:100%} }@container (max-width:560px){ .grid2{grid-template-columns:minmax(0,1fr)} .grid4{grid-template-columns:repeat(2,minmax(0,1fr))} .main{padding:8px 16px 60px} .top{padding:14px 16px 10px} .wcard .place{max-width:100%;width:100%} }
@media (prefers-reduced-motion:reduce){ *{transition:none!important} }
/* 59판(리뉴얼): 탭을 단계 줄로 */
.tabs.hsteps{border-bottom:0;gap:0;margin:6px -4px 16px;overflow:visible}
.tabs.hsteps button{flex:1;min-width:0;position:relative;display:flex;flex-direction:column;align-items:center;gap:6px;padding:0 2px 4px;border:0;border-bottom:0;margin:0;background:none;font-size:12px;white-space:normal;text-align:center;color:var(--muted);cursor:pointer;line-height:1.3}
.tabs.hsteps button::before,.tabs.hsteps button::after{content:"";position:absolute;top:15px;height:3px;background:var(--line)}
.tabs.hsteps button::before{left:0;right:50%}.tabs.hsteps button::after{left:50%;right:0}
.tabs.hsteps button:first-child::before,.tabs.hsteps button:last-child::after{display:none}
.tabs.hsteps .c{position:relative;z-index:1;width:32px;height:32px;box-sizing:border-box;border-radius:50%;border:2px solid var(--line);background:var(--card,var(--bg));display:flex;align-items:center;justify-content:center;font-weight:700;font-size:14px}
.tabs.hsteps button.on .c{border-color:var(--accent);color:var(--accent);box-shadow:0 0 0 4px color-mix(in srgb,var(--accent) 22%,transparent)}
.tabs.hsteps button.on{color:var(--ink);font-weight:700}
.tabs.hsteps button,.tabs.hsteps button.on{background:none!important;border:0!important;border-radius:0!important;box-shadow:none!important;padding:0 2px 4px!important;outline-offset:2px}
.tabs.hsteps button.on .c{background:var(--card,var(--bg))}
.tabs.hsteps .hsl{display:block;line-height:1.3}
[hidden]{display:none!important}
/* 59판(리뉴얼): 아래 저장 줄 · 단계 숫자 · PC 권장 */
#savebar{position:sticky;bottom:14px;z-index:30;margin-top:8px}
.sbar{display:flex;align-items:center;gap:8px;max-width:min(520px,calc(100% - 70px));background:var(--card,var(--bg));border:1px solid var(--line);border-radius:14px;padding:10px 12px 10px 16px;box-shadow:0 8px 24px rgba(20,24,22,.14);font-size:13px}
.sbar .grow,.pcnote .grow{flex:1;min-width:0}
.schedro{display:flex;align-items:center;gap:10px;border:1px solid var(--line);border-radius:12px;padding:12px 14px;font-size:14px;line-height:1.5}
.schedro .grow{flex:1;min-width:0}
.sched-ed{display:flex;flex-direction:column;gap:10px;border:1px solid var(--line);border-radius:12px;padding:12px}
.sed-row{display:grid;grid-template-columns:minmax(0,1fr) auto minmax(0,1fr) auto;gap:6px;align-items:center;padding-bottom:8px;border-bottom:1px solid var(--line)}
.sed-row .sed-d{grid-area:1/1/2/4}.sed-row>button{grid-area:1/4/2/5}.sed-row input[data-k="o"]{grid-area:2/1}.sed-row>span{grid-area:2/2}.sed-row input[data-k="c"]{grid-area:2/3}
.sed-row .inp{min-width:0;width:100%}
.pcnote{display:flex;align-items:center;gap:10px;border:1px dashed var(--line);border-radius:12px;padding:10px 12px;margin:0 0 12px;font-size:13px}`;
})();
