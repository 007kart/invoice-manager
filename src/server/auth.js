import "server-only";
import { cookies } from "next/headers";
import { notFound, redirect } from "next/navigation";
import { cache } from "react";
import { can } from "@/lib/permissions";
import { SESSION_COOKIE, sessionExpiry, signSession, verifySession } from "./session";
import { getUserById } from "./services/users";

export async function startSession(user) {
  const expiresAt = sessionExpiry();
  const token = await signSession(user.id, expiresAt);
  const store = await cookies();
  store.set(SESSION_COOKIE, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    expires: expiresAt,
    path: "/",
  });
}

export async function endSession() {
  const store = await cookies();
  store.delete(SESSION_COOKIE);
}

/**
 * Reads the session cookie and loads the user (with their company and role) from the database, so a removed
 * user or a changed role takes effect immediately. Cached per request.
 */
export const getCurrentUser = cache(async () => {
  const store = await cookies();
  const session = await verifySession(store.get(SESSION_COOKIE)?.value);
  if (!session) return null;
  return getUserById(session.userId);
});

export async function requireUser() {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  return user;
}

/** The context every service call takes: who is acting, for which company, in which role. */
export function toContext(user) {
  return { userId: user.id, orgId: user.orgId, role: user.role };
}

/** For pages: a user without the permission gets a 404, so the page's existence isn't revealed. */
export async function requirePermission(permission) {
  const user = await requireUser();
  if (!can(user.role, permission)) notFound();
  return user;
}
