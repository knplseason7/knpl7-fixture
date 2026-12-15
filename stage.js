/* KNPL-7 Dynamic Ladder: presentation stage of the fixture simulator.
   A fixed 1600x900 stage scaled to fit any screen. The ladder (both pools) on the left, the current round on the right,
   one big button for the next step. Winners can be tapped by hand or played automatically. Practice only: nothing is saved
   to the real fixture; progress is kept in this browser so a refresh resumes it. */
(function () {
  'use strict';
  const CFG = window.KNPL_CONFIG || {}, KE = window.KE;
  const $ = id => document.getElementById(id);
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const RND = () => { const a = new Uint32Array(1); crypto.getRandomValues(a); return a[0] / 4294967296; };
  const shuffle = a => { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(RND() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
  const LSK = 'knpl7_stage_v1';
  const LOGO = id => 'assets/teams/' + id + '.png?v=3';
  const ordn = n => n + (n % 100 >= 11 && n % 100 <= 13 ? 'th' : ['th', 'st', 'nd', 'rd'][n % 10] || 'th');
  const toast = (m, ms) => { const t = $('toast'); t.textContent = m; t.classList.add('on'); clearTimeout(t._h); t._h = setTimeout(() => t.classList.remove('on'), ms || 2600); };

  const STEPS = [
    { id: 'R1', name: 'Round 1', stages: ['A-R1', 'B-R1'] }, { id: 'R2', name: 'Round 2', stages: ['A-R2', 'B-R2'] }, { id: 'R3', name: 'Round 3', stages: ['A-R3', 'B-R3'] },
    { id: 'R4', name: 'Round 4', stages: ['R4'] }, { id: 'R5', name: 'Round 5', stages: ['R5'] },
    { id: 'QF', name: 'Quarter-finals', stages: ['QF'] }, { id: 'SF', name: 'Semi-finals', stages: ['SF'] }, { id: 'F', name: 'Final', stages: ['F'] }];
  const HELP = {
    R1: ['Round 1 pairs are <b>drawn by lot</b>. A win gives <b>2 points</b>. After this round everyone has a result, so the ladder can start.',
      'റൗണ്ട് 1 ജോടികൾ നറുക്കെടുപ്പിലൂടെ. ജയിച്ചാൽ 2 പോയിന്റ്. ഈ റൗണ്ടിനു ശേഷം ലാഡർ തുടങ്ങും.'],
    R2: ['The ladder begins. Rank the table by <b>points, then net run rate</b>. Then <b>1st v 2nd, 3rd v 4th, 5th v 6th, 7th v 8th</b>.',
      'ലാഡർ തുടങ്ങുന്നു. പോയിന്റ്, പിന്നെ നെറ്റ് റൺ റേറ്റ് അനുസരിച്ച് പട്ടിക. തുടർന്ന് 1-2, 3-4, 5-6, 7-8.'],
    R3: ['Same rule on the new table. If a pair has <b>already met</b>, partners are changed inside the same half (top four or bottom four). <b style="color:#C4B5FD">Purple</b> = partner changed.',
      'പുതിയ പട്ടികയിൽ അതേ നിയമം. ഒരു ജോടി നേരത്തെ കളിച്ചതാണെങ്കിൽ, അതേ പകുതിക്കുള്ളിൽ എതിരാളിയെ മാറ്റും. പർപ്പിൾ = എതിരാളി മാറ്റി.'],
    R4: ['Saturday. Each pool plays <b>all day on one ground</b> (decided by lot). Same ladder rule. Order: 3v4 first, then 1v2, 5v6, 7v8.',
      'ശനിയാഴ്ച. ഓരോ പൂളും ദിവസം മുഴുവൻ ഒരേ ഗ്രൗണ്ടിൽ (നറുക്കെടുപ്പിലൂടെ). അതേ ലാഡർ നിയമം. ക്രമം: 3-4, 1-2, 5-6, 7-8.'],
    R5: ['Last league round on the same ground: 1v2, 3v4, 5v6 on Saturday; <b>7v8 opens Sunday morning</b>. The <b>top 4</b> of each pool qualify.',
      'അവസാന ലീഗ് റൗണ്ട്: ശനിയാഴ്ച 1-2, 3-4, 5-6; 7-8 ഞായറാഴ്ച രാവിലെ. ഓരോ പൂളിലെയും ആദ്യ 4 ടീമുകൾ യോഗ്യത നേടും.'],
    QF: ['Quarter-finals cross the pools: <b>A3 v B2, B1 v A4, A1 v B4, A2 v B3</b>.',
      'ക്വാർട്ടർ ഫൈനൽ പൂളുകൾ കടന്ന്: A3-B2, B1-A4, A1-B4, A2-B3.'],
    SF: ['Semi-finals: <b>QF1 winner v QF3 winner</b> and <b>QF2 winner v QF4 winner</b>.',
      'സെമി ഫൈനൽ: QF1 വിജയി - QF3 വിജയി, QF2 വിജയി - QF4 വിജയി.'],
    F: ['The <b>Grand Final</b> at FISAT.', 'ഗ്രാൻഡ് ഫൈനൽ ഫിസാറ്റിൽ.']
  };
  const QFCAP = { QF1: 'A3 v B2', QF2: 'B1 v A4', QF3: 'A1 v B4', QF4: 'A2 v B3', SF1: 'QF1 v QF3 winners', SF2: 'QF2 v QF4 winners', F: '' };

  let BASE = null, P = null, undo = [], fresh = [];

  /* ---------- fit the stage ---------- */
  function fit() { const s = Math.min(innerWidth / 1600, innerHeight / 900), st = $('stage'); st.style.transform = `scale(${s})`; st.style.left = (innerWidth - 1600 * s) / 2 + 'px'; st.style.top = (innerHeight - 900 * s) / 2 + 'px'; }
  addEventListener('resize', fit);

  /* ---------- state ---------- */
  const sig = () => BASE.frozen ? JSON.stringify([BASE.groups, BASE.lot && BASE.lot.d3 || '']) : 'free';
  function lot(st) {
    ['A', 'B'].forEach(g => { const fx = KE.fixedLot(st, g); if (fx) { st.lot[g] = fx; return; } if (st.groups[g].length === 8 && !st.lot[g]) { const x = shuffle(st.groups[g]); st.lot[g] = [[x[0], x[1]], [x[2], x[3]], [x[4], x[5]], [x[6], x[7]]]; } });
    if (st.draw.groupsDone && !st.lot.d3) KE.drawD3(st, RND); return st;
  }
  function fresh0() {
    const st = KE.newState(); st.teams = BASE.teams; st.settings = JSON.parse(JSON.stringify(BASE.settings)); st.sigf = sig(); st.snap = {}; st.pre = {};
    return st;
  }
  function save() { try { localStorage.setItem(LSK, JSON.stringify(Object.assign({}, P, { teams: [] }))); } catch (e) {} }
  function load() { try { const r = JSON.parse(localStorage.getItem(LSK)); if (r && r.sigf === sig()) { r.teams = BASE.teams; P = r; return; } } catch (e) {} P = fresh0(); }
  function push() { undo.push(JSON.stringify(Object.assign({}, P, { teams: [] }))); if (undo.length > 40) undo.shift(); }
  const posMap = st => { const o = {}; ['A', 'B'].forEach(g => { if (!st.groups[g].length) return; o[g] = {}; KE.standings(st, g).forEach(r => o[g][r.id] = r.pos); }); return o; };
  const done = sd => sd.stages.every(s => KE.stageDone(P, s));
  const gen = sd => sd.stages.every(s => P.stages[s]);
  const tname = id => KE.tname(P, id);
  const fd = d => KE.fmtDate(P, d).replace(/,/, '').replace(/ 20\d\d$/, '');
  const gshort = g => String(P.settings.grounds[g]).split(' ')[0].toUpperCase();

  function current() {   // the step being worked on now
    if (!P.draw.groupsDone) return { kind: 'pools' };
    for (const sd of STEPS) {
      if (done(sd)) continue;
      if (!gen(sd)) return { kind: 'gen', sd };
      return { kind: 'play', sd };
    }
    return { kind: 'end', sd: STEPS[STEPS.length - 1] };
  }
  function shown() {     // which round the right panel shows: the step in play, else the last finished one
    const c = current(); if (c.kind === 'pools') return null;
    if (c.kind === 'play') return c.sd;
    const last = STEPS.filter(done).pop(); return last || null;
  }

  /* repeat / partner-change marker for a league match */
  function tag(m) {
    if (!m || m.kind !== 'league' || !(m.round > 1)) return null;
    const prev = P.matches.find(q => q !== m && q.kind === 'league' && q.round < m.round && ((q.a === m.a && q.b === m.b) || (q.a === m.b && q.b === m.a)));
    if (prev) return { k: 'rem', r: prev.round };
    const pm = P.snap[m.stage] && P.snap[m.stage][m.group]; if (!pm) return null;
    const a = pm[m.a], b = pm[m.b], lo = Math.min(a, b), hi = Math.max(a, b);
    return hi - lo === 1 && lo % 2 === 1 ? null : { k: 'swap', a: lo, b: hi };
  }
  function pairCap(m) {
    if (m.kind !== 'league') return QFCAP[m.label] || '';
    if (m.round === 1) return '🎲 Drawn by lot';
    const pm = P.snap[m.stage] && P.snap[m.stage][m.group]; if (!pm) return '';
    const a = pm[m.a], b = pm[m.b]; return `🪜 ${ordn(Math.min(a, b))} v ${ordn(Math.max(a, b))}`;
  }

  /* ---------- actions ---------- */
  function makePools() {
    push(); P = fresh0();
    if (BASE.frozen) { P.groups = { A: BASE.groups.A.slice(), B: BASE.groups.B.slice() }; P.draw.groupsDone = true; P.lot.d3 = BASE.lot && BASE.lot.d3 || null; }
    else KE.balancedDraw(P, RND);
    lot(P); save(); render(); toast(BASE.frozen ? 'Published pools loaded' : 'Pools made for this practice');
  }
  function generate(sd) {
    push(); fresh = [];
    sd.stages.forEach(id => { if (P.stages[id]) return; P.snap[id] = posMap(P); KE.generate(P, id); P.matches.filter(m => m.stage === id).forEach(m => fresh.push(m.no)); });
    P.pre[sd.id] = posMap(P); save(); render();
  }
  const STR = () => { const o = {}; P.teams.forEach(t => o[t.id] = .6 + RND() * .8); return o; };
  function finish(sd) { if (done(sd)) { P.move = { from: P.pre[sd.id] || null, step: sd.name }; } }
  function playAll(sd) {
    push(); const s = STR();
    sd.stages.forEach(id => P.matches.filter(m => m.stage === id && m.status !== 'done').forEach(m => KE.setResult(P, m.no, KE.simResult(P, m, s))));
    finish(sd); save(); render(); celebrate(sd);
  }
  function pick(no, w) {
    const m = P.matches.find(q => q.no === no); if (!m) return;
    const c = current(), sd = STEPS.find(q => q.stages.includes(m.stage));
    if (m.status === 'done') {   // change a result only while the next round is not made yet
      if (m.result.winner === w) return;
      if (STEPS.indexOf(sd) < STEPS.length - 1 && gen(STEPS[STEPS.indexOf(sd) + 1])) return toast('Go back first: the next round is already made');
      push(); KE.clearResult(P, no);
    } else push();
    let r = KE.simResult(P, m, STR()); if (r.winner !== w) r = { winner: w, ra: r.rb, oa: r.ob, rb: r.ra, ob: r.oa, sim: true };
    KE.setResult(P, no, r); fresh = []; finish(sd); save(); render();
    if (done(sd) && c.kind === 'play') celebrate(sd);
  }
  function celebrate(sd) {
    if (sd.id === 'F') return;

  }
  function next() {
    const c = current();
    if (c.kind === 'pools') return makePools();
    if (c.kind === 'gen') { const ok = c.sd.stages.every(s => P.stages[s] || KE.canGenerate(P, s).ok); if (!ok) return toast('Finish the earlier matches first'); return generate(c.sd); }
    if (c.kind === 'play') return playAll(c.sd);
  }
  function back() { const s = undo.pop(); if (!s) return; P = JSON.parse(s); P.teams = BASE.teams; fresh = []; save(); render(); }
  function restart() { if (!confirm('Start the simulation again from the beginning?')) return; push(); P = fresh0(); fresh = []; save(); render(); }

  /* ---------- views ---------- */
  function stepsBar() {
    const c = current(), cur = c.sd ? c.sd.id : 'G';
    $('steps').innerHTML = [['G', 'Pools', P.draw.groupsDone]].concat(STEPS.map(sd => [sd.id, sd.name.replace('Quarter-finals', 'QF').replace('Semi-finals', 'SF'), done(sd)]))
      .map(([id, n, ok]) => `<span class="${id === cur && c.kind !== 'end' ? 'on' : ok ? 'ok' : ''}">${ok ? '✓ ' : ''}${n}</span>`).join('');
  }
  function ladder() {
    const sd = shown(), c = current();
    const inPlay = sd ? P.matches.filter(m => sd.stages.includes(m.stage) && m.kind === 'league') : [];
    const leagueOver = STEPS.slice(0, 5).every(done);
    $('lad').innerHTML = ['A', 'B'].map(g => {
      const ids = P.groups[g]; const d3 = P.lot.d3 ? KE.d3ground(P, g) : null;
      const started = P.matches.some(m => m.group === g && m.status === 'done');
      const rows = ids.length ? (started ? KE.standings(P, g) : ids.map((id, i) => ({ id, pos: i + 1, p: 0, w: 0, pts: 0, pre: true }))) : [];
      const from = P.move && P.move.from && P.move.from[g];
      const showMv = c.kind === 'gen' || c.kind === 'end' || (c.kind === 'play' && !P.matches.some(q => c.sd.stages.includes(q.stage) && q.status === 'done'));
      const playsOn = g === 'A' ? 'Thu 11 · Sat 13 · Sun 14 Feb' : 'Fri 12 · Sat 13 · Sun 14 Feb';
      const body = rows.map(r => {
        const m = inPlay.find(q => q.a === r.id || q.b === r.id), t = m && tag(m);
        let nx = '';
        if (!m && sd && !/^R/.test(sd.id)) { const k = P.matches.find(q => sd.stages.includes(q.stage) && (q.a === r.id || q.b === r.id)); if (k) nx = k.status === 'done' ? `<span class="nx ${k.result.winner === r.id ? 'w' : 'l'}">${esc(k.label === 'F' ? 'FINAL' : k.label)} ${k.result.winner === r.id ? 'WON' : 'LOST'}</span>` : `<span class="nx">${esc(k.label)}</span>`; }
        if (m) {
          if (m.status === 'done') nx = `<span class="nx ${m.result.winner === r.id ? 'w' : 'l'}">${m.result.winner === r.id ? 'WON' : 'LOST'}</span>`;
          else { const opp = m.a === r.id ? m.b : m.a, pm = m.round > 1 && P.snap[m.stage] && P.snap[m.stage][g]; nx = `<span class="nx ${t ? t.k : ''}">v ${pm ? ordn(pm[opp]) : esc(tname(opp).split(' ')[0])}</span>`; }
        }
        let mv = '<span class="mv eq">•</span>';
        if (showMv && from && from[r.id] && !r.pre) { const d = from[r.id] - r.pos; mv = d > 0 ? `<span class="mv up">▲${d}</span>` : d < 0 ? `<span class="mv dn">▼${-d}</span>` : '<span class="mv eq">–</span>'; }
        const q = started && r.pos <= 4, cut = started && r.pos === 4 && (leagueOver || P.stages['A-R3']);
        return `<div class="lr${q && cut ? ' q' : ''}${cut ? ' cut' : ''}${m && m.status !== 'done' ? ' hl' : ''}"><span class="pos">${r.pre ? '·' : r.pos}</span>${mv}<img src="${LOGO(r.id)}" alt=""><span class="nm">${esc(tname(r.id))}</span><span class="n">${r.pre ? '' : r.p}</span><span class="n">${r.pre ? '' : r.w}</span><span class="pts">${r.pre ? '' : r.pts}</span>${nx || '<span></span>'}</div>`;
      }).join('');
      return `<div class="pool"><div class="ph"><b>POOL ${g}</b><span class="sub">${playsOn}</span>${d3 != null ? `<span class="gtag g${d3}" title="Day 3 ground (by lot)">Sat: ${gshort(d3)}</span>` : ''}</div>
        <div class="lr hdr"><span>POS</span><span>MOVE</span><span></span><span>TEAM</span><span>P</span><span>W</span><span>PTS</span><span style="text-align:right">THIS ROUND</span></div>${body || '<div class="lr"><span></span><span></span><span></span><span class="nm" style="color:#bfa985">Pools not made yet</span></div>'}</div>`;
    }).join('');
  }
  function card(m) {
    const t = tag(m), dn = m.status === 'done', can = true;
    const team = (id, right) => {
      const w = dn && m.result.winner === id, l = dn && !w;
      const sc = dn ? (id === m.a ? m.result.ra : m.result.rb) : '';
      const tv = (m.travel || []).find(x => x.team === id);
      return `<button class="tm${right ? ' r' : ''}${w ? ' win' : ''}${l ? ' lose' : ''}${can ? ' can' : ''}" data-no="${m.no}" data-w="${id}" title="Tap to make ${esc(tname(id))} the winner"><img src="${LOGO(id)}" alt=""><span><b>${esc(tname(id))}</b>${tv ? `<small>✈ moves from ${esc(gshort(tv.from))}</small>` : ''}</span>${sc !== '' && sc != null ? `<span class="sc">${sc}</span>` : ''}</button>`;
    };
    const when = `${fd(m.day)} · ${m.delay > 0 ? `<s>${KE.clock12(P, m.plan)}</s> ${KE.clock12(P, m.start)}` : KE.clock12(P, m.start)}`;
    let note = '';
    if (t && t.k === 'swap') note = `<div class="cn p">🔄 Partner changed: ${ordn(t.a)} v ${ordn(t.b)}, because the normal pair had already met</div>`;
    else if (t && t.k === 'rem') note = `<div class="cn r">🔁 Rematch: they met in Round ${t.r}; every other option was also a repeat</div>`;
    else if (m.delay > 0) note = `<div class="cn">⏱ Starts ${m.delay} min later: a team needs 30 min to change ground</div>`;
    const lbl = m.kind === 'league' ? `Pool ${m.group}` : m.label === 'F' || m.kind === 'Final' ? 'FINAL' : m.label;
    return `<div class="cd${t ? ' ' + t.k : ''}${fresh.includes(m.no) ? ' fresh' : ''}"><div class="ct"><span class="no">#${m.no}</span><span class="gtag g${m.ground}">${esc(gshort(m.ground))}</span><span class="bdg pl">${esc(lbl)}</span>${t ? `<span class="bdg ${t.k}">${t.k === 'swap' ? '🔄 PARTNER CHANGED' : '🔁 REMATCH'}</span>` : ''}<span>${when}</span><span class="cap">${esc(pairCap(m))}</span></div>
      <div class="tv">${team(m.a)}<span class="vs">VS</span>${team(m.b, true)}</div>${note}</div>`;
  }
  function right() {
    const c = current(), sd = shown();
    if (c.kind === 'pools') {
      $('rp').innerHTML = `<div class="intro"><h3>How the Dynamic Ladder works</h3>
        <p>16 teams in two pools of 8. Round 1 is drawn by lot. From Round 2, <b style="color:var(--gold)">every round is made from the current table</b>: teams next to each other on the ladder play each other.</p>
        <div class="flow"><span>Pools</span><i>→</i><span>Round 1 (lot)</span><i>→</i><span>Rounds 2–5 (ladder)</span><i>→</i><span>Top 4 → QF</span><i>→</i><span>SF</span><i>→</i><span>Final</span></div>
        <p class="ml" style="color:var(--gold);font-size:18px">16 ടീമുകൾ, 8 വീതമുള്ള രണ്ട് പൂളുകൾ. റൗണ്ട് 2 മുതൽ ഓരോ റൗണ്ടും നിലവിലെ പട്ടിക അനുസരിച്ച്: ലാഡറിൽ അടുത്തടുത്തുള്ള ടീമുകൾ തമ്മിൽ കളിക്കും.</p></div>`;
      return;
    }
    if (!sd) {
      const d3 = KE.d3fisat(P), o = d3 === 'A' ? 'B' : 'A';
      $('rp').innerHTML = `<div class="intro"><h3>The pools are ready</h3>
        <p>Pool A plays <b style="color:var(--gold)">Thursday</b>, Pool B plays <b style="color:var(--gold)">Friday</b>. On <b style="color:var(--gold)">Saturday</b> each pool stays on one ground all day:</p>
        <div class="flow"><span><span class="gtag g0">FISAT</span> &nbsp;Pool ${d3}</span><span><span class="gtag g1">BOUNDARY</span> &nbsp;Pool ${o}</span></div>
        <p>Next: <b style="color:var(--gold)">Round 1</b>, drawn by lot. Every team starts on 0 points.</p>
        <p class="ml" style="color:var(--gold);font-size:18px">പൂൾ A വ്യാഴാഴ്ച, പൂൾ B വെള്ളിയാഴ്ച. ശനിയാഴ്ച ഓരോ പൂളും ദിവസം മുഴുവൻ ഒരേ ഗ്രൗണ്ടിൽ. അടുത്തത്: റൗണ്ട് 1, നറുക്കെടുപ്പിലൂടെ.</p></div>`;
      return;
    }
    const ms = P.matches.filter(m => sd.stages.includes(m.stage)).sort((a, b) => (a.group || '').localeCompare(b.group || '') || a.day - b.day || a.start - b.start || a.ground - b.ground);
    const days = {}; ms.forEach(m => { const k = (m.kind === 'league' ? 'Pool ' + m.group + ' · ' : '') + fd(m.day) + (m.kind === 'league' && sd.id === 'R4' || sd.id === 'R5' && m.day === 3 ? ' · ' + gshort(m.ground) : ''); days[k] = 1; });
    const pend = ms.filter(m => m.status !== 'done').length, n = ms.length;
    const cls = n > 4 ? 'c8' : n > 2 ? 'c4' : n === 2 ? 'c2' : 'c1';
    const h = HELP[sd.id];
    const state = c.kind === 'end' ? '<span class="state">🏆 Tournament complete</span>' : pend ? `<span class="state wait">${pend} result${pend > 1 ? 's' : ''} to come</span>` : '<span class="state">✓ All results in</span>';
    let champ = '';
    if (c.kind === 'end') { const f = P.matches.find(m => m.stage === 'F'); if (f && f.result) { const w = f.result.winner; champ = `<div class="champ" id="champ"><img src="${LOGO(w)}" alt=""><h3>KNPL-7 CHAMPIONS · PRACTICE RUN</h3><h4>${esc(tname(w))}</h4><button id="seeF">See the final</button></div>`; } }
    $('rp').innerHTML = `<div class="rt"><h2>${esc(sd.name)}</h2><div class="chips">${Object.keys(days).map(d => `<span class="chip">${esc(d)}</span>`).join('')}</div>${state}</div>
      <div class="ex"><p>${h[0]}</p><p class="ml">${h[1]}</p></div>
      <div class="cards ${cls}" style="position:relative">${ms.map(card).join('')}${champ}</div>`;
    const sf = $('seeF'); if (sf) sf.onclick = () => $('champ').remove();
  }
  function bottom() {
    const c = current(), go = $('go');
    go.disabled = c.kind === 'end';
    go.textContent = c.kind === 'pools' ? (BASE.frozen ? '📋 Load the pools' : '🎡 Make the pools')
      : c.kind === 'gen' ? `⚡ Make the ${c.sd.name} fixture` : c.kind === 'play' ? `▶ Play ${c.sd.name} (automatic results)` : '🏆 Tournament complete';
    $('or').innerHTML = c.kind === 'play' ? 'or <b>tap a team</b> on any match to pick the winner yourself' : c.kind === 'gen' && c.sd.id !== 'R1' && /^R/.test(c.sd.id) ? '<b>▲▼</b> on the ladder show who moved. The new pairs come from this table.' : c.kind === 'gen' && c.sd.id === 'QF' ? 'Top 4 of each pool go to the quarter-finals' : '';
    $('back').disabled = !undo.length;
  }
  function render() { stepsBar(); ladder(); right(); bottom(); }

  /* ---------- events ---------- */
  $('go').onclick = next; $('back').onclick = back; $('restart').onclick = restart;
  $('rp').addEventListener('click', e => { const b = e.target.closest('.tm[data-no]'); if (b) pick(+b.dataset.no, b.dataset.w); });
  function fs() { if (!document.fullscreenElement) document.documentElement.requestFullscreen && document.documentElement.requestFullscreen().catch(() => {}); else document.exitFullscreen(); }
  $('fs').onclick = fs;
  document.addEventListener('fullscreenchange', () => { $('fs').textContent = document.fullscreenElement ? '✕' : '⛶'; $('fs').title = document.fullscreenElement ? 'Exit full screen (F)' : 'Full screen (F)'; setTimeout(fit, 50); });
  addEventListener('keydown', e => {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.key === 'f' || e.key === 'F') { e.preventDefault(); fs(); }
    else if (e.code === 'Space' || e.key === 'Enter' || e.key === 'ArrowRight' || e.key === 'PageDown') { e.preventDefault(); if (!$('go').disabled) next(); }
    else if (e.key === 'Backspace' || e.key === 'ArrowLeft' || e.key === 'PageUp') { e.preventDefault(); back(); }
  });

  (async function init() {
    fit();
    let st = null;
    if (CFG.API_URL) { try { const r = await fetch(CFG.API_URL, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify({ action: 'getPublic' }) }); const j = await r.json(); if (j.ok) st = j.state; } catch (e) { console.warn(e); } }
    BASE = st || KE.newState();
    if (!BASE.teams || !BASE.teams.length) BASE.teams = KE.newState().teams;
    const REN = { 'Kalinga Adhipans': 'Kalinga United', 'Devils Of Chitrakoot': 'Devils Of Chithrakoot' }; BASE.teams.forEach(t => { if (REN[t.name]) t.name = REN[t.name]; });
    if (!BASE.settings) BASE.settings = KE.newState().settings;
    load(); render();
  })();
})();
