import { desc, eq } from "drizzle-orm";
import { db } from "../db";
import { activityLog, users } from "../db/schema";

/** Records an action. Pass the transaction so the entry commits or rolls back with the change itself. */
export async function logActivity(executor, ctx, action, entityType, entityId, detail = null) {
  await executor.insert(activityLog).values({
    orgId: ctx.orgId,
    actorId: ctx.userId,
    action,
    entityType,
    entityId,
    detail,
  });
}

export async function recentActivity(ctx, limit = 10) {
  return db
    .select({
      id: activityLog.id,
      action: activityLog.action,
      entityType: activityLog.entityType,
      entityId: activityLog.entityId,
      detail: activityLog.detail,
      createdAt: activityLog.createdAt,
      actorName: users.name,
    })
    .from(activityLog)
    .leftJoin(users, eq(users.id, activityLog.actorId))
    .where(eq(activityLog.orgId, ctx.orgId))
    .orderBy(desc(activityLog.createdAt), desc(activityLog.id))
    .limit(limit);
}
