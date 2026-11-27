import { db, databaseError, rpc } from "./db";
import type {
  Business,
  Tenant,
  TeamRole,
  WorkspaceData,
} from "../workspace-types";

function rows<T>(value: {
  data: unknown;
  error: { message: string; code?: string } | null;
}) {
  if (value.error) throw databaseError(value.error);
  return (value.data ?? []) as T;
}
export async function tenants(userId: string): Promise<Tenant[]> {
  const result = await db()
    .from("memberships")
    .select("role,businesses(*)")
    .eq("user_id", userId)
    .order("created_at");
  return rows<{ role: TeamRole; businesses: Business }[]>(result)
    .filter((row) => row.businesses)
    .map(({ role, businesses }) => ({ ...businesses, role }));
}
export async function workspaceData(
  tenant: Tenant,
  userId: string,
): Promise<WorkspaceData> {
  const id = tenant.id;
  const admin = ["owner", "admin"].includes(tenant.role);
  const service = db();
  const [
    bots,
    sources,
    versions,
    connections,
    jobs,
    assignments,
    releases,
    usage,
    team,
    audit,
    summary,
  ] = await Promise.all([
    service
      .from("bots")
      .select(
        "id,name,draft,active_release,origins,widget_id,live_enabled,scheduled_publish,created_at",
      )
      .eq("business_id", id)
      .order("created_at"),
    service
      .from("sources")
      .select(
        "id,title,kind,url,ready_id,state,exposure,connection_id,refresh_hours,created_at",
      )
      .eq("business_id", id)
      .neq("state", "deleted")
      .order("created_at", { ascending: false }),
    service
      .from("source_versions")
      .select(
        "id,source_id,revision,profile,dimension,pages,chunk_count,created_at",
      )
      .eq("business_id", id)
      .order("created_at", { ascending: false })
      .limit(500),
    service
      .from("connections")
      .select("id,profile,label,masked,state,tested_at")
      .eq("business_id", id)
      .order("tested_at", { ascending: false }),
    service
      .from("jobs")
      .select("id,source_id,state,progress,error_code,updated_at")
      .eq("business_id", id)
      .order("created_at", { ascending: false })
      .limit(100),
    service
      .from("bot_sources")
      .select("bot_id,source_id")
      .eq("business_id", id),
    service
      .from("releases")
      .select("id,bot_id,version,created_at")
      .eq("business_id", id)
      .order("version", { ascending: false })
      .limit(200),
    service
      .from("usage")
      .select(
        "id,bot_id,channel,outcome,latency_ms,input_tokens,output_tokens,error_code,feedback,created_at",
      )
      .eq("business_id", id)
      .order("created_at", { ascending: false })
      .limit(50),
    service
      .from("memberships")
      .select("user_id,email,role,created_at")
      .eq("business_id", id)
      .order("created_at"),
    admin
      ? service
          .from("audit")
          .select("id,actor,action,detail,created_at")
          .eq("business_id", id)
          .neq("action", "business.review")
          .order("created_at", { ascending: false })
          .limit(40)
      : { data: [], error: null },
    rpc<WorkspaceData["summary"]>("rag_summary", {
      p_actor: userId,
      p_business: id,
    }),
  ]);
  return {
    bots: rows(bots),
    sources: rows(sources),
    versions: rows(versions),
    connections: rows(connections),
    jobs: rows(jobs),
    assignments: rows(assignments),
    releases: rows(releases),
    usage: rows(usage),
    summary,
    team: rows(team),
    audit: rows(audit),
  };
}
