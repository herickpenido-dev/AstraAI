import "server-only";
import { eq } from "drizzle-orm";
import { db, schema } from "./db";

export async function getSettings(userId: string) {
  const [row] = await db.select().from(schema.userSettings).where(eq(schema.userSettings.userId, userId));
  if (row) return row;
  const [created] = await db.insert(schema.userSettings).values({ userId }).onConflictDoNothing().returning();
  if (created) return created;
  const [again] = await db.select().from(schema.userSettings).where(eq(schema.userSettings.userId, userId));
  return again;
}
