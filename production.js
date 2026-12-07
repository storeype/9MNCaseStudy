/* production.js – Production Runs page (production.html).
   It opens on the slider state the Dashboard saved (engine.js: this browser's storage, or the page address),
   runs the same monthly engine, and shows:
   - the Production Run Tracker: days until the next reorder, days of stock, cans in stock, runs on order;
   - the Production Run Estimates moved here from the Dashboard (chart, run table, rule).
   "Reset to plan" puts the accounts back on plan (the month stays) and is shared with the Dashboard. */
(() => {
  const { MK, N, mon, fmtD, int, dim } = NMM;
  const $ = id => document.getElementById(id);
  const S = NMM.loadState();
  let D = null, Z = null;
  const days = n => `${int(n)} day${Math.round(n) === 1 ? '' : 's'}`;
  const runs = n => n > 1 ? `${n} runs` : 'one run';

  function svgOf(id) { const f = $(id); return [f.querySelector('svg'), f.clientWidth, f.clientHeight]; }
  /* the chart moved unchanged from the Dashboard */
  function prodChart() {
    const [s, W, H] = svgOf('prod'); if (!s || !W) return;
    const nar = W < 520, L = nar ? 34 : 50, R = 8, T = 26, B = 24, max = Math.max(...Z.d, 1) * 1.1;
    const bw = (W - L - R) / N, y = v => T + (1 - v / max) * (H - T - B); let h = '';
    for (let v = 0; v <= max; v += 25000) h += `<line x1="${L}" x2="${W - R}" y1="${y(v)}" y2="${y(v)}" stroke="var(--line)"/><text x="${L - 6}" y="${y(v) + 4}" text-anchor="end" class="ax">${v / 1000}k</text>`;
    for (let t = 0; t < N; t++) { let b = 0; for (const m of MK) { const v = Z.R[m.k].vol[t]; h += `<rect x="${L + t * bw + 1}" y="${y(b + v)}" width="${Math.max(bw - 2, 1)}" height="${y(b) - y(b + v)}" fill="${m.c}"/>`; b += v; } }
    for (const r of Z.runs) { const cx = L + (r.m - 1) * bw + bw / 2; h += `<path d="M${cx - 6} ${T - 16}h12l-6 10z" fill="var(--warn)"/>`; if (r.n > 1 && !nar) h += `<text x="${cx}" y="${T - 18}" text-anchor="middle" class="ax">×${r.n}</text>`; }
    h += `<line x1="${L + (S.m - .5) * bw}" x2="${L + (S.m - .5) * bw}" y1="${T}" y2="${H - B}" stroke="var(--ink)" stroke-width="1.5"/>`;
    [1, 12, 24, 36].forEach(m => h += `<text x="${L + (m - .5) * bw}" y="${H - 6}" text-anchor="middle" class="ax">M${m}</text>`);
    s.setAttribute('viewBox', `0 0 ${W} ${H}`); s.innerHTML = h;
  }

  function scenario() {
    const pc = v => Math.round(v * 100) + '%';
    return `Scenario from the Dashboard: Spain ${pc(S.f.es)}, Italy ${pc(S.f.it)}, Singapore ${pc(S.f.sg)} of planned accounts`
      + `${S.resp ? `, marketing response ${S.resp.toFixed(1)}` : ''}; 7-Eleven listing ${S.l7 ? `from month ${S.l7m} at ${S.l7c} cans a store` : 'off'}`
      + `${S.exit ? '' : '; exit rule off'}${S.shift ? '' : '; marketing not moved between markets'}. `
      + `Plan figures: ${D.source || 'data/dashboard.json'}${D.uploaded ? ' (workbook uploaded in this browser)' : ''}.`;
  }

  function render() {
    if (!D) return;
    Z = NMM.sim(D, S); S.d = Math.min(S.d, dim(S.m)); NMM.saveState(S);
    const T = NMM.tracker(Z, S.m, S.d), t = S.m - 1;
    $('m').value = S.m; $('d').max = dim(S.m); $('d').value = S.d;
    $('mv').textContent = `M${S.m} · ${mon(S.m)}`; $('dv').textContent = fmtD(T.sel);
    $('scen').textContent = scenario();

    /* Production Run Tracker */
    if (T.next) {
      $('dNext').textContent = T.daysToOrder === 0 ? 'Today' : int(T.daysToOrder);
      $('dNextS').textContent = `Order ${runs(T.next.n)} of 60,000 cans by ${fmtD(T.next.ordered)}; ready ${fmtD(T.next.arrives)} (${days(T.daysToArrival)} from now).`;
    } else { $('dNext').textContent = '–'; $('dNextS').textContent = 'No new run is needed before month 36.'; }
    $('dDos').textContent = T.dos == null ? '–' : int(T.dos);
    $('dDosS').textContent = T.dos == null ? 'No sales in the next 30 days.' : `days at ${int(T.perDay)} cans a day (next 30 days, simulated)`;
    $('dStock').textContent = int(T.stock);
    $('dStockS').textContent = `cans on ${fmtD(T.sel)}, simulated until the partner reports`;
    const w = T.onOrder.reduce((a, r) => a + r.n, 0);
    $('dWay').textContent = w ? int(w * 60000) : 'None';
    $('dWayS').textContent = w ? 'cans ordered, ready ' + T.onOrder.map(r => fmtD(r.arrives)).join(', ') : 'no run in production';

    /* Production Run Estimates (moved from the Dashboard) */
    const early = Z.runs.filter(r => r.cover > 8);
    $('plead').textContent = `${Z.runs.reduce((a, r) => a + r.n, 0)} runs of 60,000 cans over 36 months for ${int(Z.d.reduce((a, b) => a + b, 0))} cans of demand. ${early.length ? `${early.length} run${early.length > 1 ? 's' : ''} would cover more than eight months (the first is month ${early[0].m}): ask the co-packer for a smaller first run or share it with France.` : 'Every run stays under eight months of cover.'}`;
    const nx = T.next ? Z.runs.find(r => r.m === T.next.m) : null;
    $('runs').innerHTML = '<thead><tr><th>Order</th><th>Arrives</th><th class="n">Runs</th><th class="n">Cover (months)</th></tr></thead><tbody>'
      + Z.runs.filter(r => r.m >= Math.max(1, S.m - 2)).slice(0, 8).map(r => `<tr${r === nx ? ' class="now"' : ''}><td>${mon(r.order + 1)}</td><td>${mon(r.m)}</td><td class="n">${r.n}</td><td class="n">${r.cover.toFixed(1)}${r.cover > 8 ? ' ⚑' : ''}</td></tr>`).join('')
      + '</tbody>';
    prodChart();
  }

  $('m').addEventListener('input', e => { S.m = +e.target.value; render(); });
  $('d').addEventListener('input', e => { S.d = +e.target.value || 1; render(); });
  $('reset').addEventListener('click', () => { NMM.resetToPlan(S); $('rmsg').textContent = 'Back to the plan (the month stays). The Dashboard opens on it too.'; render(); });
  if (window.ResizeObserver) new ResizeObserver(() => { if (Z) prodChart(); }).observe($('prod'));

  NMM.loadData(null).then(j => {
    if (j && j.es) { D = j; render(); }
    else $('scen').textContent = 'The plan data did not load. Open the Dashboard once, or serve the folder over http.';
  });
})();
