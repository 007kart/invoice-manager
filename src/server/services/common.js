import { ServiceError } from "../errors";
import { can } from "@/lib/permissions";

/** Throws FORBIDDEN unless the user's role has the permission. */
export function assertCan(ctx, permission) {
  if (!can(ctx.role, permission)) {
    throw new ServiceError("FORBIDDEN", "You don't have permission to do that.");
  }
}

/** Escapes % and _ so user input is matched literally by LIKE / ILIKE. */
export function likePattern(text) {
  return `%${text.replace(/[\\%_]/g, (c) => `\\${c}`)}%`;
}

export function pageOf(value) {
  const n = Number(value);
  return Number.isInteger(n) && n >= 1 ? n : 1;
}

export function pageResult(rows, total, page, pageSize) {
  return { rows, total, page, pageCount: Math.max(1, Math.ceil(total / pageSize)) };
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** A malformed id can't match any row, so report it as "not found" instead of letting Postgres raise an error. */
export function assertUuid(id, message = "Not found.") {
  if (typeof id !== "string" || !UUID.test(id)) throw new ServiceError("NOT_FOUND", message);
}
