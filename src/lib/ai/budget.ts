import "server-only";
import { and, eq, gte, sql } from "drizzle-orm";
import { db, schema } from "../db";

/** Início do dia e do mês no fuso do usuário, calculado pelo PostgreSQL. */
async function periodStarts(timezone: string) {
  const [row] = await db.execute<{ day: Date; month: Date }>(sql`
    select (date_trunc('day', now() at time zone ${timezone}) at time zone ${timezone}) as day,
           (date_trunc('month', now() at time zone ${timezone}) at time zone ${timezone}) as month`);
  return { day: new Date(row.day), month: new Date(row.month) };
}

export async function spentSince(userId: string, since: Date) {
  const [row] = await db
    .select({ total: sql<string>`coalesce(sum(${schema.usageEvents.costUsd}), 0)` })
    .from(schema.usageEvents)
    .where(and(eq(schema.usageEvents.userId, userId), gte(schema.usageEvents.createdAt, since)));
  return Number(row?.total ?? 0);
}

export async function budgetStatus(userId: string, timezone: string, daily: number, monthly: number) {
  const { day, month } = await periodStarts(timezone);
  const [today, thisMonth] = await Promise.all([spentSince(userId, day), spentSince(userId, month)]);
  return {
    today,
    thisMonth,
    daily,
    monthly,
    blocked: today >= daily || thisMonth >= monthly,
    reason: today >= daily ? "diário" : thisMonth >= monthly ? "mensal" : null,
    warn: today >= daily * 0.8 || thisMonth >= monthly * 0.8,
  };
}
