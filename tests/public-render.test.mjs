import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import vm from 'node:vm';

function setup(html) {
  const match = html.match(/function render\(d\)\{[\s\S]*?\n(?=let firstDone)/);
  assert.ok(match, 'render function found');
  const all=[];
  class Element { constructor(tag){this.tagName=tag;this.children=[];this.dataset={};this.classList={add(){}};this._text='';all.push(this)} set textContent(v){this._text=String(v)} get textContent(){return this._text} append(...nodes){this.children.push(...nodes)} replaceChildren(...nodes){this.children=nodes} }
  const ids=new Map(['updated','groups','stats','breaking'].map(id=>[id,new Element('div')]));
  const context={document:{createElement:t=>new Element(t),getElementById:id=>ids.get(id),querySelector:()=>null},et:{format:()=> 'Dec 19, 2026, 10:00 AM'},short:()=> 'Dec 19, 9:00 AM'};
  return {render:vm.runInNewContext(`${match[0]};render`,context),ids,all};
}
const stages=(state='passed',word='Done')=>['asked','built','tests','checks','quentin','ready','merged','live'].map(code=>({code,status:state,word}));
const htmlPromise=readFile(new URL('../index.html',import.meta.url),'utf8');

test('renders eight ordered stage chips from the fixture',async()=>{const {render,ids}=setup(await htmlPromise);render({rows:[{card_alias:'abcdef123',entered_at:'x',stages:stages()}]});const row=ids.get('groups').children[0];assert.equal(row.children[1].children.length,8);assert.match(row.children[1].children[0].textContent,/Asked\nPassed/);assert.match(row.children[1].children[3].textContent,/GitHub checks\nPassed/);assert.match(row.children[2].textContent,/Finished: all stages passed/)});
test('renders stopped and running summaries',async()=>{const {render,ids}=setup(await htmlPromise);render({rows:[{card_alias:'stop',stages:stages().map((s,i)=>i===2?{...s,status:'stopped',word:'Tests not detected'}:i>2?{...s,status:'pending'}:s)},{card_alias:'run',stages:stages().map((s,i)=>i===1?{...s,status:'running'}:i>1?{...s,status:'pending'}:s)}]});assert.match(ids.get('groups').children[0].children[2].textContent,/Stopped at My tests: Tests not detected/);assert.match(ids.get('groups').children[1].children[2].textContent,/Running now: Built/)});
test('renders already delivered as required stages',async()=>{const {render,ids}=setup(await htmlPromise);render({rows:[{card_alias:'done',stages:['asked','built','tests','checks','quentin','ready','merged','live'].map((code,i)=>({code,status:i?'na':'passed',word:i?'Already delivered':'Asked'}))}]});assert.equal(ids.get('groups').children[0].children[1].children[7].textContent,'Live\nNot required')});
test('ignores unknown status and preserves safe text-only rendering',async()=>{const html=await htmlPromise,{render,ids}=setup(html);render({rows:[{card_alias:'abc',stages:[{code:'tests',status:'alien',word:'x'}]}]});assert.equal(ids.get('groups').children[0].children[1].children[2].textContent,'My tests\n–');assert.doesNotMatch(html,/\.innerHTML\b/);assert.doesNotMatch(html,/Disposition/i)});
test('falls back to old stage and state when stages are absent',async()=>{const {render,ids}=setup(await htmlPromise);render({rows:[{card_alias:'old',stage_code:'built',state_code:'branch_ready'}]});assert.match(ids.get('groups').children[0].children[1].textContent,/built · branch ready/)});

test('renders sequence and name, with the alias absent from the title', async () => {
  const {render,ids}=setup(await htmlPromise);
  render({rows:[{seq:42,name:'Fix login <example>',card_alias:'abcdef',stages:stages()}]});
  assert.equal(ids.get('groups').children[0].children[0].children[0].textContent,'#42 Fix login <example>');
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
