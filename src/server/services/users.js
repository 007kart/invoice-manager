import bcrypt from "bcryptjs";
import { and, asc, count, eq, gt, sql } from "drizzle-orm";
import { LOGIN_MAX_ATTEMPTS, LOGIN_WINDOW_MS } from "@/lib/constants";
import { lockoutRemainingMs } from "@/lib/rate-limit";
import { db } from "../db";
import { customers, expenses, invoices, loginAttempts, organizations, users } from "../db/schema";
import { ServiceError } from "../errors";
import { logActivity } from "./activity";
import { assertCan, assertUuid } from "./common";

const BCRYPT_COST = process.env.NODE_ENV === "test" ? 4 : 10;
// Compared against when the email is unknown, so the response time doesn't reveal which emails exist.
const DUMMY_HASH = bcrypt.hashSync("not-a-real-password", BCRYPT_COST);

const userColumns = {
  id: users.id,
  orgId: users.orgId,
  name: users.name,
  email: users.email,
  role: users.role,
};

export async function hashPassword(password) {
  return bcrypt.hash(password, BCRYPT_COST);
}

export async function findUserByEmail(email) {
  const [user] = await db.select(userColumns).from(users).where(eq(users.email, email.toLowerCase())).limit(1);
  return user ?? null;
}

export async function getUserById(id) {
  const [user] = await db
    .select({ ...userColumns, orgName: organizations.name })
    .from(users)
    .innerJoin(organizations, eq(organizations.id, users.orgId))
    .where(eq(users.id, id))
    .limit(1);
  return user ?? null;
}

/** Creates a company and its first admin in one transaction. */
export async function registerCompany({ companyName, name, email, password }) {
  const passwordHash = await hashPassword(password);
  try {
    return await db.transaction(async (tx) => {
      const [org] = await tx.insert(organizations).values({ name: companyName }).returning({ id: organizations.id });
      const [user] = await tx
        .insert(users)
        .values({ orgId: org.id, name, email: email.toLowerCase(), passwordHash, role: "admin" })
        .returning(userColumns);
      await logActivity(tx, { orgId: org.id, userId: user.id }, "company.created", "organization", org.id, {
        name: companyName,
      });
      return user;
    });
  } catch (err) {
    if (err?.code === "23505" || err?.cause?.code === "23505") {
      throw new ServiceError("CONFLICT", "An account with this email already exists.");
    }
    throw err;
  }
}

export async function verifyCredentials(email, password) {
  const [row] = await db
    .select({ ...userColumns, passwordHash: users.passwordHash })
    .from(users)
    .where(eq(users.email, email.toLowerCase()))
    .limit(1);
  const ok = await bcrypt.compare(password, row?.passwordHash ?? DUMMY_HASH);
  if (!row || !ok) return null;
  const { passwordHash: _hash, ...user } = row;
  return user;
}

// ---- Sign-in lockout (applies to every email, registered or not)

export async function loginLockoutMs(email, now = new Date()) {
  const since = new Date(now.getTime() - LOGIN_WINDOW_MS);
  const rows = await db
    .select({ at: loginAttempts.attemptedAt })
    .from(loginAttempts)
    .where(and(eq(loginAttempts.email, email.toLowerCase()), gt(loginAttempts.attemptedAt, since)));
  return lockoutRemainingMs(
    rows.map((r) => r.at),
    now,
    LOGIN_MAX_ATTEMPTS,
    LOGIN_WINDOW_MS,
  );
}

export async function recordFailedLogin(email, now = new Date()) {
  await db.insert(loginAttempts).values({ email: email.toLowerCase(), attemptedAt: now });
}

export async function clearFailedLogins(email) {
  await db.delete(loginAttempts).where(eq(loginAttempts.email, email.toLowerCase()));
}

// ---- Team management (admins only)

export async function listTeam(ctx) {
  assertCan(ctx, "team:manage");
  return db
    .select({ ...userColumns, createdAt: users.createdAt })
    .from(users)
    .where(eq(users.orgId, ctx.orgId))
    .orderBy(asc(users.createdAt), asc(users.id));
}

export async function createTeamMember(ctx, { name, email, password, role }) {
  assertCan(ctx, "team:manage");
  const passwordHash = await hashPassword(password);
  try {
    return await db.transaction(async (tx) => {
      const [user] = await tx
        .insert(users)
        .values({ orgId: ctx.orgId, name, email: email.toLowerCase(), passwordHash, role })
        .returning(userColumns);
      await logActivity(tx, ctx, "user.added", "user", user.id, { name, role });
      return user;
    });
  } catch (err) {
    if (err?.code === "23505" || err?.cause?.code === "23505") {
      throw new ServiceError("CONFLICT", "A user with this email already exists.");
    }
    throw err;
  }
}

async function adminCount(tx, orgId) {
  const [{ n }] = await tx
    .select({ n: count() })
    .from(users)
    .where(and(eq(users.orgId, orgId), eq(users.role, "admin")));
  return n;
}

export async function changeRole(ctx, userId, role) {
  assertUuid(userId, "User not found.");
  assertCan(ctx, "team:manage");
  return db.transaction(async (tx) => {
    // Lock the company's users so two admins can't demote each other at the same moment.
    await tx.execute(sql`select id from ${users} where ${users.orgId} = ${ctx.orgId} for update`);
    const [target] = await tx
      .select(userColumns)
      .from(users)
      .where(and(eq(users.id, userId), eq(users.orgId, ctx.orgId)))
      .limit(1);
    if (!target) throw new ServiceError("NOT_FOUND", "User not found.");
    if (target.role === role) return target;
    if (target.role === "admin" && (await adminCount(tx, ctx.orgId)) <= 1) {
      throw new ServiceError("CONFLICT", "The company needs at least one admin.");
    }
    const [updated] = await tx.update(users).set({ role }).where(eq(users.id, userId)).returning(userColumns);
    await logActivity(tx, ctx, "user.role_changed", "user", userId, { name: target.name, role });
    return updated;
  });
}

export async function removeMember(ctx, userId) {
  assertUuid(userId, "User not found.");
  assertCan(ctx, "team:manage");
  if (userId === ctx.userId) throw new ServiceError("CONFLICT", "You can't remove yourself.");
  return db.transaction(async (tx) => {
    await tx.execute(sql`select id from ${users} where ${users.orgId} = ${ctx.orgId} for update`);
    const [target] = await tx
      .select(userColumns)
      .from(users)
      .where(and(eq(users.id, userId), eq(users.orgId, ctx.orgId)))
      .limit(1);
    if (!target) throw new ServiceError("NOT_FOUND", "User not found.");

    // Invoices and expenses keep a reference to who created them, so a user with history can't be deleted.
    const [{ n: invoiceCount }] = await tx.select({ n: count() }).from(invoices).where(eq(invoices.createdBy, userId));
    const [{ n: expenseCount }] = await tx.select({ n: count() }).from(expenses).where(eq(expenses.submittedBy, userId));
    if (invoiceCount + expenseCount > 0) {
      throw new ServiceError("CONFLICT", "This user has invoices or expenses on record and can't be removed.");
    }
    if (target.role === "admin" && (await adminCount(tx, ctx.orgId)) <= 1) {
      throw new ServiceError("CONFLICT", "The company needs at least one admin.");
    }
    await tx.delete(users).where(eq(users.id, userId));
    await logActivity(tx, ctx, "user.removed", "user", null, { name: target.name });
  });
}

export async function countCustomers(orgId) {
  const [{ n }] = await db.select({ n: count() }).from(customers).where(eq(customers.orgId, orgId));
  return n;
}
