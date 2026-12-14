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
      let sc = 0, mate = null;
      listener = l => {
        const m = l.match(/ score (cp|mate) (-?\d+)/);
        if (m) { if (m[1] === 'cp') { sc = +m[2]; mate = null; } else mate = +m[2]; }
        if (l.startsWith('bestmove')) {
          listener = null;
          res({ s: mate !== null ? (mate > 0 ? 10000 - mate : -10000 - mate) : sc, bm: l.split(' ')[1] });
        }
      };
      engine().postMessage('position fen ' + fen);
      engine().postMessage('go depth ' + depth);
    });
  }
  const clamp = s => Math.max(-1500, Math.min(1500, s));

  async function analyze(g, onPos) {
    const C = new Chess(), fens = [C.fen()], mv = [];
    for (const s of sanList(g.pgn)) { const r = C.move(s, { sloppy: true }); if (!r) break; fens.push(C.fen()); mv.push(r); }
    const ev = [];
    for (let i = 6; i < fens.length; i++) {
      const r = await evalFen(fens[i], 11);
      const stm = fens[i].split(' ')[1];
      ev[i] = { s: clamp(stm === g.me ? r.s : -r.s), bm: r.bm };
      onPos(i / fens.length);
    }
    let best = null;
    for (let i = 6; i < mv.length; i++) {
      if (fens[i].split(' ')[1] !== g.me || !ev[i] || !ev[i + 1]) continue;
      const drop = ev[i].s - ev[i + 1].s, played = mv[i].from + mv[i].to;
      if (ev[i].s > -300 && drop >= 150 && ev[i].bm && ev[i].bm.slice(0, 4) !== played && (!best || drop > best.drop))
        best = { id: g.url + '#' + i, fen: fens[i], bm: ev[i].bm, played: mv[i].san, drop, me: g.me, url: g.url, end: g.end };
    }
    return best;
  }

  /* ---------- drills ---------- */
  const GL = { k: '♚', q: '♛', r: '♜', b: '♝', n: '♞', p: '♟' };
  let an = store.get('ch-an') || {}, srs = store.get('ch-srs') || {};
  let cur = null, C = null, sel = null, done = false, marks = {}, queue = [], extra = false;
  const deck = () => Object.values(an).filter(Boolean);
  const isDue = d => !srs[d.id] || srs[d.id].due <= today();

  function drawBoard() {
    const b = $('board');
    if (!C) { b.innerHTML = ''; return; }
    const flip = cur.me === 'b', bd = C.board(), tg = sel ? C.moves({ square: sel, verbose: true }).map(m => m.to) : [];
    let h = '';
    for (let r = 0; r < 8; r++) for (let c = 0; c < 8; c++) {
      const rr = flip ? 7 - r : r, cc = flip ? 7 - c : c, sq = 'abcdefgh'[cc] + (8 - rr), p = bd[rr][cc];
      const cls = ['sq', (rr + cc) % 2 ? 'd' : 'l', sq === sel ? 'sel' : '', tg.includes(sq) ? 'tg' : '', marks[sq] || ''].join(' ');
      h += `<button class="${cls}" data-sq="${sq}" aria-label="${sq}${p ? ' ' + (p.color === 'w' ? 'white' : 'black') + ' ' + p.type : ''}">${p ? `<span class="p${p.color}">${GL[p.type]}</span>` : ''}</button>`;
    }
    b.innerHTML = h;
  }
  function sanOf(fen, uci) {
    const T = new Chess(fen), m = T.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] || 'q' });
    return m ? m.san : uci;
  }
  function grade(ok) {
    const s = srs[cur.id] || { b: 0 };
    s.b = ok ? Math.min(s.b + 1, 4) : 0;
    s.due = today() + [1, 3, 7, 21, 60][s.b];
    srs[cur.id] = s; store.set('ch-srs', srs);
    done = true; updateDue();
  }
  function reveal(ok, youSan) {
    const best = sanOf(cur.fen, cur.bm);
    marks = {}; marks[cur.bm.slice(0, 2)] = 'ok'; marks[cur.bm.slice(2, 4)] = 'ok';
    $('dmsg').innerHTML = ok ? `<b>Yes, ${esc(best)}.</b> That's the engine's top move. This one comes back in a few days.`
      : `${youSan ? 'You chose ' + esc(youSan) + '. ' : ''}<b>The best move was ${esc(best)}</b> (shown in green). In the game you played ${esc(cur.played)}. This one comes back tomorrow.`;
    if (!ok) { C = new Chess(cur.fen); }
    drawBoard();
  }
  function show(d) {
    cur = d; C = new Chess(d.fen); sel = null; done = false; marks = {};
    $('dq').textContent = `Find the best move for ${d.me === 'w' ? 'White' : 'Black'}`;
    $('dmsg').textContent = 'Click a piece, then the square to move it to. Take your time: this is the position where the game turned.';
    $('dmeta').innerHTML = `From your loss on ${esc(new Date(d.end * 1000).toLocaleDateString(undefined, { month: 'short', day: 'numeric' }))}. <a href="${d.url.startsWith('https://') ? esc(d.url) : '#'}" target="_blank" rel="noopener">Open the game</a>`;
    drawBoard();
  }
  function next() {
    const due = deck().filter(isDue).sort((a, b) => ((srs[a.id] || {}).due || 0) - ((srs[b.id] || {}).due || 0));
    let pool = due.length ? due : (extra ? deck() : []);
    if (!pool.length) {
      cur = null; C = null; drawBoard();
      const n = deck().length;
      $('dq').textContent = n ? 'All caught up' : 'No drills yet';
      $('dmsg').textContent = n ? `Nothing is due today. Your deck has ${n} position${n === 1 ? '' : 's'}. Press "Next position" to practice anyway.` : 'Drills appear here as the engine finishes going through your losses.';
      $('dmeta').textContent = '';
      if (n) extra = true;
      return;
    }
    if (cur && pool.length > 1) pool = pool.filter(d => d.id !== cur.id);
    show(pool[0]);
  }
  function updateDue() {
    const n = deck().filter(isDue).length;
    $('due').textContent = n ? `${n} due today` : 'All caught up';
  }
  $('board').addEventListener('click', e => {
    const t = e.target.closest('.sq'); if (!t || !C || done) return;
    const sq = t.dataset.sq;
    if (sel && C.moves({ square: sel, verbose: true }).some(m => m.to === sq)) {
      const m = C.move({ from: sel, to: sq, promotion: 'q' }); sel = null;
      const ok = m.from + m.to === cur.bm.slice(0, 4);
      grade(ok); reveal(ok, m.san); return;
    }
    const p = C.get(sq);
    sel = p && p.color === C.turn() ? (sel === sq ? null : sq) : null;
    drawBoard();
  });
  $('dShow').onclick = () => { if (!cur || done) return; grade(false); reveal(false, null); };
  $('dNext').onclick = () => next();

  async function buildDeck(gs) {
    const losses = gs.filter(g => g.res === 'L' && g.url).slice(-15).reverse();
    const todo = losses.filter(g => !(g.url in an));
    const total = todo.length;
    const stat = () => $('dstat').textContent = total ? `Engine: ${total - todo.length} of ${total} recent losses analyzed · ${deck().length} positions in your deck` : `${deck().length} positions in your deck from your last ${losses.length} losses`;
    updateDue(); stat();
    if (deck().length) next();
    while (todo.length) {
      const g = todo.shift();
      let d = null;
      try { d = await analyze(g, f => { $('dprog').style.width = ((total - todo.length - 1 + f) / total * 100) + '%'; }); } catch (e) { d = null; }
      an[g.url] = d; store.set('ch-an', an);
      $('dprog').style.width = ((total - todo.length) / total * 100) + '%';
      stat(); updateDue();
      if (!cur && d) next();
    }
    if (!cur) next();
  }

  window.onGames = gs => {
    try { clockGraph(gs); } catch (e) { $('cgCap').textContent = 'Could not draw the clock graph.'; }
    try { trend(gs); } catch (e) { $('trend').textContent = 'Could not build the trend.'; }
    try { openings(gs); } catch (e) {}
    if (typeof Chess !== 'function' || typeof Worker !== 'function') { $('dmsg').textContent = 'Drills need a newer browser.'; return; }
    buildDeck(gs);
  };
})();
