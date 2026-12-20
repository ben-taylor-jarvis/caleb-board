-- Text-only smoke script for manual review. Do not execute against production.
BEGIN;
-- Replace with a local disposable fixture before any manual execution.
SELECT jsonb_array_length(row->'stages') AS stage_count
FROM (SELECT jsonb_build_object('stages', jsonb_build_array(
  jsonb_build_object('code','asked','status','passed','word','Asked'),
  jsonb_build_object('code','built','status','pending','word','Built'),
  jsonb_build_object('code','tests','status','pending','word','Tests'),
  jsonb_build_object('code','checks','status','pending','word','Checks'),
  jsonb_build_object('code','quentin','status','pending','word','Quentin'),
  jsonb_build_object('code','ready','status','pending','word','Ready'),
  jsonb_build_object('code','merged','status','pending','word','Merged'),
  jsonb_build_object('code','live','status','pending','word','Live')
)) AS row) fixture;
ROLLBACK;
