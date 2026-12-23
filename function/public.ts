export const PUBLIC_CARD_KEYS = ["card_alias", "seq", "name", "stage_code", "state_code", "reason_code", "entered_at", "owner_code", "is_client", "pr_number", "stages"] as const;

export function cleanName(value: unknown, fallback: string): string {
  const name = String(value ?? "")
    .replace(/^(?:\s*(?:B\d+:|\[Caleb\])\s*)+/i, "")
    .replace(/(?:https?:\/\/|www\.)\S+/gi, "")
    .replace(/\b(?:token|password|secret|api[_ -]?key)\s*[:=]\s*\S+/gi, "")
    .replace(/\b(?:[a-f0-9]{6,64}|[A-Za-z0-9_-]{24,})\b/gi, "")
    .replace(/\s+/g, " ").trim();
  return name.slice(0, 70).trim() || fallback;
}

export function filterPublic(obj: any): any {
  if (!obj || typeof obj !== "object") return obj;
  const result = { ...obj };
  if (Array.isArray(obj.rows)) result.rows = obj.rows.map((row: any) => Object.fromEntries(PUBLIC_CARD_KEYS.filter(k => k in row && (k !== "pr_number" || row.is_client === false)).map(k => [k, k === "stages" && Array.isArray(row[k]) ? row[k].filter((s: any) => s && typeof s === "object" && ["asked","built","tests","checks","quentin","ready","merged","live"].includes(s.code) && ["passed","running","stopped","pending","na"].includes(s.status) && typeof s.word === "string") : row[k]])));
  if (Array.isArray(result.rows)) {
    for (let i = 0; i < result.rows.length; i++) {
      const source = obj.rows[i], row = result.rows[i];
      if (Array.isArray(source.delivered_prs)) {
        row.delivered_prs = [...new Set(source.delivered_prs.map(String).filter((n: string) => /^\d+$/.test(n)))];
      }
      if (row.state_code === "waiting_ben" && row.reason_code !== "card_mismatch" && typeof source.question?.text === "string" && source.question.text.trim()) {
        row.question = { text: source.question.text.trim().slice(0, 160) };
      }
    }
    for (const row of result.rows) if ("name" in row || "seq" in row) {
      row.name = cleanName(row.name, row.seq ? `Card ${row.seq}` : "Untitled card");
    }
  }
  if (obj.blockers) {
    const { counts, paused, rows } = obj.blockers;
    result.blockers = {
      counts,
      paused: paused ? { state: paused.state === "stopped" ? "stopped" : "running" } : null,
      rows: (Array.isArray(rows) ? rows : []).map((row: any) => ({
        name: cleanName(row.name, "Untitled card"),
        board: row.board,
        reason_key: row.reason_key,
        reason: ({
          paused: "Stamped GO Build, but Caleb is paused",
          last_failed: "Stamped GO Build; last build stopped",
          risk: "Flagged risky",
          other: "Other blocker",
        } as Record<string, string>)[row.reason_key] || row.reason,
      })),
    };
  }
  delete result.disposition_counts;
  return result;
}

export function publicStage(run: any, testsRequired: boolean): { stage_code: string; reason_code: string | null } {
  if (run.state === "already_delivered" || String(run.stop_reason || "").startsWith("already_delivered") || String(run.fault || "").startsWith("already_delivered")) return { stage_code: "already_delivered", reason_code: "already_delivered" };
  if (run.pr_state === "merged" || run.merged_at) return { stage_code: "merged", reason_code: null };
  if (testsRequired && run.test_result == null) return { stage_code: "tests_not_detected", reason_code: "tests_not_detected" };
  return { stage_code: String(run.stage_code || (run.state === "branch_ready" ? "ready" : "in_progress")), reason_code: null };
}
