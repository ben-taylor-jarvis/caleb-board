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
  ), latest_publish AS (
    SELECT DISTINCT ON (x.pr_url)
      x.pr_url, x.deploy_status, x.merged_sha, x.live_sha, x.published_at
    FROM public.caleb_publish_results x
    ORDER BY x.pr_url, x.published_at DESC NULLS LAST
  ), source AS (
    SELECT * FROM (
    SELECT DISTINCT ON (p.card_id)
      p.card_id, p.repo, p.attempt, p.state, p.pr_state, p.qa_verdict,
      p.started_at, p.finished_at, p.merged_at,
      substring(p.pr_url from '/pull/(\d+)') AS pr_number,
      p.stop_reason, p.fault, p.checks,
      f.is_draft, f.checks_state, f.synced_at,
      lp.deploy_status, lp.merged_sha, lp.live_sha, lp.published_at,
      (split_part(p.repo, '/', 1) <> 'ben-taylor-jarvis') AS is_client
    FROM public.pipeline_runs p
    LEFT JOIN public.caleb_pr_facts f ON f.pr_url = p.pr_url
    LEFT JOIN public.caleb_board_overrides o ON left(p.card_id, 8) = o.card_prefix AND o.status = 'hidden'
    LEFT JOIN latest_publish lp ON lp.pr_url = p.pr_url
    WHERE p.started_at >= now() - interval '10 days'
      AND o.card_prefix IS NULL
    ORDER BY p.card_id, p.started_at DESC
    ) d ORDER BY d.started_at DESC LIMIT 40
  ), safe_rows AS (
    SELECT jsonb_strip_nulls(jsonb_build_object(
      'card_alias', left(encode(extensions.digest(s.card_id || 'caleb-board-alias-v1', 'sha256'), 'hex'), 12),
      'stage_code', CASE
        WHEN (s.deploy_status IN ('live', 'success') AND s.live_sha IS NOT NULL
              AND s.live_sha = s.merged_sha) THEN 'live'
        WHEN s.pr_state = 'merged' OR s.merged_at IS NOT NULL THEN 'merged'
        WHEN s.state = 'already_delivered' OR coalesce(s.stop_reason, '') LIKE 'already_delivered%'
          OR coalesce(s.fault, '') LIKE 'already_delivered%' THEN 'already_delivered'
        WHEN s.state = 'branch_ready' AND s.checks #> '{wrapper_checks,test}' IS NULL THEN 'tests_not_detected'
        WHEN s.state = 'branch_ready' THEN 'built'
        ELSE 'in_progress' END,
      'state_code', s.state,
      'reason_code', CASE
        WHEN s.state = 'already_delivered' OR coalesce(s.stop_reason, '') LIKE 'already_delivered%'
          OR coalesce(s.fault, '') LIKE 'already_delivered%' THEN 'already_delivered'
        WHEN s.state = 'branch_ready' AND s.checks #> '{wrapper_checks,test}' IS NULL THEN 'tests_not_detected'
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
      'pr_number', CASE WHEN NOT s.is_client THEN s.pr_number END
    )) AS row
    FROM source s
  ), disposition AS (
    SELECT coalesce(jsonb_object_agg(d.disposition, d.n), '{}'::jsonb) AS counts
    FROM (SELECT disposition, count(*) AS n FROM public.pipeline_preclaim_disposition GROUP BY disposition) d
  )
  SELECT CASE WHEN authorized.ok THEN jsonb_build_object(
    'now', now(),
    'rows', coalesce((SELECT jsonb_agg(row) FROM safe_rows), '[]'::jsonb),
    'disposition_counts', disposition.counts
  ) ELSE NULL END
  FROM authorized CROSS JOIN disposition;
$function$;

REVOKE ALL ON FUNCTION public.caleb_board_public(text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.caleb_board_public(text) TO service_role;
REVOKE EXECUTE ON FUNCTION public.caleb_board_data(text) FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.caleb_board_runs(text) FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.caleb_board_blockers(text) FROM PUBLIC, anon, authenticated;
