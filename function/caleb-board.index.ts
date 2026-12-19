import { classify } from "./blockers.ts";
import { filterPublic } from "./public.ts";
const PAGE = String.raw`<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><title>Caleb builds</title><style nonce="__NONCE__">
:root{font:14px system-ui,-apple-system,sans-serif;color:#202b32;background:#f7f9f8;--line:#dce4e1;--muted:#64716c}*{box-sizing:border-box}body{margin:auto;padding:28px 24px;max-width:1180px}h1{font-size:25px;margin:0}header{margin-bottom:26px;color:var(--muted)}header h1{color:inherit}#stats{margin:24px 0 30px}#stats h2{font-size:18px;margin:0 0 12px} .stat-grid{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:10px}.stat-tile{padding:12px 14px;background:#edf0ef;border-radius:9px}.stat-value{font-size:25px;font-weight:650}.stat-label{font-size:12px;color:var(--muted)}.stat-change{font-size:12px;color:#737d79;margin-top:3px}.stat-change.good{color:#23603a}.stat-change.worse{color:#765600}.stat-chart{width:100%;height:120px;display:block;margin-top:12px}.stat-caption,.stat-note{font-size:12px;color:var(--muted);margin:7px 0}.stat-note{margin-top:12px}#breaking{padding:14px 18px;border-left:3px solid #8eaa99;background:#edf4ef;margin:20px 0 30px;border-radius:8px;line-height:1.7}.group{margin:24px 0}.label{color:var(--muted);font-size:12px;text-transform:uppercase;letter-spacing:.08em;margin:14px 0}.row{display:grid;grid-template-columns:minmax(190px,2fr) repeat(8,minmax(70px,1fr));align-items:center;gap:10px;min-height:64px;border-bottom:1px solid var(--line);transition:transform .45s,opacity .45s}.head{position:sticky;top:0;background:#f7f9f8;z-index:2;min-height:38px;color:var(--muted);font-size:12px}.steps{display:contents}.ask{font-weight:600}.meta{font-size:12px;color:var(--muted);margin-top:4px}.pill{display:inline-block;padding:6px 9px;border-radius:99px;background:#edf0ef;color:#66716c;white-space:nowrap;transition:background .6s,color .6s}.g{background:#e0f1e5;color:#23603a}.y{background:#fff1c9;color:#765600}.r{background:#fbe1df;color:#8b302c}.x{background:#edf0ef;color:#737d79}.pulse{animation:pulse 1.2s}@keyframes pulse{50%{box-shadow:0 0 0 3px #9ac8a7}}.foot{color:var(--muted);font-size:12px;line-height:1.6;margin-top:24px}.legend{margin-top:18px;color:var(--muted)}.legend span{margin-right:14px}.dot{display:none}@media(min-width:721px){.stepname{display:none}.cell{text-align:center}.row{border-radius:8px}.detail{grid-column:1/-1;padding:8px 12px}.row:not(.open) .detail{display:none}}@media(max-width:720px){.stat-grid{grid-template-columns:repeat(2,minmax(0,1fr))}.stat-value{font-size:22px}.stat-chart{height:120px}.bar-number{display:none}.row.head{display:none!important}body{padding:20px 14px}.head{display:none}.row{display:block;padding:16px 0}.steps{display:grid;grid-template-columns:repeat(8,1fr);margin-top:13px;text-align:center}.pill{display:none}.dot{width:12px;height:12px;border-radius:50%;display:inline-block}.dot.g{background:#39945b}.dot.y{background:#d7a922}.dot.r{background:#c94b45}.dot.x{background:#89938e}.stepname{font-size:9px;color:var(--muted);display:block;margin-top:5px}.detail{display:none;padding-top:12px}.row.open .detail{display:block}.detail div{padding:5px 0}.hint{font-size:10px;color:var(--muted)} }
@media(prefers-color-scheme:dark){:root{background:#151b19;color:#e4ece8;--line:#303a35;--muted:#a5b1ab}#breaking{background:#202b25}.stat-tile{background:#252e2a}.stat-change.good{color:#a8dfb5}.stat-change.worse{color:#f0d27d}.head{background:#151b19}.pill{background:#303835;color:#c2cbc6}.g{background:#1d3827;color:#a8dfb5}.y{background:#403718;color:#f0d27d}.r{background:#422522;color:#f2aaa3}.x{background:#303835;color:#aeb7b2}}
@media(prefers-reduced-motion:reduce){*,*:before,*:after{animation:none!important;transition:none!important}}
.charts{display:grid;grid-template-columns:1fr 1fr;gap:16px;margin:18px 0 6px}.chart-card{border:1px solid var(--line);border-radius:10px;padding:12px 12px 6px}.chart-title{font-weight:600;font-size:13px;margin-bottom:4px}@media(max-width:720px){.charts{grid-template-columns:1fr}}
</style></head><body><header><h1>Caleb builds</h1><div id="updated">Updated — ET.</div><div id="status"></div></header><section id="breaking"></section><section id="stats" hidden></section><div class="row head"><div>Build</div><div>Asked</div><div>Built</div><div>My tests</div><div>GitHub checks</div><div>Quentin</div><div>Ready</div><div>Merged</div><div>Live</div></div><main id="groups"></main><div class="legend"><span>🟢 Done</span><span>🟡 Waiting / not recorded</span><span>🔴 Broke here</span><span>⚪ Not reached</span></div><p class="foot">Stages are based on recorded build and GitHub status. Client cards are shown by opaque alias.</p><script nonce="__NONCE__">
const labels=['Asked','Built','Tests','Checks','Quentin','Ready','Merged','Live'], prev=new Map(), nodes=new Map();const et=new Intl.DateTimeFormat('en-US',{timeZone:'America/New_York',weekday:'short',month:'short',day:'numeric',hour:'numeric',minute:'2-digit'});const short=t=>t?new Intl.DateTimeFormat('en-US',{timeZone:'America/New_York',month:'short',day:'numeric',hour:'numeric',minute:'2-digit'}).format(new Date(t)):'';
const GATE=Date.parse('2026-12-14T05:00:00Z');const preGate=r=>new Date(r.started_at).getTime()<GATE;
function stageCells(r){let a=[{k:'g',t:'Asked'}],built=r.state==='branch_ready',closedUnmerged=r.pr_state==='closed'&&!r.merged_at;a.push(closedUnmerged&&r.pr?{k:'g',t:'Built'}:built?{k:'g',t:'Built'}:['failed','killed','cap_hit'].includes(r.state)?{k:'r',t:'Stopped'}:r.state==='waiting_ben'?{k:'y',t:'Stopped for a person'}:{k:'y',t:'Building'});a.push(!built?{k:'x',t:'-'}:[r.c_install,r.c_test,r.c_build].every(x=>x==null)?{k:'y',t:'Not recorded'}:[r.c_install,r.c_test,r.c_build].some(x=>x!==0)||r.c_type!=null&&r.c_type!==0?{k:'r',t:'Failed'}:{k:'g',t:'Passed'});a.push(!r.pr?{k:'x',t:'-'}:r.checks_state==null||(r.pr_state==='merged'&&r.checks_state==='pending')?{k:'y',t:'Not recorded'}:{pass:{k:'g',t:'Passed'},fail:{k:'r',t:'Failed'},pending:{k:'y',t:'Running'},none:{k:'g',t:'None needed'}}[r.checks_state]||{k:'y',t:'Not recorded'});a.push(({pass:{k:'g',t:'Passed'},fail:{k:'r',t:'Failed'},not_checked:preGate(r)?{k:'x',t:'Before Quentin'}:{k:'y',t:'Not checked'}}[r.qa_verdict])||{k:'x',t:'-'});a.push(closedUnmerged?{k:'x',t:'Closed'}:!r.pr?{k:'x',t:'-'}:r.pr_state==='merged'||r.pr_state==='open'&&r.is_draft===false?{k:'g',t:'Ready'}:r.pr_state==='open'?{k:'y',t:'Not yet'}:{k:'y',t:'Not recorded'});a.push(r.merged_at?{k:'g',t:short(r.merged_at)}:{k:'x',t:'No'});a.push(r.live_status==='succeeded'?{k:'g',t:r.live_at?short(r.live_at):'Live'}:r.live_status==='failed'?{k:'r',t:'Publish failed'}:r.live_status==='started'||r.live_status==='unconfirmed'?{k:'y',t:'Publishing'}:r.pr_state==='merged'?{k:'y',t:'Not recorded'}:{k:'x',t:'No'});let red=a.findIndex(c=>c.k==='r');if(red>=0)for(let i=red+1;i<a.length;i++)if(a[i].k!=='g')a[i]={k:'x',t:'-'};return a}
function breaks(runs){const cutoff=Date.now()-3*864e5,rs=runs.filter(r=>new Date(r.started_at).getTime()>=cutoff),active=rs.filter(r=>!(r.pr_state==='closed'&&!r.merged_at)),s=[];let waiting=rs.filter(r=>r.pr_state==='open'&&r.qa_verdict==='not_checked'&&!preGate(r)).length,live=rs.filter(r=>r.pr_state==='merged'&&r.qa_verdict==='not_checked'&&!preGate(r)).length;if(waiting||live)s.push(\`Quentin never checked it: \${waiting} build(s) waiting and \${live} went live without a verdict.\`);let checks=active.filter(r=>r.checks_state==='fail'&&r.pr_state!=='merged').map(r=>'PR '+r.pr);if(checks.length)s.push('GitHub checks are failing on '+checks.join(' and ')+'.');let own=active.filter(r=>r.state==='branch_ready'&&[r.c_install,r.c_test,r.c_build,r.c_type].some(x=>x!=null&&x!==0));if(own.length)s.push("Caleb's own tests failed on "+own.map(r=>'PR '+r.pr).join(' and ')+'.');let qa=active.filter(r=>r.qa_verdict==='fail'&&r.pr_state!=='merged');if(qa.length)s.push('Quentin failed '+qa.map(r=>'PR '+r.pr).join(' and ')+'.');let stopped=rs.filter(r=>['failed','killed','cap_hit'].includes(r.state)&&!r.pr&&r.ask);if(stopped.length)s.push(\`\${stopped.length} build(s) stopped before a pull request.\`);return s.length?s.slice(0,4):['Nothing is stuck right now.']}
window.stageCells=stageCells;window.breaks=breaks;

function lineChart(title,pts,labelFn,every){const NS='http://www.w3.org/2000/svg',W=420,H=230,L=30,R=14,T=16,B=34;const box=document.createElement('div');box.className='chart-card';const h=document.createElement('div');h.className='chart-title';h.textContent=title;box.append(h);const svg=document.createElementNS(NS,'svg');svg.setAttribute('viewBox','0 0 '+W+' '+H);svg.style.width='100%';svg.style.height='auto';svg.setAttribute('role','img');svg.setAttribute('aria-label',title);const mk=(t,a)=>{const n=document.createElementNS(NS,t);for(const k in a)n.setAttribute(k,a[k]);return n};const max=Math.max(1,...pts.map(q=>Math.max(q.a,q.m)));const nice=max<=5?5:max<=10?10:max<=25?25:max<=50?50:Math.ceil(max/50)*50;const X=i=>L+(pts.length<2?0:i*(W-L-R)/(pts.length-1)),Y=v=>T+(H-T-B)*(1-v/nice);for(const g of [0,nice/2,nice]){svg.append(mk('line',{x1:L,x2:W-R,y1:Y(g),y2:Y(g),stroke:'currentColor','stroke-opacity':'.15'}));const t=mk('text',{x:L-6,y:Y(g)+4,'text-anchor':'end','font-size':'11',fill:'currentColor','fill-opacity':'.7'});t.textContent=String(Math.round(g));svg.append(t)}for(const [key,color] of [['a','#8aa0b8'],['m','#3f9b62']]){svg.append(mk('polyline',{points:pts.map((q,i)=>X(i)+','+Y(q[key])).join(' '),fill:'none',stroke:color,'stroke-width':'3','stroke-linejoin':'round','stroke-linecap':'round'}));pts.forEach((q,i)=>{svg.append(mk('circle',{cx:X(i),cy:Y(q[key]),r:pts.length>14?'0':'4',fill:color}))});const last=pts[pts.length-1],t=mk('text',{x:X(pts.length-1),y:Y(last[key])-9,'text-anchor':'end','font-size':'13','font-weight':'600',fill:color});t.textContent=String(last[key]);svg.append(t)}pts.forEach((q,i)=>{if(i%every===0||i===pts.length-1){const t=mk('text',{x:X(i),y:H-10,'text-anchor':i===0?'start':i===pts.length-1?'end':'middle','font-size':'11',fill:'currentColor','fill-opacity':'.75'});t.textContent=labelFn(q,i);svg.append(t)}});box.append(svg);return box}
function buildCharts(weeks,days){const wrap=document.createElement('div');wrap.className='charts';const fmt=s=>new Intl.DateTimeFormat('en-US',{month:'short',day:'numeric'}).format(new Date(s+'T12:00:00'));const dpts=(days||[]).map(x=>({a:Number(x.asks)||0,m:Number(x.merged)||0,l:x.day}));const wpts=weeks.map(x=>({a:Number(x.asks)||0,m:Number(x.merged)||0,l:x.wk_start}));if(dpts.length)wrap.append(lineChart('Last 7 days (rolling)',dpts,q=>new Intl.DateTimeFormat('en-US',{weekday:'short'}).format(new Date(q.l+'T12:00:00')),1));wrap.append(lineChart('All time, by week, since Caleb started',wpts,q=>fmt(q.l),Math.max(1,Math.ceil(wpts.length/5))));const key=document.createElement('p');key.className='stat-caption';key.textContent='Blue-grey line = asks Caleb took. Green line = merged. The right chart shows the whole run so you can see the trend.';const out=document.createElement('div');out.append(wrap,key);return out}
function renderStats(weeks){const sec=document.getElementById('stats');sec.replaceChildren();if(!Array.isArray(weeks)||!weeks.length){sec.hidden=true;return}sec.hidden=false;const latest=weeks[weeks.length-1],prior=weeks.length>1?weeks[weeks.length-2]:null;const h=document.createElement('h2');h.textContent='How Caleb is doing';sec.append(h);const grid=document.createElement('div');grid.className='stat-grid';const pct=(n,d)=>d?Math.round(100*n/d):0;const asks=w=>Number(w.asks)||0, got=w=>Number(w.got_pr)||0, merged=w=>Number(w.merged)||0;const items=[['Asks taken',asks(latest),prior?asks(prior):null,'count',1],['Got to a pull request',pct(got(latest),asks(latest)),prior?pct(got(prior),asks(prior)):null,'percent',1],['Merged',pct(merged(latest),asks(latest)),prior?pct(merged(prior),asks(prior)):null,'percent',1],['Quentin passed',Number(latest.q_pass)||0,prior?Number(prior.q_pass)||0:null,'qa',1]];for(const [label,val,old,type,sign] of items){const tile=document.createElement('div');tile.className='stat-tile';const value=document.createElement('div');value.className='stat-value';const checked=(Number(latest.q_pass)||0)+(Number(latest.q_fail)||0);value.textContent=type==='percent'?val+'%':type==='qa'?(checked?val+' of '+checked+' checked':'none checked yet'):String(val);const name=document.createElement('div');name.className='stat-label';name.textContent=label;const change=document.createElement('div');change.className='stat-change';const diff=old===null?null:(val-old)*sign;if(diff===null)change.textContent=type==='qa'&&checked===0?'This week so far':(weeks.length===1?'This week so far':'Last week');else{if(diff!==0)change.classList.add(diff>0?'good':'worse');change.textContent=diff>0?'up '+diff+(name.textContent==='Asks taken'||type==='qa'?'':' points')+' from last week':diff<0?'down '+Math.abs(diff)+(name.textContent==='Asks taken'||type==='qa'?'':' points')+' from last week':'same'}tile.append(value,name,change);grid.append(tile)}sec.append(grid);sec.append(buildCharts(weeks,window.__lastDays));const note=document.createElement('p');note.className='stat-note';note.textContent='Quentin only started checking on Dec 14, so earlier weeks show no verdicts. '+((weeks.slice().reverse().find(w=>Number(w.avg_min)>0)||{}).avg_min?'Recent average build time: '+(weeks.slice().reverse().find(w=>Number(w.avg_min)>0)).avg_min+' min.':'');sec.append(note)}
function render(d){const rows=Array.isArray(d.rows)?d.rows:[];document.getElementById('updated').textContent='Updated '+(d.now?et.format(new Date(d.now)):'—')+' ET.';document.getElementById('breaking').hidden=true;document.getElementById('stats').hidden=true;const host=document.getElementById('groups');host.replaceChildren();for(const r of rows){const row=document.createElement('article');row.className='row';row.dataset.id=r.card_alias;const name=document.createElement('div'),big=document.createElement('div');big.className='ask';big.textContent=r.is_client?'Client build '+r.card_alias:'Build '+r.card_alias;name.append(big);const meta=document.createElement('div');meta.className='meta';meta.textContent=(r.pr_number?'PR '+r.pr_number+' · ':'')+short(r.entered_at);name.append(meta);row.append(name);const stage=document.createElement('div');stage.className='steps';const cell=document.createElement('div');cell.className='cell';const pill=document.createElement('span');pill.className='pill '+(r.stage_code==='live'||r.stage_code==='merged'?'g':r.reason_code?'y':'x');pill.textContent=r.stage_code==='not_traced'?'Not traced yet':String(r.stage_code||'in_progress').replaceAll('_',' ');cell.append(pill);stage.append(cell);row.append(stage);const detail=document.createElement('div');detail.className='detail';detail.textContent=r.reason_code?String(r.reason_code).replaceAll('_',' '):String(r.state_code||'');row.append(detail);host.append(row)}}
let firstDone=false;const baseRender=render;
function renderAnimated(d){const tops=new Map(),open=new Set();document.querySelectorAll('.row[data-id]').forEach(r=>{tops.set(r.dataset.id,r.getBoundingClientRect().top);if(r.classList.contains('open'))open.add(r.dataset.id)});const sd=document.querySelector('#groups details');const sdOpen=sd&&sd.open;baseRender(d);const sd2=document.querySelector('#groups details');if(sd2&&sdOpen)sd2.open=true;const reduce=matchMedia('(prefers-reduced-motion: reduce)').matches;document.querySelectorAll('.row[data-id]').forEach(r=>{if(open.has(r.dataset.id))r.classList.add('open');if(!firstDone||reduce)return;const id=r.dataset.id;if(!tops.has(id)){r.style.opacity='0';r.style.transform='translateY(-24px)';requestAnimationFrame(()=>requestAnimationFrame(()=>{r.style.transition='transform .45s ease,opacity .45s ease';r.style.opacity='1';r.style.transform='none'}))}else{const dy=tops.get(id)-r.getBoundingClientRect().top;if(Math.abs(dy)>1){r.style.transition='none';r.style.transform='translateY('+dy+'px)';r.getBoundingClientRect();requestAnimationFrame(()=>{r.style.transition='transform .45s ease';r.style.transform='none'})}}});firstDone=true}
window.__boardRender=renderAnimated;window.__boardState=()=>[...document.querySelectorAll('.row[data-id]')].map(x=>x.dataset.id);
const token=location.hash.slice(1);history.replaceState(null,'',location.pathname+location.search+location.hash);let etag='',last=0;async function load(){if(!token){document.getElementById('status').textContent='Open the full link you were sent. This page needs the secret code after the # in the address.';document.getElementById('updated').textContent='';document.getElementById('breaking').style.display='none';document.querySelector('.head').style.display='none';return}try{let h={'x-board-token':token};if(etag)h['If-None-Match']=etag;let r=await fetch('https://ewgnqxhjwkditxuihods.supabase.co/functions/v1/caleb-board?data=1',{headers:h,cache:'no-store'});last=Date.now();document.getElementById('status').textContent='';if(r.status===401){document.getElementById('status').textContent='This link is not valid any more. Ask Jarvis for the new one.';return}if(r.status===304)return;if(!r.ok)throw Error();etag=r.headers.get('etag')||etag;renderAnimated(await r.json())}catch{document.getElementById('status').textContent='Offline, retrying'}}document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='visible'&&Date.now()-last>30000)load()});load();setInterval(()=>{if(document.visibilityState==='visible')load()},45000);
</script></body></html>
`;

