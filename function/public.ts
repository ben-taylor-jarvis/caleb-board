export const PUBLIC_CARD_KEYS = ["card_alias", "stage_code", "state_code", "reason_code", "entered_at", "owner_code", "is_client", "pr_number", "stages"] as const;

export function filterPublic(obj: any): any {
  if (!obj || typeof obj !== "object") return obj;
  const result = { ...obj };
  if (Array.isArray(obj.rows)) result.rows = obj.rows.map((row: any) => Object.fromEntries(PUBLIC_CARD_KEYS.filter(k => k in row && (k !== "pr_number" || row.is_client === false)).map(k => [k, k === "stages" && Array.isArray(row[k]) ? row[k].filter((s: any) => s && typeof s === "object" && ["asked","built","tests","checks","quentin","ready","merged","live"].includes(s.code) && ["passed","running","stopped","pending","na"].includes(s.status) && typeof s.word === "string") : row[k]])));
  delete result.disposition_counts;
  return result;
}

export function publicStage(run: any, testsRequired: boolean): { stage_code: string; reason_code: string | null } {
  if (run.state === "already_delivered" || String(run.stop_reason || "").startsWith("already_delivered") || String(run.fault || "").startsWith("already_delivered")) return { stage_code: "already_delivered", reason_code: "already_delivered" };
  if (run.pr_state === "merged" || run.merged_at) return { stage_code: "merged", reason_code: null };
  if (testsRequired && run.test_result == null) return { stage_code: "tests_not_detected", reason_code: "tests_not_detected" };
  return { stage_code: String(run.stage_code || (run.state === "branch_ready" ? "ready" : "in_progress")), reason_code: null };
}
