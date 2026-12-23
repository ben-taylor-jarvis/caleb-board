-- Applied to the warehouse 12/23/2026 as migration caleb_board_public_honest_rows_20261223.
-- Patches the LIVE public.caleb_board_public(text) in place (the live definition is newer
-- than any full copy in this repo, so a full CREATE OR REPLACE from here would regress it).
-- Adds: delivered_prs, question_build_id, reason_code 'card_mismatch', and green boxes for
-- rows already delivered by earlier pull requests. Access is untouched.
DO $patch$
DECLARE
  f text := pg_get_functiondef('public.caleb_board_public(text)'::regprocedure);
  g text;
  a1 text := $a$      p.card_id, n.seq,$a$;
  a2 text := $a$      'reason_code', CASE$a$;
  a3 text := $a$      'entered_at', s.started_at,$a$;
  a4 text := $a$WHEN q.raw_status = 'na' AND q.raw_word = 'Already broken before this build' THEN 'passed'$a$;
BEGIN
  IF position('delivered_prs' in f) > 0 THEN RAISE EXCEPTION 'already patched'; END IF;
  IF position(a1 in f)=0 OR position(a2 in f)=0 OR position(a3 in f)=0 OR position(a4 in f)=0 THEN RAISE EXCEPTION 'anchor missing'; END IF;
  g := replace(f, a1, $r$      p.card_id, left(p.card_id, 12) AS question_build_id, n.seq,$r$);
  g := replace(g, a2, a2 || $r$
        WHEN s.state = 'waiting_ben' AND coalesce(s.stop_reason, '') LIKE 'card_mismatch%' THEN 'card_mismatch'$r$);
  g := replace(g, a3, $r$      'delivered_prs', CASE WHEN (s.state = 'already_delivered' OR coalesce(s.stop_reason, '') LIKE 'already_delivered%' OR coalesce(s.fault, '') LIKE 'already_delivered%') THEN (
        SELECT jsonb_agg(refs.pr ORDER BY refs.first_pos)
        FROM (
          SELECT m.match[1] AS pr, min(m.pos) AS first_pos
          FROM regexp_matches(coalesce(s.stop_reason, ''), '#([0-9]+)', 'g') WITH ORDINALITY AS m(match, pos)
          GROUP BY m.match[1]
        ) refs
      ) END,
      'question_build_id', CASE WHEN s.state = 'waiting_ben' THEN s.question_build_id END,
$r$ || a3);
  g := replace(g, a4, $r$WHEN q.raw_status = 'na' AND q.raw_word = 'Already delivered' THEN 'passed'
              $r$ || a4);
  EXECUTE g;
END
$patch$;
