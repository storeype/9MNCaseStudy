/* engine.js – shared by the Dashboard (index.html) and the Production Runs page (production.html).
   - the monthly engine: the financial model's 36-month plan per market, rescaled by the account sliders
     (moved here unchanged from index.html, 5 Dec 2026);
   - the slider state both pages share: saved in this browser (localStorage) and in the page address, so
     Production Runs opens on whatever the Dashboard showed last;
   - the plan data in use: the published data/dashboard.json, or the last workbook uploaded in this browser
     when that workbook was saved after the published export;
   - the Production Run Tracker figures (days of stock, days until the next reorder) from the same run schedule.
   Every storage call sits in try/catch: the pages work when the browser blocks storage. */
(function () {
'use strict';
const MK=[{k:'es',n:'Spain',c:'var(--es)',w:15000},{k:'it',n:'Italy',c:'var(--it)',w:12000},{k:'sg',n:'Singapore',c:'var(--sg)',w:8000}];
const N=36, GATES=[6,12,18,24,30], RUN=60000;
const day0=n=>new Date(2027,5+n,1);                       // first day of model month n (month 1 = July 2027)
const dim=n=>new Date(2027,6+n,0).getDate();              // days in model month n
const mon=n=>day0(n).toLocaleDateString('en-GB',{month:'short',year:'numeric'});
const fmtD=d=>d.toLocaleDateString('en-GB',{day:'numeric',month:'short',year:'numeric'});
const eur=v=>(v<0?'−':'')+'€'+Math.round(Math.abs(v)/1000)+'k';
const int=v=>Math.round(v).toLocaleString('en-GB');
const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const l7=(D,S)=>S.l7&&D&&D.l711?D.l711[S.l7m+'_'+S.l7c]:null;

/* ---- shared slider state ---- */
const PLAN={m:12,d:15,f:{es:1,it:1,sg:1},shift:true,exit:true,resp:0,l7:false,l7m:13,l7c:30};
const KEY='9mm.dashboard.state.v1', UPK='9mm.dashboard.upload.v1', PUBK='9mm.dashboard.published.v1';
const num=(v,a,b,dflt)=>{if(v==null||v==='')return dflt;v=+v;return Number.isFinite(v)?Math.min(b,Math.max(a,v)):dflt};
function clean(o){o=o||{};const f=o.f||{};
  return {m:Math.round(num(o.m,1,N,PLAN.m)),d:Math.round(num(o.d,1,31,PLAN.d)),
    f:{es:num(f.es,.3,1.5,1),it:num(f.it,.3,1.5,1),sg:num(f.sg,.3,1.5,1)},
    shift:o.shift==null?PLAN.shift:!!o.shift,exit:o.exit==null?PLAN.exit:!!o.exit,resp:num(o.resp,0,.6,0),
    l7:!!o.l7,l7m:[7,13,19,25].includes(+o.l7m)?+o.l7m:PLAN.l7m,l7c:[20,30].includes(+o.l7c)?+o.l7c:PLAN.l7c}}
function fromURL(){try{const q=new URLSearchParams(location.search);if(!q.has('m'))return null;
  const p=k=>q.has(k)?q.get(k)/100:null,b=k=>q.has(k)?q.get(k)==='1':null;
  return clean({m:q.get('m'),d:q.get('d'),f:{es:p('es'),it:p('it'),sg:p('sg')},shift:b('shift'),exit:b('exit'),resp:q.get('resp'),l7:b('l7'),l7m:q.get('l7m'),l7c:q.get('l7c')})}catch(e){return null}}
function loadState(){const u=fromURL();if(u)return u;
  try{const s=localStorage.getItem(KEY);if(s)return clean(JSON.parse(s))}catch(e){}return clean(PLAN)}
function saveState(S){const c=clean(S);try{localStorage.setItem(KEY,JSON.stringify(c))}catch(e){}
  try{const q=new URLSearchParams({m:c.m,d:c.d,es:Math.round(c.f.es*100),it:Math.round(c.f.it*100),sg:Math.round(c.f.sg*100),
    shift:c.shift?1:0,exit:c.exit?1:0,resp:c.resp,l7:c.l7?1:0,l7m:c.l7m,l7c:c.l7c});
    history.replaceState(history.state,'',location.pathname+'?'+q+location.hash)}catch(e){}}
/* Reset to plan: accounts at 100% of plan, no marketing response, no 7-Eleven listing, both gate rules on; the month stays. */
function resetToPlan(S){Object.assign(S,{f:{...PLAN.f},shift:PLAN.shift,exit:PLAN.exit,resp:PLAN.resp,l7:PLAN.l7,l7m:PLAN.l7m,l7c:PLAN.l7c});return S}

/* ---- plan data in use ---- */
const MONTHS='JanFebMarAprMayJunJulAugSepOctNovDec';
function stamp(src){const m=/exported (\d{1,2}) (\w{3}) (\d{4}) (\d{1,2}):(\d{2})/.exec(src||'');if(!m)return null;
  const i=MONTHS.indexOf(m[2]);if(i<0||i%3)return null;return new Date(+m[3],i/3,+m[1],+m[4],+m[5]).getTime()}
const store=(k,v)=>{try{v==null?localStorage.removeItem(k):localStorage.setItem(k,JSON.stringify(v))}catch(e){}};
const read=k=>{try{return JSON.parse(localStorage.getItem(k))}catch(e){return null}};
function saveUpload(D,fileTime){store(UPK,{t:fileTime||Date.now(),D})}
function clearUpload(){store(UPK,null)}
/* the published data, unless this browser holds a workbook upload saved after the published export */
function pick(pub){const u=read(UPK),ok=u&&u.D&&u.D.es;if(pub&&pub.es)store(PUBK,pub);else pub=read(PUBK);
  if(!ok)return pub&&pub.es?pub:null;const t=pub&&stamp(pub.source);
  if(!pub||!pub.es||(t!=null&&u.t>t))return Object.assign({},u.D,{l711:u.D.l711||(pub&&pub.l711),uploaded:true});
  if(t!=null)clearUpload();return pub}
function loadData(embedded){return fetch('data/dashboard.json',{cache:'no-store'}).then(r=>r.ok?r.json():null).catch(()=>null)
  .then(j=>pick(j&&j.es?j:embedded))}

/* ---- the monthly engine (moved from index.html unchanged; production stock now returned too) ---- */
function sim(D,S){const L7=()=>l7(D,S);
  const R={},mult={es:1,it:1,sg:1},st={},ex={};
  for(const {k} of MK){R[k]={act:[],pa:[],vol:[],mkt:[],cf:[],cum:[],r:[]};st[k]={a:0,p:0,c:0}}
  let lowSet={},hiSet={};
  for(let t=0;t<N;t++){
    // marketing multipliers from the last gate review
    let freed=0,hiPlan=0;
    for(const {k} of MK){const P=D[k];mult[k]=1;if(S.shift&&lowSet[k]){mult[k]=lowSet[k]==='bad'?0.25:0.5;freed+=P.mkt[t]*(1-mult[k])}if(S.shift&&hiSet[k])hiPlan+=P.mkt[t]}
    if(hiPlan>0)for(const {k} of MK)if(S.shift&&hiSet[k])mult[k]=1+freed/hiPlan;
    let port=0;
    for(const m of MK){const k=m.k,P=D[k],x=R[k],s=st[k];
      let cf,vol=0,a=0;
      if(ex[k]&&t>=12){cf=(t===12?-m.w:0)-(k==='sg'?0:P.hr[t]);s.a=0;x.mkt.push(0)}
      else{
        const g=S.f[k]*Math.pow(mult[k],S.resp);
        s.a=s.a*0.98+P.new[t]*g; s.p=s.p*0.98+P.new[t];
        const r=s.p>0?s.a/s.p:0; a=P.act[t]*r; vol=P.vol[t]*r;
        const mk=P.mkt[t]*mult[k]; x.mkt.push(mk);
        cf=P.con[t]*r-P.hr[t]-mk-P.open[t]*g-P.oneoff[t]-P.risk[t]-P.other[t]-P.dwc[t]*r;
        const LV=k==='sg'?L7():null;if(LV){const d=LV.d;cf+=d.con[t]-d.open[t]-d.dwc[t];vol+=d.vol[t]}
      }
      x.act.push(a);x.pa.push(P.act[t]);x.vol.push(vol);x.r.push(P.act[t]?a/P.act[t]:0);s.c+=cf;x.cf.push(cf);x.cum.push(s.c);port+=cf;
    }
    const mnum=t+1;
    if(GATES.includes(mnum)){lowSet={};hiSet={};
      for(const {k} of MK){const r=R[k].r[t];if(ex[k])continue;if(r<.4)lowSet[k]='bad';else if(r<.6)lowSet[k]='warn';else if(r>=1.05)hiSet[k]=1;
        if(mnum===12&&S.exit&&r<.4)ex[k]=1}}
  }
  const cum=[];let c=0;for(let t=0;t<N;t++){c+=MK.reduce((a,{k})=>a+R[k].cf[t],0);cum.push(c)}
  // production
  const d=[...Array(N)].map((_,t)=>MK.reduce((a,{k})=>a+R[k].vol[t],0));
  let s=0;const runs=[],stock=[];
  for(let t=0;t<N;t++){const need=d[t]+(d[t+1]??d[t]);let n=0;while(s<need&&d[t]>0){s+=RUN;n++}
    if(n)runs.push({m:t+1,n,order:t-2,cover:s/Math.max(d[t],1)});stock.push(s);s=Math.max(0,s-d[t])}
  return {R,cum,ex,d,runs,stock,lowSet,hiSet};
}

/* ---- Production Run Tracker ----
   Same timing rule as the run estimates: a 60,000-can run must arrive before stock falls below two months of demand,
   and it is ordered two months before it arrives. So the next reorder is the first day of the order month of the next
   run not yet ordered; days of stock = cans in stock on the selected day ÷ average cans a day over the next 30 days. */
function tracker(Z,m,d){const t=m-1,dd=Math.min(Math.max(1,d|0),dim(m)),sel=new Date(2027,5+m,dd),DAY=864e5;
  const rate=k=>{const tt=Math.min(N-1,Math.max(0,k));return Z.d[tt]/dim(tt+1)};
  const stock=Math.max(0,Z.stock[t]-rate(t)*(dd-1));
  let next30=0;for(let i=0;i<30;i++){const x=new Date(2027,5+m,dd+i);const k=(x.getFullYear()-2027)*12+x.getMonth()-6;next30+=rate(k)}
  const perDay=next30/30,dos=perDay>0?stock/perDay:null;
  const runs=Z.runs.map(r=>({...r,ordered:day0(r.order+1),arrives:day0(r.m)}));
  const nxt=runs.find(r=>r.ordered>=sel)||null,onOrder=runs.filter(r=>r.ordered<sel&&r.arrives>sel);
  return {sel,day:dd,stock,perDay,dos,next:nxt,daysToOrder:nxt?Math.round((nxt.ordered-sel)/DAY):null,onOrder,
    daysToArrival:nxt?Math.round((nxt.arrives-sel)/DAY):null}}

window.NMM={MK,N,GATES,RUN,day0,dim,mon,fmtD,eur,int,esc,l7,PLAN,clean,loadState,saveState,resetToPlan,
  stamp,saveUpload,clearUpload,pick,loadData,sim,tracker};
})();
