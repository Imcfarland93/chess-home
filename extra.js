/* Chess home: clock graph, trend, opening table and drills from losses. */
(function () {
  const $ = id => document.getElementById(id);
  const esc = s => String(s).replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';');
  const store = {
    get(k) { try { return JSON.parse(localStorage.getItem(k)); } catch (e) { return null; } },
    set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} }
  };
  const today = () => { const d = new Date(); return Math.floor((d - d.getTimezoneOffset() * 60000) / 864e5); };
  const fmt = s => Math.floor(s / 60) + ':' + String(Math.floor(s % 60)).padStart(2, '0');
  const day = g => new Date(g.end * 1000).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
  const resWord = r => r === 'W' ? 'Win' : r === 'L' ? 'Loss' : 'Draw';
  const score = a => a.length ? Math.round(100 * a.reduce((s, g) => s + (g.res === 'W' ? 1 : g.res === 'D' ? .5 : 0), 0) / a.length) : 0;

  function sanList(pgn) {
    const body = pgn.split(/\r?\n\r?\n/).slice(1).join(' ');
    return body.replace(/\{[^}]*\}/g, ' ').replace(/\$\d+/g, ' ').replace(/\d+\.(\.\.)?/g, ' ')
      .split(/\s+/).filter(t => t && !/^(1-0|0-1|1\/2-1\/2|\*)$/.test(t));
  }
  const clocks = pgn => [...pgn.matchAll(/\[%clk (\d+):(\d+):([\d.]+)\]/g)].map(m => +m[1] * 3600 + +m[2] * 60 + +m[3]);

  /* ---------- clock graph ---------- */
  let cgGames = [], cgCur = null;
  function drawClock() {
    const g = cgCur, svg = $('clockSvg');
    if (!g) return;
    const all = clocks(g.pgn), w0 = g.me === 'w' ? 0 : 1;
    const mine = all.filter((_, i) => i % 2 === w0), opp = all.filter((_, i) => i % 2 !== w0);
    const W = svg.clientWidth || 600, H = 220, pl = 40, pr = 12, pt = 10, pb = 26;
    const n = Math.max(mine.length, opp.length, 31);
    const x = i => pl + (W - pl - pr) * (i / (n - 1 || 1));
    const y = s => pt + (H - pt - pb) * (1 - s / 600);
    const line = (a, col, wd) => a.length ? `<polyline fill="none" stroke="${col}" stroke-width="${wd}" stroke-linejoin="round" points="${a.map((s, i) => x(i).toFixed(1) + ',' + y(s).toFixed(1)).join(' ')}"/>` : '';
    const ink = getComputedStyle(document.body).color;
    let grid = '';
    for (const s of [0, 120, 300, 600]) grid += `<line x1="${pl}" x2="${W - pr}" y1="${y(s)}" y2="${y(s)}" stroke="${ink}" stroke-opacity=".12"/><text x="${pl - 6}" y="${y(s) + 4}" text-anchor="end" font-size="11" fill="${ink}" fill-opacity=".6">${fmt(s)}</text>`;
    for (let m = 10; m < n; m += 10) grid += `<text x="${x(m - 1)}" y="${H - 8}" text-anchor="middle" font-size="11" fill="${ink}" fill-opacity=".6">${m}</text>`;
    grid += `<line x1="${pl}" x2="${W - pr}" y1="${y(30)}" y2="${y(30)}" stroke="#e8452c" stroke-dasharray="4 4"/><text x="${W - pr}" y="${y(30) - 4}" text-anchor="end" font-size="11" fill="#e8452c">30s</text>`;
    grid += `<circle cx="${x(29)}" cy="${y(120)}" r="5" fill="none" stroke="#3f6b4f" stroke-width="2.5"/><text x="${x(29) - 8}" y="${y(120) - 8}" text-anchor="end" font-size="11" fill="${ink}" fill-opacity=".8">target: 2:00 at move 30</text>`;
    svg.setAttribute('viewBox', `0 0 ${W} ${H}`);
    svg.innerHTML = grid + line(opp, ink, 1.5).replace('stroke="' + ink + '"', 'stroke="' + ink + '" stroke-opacity=".35"') + line(mine, '#e8a33a', 3);
    let big = 0, bigI = 0;
    mine.forEach((s, i) => { const sp = (i ? mine[i - 1] : 600) - s; if (sp > big) { big = sp; bigI = i; } });
    const at30 = mine[29], under = mine.findIndex(s => s < 30);
    $('cgCap').innerHTML = `<b style="color:#e8a33a">Your clock</b> vs opponent's (faint). Longest think: move ${bigI + 1}, ${fmt(big)}. ` +
      (at30 != null ? `At move 30 you had ${fmt(at30)}${at30 >= 120 ? ', on target.' : ' (target 2:00).'} ` : 'The game ended before move 30. ') +
      (under >= 0 ? `You dropped under 30 seconds at move ${under + 1}.` : '');
  }
  function clockGraph(gs) {
    cgGames = gs.slice(-12).reverse();
    const sel = $('cgSel');
    sel.innerHTML = cgGames.map((g, i) => `<option value="${i}">${esc(day(g))} · ${resWord(g.res)} as ${g.me === 'w' ? 'White' : 'Black'}</option>`).join('');
    sel.onchange = () => { cgCur = cgGames[+sel.value]; drawClock(); };
    cgCur = cgGames[0];
    const ro = new ResizeObserver(drawClock); ro.observe($('clockSvg'));
    drawClock();
  }

  /* ---------- trend ---------- */
  function trend(gs) {
    const rows = [];
    for (let i = 0; i < gs.length; i += 50) {
      const b = gs.slice(i, i + 50);
      if (b.length < 15) break;
      rows.push({ lab: day(b[0]) + '–' + day(b[b.length - 1]), p: Math.round(100 * b.filter(g => g.low < 30).length / b.length), n: b.length });
    }
    const max = Math.max(40, ...rows.map(r => r.p));
    $('trend').innerHTML = rows.length ? rows.map(r => `<div class="trow"><span>${esc(r.lab)}</span><div class="tb"><i style="width:${r.p / max * 100}%"></i><s style="left:${10 / max * 100}%"></s></div><b>${r.p}%</b></div>`).join('') +
      `<div class="dmeta">Newest block at the bottom${rows.at(-1).n < 50 ? ` (${rows.at(-1).n} games so far)` : ''}.</div>` : 'Not enough games yet.';
  }

  /* ---------- openings ---------- */
  function openings(gs) {
    const by = {};
    for (const g of gs.slice(-150)) {
      if (!g.eco) continue;
      const k = g.me + '|' + g.eco;
      (by[k] = by[k] || []).push(g);
    }
    const rows = Object.entries(by).filter(([, a]) => a.length >= 4).map(([k, a]) => ({ c: k[0], n: k.slice(2), g: a.length, s: score(a) }))
      .sort((a, b) => a.s - b.s).slice(0, 8);
    $('opTable').innerHTML = rows.length ? '<tr><th>Opening</th><th>You</th><th>Games</th><th>Score</th></tr>' +
      rows.map(r => `<tr><td>${esc(r.n)}</td><td>${r.c === 'w' ? 'White' : 'Black'}</td><td>${r.g}</td><td>${r.s}%<span class="sb" style="width:${r.s * .6}px"></span></td></tr>`).join('')
      : '<tr><td>Not enough games yet.</td></tr>';
  }

  /* ---------- engine ---------- */
  let eng = null, listener = null;
  function engine() {
    if (eng) return eng;
    eng = new Worker(typeof WebAssembly === 'object' ? 'stockfish.wasm.js' : 'stockfish.js');
    eng.onmessage = e => { const l = typeof e.data === 'string' ? e.data : ''; if (listener) listener(l); };
    eng.postMessage('uci');
    return eng;
  }
  function evalFen(fen, depth) {
    return new Promise(res => {
      let sc = 0, mate = null, pv = '';
      listener = l => {
        const m = l.match(/ score (cp|mate) (-?\d+)/);
        if (m) { if (m[1] === 'cp') { sc = +m[2]; mate = null; } else mate = +m[2]; const p = l.match(/ pv (.*)$/); if (p) pv = p[1]; }
        if (l.startsWith('bestmove')) {
          listener = null;
          res({ s: mate !== null ? (mate > 0 ? 10000 - mate : -10000 - mate) : sc, bm: l.split(' ')[1], pv });
        }
      };
      const T = new Chess(fen);
      if (T.game_over()) { listener = null; return res({ s: T.in_checkmate() ? -10000 : 0, bm: null, pv: '' }); }
      const guard = setTimeout(() => engine().postMessage('stop'), 8000);
      const done = listener; listener = l => { if (l.startsWith('bestmove')) clearTimeout(guard); done(l); };
      engine().postMessage('position fen ' + fen);
      engine().postMessage('go depth ' + depth);
    });
  }
  const clamp = s => Math.max(-1500, Math.min(1500, s));

  // Finds up to 3 turning points in a game, keeping only ones a quick look doesn't solve.
  async function analyze(g, onPos) {
    const C = new Chess(), fens = [C.fen()], mv = [];
    for (const s of sanList(g.pgn)) { const r = C.move(s, { sloppy: true }); if (!r) break; fens.push(C.fen()); mv.push(r); }
    const ev = [];
    for (let i = 6; i < fens.length; i++) {
      const r = await evalFen(fens[i], 9);
      const stm = fens[i].split(' ')[1];
      ev[i] = { s: clamp(stm === g.me ? r.s : -r.s), bm: r.bm, pv: r.pv };
      onPos(i / fens.length * .85);
    }
    const cands = [];
    for (let i = 6; i < mv.length; i++) {
      if (fens[i].split(' ')[1] !== g.me || !ev[i] || !ev[i + 1] || !ev[i].bm) continue;
      const drop = ev[i].s - ev[i + 1].s, played = mv[i].from + mv[i].to;
      if (ev[i].s > -300 && drop >= 150 && ev[i].bm.slice(0, 4) !== played)
        cands.push({ id: g.url + '#' + i, fen: fens[i], bm: ev[i].bm, pv: ev[i].pv, played: mv[i].san, playedUci: played, drop, me: g.me, url: g.url, end: g.end, prev: mv[i - 1] });
    }
    cands.sort((a, b) => b.drop - a.drop);
    const out = [];
    for (const c of cands.slice(0, 5)) {
      if (out.length >= 3) break;
      const deep = await evalFen(c.fen, 13);
      if (!deep.bm || deep.bm.slice(0, 4) === c.playedUci) continue;
      c.bm = deep.bm; c.pv = deep.pv; delete c.playedUci;
      const quick = await evalFen(c.fen, 1); c.q1 = 1;
      const recapture = c.prev && c.prev.captured && c.bm.slice(2, 4) === c.prev.to;
      if (quick.bm && quick.bm.slice(0, 4) === c.bm.slice(0, 4) && recapture) continue; // trivial recapture
      delete c.playedUci; c.hard = !(quick.bm && quick.bm.slice(0, 4) === c.bm.slice(0, 4));
      delete c.prev;
      out.push(c);
    }
    onPos(1);
    return out;
  }

  /* ---------- board ---------- */
  function makeBoard(el, onMove) {
    const st = { C: null, flip: false, marks: {}, sel: null, lock: false };
    function draw() {
      if (!st.C) { el.innerHTML = ''; return; }
      const bd = st.C.board(), tg = st.sel ? st.C.moves({ square: st.sel, verbose: true }).map(m => m.to) : [];
      let h = '';
      for (let r = 0; r < 8; r++) for (let c = 0; c < 8; c++) {
        const rr = st.flip ? 7 - r : r, cc = st.flip ? 7 - c : c, sq = 'abcdefgh'[cc] + (8 - rr), p = bd[rr][cc];
        const cls = ['sq', (rr + cc) % 2 ? 'd' : 'l', sq === st.sel ? 'sel' : '', tg.includes(sq) ? 'tg' : '', st.marks[sq] || ''].join(' ');
        h += `<button class="${cls}" data-sq="${sq}" aria-label="${sq}${p ? ' ' + (p.color === 'w' ? 'white' : 'black') + ' ' + p.type : ''}">${p ? `<span class="pc ${p.color}${p.type}"></span>` : ''}</button>`;
      }
      el.innerHTML = h;
    }
    el.addEventListener('click', e => {
      const t = e.target.closest('.sq'); if (!t || !st.C || st.lock) return;
      const sq = t.dataset.sq;
      if (st.sel && st.C.moves({ square: st.sel, verbose: true }).some(m => m.to === sq)) {
        const from = st.sel; st.sel = null; onMove(from, sq); draw(); return;
      }
      const p = st.C.get(sq);
      st.sel = p && p.color === st.C.turn() ? (st.sel === sq ? null : sq) : null;
      draw();
    });
    return { st, draw, set(o) { Object.assign(st, { sel: null }, o); draw(); } };
  }
  const sanOf = (fen, uci) => { const T = new Chess(fen), m = T.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] || 'q' }); return m ? m.san : uci; };
  function pvSan(fen, pv, n) {
    const T = new Chess(fen), out = [];
    for (const u of (pv || '').split(' ').slice(0, n)) { const m = u && T.move({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] || 'q' }); if (!m) break; out.push(m.san); }
    return out.join(' ');
  }
  const mark = (uci, cls) => ({ [uci.slice(0, 2)]: cls, [uci.slice(2, 4)]: cls });

  /* ---------- drills ---------- */
  let an = store.get('ch-an2') || {}, srs = store.get('ch-srs') || {};
  let cur = null, done = false, extra = false, tick = null, left = 0;
  const pref = store.get('ch-dtimer');
  const tsel = $('dTimer'); tsel.value = pref == null ? '30' : String(pref);
  tsel.onchange = () => { store.set('ch-dtimer', +tsel.value); if (cur && !done) startTimer(); };
  const deck = () => Object.values(an).flat().filter(Boolean);
  const isDue = d => !srs[d.id] || srs[d.id].due <= today();
  const DB = makeBoard($('board'), (from, to) => {
    const C = DB.st.C, m = C.move({ from, to, promotion: 'q' });
    const ok = m.from + m.to === cur.bm.slice(0, 4);
    grade(ok); reveal(ok, m.san);
  });

  function stopTimer() { clearInterval(tick); tick = null; $('dtime').textContent = ''; }
  let visible = false;
  new IntersectionObserver(es => { visible = es[0].isIntersecting; if (visible && cur && !done && !tick && left > 0) runTimer(); else if (!visible && tick) { clearInterval(tick); tick = null; } }, { threshold: .6 }).observe($('board'));
  function startTimer() {
    stopTimer(); left = +tsel.value; if (!left) return;
    $('dtime').textContent = left + 's';
    if (visible) runTimer();
  }
  function runTimer() {
    clearInterval(tick);
    tick = setInterval(() => {
      left--; $('dtime').textContent = left + 's';
      if (left <= 0) { stopTimer(); if (!done) { grade(false); reveal(false, null, true); } }
    }, 1000);
  }
  function grade(ok) {
    stopTimer();
    const s = srs[cur.id] || { b: 0 };
    s.b = ok ? Math.min(s.b + 1, 4) : 0;
    s.due = today() + [1, 3, 7, 21, 60][s.b];
    srs[cur.id] = s; store.set('ch-srs', srs);
    done = true; DB.st.lock = true; updateDue();
  }
  function reveal(ok, youSan, timeout) {
    const best = sanOf(cur.fen, cur.bm), line = pvSan(cur.fen, cur.pv, 5);
    if (!ok) DB.st.C = new Chess(cur.fen);
    DB.set({ marks: mark(cur.bm, 'ok') });
    $('dmsg').innerHTML = (ok ? `<b>Yes, ${esc(best)}.</b> ` : `${timeout ? 'Out of time. ' : youSan ? 'You chose ' + esc(youSan) + '. ' : ''}<b>Best was ${esc(best)}</b> (green). In the game you played ${esc(cur.played)}. `) +
      (line ? `<br>Engine line: ${esc(line)}` : '') + `<br><span class="dmeta">${ok ? 'Comes back in a few days.' : 'Comes back tomorrow.'}</span>`;
  }
  function show(d) {
    cur = d; done = false;
    DB.set({ C: new Chess(d.fen), flip: d.me === 'b', marks: {}, lock: false });
    $('dq').textContent = `Find the best move for ${d.me === 'w' ? 'White' : 'Black'}`;
    $('dmsg').textContent = d.hard ? 'A position where your game turned. The obvious move isn\'t the answer here.' : 'A position where your game turned.';
    $('dmeta').innerHTML = `From your game on ${esc(new Date(d.end * 1000).toLocaleDateString(undefined, { month: 'short', day: 'numeric' }))}. <a href="${d.url.startsWith('https://') ? esc(d.url) : '#'}" target="_blank" rel="noopener">Open the game</a>`;
    startTimer();
  }
  function next() {
    const ord = (a, b) => (b.hard - a.hard) || (((srs[a.id] || {}).due || 0) - ((srs[b.id] || {}).due || 0));
    const due = deck().filter(isDue).sort(ord);
    let pool = due.length ? due : (extra ? deck().sort(() => Math.random() - .5) : []);
    if (!pool.length) {
      stopTimer(); cur = null; DB.set({ C: null });
      const n = deck().length;
      $('dq').textContent = n ? 'All caught up' : 'No drills yet';
      $('dmsg').textContent = n ? `Nothing is due today. Your deck has ${n} position${n === 1 ? '' : 's'}. Press "Next position" to practice anyway.` : 'Drills appear here as the engine finishes going through your games.';
      $('dmeta').textContent = '';
      if (n) extra = true;
      return;
    }
    if (cur && pool.length > 1) pool = pool.filter(d => d.id !== cur.id);
    show(pool[0]);
  }
  function updateDue() { const n = deck().filter(isDue).length; $('due').textContent = n ? `${n} due today` : 'All caught up'; }
  $('dShow').onclick = () => { if (!cur || done) return; grade(false); reveal(false, null); };
  $('dNext').onclick = () => next();

  async function buildDeck(gs) {
    const src = gs.filter(g => g.res !== 'W' && g.url).slice(-25).reverse();
    const todo = src.filter(g => !(g.url in an)), total = todo.length;
    const stat = () => $('dstat').textContent = todo.length
      ? `Engine: ${total - todo.length} of ${total} recent games analyzed · ${deck().length} positions so far. Keep this page open to finish.`
      : `${deck().length} positions in your deck from your last ${src.length} losses and draws.`;
    updateDue(); stat();
    if (deck().length) next();
    while (todo.length) {
      const g = todo[0];
      let d = [];
      try { d = await analyze(g, f => { $('dprog').style.width = ((total - todo.length + f) / total * 100) + '%'; }); } catch (e) { d = []; }
      todo.shift();
      an[g.url] = d; store.set('ch-an2', an);
      stat(); updateDue();
      if (!cur && d.length) next();
    }
    // Re-rate older drills: "hard" means a one-move greedy look doesn't find the answer.
    for (const [u, arr] of Object.entries(an)) for (const d of arr || []) {
      if (d.q1) continue;
      const q = await evalFen(d.fen, 1); d.q1 = 1;
      d.hard = !(q.bm && q.bm.slice(0, 4) === d.bm.slice(0, 4));
      store.set('ch-an2', an);
    }
    $('dprog').style.width = '100%';
    if (!cur || !cur.hard) next();
  }

  /* ---------- opening practice ---------- */
  const LINES = [
    { n: 'French Exchange: main line', m: 'e4 e6 d4 d5 exd5 exd5 Nf3 Bd6 Bd3 Ne7 O-O O-O Re1 Bf5 Bxf5 Nxf5', note: 'Equal and comfortable. Next: …Re8, …Nd7 or …Nc6, …Qf6.' },
    { n: 'French Exchange: 4.c4', m: 'e4 e6 d4 d5 exd5 exd5 c4 Nf6 Nc3 Be7', note: 'Develop, castle, then pressure White\'s isolated d4 pawn.' },
    { n: 'French Exchange: 4.Bd3', m: 'e4 e6 d4 d5 exd5 exd5 Bd3 Bd6 Nf3 Ne7 O-O O-O Re1 Bf5', note: 'Same setup: trade off White\'s good bishop with …Bf5.' },
    { n: 'London: 5.Qb3 main line', m: 'd4 d5 Bf4 c5 e3 Nc6 c3 Qb6 Qb3 c4 Qc2 Bf5 Qc1 e6 Nf3 Nf6', note: 'Black is comfortable. Castle, then think about …b5-b4.' },
    { n: 'London: 5.Qc2', m: 'd4 d5 Bf4 c5 e3 Nc6 c3 Qb6 Qc2 Nf6 Nf3 Bg4', note: 'Develop with tempo, then …e6 and castle.' },
    { n: 'London: 4.Nf3', m: 'd4 d5 Bf4 c5 e3 Nc6 Nf3 Qb6 Qc1 Bg4', note: 'Pressure on b2 forced Qc1. Now …e6, …Nf6.' },
    { n: 'Slow 1.d4 (Colle-style)', m: 'd4 d5 Nf3 Nf6 e3 Bf5 Bd3 e6 O-O c5', note: 'Bishop out before …e6, then hit the center with …c5.' }
  ].map(l => ({ ...l, mv: l.m.split(' '), me: 'b' }));
  let osrs = store.get('ch-osrs') || {}, ol = null, oi = 0, omiss = 0, oexp = null, oextra = false;
  const oDue = l => !osrs[l.n] || osrs[l.n].due <= today();
  const clean = s => s.replace(/[+#]/g, '');
  const OB = makeBoard($('oboard'), (from, to) => {
    const C = OB.st.C, m = C.move({ from, to, promotion: 'q' });
    if (clean(m.san) === clean(ol.mv[oi])) { oi++; OB.st.marks = {}; ostep(); return; }
    C.undo(); omiss++;
    const T = new Chess(C.fen()), e = T.move(ol.mv[oi]);
    OB.set({ marks: mark(e.from + e.to, 'ok') });
    $('omsg').innerHTML = `Not ${esc(m.san)}. In this line you play <b>${esc(ol.mv[oi])}</b> (green). Play it to continue.`;
  });
  function ostep() {
    const C = OB.st.C;
    if (oi >= ol.mv.length) return ofinish();
    if (C.turn() !== ol.me) {
      OB.st.lock = true; OB.draw();
      setTimeout(() => { C.move(ol.mv[oi]); oi++; OB.st.lock = false; OB.draw(); ostep(); }, 450);
      return;
    }
    const isNew = !osrs[ol.n], T = new Chess(C.fen()), e = T.move(ol.mv[oi]);
    OB.set({ marks: isNew ? mark(e.from + e.to, 'ok') : {} });
    $('omsg').textContent = isNew ? 'New line: play the move shown in green. Next time you\'ll do it from memory.' : 'Your move.';
  }
  function ofinish() {
    const s = osrs[ol.n] || { b: -1 }, ok = omiss === 0;
    s.b = ok ? Math.min(s.b + 1, 4) : 0; s.due = today() + [1, 2, 4, 10, 30][s.b];
    osrs[ol.n] = s; store.set('ch-osrs', osrs);
    OB.st.lock = true; OB.draw();
    $('omsg').innerHTML = `<b>${ok ? 'Clean run.' : omiss + ' slip' + (omiss > 1 ? 's' : '') + '.'}</b> ${esc(ol.note)}<br><span class="dmeta">${ok ? 'Next review in ' + [1, 2, 4, 10, 30][s.b] + ' day' + (s.b ? 's' : '') + '.' : 'Comes back tomorrow.'}</span>`;
    orender();
  }
  function onext() {
    let pool = LINES.filter(oDue).sort((a, b) => (((osrs[a.n] || {}).due) || 0) - (((osrs[b.n] || {}).due) || 0));
    if (!pool.length && !oextra) {
      oextra = true; ol = null; OB.set({ C: null });
      $('oq').textContent = 'All lines done for today';
      $('omsg').textContent = 'Press "Next line" to run one anyway.';
      return;
    }
    if (!pool.length) pool = LINES.filter(l => !ol || l.n !== ol.n).sort(() => Math.random() - .5);
    ol = pool[0]; oi = 0; omiss = 0;
    $('oq').textContent = ol.n;
    OB.set({ C: new Chess(), flip: ol.me === 'b', marks: {}, lock: false });
    ostep();
  }
  function orender() {
    const n = LINES.filter(oDue).length;
    $('odue').textContent = n ? `${n} line${n > 1 ? 's' : ''} due today` : 'All caught up';
    $('olist').innerHTML = LINES.map(l => { const s = osrs[l.n]; return `<li>${esc(l.n)} <span class="dmeta">· ${!s ? 'new' : oDue(l) ? 'due' : 'next in ' + (s.due - today()) + 'd'}</span></li>`; }).join('');
  }
  $('oNext').onclick = onext;
  $('oHint').onclick = () => {
    if (!ol || oi >= ol.mv.length || OB.st.C.turn() !== ol.me) return;
    omiss++; const T = new Chess(OB.st.C.fen()), e = T.move(ol.mv[oi]);
    OB.set({ marks: mark(e.from + e.to, 'ok') });
  };
  if (typeof Chess === 'function') { orender(); onext(); }

  window.onGames = gs => {
    try { clockGraph(gs); } catch (e) { $('cgCap').textContent = 'Could not draw the clock graph.'; }
    try { trend(gs); } catch (e) { $('trend').textContent = 'Could not build the trend.'; }
    try { openings(gs); } catch (e) {}
    if (typeof Chess !== 'function' || typeof Worker !== 'function') { $('dmsg').textContent = 'Drills need a newer browser.'; return; }
    buildDeck(gs);
  };
})();
