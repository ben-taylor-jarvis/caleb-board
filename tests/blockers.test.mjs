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
  assert.equal(classify('', { state: 'waiting_ben', stop_reason: 'already_done', question: {text:'Which repo?'} }).reason_key, 'waiting_on_ben');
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
  assert.deepEqual(PUBLIC_CARD_KEYS.slice().sort(), ['card_alias','seq','name','stage_code','state_code','reason_code','entered_at','owner_code','is_client','pr_number','stages'].sort());
});

test('public SQL reads real source and applies grants and row allow-list', () => {
  const sql = readFileSync(new URL('../sql/2026-12-21_caleb_board_seq_names.sql', import.meta.url), 'utf8');
  const rowBuilder = sql.match(/jsonb_build_object\(([\s\S]*?)\)\s*\) AS row/);
  assert.ok(rowBuilder, 'public SQL row builder exists');
  const outputKeys = [...rowBuilder[1].matchAll(/^\s*'([^']+)'\s*,/gm)].map((match) => match[1]);
  assert.deepEqual(outputKeys, ['card_alias', 'seq', 'name', 'stage_code', 'state_code', 'reason_code', 'entered_at', 'owner_code', 'is_client', 'pr_number', 'stages']);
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
  assert.doesNotMatch(sql, /'card_name'|'repo'/);
  assert.match(sql, /CASE WHEN NOT s\.is_client THEN s\.pr_number END/);
  assert.match(sql, /min\(started_at\) AS first_started_at[\s\S]*row_number\(\) OVER \(ORDER BY first_started_at ASC NULLS LAST, card_id\)[\s\S]*LIMIT 40/);
  assert.match(sql, /jsonb_agg\(row ORDER BY seq DESC\)/);
  assert.match(sql, /FROM public\.auto_go_build_log l[\s\S]*l.card_id = s.card_id/);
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

test('public names are cleaned and blocker rows expose only the four public fields', () => {
  const safe = filterPublic({
    rows: [{seq: 23, name: '[Caleb] B12: Fix login https://example.test abcdef token=secret', card_id: 'private'}, {seq: 24, name: 'abcdef'}],
    blockers: {counts: {paused: 1}, paused: {state: 'stopped', pause_reason: 'private'}, rows: [
      {card_id: 'private', name: 'B14: Fix invoice', board: 'desk', reason_key: 'paused', reason: 'private', detail: 'private'}
    ]}
  });
  assert.deepEqual(safe.rows, [{seq: 23, name: 'Fix login'}, {seq: 24, name: 'Card 24'}]);
  assert.deepEqual(safe.blockers, {counts: {paused: 1}, paused: {state: 'stopped'}, rows: [
    {name: 'Fix invoice', board: 'desk', reason_key: 'paused', reason: 'Stamped GO Build, but Caleb is paused'}
  ]});
});

test('only stamped cards with no run qualify as waiting', () => {
  assert.equal(classify('', null, true).reason_key, 'queued');
  for (const state of ['claimed', 'running', 'building', 'branch_ready', 'failed']) {
    assert.ok(!['queued', 'paused'].includes(classify('', {state}, true, {state: 'stopped'}).reason_key));
  }
});

test('edge data request adds blockers before filtering and counts only unstarted stamped cards', async (t) => {
  let handler;
  t.mock.method(globalThis, 'fetch', async (url) => {
    const path = new URL(url).pathname;
    if (path.endsWith('/caleb_board_public')) return Response.json({rows:[{seq:8,name:'Fix search',card_alias:'alias',state_code:'waiting_ben',question_build_id:'123456789012'}]});
    if (path.endsWith('/v_desk_trello_read_creds')) return Response.json([{key:'trello_api_key',value:'test-key'},{key:'trello_api_token',value:'test-token'}]);
    if (path.startsWith('/1/lists/')) return Response.json([{desc:'Which repository?\nBuild card: 123456789012',name:'Question',shortUrl:'private',labels:[]}]);
    if (path.endsWith('/caleb_board_blockers')) return Response.json({
      cards:[{card_id:'a',card_name:'B12: Fix login',reason:'would-label'}, {card_id:'b',card_name:'Fix billing'}],
      stamped:[{card_id:'a'}, {card_id:'c',card_name:'Fix export'}, {card_id:'c',card_name:'Fix export'}],
      paused:{state:'stopped',pause_reason:'private'},
    });
    if (path.endsWith('/pipeline_runs')) return Response.json([{card_id:'c',state:'running'}].filter(r=>decodeURIComponent(url).includes(r.card_id+'')&&/card_id=in\.\([^)]*\bc\b/.test(decodeURIComponent(url))));
    throw Error('Unexpected request');
  });
  globalThis.Deno = {
    env:{get:key=>key==='SUPABASE_URL'?'https://example.test':'service-key'},
    serve:fn=>{handler=fn},
  };
  try {
    await import('../function/caleb-board.index.ts');
    const response = await handler(new Request('https://example.test/caleb-board?data=1', {headers:{'x-board-token':'test-token'}}));
    assert.equal(response.status, 200);
    const data = await response.json();
    assert.equal(data.blockers.rows.length, 1);
    assert.deepEqual(data.blockers.counts, {paused:1});
    assert.deepEqual(data.rows[0].question,{text:'Which repository?'});
    assert.ok(!('question_build_id' in data.rows[0]));
    assert.equal(data.blockers.rows.find(r=>r.reason_key==='paused').name, 'Fix login');
    assert.ok(data.blockers.rows.every(r=>!('card_id' in r)));
    assert.deepEqual(data.blockers.paused, {state:'stopped'});
  } finally {
    delete globalThis.Deno;
  }
});

test('waiting requires question text and card mismatch takes precedence', () => {
  assert.equal(classify('', {state:'waiting_ben'}).reason_key, 'last_failed');
  assert.equal(classify('', {state:'waiting_ben', question:{text:'  '}}).reason_key, 'last_failed');
  assert.equal(classify('', {state:'waiting_ben', stop_reason:'card_mismatch: wrong repo', question:{text:'Which repo?'}}).reason_key, 'last_failed');
  assert.equal(classify('', {state:'waiting_ben', fault:'already_delivered'}).reason_key, 'already_delivered');
});

test('public row metadata exposes only question text and numeric delivered references', () => {
  const {rows:[row]} = filterPublic({rows:[{state_code:'waiting_ben',question_build_id:'private',stop_reason:'private',question:{text:'Which repo?',url:'private'},delivered_prs:['543','543','547','bad']}]});
  assert.deepEqual(row,{state_code:'waiting_ben',question:{text:'Which repo?'},delivered_prs:['543','547']});
});
