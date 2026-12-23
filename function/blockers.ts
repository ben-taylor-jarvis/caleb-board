export const BLOCKER_PRIORITY = [
  ["unreadable_path", "unreadable_path", "Needs a file Caleb cannot open (it is on Ben's own computer)"],
  ["not_for_caleb", "not_for_caleb", "Labelled 'not for Caleb'"],
  ["repo", "no_repo", "No repo line, so Caleb does not know where to build"],
  ["touches_not_protected", "protected_file", "Needs protected-file permission (touches protected files)"],
  ["depends", "depends", "Waiting on another card to finish"],
  ["risk", "risk", "Flagged risky"],
  ["acceptance", "acceptance", "Acceptance needs live SQL"],
  ["ready", "not_ready", "Card is not ready (missing required lines)"],
  ["labels", "needs_label", "Has a needs-format or Not ready label"],
  ["not_waiting", "not_waiting", "Not in a waiting state"],
] as const;

export function splitTokens(reason: unknown): string[] {
  const text = String(reason || "").replace(/^\s*skipped:\s*/i, "");
  const tokens: string[] = [];
  let depth = 0, start = 0;
  for (let i = 0; i < text.length; i++) {
    if (text[i] === "(") depth++;
    else if (text[i] === ")") depth = Math.max(0, depth - 1);
    else if (text[i] === "," && depth === 0) { tokens.push(text.slice(start, i).trim()); start = i + 1; }
  }
  if (text.slice(start).trim()) tokens.push(text.slice(start).trim());
  return tokens;
}

export function classify(reason: unknown, run: any = null, stamped = false, paused: any = null): { reason_key: string; reason: string; detail?: string } {
  const answered = !!(run?.question?.answered || run?.override === "answered");
  if (run?.state === "already_delivered" || [run?.stop_reason, run?.fault].some(value => String(value || "").startsWith("already_delivered"))) return { reason_key: "already_delivered", reason: "Already delivered: this work is already on the main code" };
  if (run?.state === "waiting_ben" && String(run.stop_reason || "").startsWith("card_mismatch")) return { reason_key: "last_failed", reason: "Job description needs fixing" };
  if (run?.state === "waiting_ben" && !answered) {
    if (typeof run.question?.text === "string" && run.question.text.trim()) return { reason_key: "waiting_on_ben", reason: "Waiting on Ben: Caleb asked a question and has no answer yet" };
    return { reason_key: "last_failed", reason: "Stopped, question not written yet" };
  }
  if (/^already_(done|delivered)/.test(String(run?.stop_reason || run?.stop || "")) || run?.pr_state === "merged") return { reason_key: "already_delivered", reason: "Already delivered: this work is already on the main code" };
  if (stamped && !run) {
    if (paused?.state === "stopped") return { reason_key: "paused", reason: `Stamped GO Build, but Caleb is paused: ${paused.pause_reason || paused.pause_kind || "paused"}` };
    return { reason_key: "queued", reason: "Stamped GO Build, waiting its turn" };
  }
  if (run && ["claimed", "running", "building", "branch_ready"].includes(run.state)) return { reason_key: "started", reason: "Caleb has already started this card" };
  if (stamped && run) return { reason_key: "last_failed", reason: `Stamped GO Build; last build stopped (${String(run.stop_reason || run.stop || run.state || "no reason recorded").slice(0, 60)})` };
  const tokens = splitTokens(reason);
  if (/^\s*skipped\b/i.test(String(reason || ""))) {
    for (const [token, key, label] of BLOCKER_PRIORITY) {
      const match = tokens.find(t => token === "depends" ? /depends-on-unmet|depends-free-text/i.test(t) : token === "risk" ? /^risk\(/i.test(t) : token === "acceptance" ? /live[-_]sql|acceptance/i.test(t) : new RegExp(`^${token}(?:\\b|\\(|$)`, "i").test(t));
      if (match) return { reason_key: key, reason: token === "risk" ? `Flagged risky (${match.replace(/^risk\(|\)$/g, "")})` : label };
    }
    const raw = tokens[0] || "unknown";
    return { reason_key: "other", reason: `Other blocker: ${raw}`, detail: raw };
  }
  return { reason_key: "not_stamped", reason: "Passes the checks, not stamped GO Build yet" };
}
