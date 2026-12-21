-- Minimized public board RPC. This reads the source tables directly so the
-- public payload never passes through the owner-facing caleb_board_runs RPC.
CREATE OR REPLACE FUNCTION public.caleb_board_public(p_token text)
RETURNS jsonb
LANGUAGE sql
SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $function$
  WITH authorized AS (
    SELECT EXISTS (
      SELECT 1
      FROM public.caleb_board_tokens t
      WHERE t.token_sha256 = encode(extensions.digest(coalesce(p_token, ''), 'sha256'), 'hex')
        AND t.revoked_at IS NULL
    ) AS ok
  ), first_starts AS (
    SELECT card_id, min(started_at) AS first_started_at
    FROM public.pipeline_runs
    GROUP BY card_id
  ), numbered AS (
    SELECT card_id, row_number() OVER (ORDER BY first_started_at ASC NULLS LAST, card_id) AS seq
    FROM first_starts
  ), latest_publish AS (
    SELECT DISTINCT ON (x.pr_url)
      x.pr_url, x.deploy_status, x.merged_sha, x.live_sha, x.published_at
    FROM public.caleb_publish_results x
    ORDER BY x.pr_url, x.published_at DESC NULLS LAST
  ), source AS (
    SELECT * FROM (
    SELECT DISTINCT ON (p.card_id)
      p.card_id, n.seq, p.repo, p.attempt, p.state, p.pr_state, p.qa_verdict,
      p.started_at, p.finished_at, p.merged_at,
      substring(p.pr_url from '/pull/(\d+)') AS pr_number,
      p.stop_reason, p.fault, p.checks, p.turns, p.pr_url,
      p.checks_conclusive_at, p.quentin_started_at, p.quentin_finished_at, p.head_sha,
      f.is_draft, f.checks_state, f.synced_at,
      lp.deploy_status, lp.merged_sha, lp.live_sha, lp.published_at,
      (split_part(p.repo, '/', 1) <> 'ben-taylor-jarvis') AS is_client
    FROM public.pipeline_runs p
    JOIN numbered n ON n.card_id = p.card_id
    LEFT JOIN public.caleb_pr_facts f ON f.pr_url = p.pr_url
    LEFT JOIN public.caleb_board_overrides o ON left(p.card_id, 8) = o.card_prefix AND o.status = 'hidden'
    LEFT JOIN latest_publish lp ON lp.pr_url = p.pr_url
    WHERE p.started_at >= now() - interval '10 days'
      AND o.card_prefix IS NULL
    ORDER BY p.card_id, p.started_at DESC
    ) d ORDER BY d.seq DESC LIMIT 40
  ), safe_rows AS (
    SELECT jsonb_strip_nulls(jsonb_build_object(
      'card_alias', left(encode(extensions.digest(s.card_id || 'caleb-board-alias-v1', 'sha256'), 'hex'), 12),
      'seq', s.seq,
      'name', coalesce(cn.card_name, 'Card ' || s.seq),
      'stage_code', CASE
        WHEN (s.deploy_status IN ('live', 'success') AND s.live_sha IS NOT NULL
              AND s.live_sha = s.merged_sha) THEN 'live'
        WHEN s.pr_state = 'merged' OR s.merged_at IS NOT NULL THEN 'merged'
        WHEN s.state = 'already_delivered' OR coalesce(s.stop_reason, '') LIKE 'already_delivered%'
          OR coalesce(s.fault, '') LIKE 'already_delivered%' THEN 'already_delivered'
        WHEN s.state = 'branch_ready' AND (s.checks #> '{wrapper_checks,test}' IS NULL AND coalesce(s.checks->>'test','') NOT ILIKE 'pass%') THEN 'tests_not_detected'
        WHEN s.state = 'branch_ready' THEN 'built'
        ELSE 'in_progress' END,
      'state_code', s.state,
      'reason_code', CASE
        WHEN s.state = 'already_delivered' OR coalesce(s.stop_reason, '') LIKE 'already_delivered%'
          OR coalesce(s.fault, '') LIKE 'already_delivered%' THEN 'already_delivered'
        WHEN s.state = 'branch_ready' AND (s.checks #> '{wrapper_checks,test}' IS NULL AND coalesce(s.checks->>'test','') NOT ILIKE 'pass%') THEN 'tests_not_detected'
        -- Merged but not confirmed live: say why, never claim live without a matching sha.
        WHEN (s.pr_state = 'merged' OR s.merged_at IS NOT NULL) AND s.deploy_status IS NULL THEN 'not_traced'
        WHEN (s.pr_state = 'merged' OR s.merged_at IS NOT NULL)
          AND NOT (s.deploy_status IN ('live', 'success') AND s.live_sha IS NOT NULL AND s.live_sha = s.merged_sha) THEN 'not_live_yet'
        -- 'No deploy' will be added when per-repo deploy_check values are approved and loaded.
        -- Those values live in pipeline-repos.json in the caleb-pipeline repo, not in the DB.
        ELSE NULL END,
      'entered_at', s.started_at,
      'owner_code', CASE WHEN s.is_client THEN 'client' ELSE 'ben' END,
      'is_client', s.is_client,
      'pr_number', CASE WHEN NOT s.is_client THEN s.pr_number END,
      'stages', jsonb_build_array(
        jsonb_build_object('code','asked','status','passed','word','Asked'),
        jsonb_build_object('code','built','status',CASE WHEN (s.state='already_delivered' OR coalesce(s.stop_reason,'') LIKE 'already_delivered%' OR coalesce(s.fault,'') LIKE 'already_delivered%') THEN 'na' WHEN s.state IN ('branch_ready','already_delivered','waiting_ben') OR s.pr_state='merged' THEN 'passed' WHEN s.state IN ('claimed','running') THEN 'running' WHEN s.state IN ('failed','killed','cap_hit') THEN 'stopped' ELSE 'pending' END,'word',CASE WHEN (s.state='already_delivered' OR coalesce(s.stop_reason,'') LIKE 'already_delivered%' OR coalesce(s.fault,'') LIKE 'already_delivered%') THEN 'Already delivered' WHEN s.state IN ('failed','killed','cap_hit') THEN CASE WHEN s.stop_reason LIKE 'already_delivered%' THEN 'Already delivered' ELSE 'Build stopped' END ELSE 'Built' END),
        jsonb_build_object('code','tests','status',CASE WHEN (s.state='already_delivered' OR coalesce(s.stop_reason,'') LIKE 'already_delivered%' OR coalesce(s.fault,'') LIKE 'already_delivered%') THEN 'na' WHEN s.state='branch_ready' AND (s.checks #> '{wrapper_checks,test}' IS NULL AND coalesce(s.checks->>'test','') NOT ILIKE 'pass%') THEN 'stopped' WHEN s.state='branch_ready' THEN 'passed' WHEN s.state IN ('claimed','running') THEN 'running' ELSE 'pending' END,'word',CASE WHEN (s.state='already_delivered' OR coalesce(s.stop_reason,'') LIKE 'already_delivered%' OR coalesce(s.fault,'') LIKE 'already_delivered%') THEN 'Already delivered' WHEN s.state='branch_ready' AND (s.checks #> '{wrapper_checks,test}' IS NULL AND coalesce(s.checks->>'test','') NOT ILIKE 'pass%') THEN 'Tests not detected' ELSE 'Tests passed' END),
        jsonb_build_object('code','checks','status',CASE WHEN (s.state='already_delivered' OR coalesce(s.stop_reason,'') LIKE 'already_delivered%' OR coalesce(s.fault,'') LIKE 'already_delivered%') THEN 'na' WHEN s.checks_conclusive_at IS NOT NULL AND s.checks_state IN ('pass','none') THEN 'passed' WHEN s.checks_conclusive_at IS NOT NULL AND s.checks_state='fail' THEN 'stopped' WHEN s.state IN ('claimed','running') THEN 'running' ELSE 'pending' END,'word',CASE WHEN (s.state='already_delivered' OR coalesce(s.stop_reason,'') LIKE 'already_delivered%' OR coalesce(s.fault,'') LIKE 'already_delivered%') THEN 'Already delivered' WHEN s.checks_state='fail' THEN 'Checks failed' ELSE 'Checks passed' END),
        jsonb_build_object('code','quentin','status',CASE WHEN (s.state='already_delivered' OR coalesce(s.stop_reason,'') LIKE 'already_delivered%' OR coalesce(s.fault,'') LIKE 'already_delivered%') THEN 'na' WHEN s.qa_verdict='pass' THEN 'passed' WHEN s.qa_verdict='fail' THEN 'stopped' WHEN s.quentin_started_at IS NOT NULL AND s.quentin_finished_at IS NULL THEN 'running' ELSE 'pending' END,'word',CASE WHEN (s.state='already_delivered' OR coalesce(s.stop_reason,'') LIKE 'already_delivered%' OR coalesce(s.fault,'') LIKE 'already_delivered%') THEN 'Already delivered' WHEN s.qa_verdict='fail' THEN 'Quentin rejected' ELSE 'Quentin passed' END),
        jsonb_build_object('code','ready','status',CASE WHEN (s.state='already_delivered' OR coalesce(s.stop_reason,'') LIKE 'already_delivered%' OR coalesce(s.fault,'') LIKE 'already_delivered%') THEN 'na' WHEN s.pr_state='open' AND s.is_draft IS FALSE THEN 'passed' WHEN s.pr_state='open' THEN 'running' WHEN s.state='branch_ready' AND s.pr_url IS NULL AND s.finished_at IS NOT NULL THEN 'stopped' WHEN s.state='waiting_ben' THEN 'stopped' ELSE 'pending' END,'word',CASE WHEN (s.state='already_delivered' OR coalesce(s.stop_reason,'') LIKE 'already_delivered%' OR coalesce(s.fault,'') LIKE 'already_delivered%') THEN 'Already delivered' WHEN s.state='branch_ready' AND s.pr_url IS NULL AND s.finished_at IS NOT NULL THEN 'No PR opened' WHEN s.state='waiting_ben' THEN 'Waiting for you' ELSE 'Ready' END),
        jsonb_build_object('code','merged','status',CASE WHEN (s.state='already_delivered' OR coalesce(s.stop_reason,'') LIKE 'already_delivered%' OR coalesce(s.fault,'') LIKE 'already_delivered%') THEN 'na' WHEN s.pr_state='merged' THEN 'passed' WHEN s.state IN ('claimed','running') THEN 'pending' ELSE 'pending' END,'word',CASE WHEN (s.state='already_delivered' OR coalesce(s.stop_reason,'') LIKE 'already_delivered%' OR coalesce(s.fault,'') LIKE 'already_delivered%') THEN 'Already delivered' ELSE 'Merged' END),
        jsonb_build_object('code','live','status',CASE WHEN (s.state='already_delivered' OR coalesce(s.stop_reason,'') LIKE 'already_delivered%' OR coalesce(s.fault,'') LIKE 'already_delivered%') THEN 'na' WHEN s.deploy_status IN ('live','success') AND s.live_sha IS NOT NULL AND s.live_sha=s.merged_sha THEN 'passed' WHEN s.state IN ('claimed','running') THEN 'pending' ELSE 'pending' END,'word',CASE WHEN (s.state='already_delivered' OR coalesce(s.stop_reason,'') LIKE 'already_delivered%' OR coalesce(s.fault,'') LIKE 'already_delivered%') THEN 'Already delivered' ELSE 'Live' END)
      )
    )) AS row, s.seq
    FROM source s
    LEFT JOIN LATERAL (
      SELECT l.card_name
      FROM public.auto_go_build_log l
      WHERE l.card_id = s.card_id AND nullif(btrim(l.card_name), '') IS NOT NULL
      ORDER BY l.created_at DESC NULLS LAST, l.id DESC
      LIMIT 1
    ) cn ON true
  )
  SELECT CASE WHEN authorized.ok THEN jsonb_build_object(
    'now', now(),
    'rows', coalesce((SELECT jsonb_agg(row ORDER BY seq DESC) FROM safe_rows), '[]'::jsonb)
  ) ELSE NULL END
  FROM authorized;
$function$;

REVOKE ALL ON FUNCTION public.caleb_board_public(text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.caleb_board_public(text) TO service_role;
REVOKE EXECUTE ON FUNCTION public.caleb_board_data(text) FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.caleb_board_runs(text) FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.caleb_board_blockers(text) FROM PUBLIC, anon, authenticated;
