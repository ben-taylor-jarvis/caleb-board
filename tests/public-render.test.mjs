import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import vm from 'node:vm';

test('public payload renders safe, readable rows and counts', async () => {
  const html = await readFile(new URL('../index.html', import.meta.url), 'utf8');
  const match = html.match(/function render\(d\)\{[\s\S]*?\n(?=let firstDone)/);
  assert.ok(match, 'render function found in index.html');
  const elements = [];
  class Element {
    constructor(tag) { this.tagName = tag; this.children = []; this.dataset = {}; this.classList = { add() {} }; this._text = ''; this.innerHTMLWrites = []; elements.push(this); }
    set textContent(v) { this._text = String(v); }
    get textContent() { return this._text; }
    set innerHTML(v) { this.innerHTMLWrites.push(v); }
    append(...nodes) { this.children.push(...nodes); }
    prepend(...nodes) { this.children.unshift(...nodes); }
    replaceChildren(...nodes) { this.children = nodes; }
  }
  const ids = new Map(['updated','groups','stats','breaking'].map(id => [id, new Element('div')]));
  const context = { document: { createElement: tag => new Element(tag), getElementById: id => ids.get(id), querySelector: () => null }, et: { format: () => 'Dec 19, 2026, 10:00 AM' }, short: () => 'Dec 19, 9:00 AM', window: {} };
  const render = vm.runInNewContext(`${match[0]};render`, context);
  render({ now: '2026-12-19T15:00:00Z', disposition_counts: { delivered: 2, in_progress: 1 }, rows: [
    { card_alias: '<img onerror=alert(1)> hostile', stage_code: 'in_progress', state_code: 'waiting_ben', reason_code: 'not_traced', entered_at: '2026-12-19T14:00:00Z', owner_code: 'ben', is_client: false },
    { card_alias: 'abcdef123', stage_code: 'merged', state_code: 'done', reason_code: 'already_delivered', entered_at: '2026-12-19T13:00:00Z', is_client: true, pr_number: 42 }
  ] });
  const group = ids.get('groups');
  const all = [];
  const visit = node => { all.push(node); node.children.forEach(visit); };
  visit(group);
  const text = all.map(node => node.textContent).join(' | ');
  assert.match(text, /<img o/);
  assert.match(text, /Building/);
  assert.match(text, /waiting ben/);
  assert.match(text, /Not traced yet/);
  assert.match(text, /Client/);
  assert.match(text, /PR 42/);
  assert.match(text, /Disposition counts: delivered: 2/);
  assert.ok(all.every(node => node.innerHTMLWrites.length === 0));
  assert.equal(group.children[1].dataset.id, '<img o');
});
