import { desc, eq } from "drizzle-orm";
import { db, schema } from "@/lib/db";
import { requireUser } from "@/lib/auth/session";
import { getSettings } from "@/lib/settings";
import { resolveModel } from "@/lib/ai/registry";
import { Sidebar } from "@/components/sidebar";
import { logout } from "../(auth)/actions";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const user = await requireUser();
  const [settings, recent] = await Promise.all([
    getSettings(user.id),
    db
      .select({ id: schema.conversations.id, title: schema.conversations.title })
      .from(schema.conversations)
      .where(eq(schema.conversations.userId, user.id))
      .orderBy(desc(schema.conversations.updatedAt))
      .limit(8),
  ]);
  const demoMode = resolveModel(settings.defaultModel) === "astra-demo";

  return (
    <div className="lg:flex">
      <Sidebar logout={logout} demoMode={demoMode} recent={recent} />
      <main className="min-w-0 flex-1">{children}</main>
    </div>
  );
}