const json = (body: unknown, status = 200, headers: Record<string, string> = {}) =>
  new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json; charset=utf-8", ...headers } });
const cache = new Map<string, { at: number; body: string; etag: string }>();
let trelloCreds: { key: string; token: string; at: number } | null = null;
async function enrichQuestions(data: any, base: string, serviceKey: string): Promise<void> {
  if (!Array.isArray(data?.runs) || !data.runs.some((r: any) => r.state === "waiting_ben")) return;
  try {
    if (!trelloCreds || Date.now() - trelloCreds.at > 600_000) {
      const res = await fetch(`${base}/rest/v1/v_desk_trello_read_creds?select=key,value`, { headers: { apikey: serviceKey, authorization: `Bearer ${serviceKey}` } });
      if (!res.ok) return;
      const rows = await res.json();
      const values = Object.fromEntries(rows.map((r: any) => [r.key, r.value]));
      if (!values.trello_api_key || !values.trello_api_token) return;
      trelloCreds = { key: values.trello_api_key, token: values.trello_api_token, at: Date.now() };
    }
    const lists = [{ id: "69a97de3004202a60d0f3ad2", name: "Assigned" }, { id: "6a61e68887c7c8b6da2b904b", name: "Waiting on Ben" }];
    const cards = await Promise.all(lists.map(async list => {
      const q = new URLSearchParams({ fields: "id,name,desc,shortUrl,idList,labels", key: trelloCreds!.key, token: trelloCreds!.token });
      const res = await fetch(`https://api.trello.com/1/lists/${list.id}/cards?${q}`);
      if (!res.ok) throw new Error("Trello fetch failed");
      return (await res.json()).map((card: any) => ({ card, list: list.name }));
    }));
    const byBuild = new Map<string, any>();
    for (const { card, list } of cards.flat()) {
      const match = /^Build card:\s*(\S+)\s*$/m.exec(card.desc || "");
      if (!match) continue;
      const id = match[1].slice(0, 12);
      const question = { name: card.name, text: (card.desc || "").replace(match[0], "").trim().slice(0, 700), url: card.shortUrl, list, answered: list === "Assigned" && (card.labels || []).some((label: any) => label.name === "desk:caleb") };
      if (!byBuild.has(id) || list === "Assigned") byBuild.set(id, question);
    }
    for (const run of data.runs) if (run.state === "waiting_ben" && byBuild.has(run.id)) run.question = byBuild.get(run.id);
  } catch { /* Trello is optional; keep the board available. */ }
}
async function addBlockers(data: any, base: string, serviceKey: string, token: string): Promise<void> {
  const get = async (table: string, params: Record<string, string>) => {
    const res = await fetch(`${base}/rest/v1/${table}?${new URLSearchParams(params)}`, { headers: { apikey: serviceKey, authorization: `Bearer ${serviceKey}` } });
    if (!res.ok) throw new Error(`PostgREST ${table} failed`);
    return await res.json();
  };
  const rpc = await fetch(`${base}/rest/v1/rpc/caleb_board_blockers`, { method: "POST", headers: { apikey: serviceKey, authorization: `Bearer ${serviceKey}`, "content-type": "application/json" }, body: JSON.stringify({ p_token: token }) });
  if (!rpc.ok) throw new Error("blockers rpc failed");
  const src = await rpc.json();
  if (!src) throw new Error("blockers rpc null");
  const paused = src.paused ?? null;
  const dry: any[] = src.cards || [];
  const applied: any[] = src.stamped || [];
  const done: any[] = [];
  const latestLogs = new Map<string, any>();
  for (const row of dry) if (row.card_id && !latestLogs.has(String(row.card_id))) latestLogs.set(String(row.card_id), row);
  const stamped = new Set(applied.map((x: any) => String(x.card_id)));
  const completed = new Set(done.map((x: any) => String(x.card_id)));
  const runs = Array.isArray(data.runs) ? data.runs.slice().sort((a: any, b: any) => new Date(b.started_at || 0).getTime() - new Date(a.started_at || 0).getTime()) : [];
  const latestRuns = new Map<string, any>();
  for (const r of runs) { const id = r.card_id; if (id && !latestRuns.has(String(id))) latestRuns.set(String(id), r); }
  if (runs.some((r: any) => !r.card_id)) {
    const fallback = await get("pipeline_runs", { select: "card_id,state,stop_reason,pr_state,merged_at,started_at", order: "started_at.desc", limit: "2000" });
    for (const r of fallback) if (r.card_id && !latestRuns.has(String(r.card_id))) latestRuns.set(String(r.card_id), r);
  }
  const rows: any[] = [];
  for (const [id, card] of latestLogs) {
    if (completed.has(id)) continue;
    const run = latestRuns.get(id) || null;
    const kind = classify(card.reason, run, stamped.has(id), paused);
    rows.push({ card_id: id, name: card.card_name || "Untitled card", board: card.board_key || "Unknown board", ...kind });
  }
  for (const st of applied) {
    const id = String(st.card_id);
    if (!id || latestLogs.has(id)) continue;
    const kind = classify("", latestRuns.get(id) || null, true, paused);
    rows.push({ card_id: id, name: st.card_name || "Untitled card", board: st.board_key || "Unknown board", ...kind });
  }
  rows.sort((a, b) => String(a.board).localeCompare(String(b.board)) || (a.reason_key === b.reason_key ? 0 : reasonOrder(a.reason_key) - reasonOrder(b.reason_key)) || String(a.name).localeCompare(String(b.name)));
  const capped = rows.slice(0, 400), counts: Record<string, number> = {};
  for (const row of capped) counts[row.reason_key] = (counts[row.reason_key] || 0) + 1;
  data.blockers = { generated_at: new Date().toISOString(), paused, rows: capped, counts };
}
function reasonOrder(key: string): number { return ["waiting_on_ben", "already_delivered", "paused", "queued", "unreadable_path", "not_for_caleb", "no_repo", "protected_file", "depends", "risk", "acceptance", "not_ready", "needs_label", "not_waiting", "other", "not_stamped"].indexOf(key); }
const hash = async (s: string) => {
  const bytes = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s));
  return '"' + [...new Uint8Array(bytes)].map(x => x.toString(16).padStart(2, "0")).join("") + '"';
};
const ORIGIN = "https://ben-taylor-jarvis.github.io";
const CORS: Record<string,string> = { "access-control-allow-origin": ORIGIN, "access-control-allow-headers": "x-board-token, if-none-match", "access-control-expose-headers": "etag", "access-control-max-age": "86400", "vary": "origin" };
Deno.serve(async req => { const inner = await handle(req); const h = new Headers(inner.headers); for (const [k,v] of Object.entries(CORS)) h.set(k,v); return new Response(inner.body, { status: inner.status, headers: h }); });
async function handle(req: Request): Promise<Response> {
  if (req.method === "OPTIONS") return new Response(null, { status: 204 });
  const url = new URL(req.url);
  if (url.pathname.endsWith("/caleb-board") && req.method === "GET" && !url.searchParams.has("data")) {
    const nonce = btoa(String.fromCharCode(...crypto.getRandomValues(new Uint8Array(18))));
    return new Response(PAGE.replaceAll("__NONCE__", nonce), { headers: { "content-type": "text/html; charset=utf-8", "cache-control": "no-store", "x-robots-tag": "noindex", "referrer-policy": "no-referrer", "content-security-policy": `default-src 'none'; script-src 'nonce-${nonce}'; style-src 'nonce-${nonce}'; connect-src 'self' https://ewgnqxhjwkditxuihods.supabase.co; base-uri 'none'; frame-ancestors 'none'; form-action 'none'` } });
  }
  if (!url.pathname.endsWith("/caleb-board") || req.method !== "GET" || url.searchParams.get("data") !== "1") return new Response("Not found", { status: 404 });
  const token = req.headers.get("x-board-token") || url.searchParams.get("t");
  const fail = async () => { await new Promise(r => setTimeout(r, 300)); return json({ error: "no" }, 401); };
  if (!token) return await fail();
  const now = Date.now(); let item = cache.get(token);
  if (!item || now - item.at > 20_000) {
    const base = Deno.env.get("SUPABASE_URL"), key = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
    if (!base || !key) return await fail();
    try {
      const resp = await fetch(`${base}/rest/v1/rpc/caleb_board_public`, { method: "POST", headers: { apikey: key, authorization: `Bearer ${key}`, "content-type": "application/json" }, body: JSON.stringify({ p_token: token }) });
      if (!resp.ok) return await fail();
      const data = await resp.json(); if (data === null) return await fail();
      const publicData = filterPublic(data);
      const body = JSON.stringify(publicData); item = { at: now, body, etag: await hash(body) }; cache.set(token, item);
    } catch { return await fail(); }
  }
  const csp = "default-src 'none'; script-src 'self'; style-src 'self'; connect-src 'self'; base-uri 'none'; frame-ancestors 'none'; form-action 'none'";
  if (req.headers.get("if-none-match") === item.etag) return new Response(null, { status: 304, headers: { etag: item.etag, "cache-control": "private, max-age=15", "content-security-policy": csp, "referrer-policy": "no-referrer" } });
  return new Response(item.body, { headers: { "content-type": "application/json; charset=utf-8", "cache-control": "private, max-age=15", etag: item.etag, "content-security-policy": csp, "referrer-policy": "no-referrer" } });
}
