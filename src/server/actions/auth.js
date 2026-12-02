"use server";

import { redirect } from "next/navigation";
import { DEMO_ACCOUNTS, isDemoMode } from "@/lib/demo";
import { formatWait } from "@/lib/rate-limit";
import { loginSchema, registerSchema } from "@/lib/validation";
import { endSession, startSession } from "../auth";
import {
  clearFailedLogins,
  findUserByEmail,
  loginLockoutMs,
  recordFailedLogin,
  registerCompany,
  verifyCredentials,
} from "../services/users";
import { fieldErrors, guarded, str } from "./helpers";

function safeNext(value) {
  const next = typeof value === "string" ? value : "";
  // Only allow same-site relative paths.
  return next.startsWith("/") && !next.startsWith("//") ? next : "/dashboard";
}

export async function login(_prev, formData) {
  const raw = { email: str(formData, "email"), password: str(formData, "password") };
  const parsed = loginSchema.safeParse(raw);
  if (!parsed.success) return { errors: fieldErrors(parsed.error), values: { email: raw.email } };

  // Applies to every email, registered or not, so the lockout doesn't reveal which accounts exist.
  const lockedFor = await loginLockoutMs(parsed.data.email);
  if (lockedFor > 0) {
    return { message: `Too many failed attempts. Try again in ${formatWait(lockedFor)}.`, values: { email: raw.email } };
  }

  const user = await verifyCredentials(parsed.data.email, parsed.data.password);
  if (!user) {
    await recordFailedLogin(parsed.data.email);
    return { message: "Email or password is incorrect.", values: { email: raw.email } };
  }

  await clearFailedLogins(parsed.data.email);
  await startSession(user);
  redirect(safeNext(formData.get("next")));
}

/** One-click sign-in for the public demo. Does nothing unless DEMO_MODE=true. */
export async function demoLogin(kind) {
  if (!isDemoMode() || !(kind in DEMO_ACCOUNTS)) return { message: "Demo sign-in is not enabled." };
  const user = await findUserByEmail(DEMO_ACCOUNTS[kind].email);
  if (!user) return { message: "Demo data is missing. Run npm run db:seed." };
  await startSession(user);
  redirect("/dashboard");
}

export async function register(_prev, formData) {
  const raw = {
    companyName: str(formData, "companyName"),
    name: str(formData, "name"),
    email: str(formData, "email"),
    password: str(formData, "password"),
  };
  const values = { companyName: raw.companyName, name: raw.name, email: raw.email };
  const parsed = registerSchema.safeParse(raw);
  if (!parsed.success) return { errors: fieldErrors(parsed.error), values };

  const failure = await guarded(async () => {
    const user = await registerCompany(parsed.data);
    await startSession(user);
  }, values);
  if (failure) return failure;
  redirect("/dashboard");
}

export async function logout() {
  await endSession();
  redirect("/login");
}
