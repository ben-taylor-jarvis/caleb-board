-- Rollback: restore the prior live definition from the deployment's saved
-- pg_get_functiondef output, or reverse these three string replacements.
-- This migration patches only the function definition; it never updates pipeline_runs.
DO $patch$
DECLARE
  f text := pg_get_functiondef('public.caleb_board_public(text)'::regprocedure);
  g text;
  a1 text := $a$      'entered_at', s.started_at,$a$;
  a2 text := $a$              WHEN q.raw_status = 'na' THEN 'na'$a$;
  a3 text := $a$              WHEN q.raw_status = 'na' THEN q.raw_word$a$;
BEGIN
  IF position('closed_by_ben' in f) > 0 THEN RAISE EXCEPTION 'already patched'; END IF;
  IF position(a1 in f)=0 OR position(a2 in f)=0 OR position(a3 in f)=0 THEN RAISE EXCEPTION 'anchor missing'; END IF;
  g := replace(f, a1, $r$      'closed_by_ben', s.pr_state = 'closed',
      'entered_at', s.started_at,$r$);
  g := replace(g, a2, $r$              WHEN s.pr_state = 'closed' THEN 'na'
              WHEN q.raw_status = 'na' THEN 'na'$r$);
  g := replace(g, a3, $r$              WHEN s.pr_state = 'closed' THEN 'Closed by Ben'
              WHEN q.raw_status = 'na' THEN q.raw_word$r$);
  EXECUTE g;
END
$patch$;
