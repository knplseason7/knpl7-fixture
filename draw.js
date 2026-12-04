/* KNPL-7 Pool Draw stage: picker wheel → team reveal (pool, number, match days) → Day 3 ground card lot → posters → publish to the fixture.
   The draw runs in this browser (saved after every pick, so a refresh resumes it). Publishing writes the pools and the Day 3 lot to the
   fixture backend and freezes them; after that the simulator shows only the pools and this page shows the final pools. */
(function () {
  'use strict';
  const CFG = window.KNPL_CONFIG || {}, KE = window.KE, CORE = window.KNPL_CORE || {};
  const $ = id => document.getElementById(id);
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const RND = () => { const a = new Uint32Array(1); crypto.getRandomValues(a); return a[0] / 4294967296; };
  const DEMO = /[?&]demo=1\b/.test(location.search);   // rehearsal: never reads or writes the fixture backend
  const LSK = DEMO ? 'knpl7_pooldraw_demo' : 'knpl7_pooldraw_v1', SSK = 'knpl7_draw_sess';
  const DAYS = { A: [['THU', '11 FEB'], ['SAT', '13 FEB'], ['SUN', '14 FEB']], B: [['FRI', '12 FEB'], ['SAT', '13 FEB'], ['SUN', '14 FEB']] };
  const GROUNDS = ['FISAT', 'Boundary Grounds'];
  const PHOTO = id => '/knpl7/spa/p/' + id + '.jpg';
  const LOGO = id => 'assets/teams/' + id + '.png?v=3';
  let S = null, session = null, AUTH = { codeRequired: false }, view = 'draw', published = false, pending = null;
  let D = KE.newState();
  const team = id => D.teams.find(t => t.id === id) || { id, name: id, c1: '#5a1a2a', c2: '#3B0F1A' };
  const toast = (m, ms) => { const t = $('toast'); t.textContent = m; t.classList.add('on'); clearTimeout(t._h); t._h = setTimeout(() => t.classList.remove('on'), ms || 3200); };

  /* ---------- fit the 1600×900 stage to any screen ---------- */
  function fit() { const s = Math.min(innerWidth / 1600, innerHeight / 900), st = $('stage'); st.style.transform = `scale(${s})`; st.style.left = (innerWidth - 1600 * s) / 2 + 'px'; st.style.top = (innerHeight - 900 * s) / 2 + 'px'; }
  addEventListener('resize', fit);

  /* ---------- images ---------- */
  const IMG = {};
  function img(src) { if (!IMG[src]) { IMG[src] = new Promise(res => { const i = new Image(); i.onload = () => res(i); i.onerror = () => res(null); i.src = src; }); } return IMG[src]; }
  const logos = {};
  KE.TEAMS.forEach(t => img(LOGO(t.id)).then(i => { logos[t.id] = i; drawWheel(); }));

  /* ---------- local draw state ---------- */
  function saveLocal() { try { localStorage.setItem(LSK, JSON.stringify({ groups: D.groups, draw: D.draw, d3: D.lot.d3 || null })); } catch (e) {} }
  function loadLocal() { try { const x = JSON.parse(localStorage.getItem(LSK)); if (x && x.draw) { D.groups = x.groups; D.draw = x.draw; D.lot.d3 = x.d3; } } catch (e) {} }
  const placed = () => D.groups.A.filter(Boolean).length + D.groups.B.filter(Boolean).length;
  const posOf = g => (D.draw.pos ? D.draw.pos[g] : D.groups[g]) || [];
  const remaining = () => D.teams.map(t => t.id).filter(id => !D.groups.A.includes(id) && !D.groups.B.includes(id));

  /* ---------- pools panel ---------- */
  function poolsHTML(fresh) {
    return ['A', 'B'].map(g => {
      const pos = posOf(g), d3 = D.lot.d3, gr = d3 ? (d3 === g ? 0 : 1) : null;
      const rows = Array.from({ length: 8 }, (_, i) => { const id = pos[i]; if (!id) return `<div class="slot"><span class="n">${i + 1}</span></div>`;
        const t = team(id), c = CORE[id]; return `<div class="slot f${fresh === id ? ' new' : ''}"><span class="n">${i + 1}</span><img src="${LOGO(id)}" alt=""><div class="t"><b>${esc(t.name)}</b><small>${c ? 'Owner: ' + esc(c.own[1]) : ''}</small></div></div>`; }).join('');
      return `<div class="pool"><div class="ph"><h2>POOL ${g}</h2><div class="gl">${pos.filter(Boolean).length} of 8 teams</div></div>
        <div class="dates">${DAYS[g].map(d => `<span><small>${d[0]}</small>${d[1]}</span>`).join('')}<em>2027</em></div>
        ${gr != null ? `<div class="d3chip" style="background:${gr ? 'var(--bnd)' : 'var(--fis)'}">Day 3 · Sat 13 Feb · all matches at ${GROUNDS[gr]}</div>` : ''}
        <div class="slots">${rows}</div></div>`;
    }).join('');
  }

  /* ---------- wheel ---------- */
  let rot = 0, spinning = false;
  const lum = hex => { const n = parseInt(hex.slice(1), 16), r = n >> 16, g = n >> 8 & 255, b = n & 255; return (0.299 * r + 0.587 * g + 0.114 * b) / 255; };
  function drawWheel() {
    const cv = $('wheel'); if (!cv) return; const c = cv.getContext('2d'), W = cv.width, R = W / 2 - 34, items = remaining(), n = items.length;
    c.clearRect(0, 0, W, W); c.save(); c.translate(W / 2, W / 2);
    // rim
    c.beginPath(); c.arc(0, 0, R + 30, 0, 7); const rg = c.createRadialGradient(0, 0, R, 0, 0, R + 30); rg.addColorStop(0, '#8a5a12'); rg.addColorStop(.5, '#F2B544'); rg.addColorStop(1, '#8a5a12'); c.fillStyle = rg; c.fill();
    for (let i = 0; i < 32; i++) { const a = i * Math.PI / 16 + rot / 3; c.beginPath(); c.arc(Math.cos(a) * (R + 15), Math.sin(a) * (R + 15), 6, 0, 7); c.fillStyle = i % 2 ? '#fff6d8' : '#ffd36b'; c.fill(); }
    if (!n) { c.beginPath(); c.arc(0, 0, R, 0, 7); c.fillStyle = '#3B0F1A'; c.fill(); c.fillStyle = '#F2B544'; c.font = '600 52px Poppins'; c.textAlign = 'center'; c.fillText('All 16 drawn', 0, -110); c.restore(); return; }
    const seg = 2 * Math.PI / n;
    items.forEach((id, i) => {
      const t = team(id), a0 = rot + i * seg - Math.PI / 2, a1 = a0 + seg, mid = (a0 + a1) / 2;
      c.beginPath(); c.moveTo(0, 0); c.arc(0, 0, R, a0, a1); c.closePath();
      const g = c.createRadialGradient(0, 0, 40, 0, 0, R); g.addColorStop(0, t.c2); g.addColorStop(.55, t.c1); g.addColorStop(1, t.c1); c.fillStyle = g; c.fill();
      c.strokeStyle = 'rgba(255,244,220,.9)'; c.lineWidth = 4; c.stroke();
      c.save(); c.rotate(mid);
      const lg = logos[id], ls = n > 10 ? 86 : 110, lx = R - ls / 2 - 22, ang = ((mid % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI), flip = ang > Math.PI / 2 && ang < 3 * Math.PI / 2;
      c.beginPath(); c.arc(lx, 0, ls / 2 + 5, 0, 7); c.fillStyle = '#fff'; c.fill();
      if (lg) { c.save(); c.translate(lx, 0); c.rotate(Math.PI / 2); c.beginPath(); c.arc(0, 0, ls / 2, 0, 7); c.clip(); c.drawImage(lg, -ls / 2, -ls / 2, ls, ls); c.restore(); }
      const nm = t.name.replace(/ Of /, ' of '), max = lx - ls / 2 - 150; let fs = n > 12 ? 27 : n > 6 ? 31 : 36;
      c.font = `700 ${fs}px Poppins`; while (c.measureText(nm).width > max && fs > 19) { fs--; c.font = `700 ${fs}px Poppins`; }
      c.textBaseline = 'middle'; const light = lum(t.c1) > .62; c.fillStyle = light ? '#2a0a12' : '#fff'; c.shadowColor = light ? 'transparent' : 'rgba(0,0,0,.6)'; c.shadowBlur = 6;
      let s = nm; while (c.measureText(s).width > max && s.length > 4) s = s.slice(0, -1); if (s !== nm) s += '…';
      const tx = lx - ls / 2 - 16;
      if (flip) { c.rotate(Math.PI); c.textAlign = 'left'; c.fillText(s, -tx, 0); } else { c.textAlign = 'right'; c.fillText(s, tx, 0); }
      c.restore();
    });
    c.restore();
  }
  function spin() {
    if (spinning || view !== 'draw' || published) return; const items = remaining(), n = items.length; if (!n) return;
    spinning = true; $('spin').disabled = true;
    const idx = Math.floor(RND() * n), seg = 2 * Math.PI / n, jitter = (RND() - .5) * seg * .6;
    const target = -(idx + .5) * seg + jitter, cur = ((rot % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI), tgt = ((target % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI);
    const delta = 2 * Math.PI * (6 + Math.floor(RND() * 3)) + ((tgt - cur + 2 * Math.PI) % (2 * Math.PI)), start = rot, dur = 6200, t0 = performance.now();
    (function f(t) { const k = Math.min(1, (t - t0) / dur), e = 1 - Math.pow(1 - k, 4); rot = start + delta * e; drawWheel(); if (k < 1) requestAnimationFrame(f); else { spinning = false; land(items[idx]); } })(t0);
  }
  let fresh = null;
  function land(id) {
    const r = KE.placeTeam(D, id, RND); fresh = id; saveLocal(); reveal(id, r);
  }

  /* ---------- reveal ---------- */
  function reveal(id, r) {
    const t = team(id), c = CORE[id] || { own: ['', ''], dr: [] };
    const ppl = [[c.own, 'Owner']].concat(c.dr.map(x => [x, 'Drafted'])).map(([p, role]) => `<div>${p[0] ? `<img src="${PHOTO(p[0])}" alt="" onerror="this.outerHTML='<i>👤</i>'">` : '<i>👤</i>'}<b>${esc(p[1])}</b><small>${role}</small></div>`).join('');
    const card = $('rcard'); card.style.setProperty('--c1', t.c1); card.style.setProperty('--c2', t.c2);
    card.innerHTML = `<div class="band" style="background:linear-gradient(90deg,${t.c1},${t.c2},${t.c1})"></div>
      <div class="cbody"><div class="crest"><img src="${LOGO(id)}" alt=""></div>
      <div><div class="ctop"><span class="pbadge">POOL ${r.group}</span><span class="pno">No. ${r.no}</span></div>
      <div class="cname">${esc(t.name)}</div><div class="cown">Franchise owner · ${esc(c.own[1] || t.owner)}</div><div class="ppl">${ppl}</div></div></div>
      <div class="cdays"><b class="l">MATCH<br>DAYS</b>${DAYS[r.group].map(d => `<span><small>${d[0]}</small>${d[1]}</span>`).join('')}<b class="y">2027</b><b class="go">${placed() < 16 ? 'Space ▸ next team' : 'Space ▸ Day 3 ground lot'}</b></div>`;
    $('rev').classList.add('on'); confetti([t.c1, t.c2, '#F2B544', '#FFF4DC']);
    render();
  }
  function closeReveal() {
    if (!$('rev').classList.contains('on')) return false;
    $('rev').classList.remove('on'); drawWheel();
    if (placed() === 16 && view === 'draw') setTimeout(() => go(D.lot.d3 ? 'final' : 'lot'), 500);
    return true;
  }
  function confetti(cols) {
    const cv = $('conf'), c = cv.getContext('2d'), P = [];
    for (let i = 0; i < 220; i++) P.push({ x: 300 + RND() * 1000, y: 160, vx: (RND() - .5) * 26, vy: -RND() * 22 - 6, s: 6 + RND() * 9, r: RND() * 6, vr: (RND() - .5) * .4, col: cols[i % cols.length] });
    const t0 = performance.now();
    (function f(t) { c.clearRect(0, 0, 1600, 900); P.forEach(p => { p.vy += .55; p.vx *= .99; p.x += p.vx; p.y += p.vy; p.r += p.vr; c.save(); c.translate(p.x, p.y); c.rotate(p.r); c.fillStyle = p.col; c.fillRect(-p.s / 2, -p.s / 4, p.s, p.s / 2); c.restore(); });
      if (t - t0 < 3500) requestAnimationFrame(f); else c.clearRect(0, 0, 1600, 900); })(t0);
  }

  /* ---------- Day 3 ground lot ---------- */
  let cardG = null, shuffled = false;
  const LEFT = [100, 500];
  function lotReset() {
    cardG = null; shuffled = false; ['c0', 'c1'].forEach((k, i) => { const e = $(k); e.className = 'lc'; e.style.left = LEFT[i] + 'px'; e.dataset.at = i; e.querySelector('.fa').innerHTML = ''; });
    $('shuf').style.display = ''; $('shuf').disabled = false; $('lotNext').style.display = 'none'; $('lotRedo').style.display = 'none'; $('lres').innerHTML = '';
  }
  function lotShow() {   // lot already drawn: show both cards face up
    const d3 = D.lot.d3; lotReset(); $('shuf').style.display = 'none';
    [0, 1].forEach(k => { const g = k === 0 ? 'A' : 'B', gr = d3 === g ? 0 : 1; face(k, gr, g); $('c' + k).classList.add('flip'); });
    result(); $('lotNext').style.display = ''; if (!published) $('lotRedo').style.display = '';
  }
  function face(k, gr, g) { $('c' + k).querySelector('.fa').innerHTML = `<div class="ic">${gr ? '🏏' : '🏟️'}</div><b>${GROUNDS[gr].toUpperCase()}</b><div class="who">POOL ${g}</div>`; }
  function result() { const d3 = D.lot.d3, o = d3 === 'A' ? 'B' : 'A'; $('lres').innerHTML = `Saturday 13 Feb: <em>Pool ${d3}</em> at FISAT · <em>Pool ${o}</em> at Boundary Grounds`; }
  async function shuffle() {
    $('shuf').disabled = true; const a = $('c0'), b = $('c1');
    for (let i = 0; i < 9; i++) { const x = a.style.left; a.style.left = b.style.left; b.style.left = x; await new Promise(r => setTimeout(r, 420 - i * 18)); }
    const r = RND() < .5 ? 0 : 1; cardG = { c0: r, c1: 1 - r }; shuffled = true;
    $('shuf').style.display = 'none'; a.classList.add('pick'); b.classList.add('pick'); $('lres').innerHTML = '<em>Pool A</em>, pick a card';
  }
  function pickCard(k) {
    if (!shuffled || !cardG || D.lot.d3) return;
    const me = 'c' + k, other = 'c' + (1 - k), gr = cardG[me];
    D.lot.d3 = gr === 0 ? 'A' : 'B'; saveLocal();
    [me, other].forEach(x => $(x).classList.remove('pick'));
    face(k, gr, 'A'); $(me).classList.add('flip');
    setTimeout(() => { face(1 - k, 1 - gr, 'B'); $(other).classList.add('flip'); result(); $('lotNext').style.display = ''; $('lotRedo').style.display = ''; confetti(['#F2B544', '#FFF4DC', '#7a1d2c', '#1F6B66']); render(); }, 1200);
  }

  /* ---------- views ---------- */
  function go(v) { view = v; if (v === 'lot') { if (D.lot.d3) lotShow(); else lotReset(); } render(); }
  function render() {
    ['vDraw', 'vLot', 'vFin'].forEach(k => $(k).classList.toggle('on', k === { draw: 'vDraw', lot: 'vLot', final: 'vFin' }[view]));
    const n = placed();
    $('st1').className = view === 'draw' ? 'on' : n === 16 ? 'ok' : ''; $('st2').className = view === 'lot' ? 'on' : D.lot.d3 ? 'ok' : ''; $('st3').className = view === 'final' ? 'on' : published ? 'ok' : '';
    $('left').textContent = 16 - n; $('spin').disabled = spinning || !remaining().length || published;
    $('undo').disabled = !n || published; $('reset').disabled = published;
    if (view === 'draw') { $('pools').innerHTML = poolsHTML(fresh); fresh = null; }
    if (view === 'final') {
      $('fpools').innerHTML = poolsHTML();
      $('pubWrap').innerHTML = DEMO ? '<span class="done" style="background:#5a3a10">Rehearsal · nothing is published</span> <button class="big" id="again">⟲ Run the draw again</button>'
        : published ? '<span class="done">✔ Published · the fixture simulator now uses these pools</span>' : '<button class="big" id="pub">🚀 Publish to fixture</button>';
      const p = $('pub'); if (p) p.onclick = publish;
      const ag = $('again'); if (ag) ag.onclick = () => { D.groups = { A: [], B: [] }; D.draw = { groupsDone: false, log: [] }; D.lot.d3 = null; saveLocal(); view = 'draw'; drawWheel(); render(); };
      $('backDraw').style.display = published ? 'none' : '';
    }
  }
  function undo() {
    if (published || spinning) return; const last = D.draw.log.pop(); if (!last) return;
    if (D.draw.pos && D.draw.pos[last.group]) D.draw.pos[last.group][last.no - 1] = null;
    D.groups = { A: (D.draw.pos ? D.draw.pos.A : []).filter(Boolean), B: (D.draw.pos ? D.draw.pos.B : []).filter(Boolean) };
    D.draw.groupsDone = false; D.lot.d3 = null; saveLocal(); view = 'draw'; drawWheel(); render(); toast('Last pick undone: ' + team(last.team).name);
  }
  function restart() {
    if (published) return; if (!confirm('Restart the whole pool draw? All picks so far will be cleared.')) return;
    D.groups = { A: [], B: [] }; D.draw = { groupsDone: false, log: [] }; D.lot.d3 = null; saveLocal(); view = 'draw'; drawWheel(); render();
  }

  /* ---------- backend ---------- */
  async function api(action, payload) {
    const r = await fetch(CFG.API_URL, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify(Object.assign({ action, token: session && session.token }, payload || {})) });
    const j = await r.json(); if (!j.ok) throw new Error(j.error || 'Server error'); return j;
  }
  function showLogin(msg) { $('lgMsg').textContent = msg || 'Needed to publish the pools to the fixture.'; $('lgCode').style.display = AUTH.codeRequired ? '' : 'none'; $('login').classList.add('on'); }
  async function doLogin() {
    const name = $('lgName').value.trim(), mobile = $('lgMob').value.replace(/\D/g, ''), code = $('lgCode').value.trim();
    if (!name || mobile.length < 10) return toast('Enter your name and 10-digit mobile');
    try { const j = await api('login', { name, mobile, code }); session = { name, mobile, token: j.token }; sessionStorage.setItem(SSK, JSON.stringify(session)); $('login').classList.remove('on'); if (pending) { const p = pending; pending = null; p(); } }
    catch (e) { toast(e.message); }
  }
  async function publish() {
    if (published || DEMO) return;
    if (placed() < 16 || !D.lot.d3) return toast('Finish the draw and the Day 3 lot first');
    if (!CFG.API_URL) return toast('Fixture backend not linked');
    if (!session) { pending = publish; return showLogin(); }
    const btn = $('pub'); if (btn) { btn.disabled = true; btn.textContent = 'Publishing…'; }
    try {
      const j = await api('getState'); const st = j.state || KE.newState(); st.ver = j.version;
      if (st.frozen && st.draw && st.draw.groupsDone) { S = st; fromServer(); return toast('Pools were already published'); }
      if (st.matches && st.matches.length) throw new Error('Fixtures already exist in the fixture centre. Reset them there first.');
      st.groups = { A: D.draw.pos.A.slice(), B: D.draw.pos.B.slice() };
      st.draw = { groupsDone: true, log: D.draw.log.slice(), pos: { A: D.draw.pos.A.slice(), B: D.draw.pos.B.slice() } };
      st.lot = Object.assign({}, st.lot || {}, { A: null, B: null, d3: D.lot.d3 });
      st.frozen = true; st.published = { at: Date.now(), by: session.name };
      const s2 = await api('saveState', { state: st, version: st.ver }); st.ver = s2.version; S = st;
      published = true; try { localStorage.removeItem(LSK); } catch (e) {}
      confetti(['#F2B544', '#FFF4DC', '#1c7a4a', '#7a1d2c']); toast('Published. The fixture simulator now shows these pools.', 5000); render();
    } catch (e) {
      if (/login again/i.test(e.message)) { session = null; sessionStorage.removeItem(SSK); pending = publish; showLogin('Your login expired. Please login again.'); }
      else toast('Publish failed: ' + e.message, 6000);
      render();
    }
  }
  function fromServer() {   // pools already published: show them, no wheel
    D.groups = { A: S.groups.A.slice(), B: S.groups.B.slice() }; D.draw = { groupsDone: true, log: (S.draw && S.draw.log) || [], pos: { A: S.groups.A.slice(), B: S.groups.B.slice() } };
    D.lot.d3 = (S.lot && S.lot.d3) || null; published = true; go('final');
  }

  /* ---------- posters ---------- */
  function rr(c, x, y, w, h, r) { c.beginPath(); c.moveTo(x + r, y); c.arcTo(x + w, y, x + w, y + h, r); c.arcTo(x + w, y + h, x, y + h, r); c.arcTo(x, y + h, x, y, r); c.arcTo(x, y, x + w, y, r); c.closePath(); }
  function fitText(c, s, max) { if (c.measureText(s).width <= max) return s; while (s.length > 3 && c.measureText(s + '…').width > max) s = s.slice(0, -1); return s + '…'; }
  function bg(c, W, H) {
    const g = c.createLinearGradient(0, 0, W, H); g.addColorStop(0, '#5a1a2a'); g.addColorStop(.55, '#2a0a12'); g.addColorStop(1, '#12040a'); c.fillStyle = g; c.fillRect(0, 0, W, H);
    c.save(); c.globalAlpha = .05; c.strokeStyle = '#F2B544'; c.lineWidth = 2; for (let i = -H; i < W; i += 26) { c.beginPath(); c.moveTo(i, 0); c.lineTo(i + H, H); c.stroke(); } c.restore();
    c.strokeStyle = '#F2B544'; c.lineWidth = 3; rr(c, 24, 24, W - 48, H - 48, 26); c.stroke();
  }
  function circleImg(c, im, x, y, r, ring) { c.save(); c.beginPath(); c.arc(x, y, r + (ring || 0), 0, 7); c.fillStyle = ring ? '#F2B544' : '#fff'; c.fill(); c.beginPath(); c.arc(x, y, r, 0, 7); c.fillStyle = '#fff'; c.fill(); c.clip(); if (im) c.drawImage(im, x - r, y - r, 2 * r, 2 * r); c.restore(); }
  function dateChips(c, g, cx, y, w, h, gap) {
    const tot = 3 * w + 2 * gap + 16 + 96; let x = cx - tot / 2;
    DAYS[g].forEach(d => { rr(c, x, y, w, h, 14); c.fillStyle = '#FFF4DC'; c.fill(); c.fillStyle = '#8a5a3a'; c.font = `700 ${Math.round(h * .22)}px Poppins`; c.textAlign = 'center'; c.fillText(d[0], x + w / 2, y + h * .36);
      c.fillStyle = '#3B0F1A'; c.font = `800 ${Math.round(h * .38)}px Poppins`; c.fillText(d[1], x + w / 2, y + h * .82); x += w + gap; });
    c.fillStyle = '#F2B544'; c.font = `400 ${Math.round(h * .8)}px 'Bebas Neue'`; c.textAlign = 'left'; c.fillText('2027', x + 4, y + h * .82);
  }
  async function poolBlock(c, g, x, y, w, rowH, nameSize) {
    const pos = posOf(g);
    for (let i = 0; i < 8; i++) {
      const id = pos[i], ry = y + i * rowH; if (!id) continue; const t = team(id), core = CORE[id], lg = await img(LOGO(id));
      rr(c, x, ry, w, rowH - 10, 16); c.fillStyle = 'rgba(255,244,220,.09)'; c.fill(); c.strokeStyle = 'rgba(242,181,68,.35)'; c.lineWidth = 1.5; c.stroke();
      const cy = ry + (rowH - 10) / 2;
      c.beginPath(); c.arc(x + 40, cy, 22, 0, 7); c.fillStyle = '#F2B544'; c.fill(); c.fillStyle = '#3B0F1A'; c.font = '800 22px Poppins'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(String(i + 1), x + 40, cy + 1);
      circleImg(c, lg, x + 108, cy, (rowH - 10) / 2 - 10, 3);
      c.textAlign = 'left'; c.textBaseline = 'alphabetic'; c.fillStyle = '#FFF4DC'; c.font = `700 ${nameSize}px Poppins`;
      const tx = x + 108 + (rowH - 10) / 2 + 12; c.fillText(fitText(c, t.name, w - (tx - x) - 16), tx, cy - 2);
      if (core) { c.fillStyle = '#e0cfae'; c.font = `500 ${Math.round(nameSize * .58)}px Poppins`; c.fillText(fitText(c, 'Owner: ' + core.own[1] + '  ·  Drafted: ' + core.dr.map(d => d[1]).join(', '), w - (tx - x) - 16), tx, cy + nameSize * .78); }
    }
    c.textBaseline = 'alphabetic';
  }
  function d3line(c, g, cx, y, size) {
    const d3 = D.lot.d3; if (!d3) return; const gr = d3 === g ? 0 : 1, s = `Day 3 · Sat 13 Feb · all Pool ${g} matches at ${GROUNDS[gr]}`;
    c.font = `600 ${size}px Poppins`; const w = c.measureText(s).width + 40; rr(c, cx - w / 2, y - size - 8, w, size + 22, 12); c.fillStyle = gr ? '#1F6B66' : '#7a1d2c'; c.fill();
    c.fillStyle = '#fff'; c.textAlign = 'center'; c.fillText(s, cx, y + 2);
  }
  function footer(c, W, H, y) {
    c.textAlign = 'center'; c.fillStyle = '#e8d7b8'; c.font = '500 22px Poppins'; c.fillText('KNPL Season 7  ·  11–14 Feb 2027  ·  FISAT & Boundary Grounds, Angamaly', W / 2, y);
    c.fillStyle = '#F2B544'; c.font = "700 24px 'Noto Sans Malayalam','Nirmala UI',sans-serif"; c.fillText('ടീം സമം, കളി കേമം.', W / 2, y + 36);
  }
  async function posterPool(g) {
    await document.fonts.ready; const W = 1080, H = 1350, cv = document.createElement('canvas'); cv.width = W; cv.height = H; const c = cv.getContext('2d');
    bg(c, W, H); circleImg(c, await img('assets/knpl_logo.png'), W / 2, 104, 58, 5);
    c.textAlign = 'center'; c.fillStyle = '#e8c98a'; c.font = '600 21px Poppins'; c.fillText('KERALA NAMBOODIRIS PREMIER LEAGUE  ·  SEASON 7', W / 2, 200);
    c.fillStyle = '#F2B544'; c.font = "400 150px 'Bebas Neue'"; c.fillText('POOL ' + g, W / 2, 330);
    dateChips(c, g, W / 2, 352, 190, 78, 16); d3line(c, g, W / 2, 486, 23);
    await poolBlock(c, g, 64, 520, W - 128, 88, 31);
    footer(c, W, H, 1262); return cv;
  }
  async function posterBoth() {
    await document.fonts.ready; const W = 1920, H = 1080, cv = document.createElement('canvas'); cv.width = W; cv.height = H; const c = cv.getContext('2d');
    bg(c, W, H); circleImg(c, await img('assets/knpl_logo.png'), 110, 104, 50, 5);
    c.textAlign = 'left'; c.fillStyle = '#F2B544'; c.font = "900 50px Cinzel"; c.fillText('KNPL-7 POOLS', 180, 100); c.fillStyle = '#e8c98a'; c.font = '600 20px Poppins'; c.fillText('KERALA NAMBOODIRIS PREMIER LEAGUE  ·  SEASON 7', 182, 134);
    for (const [k, g] of [[0, 'A'], [1, 'B']]) {
      const x = 70 + k * 910, cx = x + 420;
      c.textAlign = 'center'; c.fillStyle = '#F2B544'; c.font = "400 96px 'Bebas Neue'"; c.fillText('POOL ' + g, cx, 252);
      dateChips(c, g, cx, 272, 150, 64, 12); d3line(c, g, cx, 386, 19);
      await poolBlock(c, g, x, 414, 840, 72, 25);
    }
    c.strokeStyle = 'rgba(242,181,68,.35)'; c.lineWidth = 2; c.beginPath(); c.moveTo(W / 2, 190); c.lineTo(W / 2, 980); c.stroke();
    c.textAlign = 'center'; c.fillStyle = '#e8d7b8'; c.font = '500 20px Poppins'; c.fillText('11–14 Feb 2027  ·  FISAT & Boundary Grounds, Angamaly', W / 2, 1018);
    c.fillStyle = '#F2B544'; c.font = "700 22px 'Noto Sans Malayalam','Nirmala UI',sans-serif"; c.fillText('ടീം സമം, കളി കേമം.', W / 2, 1050);
    return cv;
  }
  async function download(kind) {
    if (placed() < 16) return toast('Finish the draw first');
    const cv = kind === 'AB' ? await posterBoth() : await posterPool(kind);
    cv.toBlob(b => { const a = document.createElement('a'); a.href = URL.createObjectURL(b); a.download = kind === 'AB' ? 'KNPL7-Pools-A-and-B.png' : 'KNPL7-Pool-' + kind + '.png'; document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1500); }, 'image/png');
  }
  window.KNPL_DRAW = { posterPool, posterBoth, D: () => D };   // for testing

  /* ---------- wire up ---------- */
  $('spin').onclick = spin; $('undo').onclick = undo; $('reset').onclick = restart;
  $('rev').onclick = closeReveal; $('shuf').onclick = shuffle; $('c0').onclick = () => pickCard(0); $('c1').onclick = () => pickCard(1);
  $('lotNext').onclick = () => go('final'); $('lotRedo').onclick = () => { if (published) return; D.lot.d3 = null; saveLocal(); lotReset(); render(); };
  $('backDraw').onclick = () => go('draw');
  $('dlA').onclick = () => download('A'); $('dlB').onclick = () => download('B'); $('dlAB').onclick = () => download('AB');
  $('lgGo').onclick = doLogin; $('lgCode').onkeydown = $('lgMob').onkeydown = e => { if (e.key === 'Enter') doLogin(); };
  $('login').onclick = e => { if (e.target.id === 'login') $('login').classList.remove('on'); };
  function fs() { if (!document.fullscreenElement) document.documentElement.requestFullscreen && document.documentElement.requestFullscreen().catch(() => {}); else document.exitFullscreen(); }
  $('fsb').onclick = fs;
  document.addEventListener('fullscreenchange', () => { $('fsb').textContent = document.fullscreenElement ? '✕ Exit full screen' : '⛶ Full screen'; setTimeout(fit, 50); });
  addEventListener('keydown', e => {
    if (e.target.tagName === 'INPUT') return;
    if ((e.key === 'f' || e.key === 'F') && !e.ctrlKey && !e.metaKey) { e.preventDefault(); return fs(); }
    if (e.code === 'Space' || e.key === 'Enter') { e.preventDefault(); if (closeReveal()) return; if (view === 'draw') spin(); else if (view === 'lot' && !shuffled && !D.lot.d3) shuffle(); }
  });

  (async function init() {
    fit(); if (DEMO) { document.body.classList.add('demo'); }
    try { session = JSON.parse(sessionStorage.getItem(SSK)); } catch (e) {}
    loadLocal();
    if (CFG.API_URL && !DEMO) {
      try { AUTH = await api('authInfo'); } catch (e) {}
      try { const j = await api('getPublic'); S = j.state; } catch (e) { console.warn(e); }
    }
    if (S && S.frozen && S.draw && S.draw.groupsDone && S.groups && S.groups.A.length === 8) { fromServer(); drawWheel(); return; }
    view = placed() === 16 ? (D.lot.d3 ? 'final' : 'lot') : 'draw';
    if (view === 'lot') { if (D.lot.d3) lotShow(); else lotReset(); }
    drawWheel(); render();
    document.fonts && document.fonts.ready.then(drawWheel);
  })();
})();
