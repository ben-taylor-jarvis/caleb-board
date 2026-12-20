import test from 'node:test';
import assert from 'node:assert/strict';
import { classify, splitTokens } from '../function/blockers.ts';
import { filterPublic, PUBLIC_CARD_KEYS, publicStage } from '../function/public.ts';
import { readFileSync } from 'node:fs';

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

test('public card rows have only the fixed allow-list and client rows omit PR number', () => {
  const safe = filterPublic({ rows: [{ card_alias: 'abc', is_client: true, pr_number: 42, secret: 'x' }, { card_alias: 'def', is_client: false, pr_number: 7, extra: true }] });
  assert.deepEqual(Object.keys(safe.rows[0]).sort(), ['card_alias', 'is_client']);
  assert.deepEqual(Object.keys(safe.rows[1]).sort(), ['card_alias', 'is_client', 'pr_number']);
  assert.deepEqual(PUBLIC_CARD_KEYS.slice().sort(), ['card_alias','stage_code','state_code','reason_code','entered_at','owner_code','is_client','pr_number','stages'].sort());
});

test('public SQL reads real source and applies grants and row allow-list', () => {
  const sql = readFileSync(new URL('../sql/2026-12-20_caleb_board_stages.sql', import.meta.url), 'utf8');
  const rowBuilder = sql.match(/jsonb_build_object\(([\s\S]*?)\)\s*\) AS row/);
  assert.ok(rowBuilder, 'public SQL row builder exists');
  const outputKeys = [...rowBuilder[1].matchAll(/^\s*'([^']+)'\s*,/gm)].map((match) => match[1]);
  assert.deepEqual(outputKeys, ['card_alias', 'stage_code', 'state_code', 'reason_code', 'entered_at', 'owner_code', 'is_client', 'pr_number', 'stages']);
  assert.match(sql, /s\.live_sha\s*=\s*s\.merged_sha/);
  assert.doesNotMatch(sql, /\b([a-z_]\w*)\.live_sha\s*=\s*\1\.live_sha\b/i);
  assert.match(sql, /'not_traced'/);
  assert.match(sql, /REVOKE ALL ON FUNCTION public\.caleb_board_public\(text\) FROM PUBLIC, anon, authenticated/);
  assert.match(sql, /GRANT EXECUTE ON FUNCTION public\.caleb_board_public\(text\) TO service_role/);
  assert.doesNotMatch(sql, /GRANT EXECUTE ON FUNCTION public\.caleb_board_public\(text\) TO (?!service_role\b)[^;]+/);
  assert.match(sql, /SECURITY DEFINER/);
  assert.match(sql, /SET search_path TO 'public', 'pg_temp'/);
  assert.match(sql, /REVOKE ALL ON FUNCTION public\.caleb_board_public\(text\) FROM PUBLIC, anon, authenticated/);
  assert.match(sql, /GRANT EXECUTE ON FUNCTION public\.caleb_board_public\(text\) TO service_role/);
  for (const fn of ['caleb_board_data', 'caleb_board_runs', 'caleb_board_blockers']) assert.match(sql, new RegExp(`REVOKE EXECUTE ON FUNCTION public\\.${fn}\\(text\\) FROM PUBLIC, anon, authenticated`));
  for (const key of PUBLIC_CARD_KEYS) assert.match(sql, new RegExp(`'${key}'`));
  assert.doesNotMatch(sql, /jsonb_build_object\([^)]*'pr_url'/s);
  assert.doesNotMatch(sql, /disposition_counts|pipeline_preclaim_disposition/);
  assert.match(sql, /'Tests not detected'/);
  assert.match(sql, /'Already delivered'/);
  assert.doesNotMatch(sql, /'card_name'|'repo'|'name'\s*,/);
  assert.match(sql, /CASE WHEN NOT s\.is_client THEN s\.pr_number END/);
});

test('stage mapping uses GitHub merge truth and required test policy', () => {
  assert.equal(publicStage({ pr_state: 'closed', state: 'branch_ready' }, false).stage_code, 'ready');
  assert.equal(publicStage({ pr_state: 'merged', state: 'branch_ready' }, false).stage_code, 'merged');
  assert.equal(publicStage({ merged_at: '2026-01-01' }, false).stage_code, 'merged');
  assert.deepEqual(publicStage({ test_result: null }, true), { stage_code: 'tests_not_detected', reason_code: 'tests_not_detected' });
  assert.deepEqual(publicStage({ stop_reason: 'already_delivered_by_sync' }, false), { stage_code: 'already_delivered', reason_code: 'already_delivered' });
});

test('page source does not use HTML injection APIs on dynamic data', () => {
  const source = readFileSync(new URL('../function/caleb-board.index.ts', import.meta.url), 'utf8');
  assert.doesNotMatch(source, /\.(?:innerHTML|insertAdjacentHTML|outerHTML)\b/);
});
