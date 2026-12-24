-- Rollback: restore the prior live definition from the deployment's saved
-- pg_get_functiondef output, or reverse these three string replacements.
-- This migration patches only the function definition; it never updates pipeline_runs.
DO $patch$
DECLARE
  f text := pg_get_functiondef('public.caleb_board_public(text)'::regprocedure);
  g text;
  a1 text := $a$      'entered_at', s.started_at,$a$;
  a2 text := $a$'status', CASE
              WHEN q.code = 'quentin'$a$;
  a3 text := $a$'word', CASE /* accepted_by_ben_v1 */ /* row141_by_hand_v1 */ WHEN$a$;
BEGIN
  IF position('closed_by_ben' in f) > 0 THEN RAISE EXCEPTION 'already patched'; END IF;
  IF (length(f)-length(replace(f,a2,'')))<>length(a2) OR (length(f)-length(replace(f,a3,'')))<>length(a3) OR position(a1 in f)=0 OR position(a2 in f)=0 OR position(a3 in f)=0 THEN RAISE EXCEPTION 'anchor missing'; END IF;
  g := replace(f, a1, $r$      'closed_by_ben', s.pr_state = 'closed',
      'entered_at', s.started_at,$r$);
  g := replace(g, a2, $r$'status', CASE
              WHEN s.pr_state = 'closed' THEN 'na'
              WHEN q.code = 'quentin'$r$);
  g := replace(g, a3, $r$'word', CASE /* accepted_by_ben_v1 */ /* row141_by_hand_v1 */ WHEN s.pr_state = 'closed' THEN 'Closed by Ben' WHEN$r$);
  EXECUTE g;
END
$patch$;
