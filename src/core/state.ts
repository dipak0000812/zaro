export type Status = "draft" | "verified" | "rejected";

/** draft -> verified (maker-checker confirm or auto-commit), draft -> rejected, verified -> rejected (undo only). */
const TRANSITIONS: Record<Status, Status[]> = {
  draft: ["verified", "rejected"],
  verified: ["rejected"],
  rejected: [],
};

export function canTransition(from: Status, to: Status): boolean {
  return TRANSITIONS[from].includes(to);
}
