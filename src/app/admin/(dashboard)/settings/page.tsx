import { and, desc, eq, gt, isNull } from "drizzle-orm";
import { getDb } from "@/lib/db";
import { adminUsers, oauthClients, oauthTokens, settings } from "@/lib/db/schema";
import { SettingsForm } from "@/components/admin/SettingsForm";
import { ConnectionsList } from "@/components/admin/ConnectionsList";

export default async function SettingsPage() {
  const db = getDb();
  const [allSettings, connections] = await Promise.all([
    db.select().from(settings),
    // Active Claude (MCP) connections. Refreshing rotates tokens, so each
    // connection is represented by its newest live token row.
    db
      .select({
        id: oauthTokens.id,
        clientName: oauthClients.name,
        userEmail: adminUsers.email,
        connectedAt: oauthTokens.createdAt,
        lastUsedAt: oauthTokens.lastUsedAt,
      })
      .from(oauthTokens)
      .innerJoin(oauthClients, eq(oauthTokens.clientId, oauthClients.id))
      .leftJoin(adminUsers, eq(oauthTokens.userId, adminUsers.id))
      .where(and(isNull(oauthTokens.revokedAt), gt(oauthTokens.refreshExpiresAt, new Date())))
      .orderBy(desc(oauthTokens.createdAt))
      .catch(() => []),
  ]);

  // Convert to a key-value object
  const settingsMap: Record<string, string> = {};
  allSettings.forEach((s) => {
    if (s.key && s.value) {
      settingsMap[s.key] = s.value;
    }
  });

  return (
    <div className="max-w-3xl">
      <div className="mb-8">
        <h1 className="text-2xl font-bold text-slate-900">Site Settings</h1>
        <p className="text-slate-600 mt-1">
          Configure global settings for your website
        </p>
      </div>

      <SettingsForm settings={settingsMap} />

      <div className="mt-8 bg-white rounded-xl border border-slate-200 p-6 space-y-4">
        <div>
          <h2 className="text-lg font-semibold text-slate-900">Claude connections</h2>
          <p className="text-sm text-slate-500 mt-1">
            Apps approved to manage the blog through the Claude connector
            (https://www.jerseyjumpy.com/api/mcp).
          </p>
        </div>
        <ConnectionsList
          connections={connections.map((c) => ({
            ...c,
            connectedAt: c.connectedAt?.toISOString() ?? null,
            lastUsedAt: c.lastUsedAt?.toISOString() ?? null,
          }))}
        />
      </div>
    </div>
  );
}
