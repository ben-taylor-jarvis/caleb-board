import test from 'node:test';
import assert from 'node:assert/strict';
import { classify, splitTokens } from '../function/blockers.ts';

test('splits only commas outside parenthesized details', () => {
  assert.deepEqual(splitTokens("skipped: not_waiting,unreadable_path(Caleb cannot open this, because it is on Ben's own computer.)"), [
    'not_waiting', "unreadable_path(Caleb cannot open this, because it is on Ben's own computer.)",
  ]);
});

test('uses the specified first matching screen reason', () => {
  const result = classify('skipped: not_for_caleb,labels,touches_not_protected');
  assert.equal(result.reason_key, 'not_for_caleb');
  assert.equal(classify('skipped: repo,ready,not_for_caleb,labels,not_waiting,risk(drop)').reason_key, 'not_for_caleb');
  assert.equal(classify("skipped: not_waiting,unreadable_path(Caleb cannot open this, because it is on Ben's own computer.)").reason_key, 'unreadable_path');
});

test('maps common screen tokens to their public reason keys', () => {
  const cases = [
    ['repo', 'no_repo'], ['touches_not_protected', 'protected_file'], ['depends-on-unmet', 'depends'],
    ['risk(drop)', 'risk'], ['acceptance', 'acceptance'], ['ready', 'not_ready'], ['labels', 'needs_label'], ['not_waiting', 'not_waiting'],
  ];
  for (const [token, key] of cases) assert.equal(classify(`skipped: ${token}`).reason_key, key);
});

test('classifies live SQL acceptance', () => {
  assert.equal(classify('skipped: live-sql').reason_key, 'acceptance');
});

test('waiting on Ben outranks delivered status unless answered', () => {
  assert.equal(classify('', { state: 'waiting_ben', stop_reason: 'already_done' }).reason_key, 'waiting_on_ben');
  assert.equal(classify('', { state: 'waiting_ben', question: { answered: true }, stop_reason: 'already_done' }).reason_key, 'already_delivered');
});

test('reports paused stamped work and passed screens', () => {
  assert.equal(classify('', null, true, { state: 'stopped', pause_reason: 'maintenance' }).reason_key, 'paused');
  assert.equal(classify('would-label').reason_key, 'not_stamped');
});
