import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import vm from 'node:vm';

function setup(html) {
  const match = html.match(/function render\(d\)\{[\s\S]*?\n(?=let firstDone)/);
  assert.ok(match, 'render function found');
  const all=[];
  class Element { constructor(tag){this.tagName=tag;this.children=[];this.dataset={};this.className='';this.style={};this.classList={add:name=>{this.className=[this.className,name].filter(Boolean).join(' ')},remove:name=>{this.className=this.className.split(/\s+/).filter(x=>x!==name).join(' ')},contains:name=>this.className.split(/\s+/).includes(name)};this._text='';this.attrs={};this.listeners={};all.push(this)} setAttribute(k,v){this.attrs[k]=String(v)} addEventListener(k,fn){this.listeners[k]=fn} set textContent(v){this._text=String(v)} get textContent(){return this._text} append(...nodes){this.children.push(...nodes)} replaceChildren(...nodes){this.children=nodes} }
  const ids=new Map(['updated','groups','stats','breaking'].map(id=>[id,new Element('div')]));
  const context={document:{createElement:t=>new Element(t),getElementById:id=>ids.get(id),querySelector:()=>null},et:{format:()=> 'Dec 19, 2026, 10:00 AM'},short:()=> 'Dec 19, 9:00 AM'};
  return {render:vm.runInNewContext(`${match[0]};render`,context),ids,all};
}
function rowsOf(groups) {
  const rows=[];
  function visit(node) {
    if (String(node.className).split(/\s+/).includes('row') && node.dataset?.id) rows.push(node);
    for (const child of node.children || []) visit(child);
  }
  visit(groups);
  return rows;
}
const stages=(state='passed',word='Done')=>['asked','built','tests','checks','quentin','ready','merged','live'].map(code=>({code,status:state,word}));
const htmlPromise=readFile(new URL('../index.html',import.meta.url),'utf8');


test('fully green rows start collapsed and toggle accessibly',async()=>{const {render,ids}=setup(await htmlPromise);render({rows:[{card_alias:'green',stages:stages()}]});const row=rowsOf(ids.get('groups'))[0],toggle=row.children[0].children[2];assert.ok(row.className.includes('done'));assert.equal(row.attrs['aria-expanded'],'false');assert.equal(toggle.attrs['aria-expanded'],'false');assert.equal(toggle.children[1].textContent,'Show stages');toggle.listeners.click();assert.ok(row.className.includes('open'));assert.equal(toggle.attrs['aria-expanded'],'true');toggle.listeners.click();assert.ok(!row.className.includes('open'));assert.equal(toggle.attrs['aria-expanded'],'false')});

test('renders eight ordered stage chips from the fixture',async()=>{const {render,ids}=setup(await htmlPromise);render({rows:[{card_alias:'abcdef123',entered_at:'x',stages:stages()}]});const row=rowsOf(ids.get('groups'))[0];assert.equal(row.children[1].children.length,8);assert.match(row.children[1].children[0].textContent,/Asked\nPassed/);assert.match(row.children[1].children[3].textContent,/GitHub checks\nPassed/);assert.match(row.children[2].textContent,/Finished: all stages passed/)});
test('renders stopped and running summaries',async()=>{const {render,ids}=setup(await htmlPromise);render({rows:[{card_alias:'stop',stages:stages().map((s,i)=>i===2?{...s,status:'stopped',word:'Tests not detected'}:i>2?{...s,status:'pending'}:s)},{card_alias:'run',stages:stages().map((s,i)=>i===1?{...s,status:'running'}:i>1?{...s,status:'pending'}:s)}]});const rows=rowsOf(ids.get('groups'));assert.match(rows[0].children[2].textContent,/Now: Tests not detected/);assert.match(rows[1].children[2].textContent,/Now: Done/)});
test('shows pending and not required words when available',async()=>{const {render,ids}=setup(await htmlPromise);const codes=['asked','built','tests','checks','quentin','ready','merged','live'];render({rows:[{card_alias:'words',stages:codes.map((code,i)=>i===2?{code,status:'pending',word:'Tested an older commit'}:i===3?{code,status:'pending',word:'—'}:i===4?{code,status:'na',word:'No GitHub checks'}:i===5?{code,status:'na',word:'—'}:i===1?{code,status:'passed'}:{code,status:'pending',word:'No record'})}]});const chips=rowsOf(ids.get('groups'))[0].children[1].children;assert.equal(chips[0].textContent,'Asked\nNo record');assert.equal(chips[2].textContent,'My tests\nTested an older commit');assert.equal(chips[3].textContent,'GitHub checks\n–');assert.equal(chips[4].textContent,'Quentin\nNo GitHub checks');assert.equal(chips[5].textContent,'Ready\nNot required')});
test('passed verification words stay green and visible',async()=>{const {render,ids}=setup(await htmlPromise);const words=['Already broken before this build','Already delivered','Done by hand'];render({rows:words.map((word,i)=>({card_alias:'verified'+i,stages:['asked','built','tests','checks','quentin','ready','merged','live'].map((code,j)=>({code,status:j===1?'passed':'na',word:j===1?word:'—'}))}))});const rows=rowsOf(ids.get('groups'));for(let i=0;i<words.length;i++){const verified=rows.find(row=>row.dataset.id==='verified'+i);assert.equal(verified.children[1].children[1].textContent,'Built\n'+words[i]);assert.match(verified.children[1].children[1].className,/g/)}assert.equal(rows.find(row=>row.dataset.id==='verified1').children[2].textContent,'Now: Already delivered: nothing was left to build')});
test('renders already delivered as required stages',async()=>{const {render,ids}=setup(await htmlPromise);render({rows:[{card_alias:'done',stages:['asked','built','tests','checks','quentin','ready','merged','live'].map((code,i)=>({code,status:i?'na':'passed',word:i?'Already delivered':'Asked'}))}]});assert.equal(rowsOf(ids.get('groups'))[0].children[1].children[7].textContent,'Live\nAlready delivered')});
test('ignores unknown status and preserves safe text-only rendering',async()=>{const html=await htmlPromise,{render,ids}=setup(html);render({rows:[{card_alias:'abc',stages:[{code:'tests',status:'alien',word:'x'}]}]});assert.equal(rowsOf(ids.get('groups')).length,0);assert.doesNotMatch(html,/\.innerHTML\b/);assert.doesNotMatch(html,/Disposition/i)});
test('hides rows without a passed, running, or stopped stage',async()=>{const {render,ids}=setup(await htmlPromise);render({rows:[{card_alias:'old',stage_code:'built',state_code:'branch_ready'}]});assert.equal(rowsOf(ids.get('groups')).length,0);assert.equal(ids.get('groups').children[1].textContent,'1 waiting, not picked up yet')});

test('renders sequence and name, with the alias absent from the title', async () => {
  const {render,ids}=setup(await htmlPromise);
  render({rows:[{seq:42,name:'Fix login <example>',card_alias:'abcdef',stages:stages()}]});
  assert.equal(rowsOf(ids.get('groups'))[0].children[0].children[0].textContent,'#42 Fix login <example>');
});

test('lists not-started, other unfinished, then all-green builds, newest first in each', async () => {
  const {render,ids}=setup(await htmlPromise);
  render({rows:[
    {seq:1,card_alias:'not-started',entered_at:'2026-12-19T17:00:00-05:00',stages:stages().map(s=>({...s,status:'pending'}))},
    {seq:2,card_alias:'stopped',entered_at:'2026-12-21T17:00:00-05:00',stages:stages().map((s,i)=>i===2?{...s,status:'stopped',word:'Tests failed'}:i>2?{...s,status:'pending'}:s)},
    {seq:4,card_alias:'finished',entered_at:'2026-12-20T17:00:00-05:00',stages:stages()},
    {seq:3,card_alias:'newer-date',entered_at:'2026-12-22T17:00:00-05:00',stages:stages()}
  ]});
  const groups=ids.get('groups');
  assert.equal(groups.children.length,5);
  assert.equal(groups.children[0].textContent,'2 of 3 builds fully green');
  assert.equal(groups.children[1].textContent,'1 waiting, not picked up yet');
  assert.deepEqual(rowsOf(groups).map(row=>row.dataset.id),['2','3','4']);
  assert.ok(!rowsOf(groups)[0].className.split(/\s+/).includes('done'));
  assert.ok(rowsOf(groups)[2].className.split(/\s+/).includes('done'));
  assert.doesNotMatch((await htmlPromise),/needs-attention|oldday/);
});

test('both HTML copies match except edge response nonce attributes', async () => {
  const html = await htmlPromise;
  const source = await readFile(new URL('../function/caleb-board.index.ts', import.meta.url), 'utf8');
  const page = source.match(/const PAGE = String.raw`([\s\S]*?)`;\n/)[1];
  assert.equal(page.replaceAll(' nonce="__NONCE__"', ''), html.trimEnd());
});

test('waiting and backlog counters include paused and unstamped cards appropriately', async () => {
  const html = await htmlPromise;
  const code = html.match(/let goShown=null,goTimer=null;[\s\S]*?\n(?=function renderBlockers)/)[0];
  const ids = {'gobuild-n': {}, 'backlog-n': {}, gobuild: {}};
  const roll = vm.runInNewContext(code+';rollGoBuild', {
    document:{getElementById:id=>ids[id]}, clearInterval(){}, matchMedia:()=>({matches:true})
  });
  roll({counts:{queued:2,paused:1,not_stamped:1}, rows:[{},{},{},{}]});
  assert.equal(ids['gobuild-n'].textContent, '3');
  assert.equal(ids['backlog-n'].textContent, '4');
  roll({counts:{},rows:[]});
  assert.equal(ids['gobuild-n'].textContent, '0');
  assert.equal(ids['backlog-n'].textContent, '0');
});


test('strict chain summaries show the first pending reason and preserve delivered stages', async () => {
  const {render,ids}=setup(await htmlPromise);
  const chain = (running, reason) => ['asked','built','tests','checks','quentin','ready','merged','live'].map((code,i) => {
    const status = i < running ? 'passed' : i === running ? 'running' : 'pending';
    return {code,status,word:i===running?reason:status==='passed'?'Done':'—'};
  });
  render({rows:[
    {card_alias:'checks',stages:chain(3,'Waiting on GitHub')},
    {card_alias:'live',stages:chain(7,'Waiting to go live')},
    {card_alias:'quentin-stop',stages:['asked','built','tests','checks','quentin','ready','merged','live'].map((code,i)=>i<4?{code,status:'passed',word:'Done'}:i===4?{code,status:'stopped',word:'Quentin rejected'}:{code,status:'pending',word:'—'})},
    {card_alias:'delivered',stages:['asked','built','tests','checks','quentin','ready','merged','live'].map((code,i)=>({code,status:i?'na':'passed',word:i?'Already delivered':'Asked'}))}
  ]});
  const rows=rowsOf(ids.get('groups'));
  assert.equal(rows[0].children[1].children[3].textContent,'GitHub checks\nWaiting on GitHub');
  assert.equal(rows[0].children[1].children[4].textContent,'Quentin\n–');
  assert.equal(rows[0].children[2].textContent,'Now: Waiting on GitHub');
  assert.equal(rows[1].children[1].children[7].textContent,'Live\nWaiting to go live');
  assert.equal(rows[1].children[2].textContent,'Now: Waiting to go live');
  assert.equal(rows[2].children[1].children[5].textContent,'Ready\n–');
  assert.equal(rows[2].children[2].textContent,'Now: Quentin rejected');
  assert.equal(rows[3].children[2].textContent,'Now: Already delivered: nothing was left to build');
});


test('strict chain SQL serializes one waiting stage and keeps stopped tails pending', async () => {
  const sql = await readFile(new URL('../sql/2026-12-21_caleb_board_strict_chain.sql', import.meta.url), 'utf8');
  assert.match(sql, /min\(v\.ord\) FILTER \(WHERE v\.raw_status NOT IN \('passed','na'\)\)/);
  assert.match(sql, /WHEN q\.ord > coalesce\(q\.first_wait, 99\) THEN 'pending'/);
  assert.match(sql, /WHEN q\.ord = q\.first_wait THEN 'running'/);
  assert.match(sql, /s\.checks->>'checks_state'='pass'/);
  assert.match(sql, /s\.facts_mergeable='false' OR s\.run_mergeable='false'/);
  assert.match(sql, /'Waiting for you to tap Ready'/);
  assert.match(sql, /'Waiting to merge'/);
  assert.match(sql, /'Waiting to go live'/);
  assert.match(sql, /REVOKE ALL ON FUNCTION public\.caleb_board_public\(text\) FROM PUBLIC, anon, authenticated/);
  assert.match(sql, /GRANT EXECUTE ON FUNCTION public\.caleb_board_public\(text\) TO service_role/);
});

const allText=node=>[node.textContent,...node.children.map(allText)].join(' ');
test('already delivered rows turn every stage green and show unique PRs',async()=>{
  const {render,ids}=setup(await htmlPromise);
  render({rows:[
    {card_alias:'state',state_code:'already_delivered',stop_reason:'earlier #543 #547 #543 #549 #554'},
    {card_alias:'stop',stop_reason:'already_delivered #11'},
    {card_alias:'fault',fault:'already_delivered'},
    {card_alias:'sql',reason_code:'already_delivered',delivered_prs:['42','43']}
  ]});
  const groups=ids.get('groups'),rows=rowsOf(groups);
  assert.equal(groups.children[0].textContent,'4 of 4 builds fully green');
  for(const row of rows){
    assert.equal(row.attrs['aria-expanded'],'false');
    assert.equal(row.children[1].children.length,8);
    for(const chip of row.children[1].children){
      assert.equal(chip.className,'stage-chip g');
      assert.match(chip.textContent,/Already delivered$/);
    }
    assert.equal(row.children[2].textContent,'Now: Already delivered: nothing was left to build');
    assert.match(allText(row),/Already delivered by earlier pull requests/);
  }
  assert.match(allText(rows[0]),/#543, #547, #549, #554/);
  assert.match(allText(rows[3]),/#42, #43/);
});
test('waiting rows distinguish mismatch, real question and missing question',async()=>{
  const {render,ids}=setup(await htmlPromise);
  const chain=stages().map((s,i)=>i===4?{...s,status:'stopped',word:'Waiting for you'}:i>4?{...s,status:'pending',word:'Waiting to merge'}:s);
  const question='Which repository? '+ 'x'.repeat(200);
  render({rows:[
    {card_alias:'mismatch',state_code:'waiting_ben',reason_code:'card_mismatch',question:{text:question},stages:chain},
    {card_alias:'question',state_code:'waiting_ben',question:{text:question},stages:chain},
    {card_alias:'missing',state_code:'waiting_ben',question:{text:'   '},stages:chain}
  ]});
  const [m,q,n]=rowsOf(ids.get('groups'));
  assert.doesNotMatch(allText(m),/Waiting/);
  assert.equal(m.children[1].children[1].textContent,'Built\nNot built');
  assert.equal(m.children[1].children[1].className,'stage-chip x');
  assert.equal(m.children[1].children[4].textContent,'Quentin\nJob description needs fixing');
  assert.equal(m.children[1].children[4].className,'stage-chip r');
  assert.equal(m.children[1].children[5].textContent,'Ready\nNot ready');
  assert.equal(m.children[1].children[5].className,'stage-chip x');
  assert.equal(m.children[2].textContent,'Now: Stopped: the job points at the wrong place. Being fixed, nothing needed from you');
  assert.equal(q.children[2].textContent,'Now: Waiting on your answer: '+question.slice(0,160)+'…');
  assert.equal(q.children[1].children[5].className,'stage-chip r');
  assert.match(allText(n),/Stopped, question not written yet/);
  assert.equal(n.children[1].children[5].className,'stage-chip x');
  assert.equal(n.children[2].textContent,'Now: Stopped and needs a clear question. Being fixed');
});
test('live waiting rows retain passed stages and count as fully green',async()=>{
  const {render,ids}=setup(await htmlPromise);
  render({rows:[{card_alias:'live',state_code:'waiting_ben',stage_code:'live',stages:stages('passed','Done by hand')}]});
  const groups=ids.get('groups'),row=rowsOf(groups)[0];
  assert.equal(groups.children[0].textContent,'1 of 1 builds fully green');
  assert.equal(row.children[1].children.length,8);
  for(const chip of row.children[1].children){
    assert.equal(chip.className,'stage-chip g');
    assert.match(chip.textContent,/Done by hand$/);
  }
  assert.equal(row.children[2].textContent,'Now: Finished: all stages passed');
  assert.doesNotMatch(allText(row),/Holding the line/);
});
test('done by hand waiting rows retain server stage words',async()=>{
  const {render,ids}=setup(await htmlPromise);
  const chain=stages('passed','Done by hand').map((s,i)=>i>=2&&i<=5?{...s,status:'na'}:s);
  render({rows:[{card_alias:'manual',state_code:'waiting_ben',reason_code:'done_by_hand',stages:chain}]});
  const row=rowsOf(ids.get('groups'))[0];
  assert.equal(row.children[1].children.length,8);
  for(const [i,chip] of row.children[1].children.entries()){
    assert.equal(chip.className,chain[i].status==='passed'?'stage-chip g':'stage-chip x');
    assert.match(chip.textContent,/Done by hand$/);
  }
  assert.equal(row.children[2].textContent,'Now: Finished: all stages passed');
  assert.doesNotMatch(allText(row),/Stopped, question not written yet|Not ready|Holding the line/);
});
test('waiting question shows only the requested action without markdown',async()=>{
  const {render,ids}=setup(await htmlPromise);
  const chain=stages().map((s,i)=>i<4?s:i===4?{...s,status:'stopped',word:'Waiting for you'}:{...s,status:'pending'});
  render({rows:[{card_alias:'question',state_code:'waiting_ben',question:{text:'**WHY BEN:** only you can get this.\n**NEED FROM BEN:** Need access to X'},stages:chain}]});
  assert.equal(rowsOf(ids.get('groups'))[0].children[2].textContent,'Now: Waiting on your answer: Need access to X');
});
test('holding the line marks only the oldest picked up unfinished build',async()=>{
  const {render,ids}=setup(await htmlPromise);
  render({rows:[
    {card_alias:'queued',entered_at:'2026-12-01',stages:stages('pending')},
    {card_alias:'green',entered_at:'2026-12-02',stages:stages()},
    {card_alias:'delivered',entered_at:'2026-12-03',state_code:'already_delivered'},
    {card_alias:'merged-code',entered_at:'2026-12-02',stage_code:'merged',stages:stages('pending').map((s,i)=>i===0?{...s,status:'passed'}:s)},
    {card_alias:'live-code',entered_at:'2026-12-02',stage_code:'live',stages:stages('pending').map((s,i)=>i===0?{...s,status:'passed'}:s)},
    {card_alias:'merged-stage',entered_at:'2026-12-02',state_code:'waiting_ben',stages:stages().map(s=>s.code==='live'?{...s,status:'pending'}:s)},
    {card_alias:'new',entered_at:'2026-12-05',stages:stages('running')},
    {card_alias:'old',entered_at:'2026-12-04',stages:stages('stopped')}
  ]});
  const tagged=rowsOf(ids.get('groups')).filter(row=>allText(row).includes('Holding the line: nothing new starts until this is finished'));
  assert.deepEqual(tagged.map(row=>row.dataset.id),['old']);
});

test('closed by Ben rows render done without blocking genuinely open builds',async()=>{
  const {render,ids}=setup(await htmlPromise);
  render({rows:[
    {card_alias:'closed',seq:154,closed_by_ben:true,state_code:'failed',reason_code:'some_failure',entered_at:'2026-12-02T12:00:00Z',stages:['asked','built','tests','checks','quentin','ready','merged','live'].map(code=>({code,status:'na',word:'Closed by Ben'}))},
    {card_alias:'open',seq:155,entered_at:'2026-12-01T12:00:00Z',stages:stages('running','Building')}
  ]});
  const rows=rowsOf(ids.get('groups'));
  const closed=rows.find(row=>row.dataset.id==='154'),open=rows.find(row=>row.dataset.id==='155');
  assert.ok(closed.className.split(/\s+/).includes('done'));
  assert.match(allText(closed),/Closed by Ben/);
  assert.doesNotMatch(allText(closed),/Holding the line|Build stopped|Still a draft|Quentin rejected/);
  assert.equal(closed.children[2].textContent,'Now: Closed by Ben');
  assert.equal(rows.at(-1),closed,'finished row sorts after unfinished row');
  assert.match(allText(open),/Holding the line: nothing new starts until this is finished/);
});

test('closed by Ben SQL patch is guarded and does not mutate pipeline rows',async()=>{
  const sql=await readFile(new URL('../sql/2026-12-24_caleb_board_closed_by_ben.sql',import.meta.url),'utf8');
  assert.match(sql,/pg_get_functiondef\('public\.caleb_board_public\(text\)'::regprocedure\)/);
  assert.match(sql,/already patched/);
  assert.match(sql,/anchor missing/);
  assert.match(sql,/WHEN s\.pr_state = 'closed' THEN 'na'/);
  assert.match(sql,/WHEN s\.pr_state = 'closed' THEN 'Closed by Ben'/);
  assert.doesNotMatch(sql,/UPDATE\s+public\.pipeline_runs/i);
});
