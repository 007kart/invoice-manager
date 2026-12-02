export function initials(name) {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0].toUpperCase())
    .join("");
}

const ACTIVITY_TEXT = {
  "company.created": () => "created the company",
  "user.added": (d) => `added ${d?.name ?? "a user"} as ${d?.role ?? "a member"}`,
  "user.role_changed": (d) => `changed ${d?.name ?? "a user"}'s role to ${d?.role}`,
  "user.removed": (d) => `removed ${d?.name ?? "a user"}`,
  "settings.updated": () => "updated company settings",
  "customer.created": (d) => `added customer ${d?.name ?? ""}`.trim(),
  "customer.updated": (d) => `updated customer ${d?.name ?? ""}`.trim(),
  "customer.deleted": (d) => `deleted customer ${d?.name ?? ""}`.trim(),
  "invoice.created": () => "created a draft invoice",
  "invoice.updated": () => "edited a draft invoice",
  "invoice.deleted": () => "deleted a draft invoice",
  "invoice.sent": (d) => `sent invoice ${d?.number ?? ""}`.trim(),
  "invoice.paid": (d) => `marked invoice ${d?.number ?? ""} as paid`.trim(),
  "invoice.voided": (d) => `voided invoice ${d?.number ?? ""}`.trim(),
  "expense.submitted": (d) => (d?.autoApproved ? `recorded expense "${d?.description}"` : `submitted expense "${d?.description}"`),
  "expense.updated": () => "edited an expense",
  "expense.resubmitted": () => "resubmitted a rejected expense",
  "expense.withdrawn": (d) => `withdrew expense "${d?.description}"`,
  "expense.approved": (d) => `approved expense "${d?.description}"`,
  "expense.rejected": (d) => `rejected expense "${d?.description}"`,
};

export function describeActivity(action, detail) {
  return (ACTIVITY_TEXT[action] ?? (() => action))(detail);
}

/** "5 minutes ago", "3 days ago", or a date for anything older than a month. */
export function timeAgo(date, now = new Date()) {
  const seconds = Math.max(0, Math.round((now.getTime() - new Date(date).getTime()) / 1000));
  if (seconds < 60) return "just now";
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return `${minutes} minute${minutes === 1 ? "" : "s"} ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours} hour${hours === 1 ? "" : "s"} ago`;
  const days = Math.floor(hours / 24);
  if (days < 31) return `${days} day${days === 1 ? "" : "s"} ago`;
  return new Date(date).toISOString().slice(0, 10);
}
