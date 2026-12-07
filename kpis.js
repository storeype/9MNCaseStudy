/* KPIs page (kpis.html): eight marketing KPIs as a heat map (brand is left out: no number in the plan;
   days of stock moved to the Production Runs page and DSO was dropped, 5 Dec 2026).
   Size of a square: how much the KPI can still move payback from the selected month on. It starts from the
   workbook's influence (change in portfolio payback for a ±10% move, data/lineage.json) and is scaled by the
   share of that KPI's base (contribution, accounts, opening cost, volume) still ahead of the selected month,
   under the simulated actuals. So squares grow and shrink with the month and with the inputs.
   Colour: the selected month against the KPI's marketing-plan target (green above, red below, deeper the further away;
   amber within ±5% of the target, «on the line»). Brand has no estimate (hatched).
   Simulated actuals (accounts, sell-through, contribution per can, churn) stand in for partner data.
   Reads data/dashboard.json and data/lineage.json only. */
(() => {
  const $ = id => document.getElementById(id);
  const MK = [{k:'es',n:'Spain',c:'var(--es)'},{k:'it',n:'Italy',c:'var(--it)'},{k:'sg',n:'Singapore',c:'var(--sg)'}];
  const N = 36, CH0 = .02;
  const SG_UNIVERSE = 573; // Assumptions A174 (B175 text): ~505 gyms + ~68 gaming cafés
  const int = v => Math.round(v).toLocaleString('en-GB');
  const sg = v => Math.abs(v) < .005 ? '±0%' : (v >= 0 ? '+' : '−') + Math.round(Math.abs(v) * 100) + '%';
  const esc = s => String(s).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const mon = n => new Date(2027, 5 + n, 1).toLocaleDateString('en-GB', {month:'short', year:'numeric'});   // month 1 = July 2027
  const MARK = {1:'Launch',6:'Review',12:'Gate B',13:'7-Eleven gate',24:'Year 2',36:'Payback'};
  const tgtSell = k => k === 'it' ? 30 : 60;
  let D = null, INF = null, X = null, P = null;
  const S = { m:12, mk:'all', size:'now', sel:'act', src:'sim', rA:1, rS:1, rC:1, ch:CH0 };
  /* Simulated partner data (the biggest assumption: no partner reports exist yet).
     'sim' = the plan with month-to-month swings (seeded, so every viewer sees the same numbers);
     'low' / 'high' = the workbook's account-model band (Financial model - Scenarios §1, year-3 volume vs base);
     'plan' = no swings. Swing sizes are our assumption. */
  const BAND = { low:{es:.361, it:.369, sg:.361}, high:{es:2.114, it:2.093, sg:2.114} };
  const SEED = {es:11, it:23, sg:37};
  const rng = seed => () => { seed |= 0; seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
  const walk = (seed, amp, rho = .7) => { const r = rng(seed); let v = 0; return Array.from({length:N}, () => (v = rho * v + (r() * 2 - 1) * amp)); };

  const INF0 = {CV1:{ES:2.11,IT:3.62,SG:4.42,ALL:2.72},CV3:{ES:2.3,IT:4.02,SG:4.61,ALL:2.96},CV4:{ES:.32,IT:.85,SG:1.13,ALL:.51},
    CM2:{ES:.37,IT:.82,SG:.4,ALL:.48},CW1:{ES:.76,IT:.76,SG:.32,ALL:.7},CC10:{ES:3.89,IT:5.8,SG:5.6,ALL:4.52},XC3:{ES:0,IT:0,SG:13.9,ALL:1.8}};
  const infv = (id, f = 1) => { const v = (INF && INF[id]) || INF0[id]; const key = S.mk === 'all' ? 'ALL' : S.mk.toUpperCase(); return ((v && v[key] != null) ? v[key] : 0) * f; };
  const mks = () => S.mk === 'all' ? MK : MK.filter(x => x.k === S.mk);
  const add = (a, f) => a.reduce((s, x) => s + f(x), 0);

  /* simulated series per market: accounts, cans per account, contribution per can and churn moved by the sliders */
  function sim(m, fa, fs, fc, ch) {
    const nw = m.new.map((v, t) => v * fa[t]), act = [];
    nw.forEach((v, t) => act.push(t ? act[t - 1] * (1 - ch[t]) + v : v));
    const stp = m.vol.map((v, t) => m.act[t] ? v / m.act[t] : 0), cpp = m.con.map((v, t) => m.vol[t] ? v / m.vol[t] : 0);
    const a = m.open.map((v, t) => m.new[t] ? v / m.new[t] : 0);
    const st = stp.map((v, t) => v * fs[t]), cp = cpp.map((v, t) => v * fc[t]);
    const vol = act.map((x, t) => x * st[t]), con = vol.map((v, t) => v * cp[t]), open = nw.map((v, t) => v * a[t]);
    const per = act.map((x, t) => x ? con[t] / x : 0);            // contribution per active account
    const G = Array(N + 1).fill(0); for (let t = N - 1; t >= 0; t--) G[t] = per[t] + (1 - (ch[t + 1] ?? ch[t])) * G[t + 1];
    return { new:nw, act, vol, con, open, st, cp, a, G, stp, ch };
  }
  function build() {
    X = {}; P = {}; const one = Array(N).fill(1), c0 = Array(N).fill(CH0);
    MK.forEach(x => {
      const s = SEED[x.k], noisy = S.src !== 'plan', lvl = BAND[S.src] ? BAND[S.src][x.k] : 1;
      const wa = noisy ? walk(s, .07) : Array(N).fill(0), ws = noisy ? walk(s + 101, .08) : Array(N).fill(0), wc = noisy ? walk(s + 202, .025) : Array(N).fill(0), wk = noisy ? walk(s + 303, .18) : Array(N).fill(0);
      /* churn swings are centred: over the 36 months they average exactly the churn slider (plan 2%). Uncentred, the
         seeded swings averaged +3.6% (Spain) and +7.6% (Italy) above it, so the simulation carried a worse churn than
         the plan by chance (review of 5 Dec: «Why is churn always red?»). The other swings are smaller (.025–.08 against .18, mean bias ≤ 2.2%) and stay as they were. */
      const wk0 = wk.reduce((a, b) => a + b, 0) / N;
      const fa = wa.map(v => lvl * (1 + v) * S.rA), fs = ws.map(v => (1 + v) * S.rS), fc = wc.map(v => (1 + v) * S.rC), ch = wk.map(v => Math.max(.002, S.ch * (1 + v - wk0)));
      X[x.k] = sim(D[x.k], fa, fs, fc, ch); P[x.k] = sim(D[x.k], one, one, one, c0);
    });
  }
  const churnAt = t => { const tt = Math.max(1, t); return share(add(ms(), x => X[x.k].act[tt - 1] * X[x.k].ch[tt]), add(ms(), x => X[x.k].act[tt - 1])); };
  const rem = (arr, t0, t1 = N) => arr.slice(t0, t1).reduce((a, b) => a + b, 0);
  const share = (num, den) => den > 0 ? num / den : 0;
  const ms = () => mks();
  const B = {   // share of each KPI's base still ahead of month t0, simulated over plan-from-month-1
    con: t0 => share(add(ms(), x => rem(X[x.k].con, t0)), add(ms(), x => rem(P[x.k].con, 0))),
    newv: t0 => share(add(ms(), x => X[x.k].new.slice(t0).reduce((a, v, i) => a + v * X[x.k].G[t0 + i], 0)), add(ms(), x => P[x.k].new.reduce((a, v, i) => a + v * P[x.k].G[i], 0))),
    churn: t0 => share(add(ms(), x => X[x.k].act.slice(t0).reduce((a, v, i) => a + v * X[x.k].ch[Math.min(N - 1, t0 + i + 1)] * X[x.k].G[t0 + i + 1], 0)), add(ms(), x => P[x.k].act.reduce((a, v, i) => a + v * CH0 * P[x.k].G[i + 1], 0))),
    open: t0 => share(add(ms(), x => rem(X[x.k].open, t0)), add(ms(), x => rem(P[x.k].open, 0))),
    samp: t0 => share(add(ms(), x => rem(X[x.k].new, t0, 12)), add(ms(), x => rem(P[x.k].new, 0, 12))),
    sgc: t0 => share(rem(X.sg.con, t0), rem(P.sg.con, 0)),
    vol: t0 => share(add(ms(), x => rem(X[x.k].vol, t0)), add(ms(), x => rem(P[x.k].vol, 0)))
  };
  const aOpen = () => share(add(ms(), x => rem(X[x.k].open, 0)), add(ms(), x => rem(X[x.k].new, 0))) || 35;
  const craCost = () => { const t0 = S.m - 1; let keep = 1; for (let i = 0; i < 6; i++) keep *= 1 - churnAt(Math.min(N - 1, t0 + i)); return (aOpen() + 14) / keep; };

  const wavg = (f, w, t) => share(add(ms(), x => f(x.k, t) * w(x.k, t)), add(ms(), x => w(x.k, t)));

  const KPIS = [
    { id:'act', xl:'Excel v9 › Financial model - Engine, Active accounts F5:F40 (Spain) / AG5:AG40 (Italy) / BH5:BH40 (Singapore); gate floors Marketing B49:B52 and block G (A55:J62)', doc:'Marketing plan › KPIs and Stop / Go Gates, row «Active accounts»', name:'Active accounts', short:'Accounts', tag:'Gate B test',
      def:'Accounts that ordered in the last 60 days.', target:'Month 12: plan 507 / 407 / 84; gate ≥ 304 / 244 / 50 (60%)',
      why:'Gate B at month 12, all three markets: active accounts ≥ 60% of plan → continue; 40–60% → halve year-2 marketing and review the partner; < 40% → exit through the volume-linked clause.',
      src:'Partner sell-in + CRM', inf:'CV3', base:'con', infNote:'moves Q like sell-through (CV3), on the contribution still ahead',
      tile:t => { const A = add(ms(), x => X[x.k].act[t]), F = .6 * add(ms(), x => P[x.k].act[t]); return { v:int(A), u:'active accounts', h:A / F - 1, hs:'vs the 60% gate floor' }; },
      card:(k, t) => ({ v:int(X[k].act[t]), s:`${mon(t + 1)} · plan ${int(P[k].act[t])} · gate floor ${int(P[k].act[t] * .6)}` }),
      chart:{ type:'rows', s:k => X[k].act, p:k => P[k].act, band:true, title:'Active accounts by month', note:'Solid: simulated. Dashed: plan. Shaded: 60–100% of plan. Red tick at month 12: the 40% exit line.' } },
    { id:'new', xl:'Excel v9 › Financial model - Engine, New accounts E5:E40 / AF5:AF40 / BG5:BG40; credible band Assumptions A175–A177', doc:'Marketing plan › KPIs and Stop / Go Gates, row «New accounts per month»', name:'New accounts per month', short:'New accounts',
      def:'Accounts opened with the opening offer.', target:'≈ 53 / 43 / 9 a month at full rate (from month 4)',
      why:'N in the formula’s N × a: it builds the account base and carries the opening cost a ≈ €35.',
      src:'Partner', inf:'CV1', base:'newv', infNote:'CV1, on the contribution the accounts opened from here can still earn',
      tile:t => { const n = add(ms(), x => X[x.k].new[t]), f = add(ms(), x => P[x.k].new[3]); return { v:int(n), u:'a month', h:n / f - 1, hs:'vs the full rate' }; },
      card:(k, t) => ({ v:int(X[k].new[t]), s:`${mon(t + 1)} · full rate ≈ ${int(P[k].new[3])}` }),
      chart:{ type:'rows', s:k => X[k].new, p:k => P[k].new, title:'New accounts by month', note:'Months 1–3 run at half rate (launch ramp). Solid: simulated; dashed: plan.' } },
    { id:'churn', xl:'Excel v9 › Financial model - Inputs, monthly churn C27:E27 (2%); Assumptions A184', doc:'Marketing plan › KPIs and Stop / Go Gates, row «Reorder and churn»', name:'Reorder and churn', short:'Churn',
      def:'Share of new accounts reordering within 60 days; monthly churn of active accounts.', target:'≥ 70% reorder; churn ≤ 2% a month',
      src:'Partner', inf:'CV4', base:'churn', infNote:'CV4, on the accounts and months still ahead',
      tile:t => { const c = churnAt(t), lost = t ? add(ms(), x => X[x.k].act[t - 1] * X[x.k].ch[t]) : 0; return { v:(c * 100).toFixed(1) + '%', u:`a month · ${int(lost)} account${Math.round(lost) === 1 ? '' : 's'} lost`, h:(CH0 - c) / CH0 + 1e-9, hs:'vs the 2% limit' }; },
      card:(k, t) => ({ v:(X[k].ch[Math.max(1, t)] * 100).toFixed(1) + '%', s:`churn · ${int(t ? X[k].act[t - 1] * X[k].ch[t] : 0)} accounts lost in ${mon(t + 1)}` }),
      chart:{ type:'rows', s:k => X[k].act.map((v, i) => i ? X[k].act[i - 1] * X[k].ch[i] : 0), p:k => P[k].act.map((v, i) => i ? P[k].act[i - 1] * CH0 : 0), title:'Accounts lost to churn each month', note:'Plan churn 2% a month (Financial model - Inputs). The 60-day reorder rate comes from the partner.' } },
    { id:'sell', xl:'Excel v9 › Financial model - Engine, Volume Q ÷ Active accounts (G÷F, AH÷AG, BI÷BH, rows 5–40); sell-through Financial model - Inputs C26:E26 (60; Italy 30.3); Assumptions A116, A188', doc:'Marketing plan › KPIs and Stop / Go Gates, row «Sell-through per account»', name:'Sell-through per account', short:'Sell-through',
      def:'Cans per active account per month.', target:'≥ 60 (Italy ≥ 30 blended)',
      src:'Sell-out reports', inf:'CV3', base:'con', infNote:'CV3, on the contribution still ahead',
      tile:t => { const w = add(ms(), x => X[x.k].act[t]); const h = add(ms(), x => X[x.k].act[t] * (X[x.k].st[t] / tgtSell(x.k) - 1)) / w; return { v:ms().map(x => ({es:'ES',it:'IT',sg:'SG'})[x.k] + ' ' + int(X[x.k].st[t])).join(' · '), u:'cans per account (ES · IT · SG)', h, hs:'vs target: ES ≥ 60 · IT ≥ 30 · SG ≥ 60' }; },
      card:(k, t) => ({ v:int(X[k].st[t]), s:`cans per account · target ≥ ${tgtSell(k)}` }),
      chart:{ type:'lines', s:k => X[k].st, lines:[{v:60, l:'≥ 60'}, {v:30, l:'Italy ≥ 30'}], fmt:v => int(v), title:'Cans per active account by month', note:'Months 1–3 include the opening orders.' } },
    { id:'cra', xl:'Excel v9 › Financial model - Inputs, account-opening cost a C15:E15 (€34.65); Financial model - Engine, Account opening N×a N / AO / BP; Assumptions A130. The ≈ €14 sampling and the €60 ceiling are only in the marketing plan', doc:'Marketing plan › KPIs and Stop / Go Gates, row «Cost per retained account»', name:'Cost per retained account', short:'Cost / account',
      def:'(Opening offer + sampling) ÷ accounts still active after 6 months.', target:'≤ €60',
      why:'Our target: a (€35) + year-1 sampling per account opened (≈ €14) + a margin.', whyL:'Where the target comes from',
      src:'9MM', inf:'CM2', base:'open', infNote:'CM2 (account-opening cost), on the openings still ahead',
      tile:() => { const c = craCost(); return { v:'≈ €' + Math.round(c), u:'per retained account', h:(60 - c) / 60, hs:'under the €60 ceiling' }; },
      goal:'cra' },
    { id:'samp', xl:'Not in the Excel: the ≥ 5 target and the 10,000 cans → 50 accounts derivation are only in the marketing plan', doc:'Marketing plan › KPIs and Stop / Go Gates, row «Sampling conversion»', name:'Sampling conversion', short:'Sampling', est:true,
      def:'Accounts opened per 1,000 cans sampled.', target:'≥ 5',
      why:'Our target: 10,000 cans → ≥ 50 accounts (≈ 10% of year-1 openings).', whyL:'Where the target comes from',
      src:'Events log', inf:'CV1', infF:.1, base:'samp', infNote:'≈ 10% of year-1 openings × CV1, on the year-1 openings still ahead',
      tile:t => { const f = share(add(ms(), x => X[x.k].new[t]), add(ms(), x => P[x.k].new[t])); return { v:(5 * f).toFixed(1), u:'accounts per 1,000 cans', h:(f - 1) + 1e-9, hs:t < 12 ? 'vs ≥ 5' : 'vs ≥ 5 (year 1 over)' }; },
      big:['10,000 cans sampled', '≥ 50 accounts opened'] },
    { id:'sgd', xl:'Excel v9 › Financial model - Engine, Singapore Active accounts BH5:BH40; 7-Eleven gate Decision - Verdict C21 and Assumptions A185, A193, B205', doc:'Marketing plan › KPIs and Stop / Go Gates, row «Singapore numeric distribution»', name:'Singapore numeric distribution', short:'Singapore ND', only:'sg',
      def:'Numeric distribution = outlets stocking 9MM ÷ outlets in the Singapore base universe (573: ~505 gyms + ~68 gaming cafés). Counts outlets, not sales. 7-Eleven (~450 stores) is a badge, not part of the ratio. Independent minimarts are not counted (no source yet).', target:'Plan ND by month: M12 (Gate B) ≈ 14.6%; M36 ≈ 38.5%. Gate floor 60% of plan; exit line 40% of plan.',
      why:'Gate B (M12): ND ≥ 60% of plan → continue; 40–60% → recovery plan with the importer within 30 days; < 40% → MD decides exit. Below plan 3 months in a row with sell-through on plan → coverage problem: enforce the importer terms (Contracts & payment). Read with sell-through: ND low → spend on account opening; sell-through low → spend on sampling. After halal (≈ M7) ND growth should speed up. 7-Eleven not listed by M13 → drop the pitch from M19 or switch to Cheers / FairPrice Xpress.',
      src:'Singapore importer (monthly outlet list)', inf:'CV1', base:'sgc', infNote:'CV1 (new accounts), Singapore, on Singapore’s contribution still ahead',
      tile:t => { const N = X.sg.act[t] / SG_UNIVERSE, PN = P.sg.act[t] / SG_UNIVERSE; return { v:(N * 100).toFixed(1) + '%', u:`${int(X.sg.act[t])} of ${SG_UNIVERSE} outlets`, h:N / PN - 1, hs:'vs plan ND for the month' }; },
      card:(k, t) => { const PN = P.sg.act[t] / SG_UNIVERSE; return { v:(X[k].act[t] / SG_UNIVERSE * 100).toFixed(1) + '%', s:`${mon(t + 1)} · plan ND ${(PN * 100).toFixed(1)}% · gate floor ${(PN * 60).toFixed(1)}% · exit ${(PN * 40).toFixed(1)}% · 7-Eleven: not in the base case` }; },
      chart:{ type:'rows', s:k => X[k].act, p:k => P[k].act, only:['sg'], mark:13, markL:'7-Eleven gate', title:'Singapore: active accounts (no 7-Eleven in the base)', note:'Solid: simulated; dashed: plan. The dashboard has the 7-Eleven listing toggle.' } },
    { id:'cpc', xl:'Excel v9 › Financial model - Engine, Contribution per can I5:I40 / AJ5:AJ40 / BK5:BK40; month-36 level Financial model - Summary C26:E26 (€0.374 / €0.381 / €0.416)', doc:'Marketing plan › KPIs and Stop / Go Gates, row «Contribution per can»', name:'Contribution per can', short:'Contribution / can',
      def:'(1 − 4%) × P net − 1.03 × (0.40 + L)', target:'≥ €0.35',
      src:'Finance', inf:'CC10', base:'con', infNote:'CC10 (a 10% move in the €0.40 can moves c by about 11%), on the contribution still ahead',
      tile:t => { const c = share(add(ms(), x => X[x.k].con[t]), add(ms(), x => X[x.k].vol[t])); return { v:'€' + c.toFixed(3), u:'a can', h:c / .35 - 1, hs:'vs ≥ €0.35' }; },
      card:(k, t) => ({ v:'€' + X[k].cp[t].toFixed(3), s:`per can in ${mon(t + 1)} · target ≥ €0.35` }),
      chart:{ type:'lines', s:k => X[k].cp, lines:[{v:.35, l:'≥ €0.35'}], fmt:v => '€' + v.toFixed(2), floor:'auto', title:'Contribution per can by month', note:'It rises as freight per can falls with volume (full trucks: Spain from about month 8, Italy from about month 18).' } }
  ];
  const visible = () => KPIS.filter(k => !k.only || S.mk === 'all' || S.mk === k.only);
  const weight = k => {
    if (S.size === 'eq') return 1;
    if (!k.inf) return 0;
    const w = infv(k.inf, k.infF || 1);
    if (S.size === 'inf') return w;
    const h = k.tile(S.m - 1).h;                       // below target = priority: the square grows with the shortfall
    return w * B[k.base](S.m - 1) * (1 + 2 * Math.max(0, -(h || 0)));
  };

  /* On the line: within ±5% of the target the square is amber, not green or red. Several plans sit on their target
     (churn 2% against ≤ 2%, Singapore ND and new accounts against their own plan), so a month a few percent off was
     painted as a full pass or fail. At Gate B ±5% of the 2% churn limit is about one account lost, portfolio-wide. */
  const ON_LINE = .05, ON_COL = 'hsl(40 70% 34%)';
  function col(h) {
    if (h == null) return null;
    if (Math.abs(h) < ON_LINE) return ON_COL;
    if (h < 0) { const t = Math.min(1, -h / .3); return `hsl(2 68% ${46 - t * 18}%)`; }
    const t = Math.min(1, h / .3); return `hsl(145 52% ${40 - t * 18}%)`;
  }
  function squarify(items, x, y, w, h) {
    const out = []; let rest = items.slice();
    while (rest.length) {
      const sh = Math.min(w, h); let row = [], best = Infinity;
      for (const it of rest) {
        const r = [...row, it], s = r.reduce((a, b) => a + b.a, 0), mx = Math.max(...r.map(o => o.a)), mn = Math.min(...r.map(o => o.a));
        const worst = Math.max(sh * sh * mx / (s * s), (s * s) / (sh * sh * mn));
        if (worst <= best) { best = worst; row = r; } else break;
      }
      const s = row.reduce((a, b) => a + b.a, 0);
      if (!row.length || !(s > 0)) break;
      if (w >= h) { const cw = s / h; let cy = y; row.forEach(o => { const ch = o.a / cw; out.push({...o, x, y:cy, w:cw, h:ch}); cy += ch; }); x += cw; w -= cw; }
      else { const rh = s / w; let cx = x; row.forEach(o => { const cwid = o.a / rh; out.push({...o, x:cx, y, w:cwid, h:rh}); cx += cwid; }); y += rh; h -= rh; }
      rest = rest.slice(row.length);
    }
    return out;
  }

  function info(K) {
    const T = K.tile(S.m - 1), w = weight(K);
    $('det').innerHTML = `<b>${esc(K.name)}</b> · ${esc(T.v)} ${esc(T.u)} · ${T.h == null ? 'no estimate yet' : esc(sg(T.h) + ' ' + T.hs)} · target ${esc(K.target)} · square: ${S.size === 'eq' ? 'equal size' : (K.inf ? w.toFixed(2) + ' months of payback per ±10%' + (S.size === 'now' ? ' still in play from ' + mon(S.m) : '') : 'not in the formula')}<br><span class="dsrc">Source: ${esc(K.xl)} · ${esc(K.doc)}</span>`;
  }
  function heat() {
    const box = $('tm'), W = box.clientWidth, H = box.clientHeight; if (!W || !D) return;
    const t = S.m - 1, ks = visible();
    const raw = ks.map(k => { const w = weight(k); return { k, w: Number.isFinite(w) && w > 0 ? w : 0 }; });   // a bad number must never freeze the map
    const tot = raw.reduce((a, b) => a + b.w, 0) || 1, floor = tot * .015;
    const items = raw.map(o => ({ ...o, w2: Math.max(o.w, floor) })).sort((a, b) => b.w2 - a.w2);
    const t2 = items.reduce((a, b) => a + b.w2, 0);
    items.forEach(o => o.a = o.w2 / t2 * W * H);
    box.innerHTML = squarify(items, 0, 0, W, H).map(o => {
      const T = o.k.tile(t), c = col(T.h), m = Math.min(o.w, o.h);
      const fs1 = Math.max(11, Math.min(24, Math.min(o.w / 9, o.h / 5))), fs2 = Math.max(13, Math.min(52, Math.min(o.w / 5.5, o.h / 3.2)));
      let room = o.h - 14; const lines = [], inner = Math.max(20, o.w - 18);
      const rows = (txt, px, k = .56) => Math.max(1, Math.ceil(String(txt).length * px * k / inner));
      const push = (html, need) => { if (room >= need) { lines.push(html); room -= need; return true; } return false; };
      const nm = o.w > 150 ? o.k.name : o.k.short;
      push(`<b style="font-size:${fs1}px">${esc(nm)}</b>`, fs1 * 1.2 * rows(nm, fs1, .6));
      push(`<span class="tv" style="font-size:${fs2}px">${esc(T.v)}</span>`, fs2 * 1.1 * rows(T.v, fs2, .58));
      const th = T.h == null ? 'no estimate yet' : sg(T.h) + ' ' + T.hs, tu = T.u + (o.k.est ? ' · estimate' : '');
      if (o.w > 90) push(`<span class="th">${esc(th)}</span>`, 17 * rows(th, 13));
      if (o.w > 120) push(`<span class="tu">${esc(tu)}</span>`, 17 * rows(tu, 13));
      const lab = `${o.k.name}: ${T.v} ${T.u}${T.h == null ? ', no estimate yet' : ', ' + sg(T.h) + ' ' + T.hs}`;
      return `<button class="tile${c ? '' : ' nd'}${o.k.id === S.sel ? ' sel' : ''}${T.flash ? ' flash-' + T.flash : ''}" data-k="${o.k.id}" style="left:${o.x}px;top:${o.y}px;width:${o.w}px;height:${o.h}px;${c ? 'background:' + c : ''}" aria-label="${esc(lab)}">${lines.join('')}</button>`;
    }).join('');
    box.querySelectorAll('.tile').forEach(b => {
      const K = KPIS.find(k => k.id === b.dataset.k);
      b.addEventListener('mouseenter', () => info(K)); b.addEventListener('focus', () => info(K));
      b.addEventListener('click', () => { S.sel = K.id; info(K); detail(); box.querySelectorAll('.tile').forEach(x => x.classList.toggle('sel', x === b)); if (!document.fullscreenElement) $('detail').scrollIntoView({block:'start'}); });
    });
    $('mo').textContent = `M${S.m} · ${mon(S.m)}${MARK[S.m] ? ' · ' + MARK[S.m] : ''}`;
    $('t1').textContent = `M1 · ${mon(1)} launch`;
    const sel = KPIS.find(k => k.id === S.sel); if (sel && visible().includes(sel)) info(sel);
  }

  function svgOf(id) { const f = $(id); return [f.querySelector('svg'), f.clientWidth, f.clientHeight]; }
  function rowsChart(C) {
    const [s, W, H] = svgOf('kchart'); const nar = W < 520, L = nar ? 8 : 44, R = nar ? 8 : 56;
    const mk = ms().filter(m => !C.only || C.only.includes(m.k)); const gap = 14, rows = mk.length, rh = (H - 20 - gap * (rows - 1)) / rows;
    const x = t => L + t / (N - 1) * (W - L - R); let h = '';
    mk.forEach((m, i) => {
      const Sx = C.s(m.k), Px = C.p ? C.p(m.k) : null, top = i * (rh + gap), max = Math.max(...Sx, ...(Px || [0])) * 1.08 || 1, y = v => top + rh - v / max * rh;
      if (C.band && Px) h += `<polygon points="${Px.map((v, t) => `${x(t)},${y(v)}`).join(' ')} ${Px.map((v, t) => `${x(t)},${y(v * .6)}`).reverse().join(' ')}" fill="${m.c}" opacity=".12"/>`;
      h += `<line x1="${L}" x2="${W - R}" y1="${top + rh}" y2="${top + rh}" stroke="var(--line)"/>`;
      if (Px) h += `<polyline points="${Px.map((v, t) => x(t) + ',' + y(v)).join(' ')}" fill="none" stroke="${m.c}" stroke-width="1.5" stroke-dasharray="6 4"/>`;
      h += `<polyline points="${Sx.map((v, t) => x(t) + ',' + y(v)).join(' ')}" fill="none" stroke="${m.c}" stroke-width="3"/>`;
      if (C.band && Px) { const g = y(Px[11] * .4); h += `<line x1="${x(11) - 7}" x2="${x(11) + 7}" y1="${g}" y2="${g}" stroke="var(--bad)" stroke-width="3"/>`; }
      h += `<circle cx="${x(S.m - 1)}" cy="${y(Sx[S.m - 1])}" r="5" fill="${m.c}" stroke="var(--bg)" stroke-width="2"/>`;
      h += `<text x="${L + 4}" y="${top + 14}" class="axl">${m.n}</text>`;
      if (!nar) h += `<text x="${W - R + 6}" y="${y(Sx[N - 1]) + 4}" class="ax">${int(Sx[N - 1])}</text>`;
    });
    const mark = C.band ? 12 : C.mark; if (mark) h += `<line x1="${x(mark - 1)}" x2="${x(mark - 1)}" y1="0" y2="${H - 20}" stroke="var(--muted)" stroke-dasharray="3 3"/><text x="${x(mark - 1) + 6}" y="${H - 26}" class="ax">${esc(C.markL || 'Gate B')}</text>`;
    h += `<line x1="${x(S.m - 1)}" x2="${x(S.m - 1)}" y1="0" y2="${H - 20}" stroke="var(--ink)" stroke-width="1.5"/>`;
    [1, 12, 24, 36].forEach(t => h += `<text x="${x(t - 1)}" y="${H - 4}" text-anchor="middle" class="ax">M${t}</text>`);
    s.setAttribute('viewBox', `0 0 ${W} ${H}`); s.innerHTML = h;
  }
  function linesChart(C) {
    const [s, W, H] = svgOf('kchart'); const nar = W < 520, L = nar ? 44 : 56, R = nar ? 10 : 96, T = 10, B2 = 24;
    const all = ms().flatMap(m => C.s(m.k)).concat(C.lines.map(o => o.v));
    const lo = C.floor === 'auto' ? Math.min(...all) * .92 : 0, hi = Math.max(...all) * 1.08;
    const x = t => L + t / (N - 1) * (W - L - R), y = v => T + (H - T - B2) * (1 - (v - lo) / (hi - lo)); let h = '';
    [lo, (lo + hi) / 2, hi].forEach(v => h += `<line x1="${L}" x2="${W - R}" y1="${y(v)}" y2="${y(v)}" stroke="var(--line)"/><text x="${L - 6}" y="${y(v) + 4}" text-anchor="end" class="ax">${esc(C.fmt(v))}</text>`);
    C.lines.forEach(o => h += `<line x1="${L}" x2="${W - R}" y1="${y(o.v)}" y2="${y(o.v)}" stroke="var(--bad)" stroke-width="2" stroke-dasharray="6 4"/><text x="${W - R + 6}" y="${y(o.v) + 4}" class="axl" style="fill:var(--bad)">${esc(o.l)}</text>`);
    ms().forEach(m => { const Sx = C.s(m.k); h += `<polyline points="${Sx.map((v, t) => x(t) + ',' + y(v)).join(' ')}" fill="none" stroke="${m.c}" stroke-width="2.5"${m.k === 'sg' ? ' stroke-dasharray="7 5"' : ''}/>`; });
    h += `<line x1="${x(S.m - 1)}" x2="${x(S.m - 1)}" y1="${T}" y2="${H - B2}" stroke="var(--ink)" stroke-width="1.5"/>`;
    [1, 12, 24, 36].forEach(t => h += `<text x="${x(t - 1)}" y="${H - 4}" text-anchor="middle" class="ax">M${t}</text>`);
    s.setAttribute('viewBox', `0 0 ${W} ${H}`); s.innerHTML = h;
  }
  function goalBlock(K) {
    if (K.goal === 'cra') {
      const a = Math.round(aOpen()), c = craCost(), max = 70;
      return `<div class="kbar" role="img" aria-label="Opening offer about €${a} plus sampling about €14, divided by the share still active after six months, against a ceiling of €60"><span style="width:${a / max * 100}%;background:var(--ink)"><b>€${a}</b></span><span style="width:${14 / max * 100}%;background:var(--muted)"><b>€14</b></span><span style="width:${(c - a - 14) / max * 100}%;background:var(--line);color:var(--ink)"><b>+€${Math.round(c - a - 14)}</b></span><i style="left:${60 / max * 100}%"></i></div>`
        + `<div class="legend"><span style="--c:var(--ink)"><i></i>Opening offer (a, from the plan) €${a}</span><span style="--c:var(--muted)"><i></i>Sampling per account opened ≈ €14</span><span style="--c:var(--line)"><i></i>Accounts lost in the next six months at ≈ ${(churnAt(S.m - 1) * 100).toFixed(1)}% churn</span><span style="--c:var(--bad)"><i></i>Ceiling €60</span></div>`
        + `<p class="note">≈ €${Math.round(c)} per account still active after six months, against a ceiling of €60. It moves with churn.</p>`;
    }
    if (K.est2) return `<p class="kest">${esc(K.est2)}</p>`;
    return `<div class="kbig"><span>${esc(K.big[0])}</span><b>${esc(K.big[1])}</b></div><p class="note">No monthly plan series in the workbook: it is tracked from ${esc(K.src.toLowerCase())}.</p>`;
  }

  function detail() {
    let K = visible().find(k => k.id === S.sel); if (!K) { K = visible()[0]; S.sel = K.id; }
    $('kpi').innerHTML = visible().map((k, i) => `<option value="${k.id}">${i + 1}. ${esc(k.name)}</option>`).join(''); $('kpi').value = K.id;
    $('kName').innerHTML = esc(K.name) + (K.tag ? ` <span class="ktag">${esc(K.tag)}</span>` : '') + (K.est ? ' <span class="ktag est">estimate</span>' : '');
    $('kDef').textContent = K.def; $('kTarget').textContent = K.target; $('kSrc').textContent = K.src;
    $('kXl').textContent = K.xl; $('kDoc').textContent = K.doc;
    $('kWhyBox').hidden = !K.why; $('kWhy').textContent = K.why || ''; $('kWhyL').textContent = K.whyL || 'How it is used';
    const wi = K.inf ? infv(K.inf, K.infF || 1) : 0, wn = K.inf ? wi * B[K.base](S.m - 1) : 0;
    $('kInf').textContent = K.inf ? `${wn.toFixed(2)} months still in play from ${mon(S.m)} (${wi.toFixed(2)} over the whole plan; ${K.infNote})` : `Not sized by the formula (${K.infNote})`;
    const t = S.m - 1, cards = D && K.cardsAll ? K.cardsAll(t) : D && K.card ? ms().filter(x => !K.only || x.k === K.only).map(x => ({ x, ...K.card(x.k, t) })) : [];
    $('kCards').hidden = !cards.length;
    $('kCards').innerHTML = cards.map(c => `<div class="card${c.flash ? ' flash' : ''}" style="--c:${c.x.c}"><h3>${esc(c.x.n)}</h3><b class="kv1">${esc(c.v)}</b><span class="note">${esc(c.s)}</span></div>`).join('');
    const C = K.chart && D ? K.chart : null;
    $('kchart').hidden = !C; $('kGoal').hidden = !!C;
    $('kChartT').textContent = C ? C.title : (K.est2 ? 'How the estimate is made' : 'Target'); $('kChartN').textContent = C ? C.note : ''; $('kChartN').hidden = !C;
    if (C) { C.type === 'rows' ? rowsChart(C) : linesChart(C); } else { $('kGoal').innerHTML = goalBlock(K); }
    $('kLeg').hidden = !C || C.type !== 'lines';
    $('kLeg').innerHTML = ms().map(m => `<span style="--c:${m.c}"><i${m.k === 'sg' ? ' style="background:repeating-linear-gradient(90deg,var(--sg) 0 7px,transparent 7px 11px)"' : ''}></i>${m.n}</span>`).join('');
  }

  function outs() {
    $('oA').textContent = Math.round(S.rA * 100) + '%'; $('oS').textContent = Math.round(S.rS * 100) + '%';
    $('oC').textContent = Math.round(S.rC * 100) + '%'; $('oCh').textContent = (S.ch * 100).toFixed(1) + '%';
  }
  function draw() { if (!D) return; build(); outs(); heat(); detail(); }
  function setBtns() {
    document.querySelectorAll('#mkB button').forEach(b => b.classList.toggle('on', b.dataset.v === S.mk));
    document.querySelectorAll('#szB button').forEach(b => b.classList.toggle('on', b.dataset.v === S.size));
    document.querySelectorAll('#srcB button').forEach(b => b.classList.toggle('on', b.dataset.v === S.src));
  }
  document.querySelectorAll('#mkB button').forEach(b => b.addEventListener('click', () => { S.mk = b.dataset.v; setBtns(); draw(); }));
  document.querySelectorAll('#srcB button').forEach(b => b.addEventListener('click', () => { S.src = b.dataset.v; setBtns(); draw(); }));
  document.querySelectorAll('#szB button').forEach(b => b.addEventListener('click', () => { S.size = b.dataset.v; setBtns(); draw(); }));
  $('mm').addEventListener('input', e => { S.m = +e.target.value; draw(); });
  $('sA').addEventListener('input', e => { S.rA = +e.target.value / 100; draw(); });
  $('sS').addEventListener('input', e => { S.rS = +e.target.value / 100; draw(); });
  $('sC').addEventListener('input', e => { S.rC = +e.target.value / 100; draw(); });
  $('sCh').addEventListener('input', e => { S.ch = +e.target.value / 100; draw(); });
  $('reset').addEventListener('click', () => { S.rA = S.rS = S.rC = 1; S.ch = CH0; $('sA').value = 100; $('sS').value = 100; $('sC').value = 100; $('sCh').value = 2; draw(); });
  $('kpi').addEventListener('change', e => { S.sel = e.target.value; draw(); });

  /* full screen for the heat map block, for showing it on a projector */
  const heatBox = $('heat'), fsB = $('fs');
  const fsReal = () => document.fullscreenElement || document.webkitFullscreenElement;
  const fsOn = () => fsReal() || heatBox.classList.contains('pseudo-fs');
  const fsSync = () => { fsB.textContent = fsOn() ? 'Exit full screen' : 'Full screen'; setTimeout(draw, 60); };
  const pseudo = on => { heatBox.classList.toggle('pseudo-fs', on); document.body.style.overflow = on ? 'hidden' : ''; fsSync(); };
  fsB.addEventListener('click', () => {
    if (fsReal()) { (document.exitFullscreen || document.webkitExitFullscreen).call(document); return; }
    if (heatBox.classList.contains('pseudo-fs')) { pseudo(false); return; }
    const req = heatBox.requestFullscreen || heatBox.webkitRequestFullscreen;
    const p = req ? req.call(heatBox) : null;            // browsers or frames that refuse it get a full-window view instead
    if (!req) pseudo(true); else if (p && p.catch) p.catch(() => pseudo(true));
  });
  document.addEventListener('keydown', e => { if (e.key === 'Escape' && heatBox.classList.contains('pseudo-fs')) pseudo(false); });
  document.addEventListener('fullscreenchange', fsSync); document.addEventListener('webkitfullscreenchange', fsSync);
  new ResizeObserver(() => { if (D) heat(); }).observe($('tm'));
  new ResizeObserver(() => { if (D) detail(); }).observe($('kchart'));

  Promise.all([
    fetch('data/dashboard.json', {cache:'no-store'}).then(r => r.ok ? r.json() : null).catch(() => null),
    fetch('data/lineage.json', {cache:'no-store'}).then(r => r.ok ? r.json() : null).catch(() => null)
  ]).then(([d, l]) => {
    if (d && d.es) { D = d; $('kData').textContent = d.source || 'the v9 workbook'; $('aSrc').textContent = d.source || 'workbook v9'; }
    if (l && l.N) { INF = {}; l.N.forEach(n => { if (n.infv) INF[n.id] = n.infv; }); if (l.INFSRC) $('kInfSrc').textContent = l.INFSRC.replace(/^Line widths:\s*/, ''); }
    setBtns(); draw();
  });
})();
