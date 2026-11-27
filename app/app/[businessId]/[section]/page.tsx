import { notFound, redirect } from "next/navigation";
import { WorkspaceShell } from "@/components/workspace/shell";
import { Application } from "@/components/workspace/application";
import { WorkspaceContent } from "@/components/workspace/content";
import { sections, type Section, sectionNames } from "@/lib/config";
import { currentUser } from "@/lib/server/auth";
import { rpc, workspace } from "@/lib/server/db";
import { appOrigin, serviceConfigured } from "@/lib/server/env";
import { tenants, workspaceData } from "@/lib/server/workspace-data";
import type { ApiKey } from "@/lib/workspace-types";

type Props = {
  params: Promise<{ businessId: string; section: string }>;
  searchParams: Promise<{ bot?: string }>;
};
export const dynamic = "force-dynamic";
export async function generateMetadata({ params }: Props) {
  return {
    title: sectionNames[(await params).section as Section] ?? "Workspace",
  };
}
export default async function Workspace({ params, searchParams }: Props) {
  if (!serviceConfigured()) redirect("/app");
  const user = await currentUser();
  if (!user) redirect("/sign-in");
  const { businessId, section } = await params;
  if (!sections.includes(section as Section)) notFound();
  const view = section as Section;
  const [all, admin] = await Promise.all([
    tenants(user.id),
    rpc<boolean>("rag_is_admin", { p_actor: user.id }).catch(() => false),
  ]);
  const tenant = all.find((item) => item.id === businessId);
  if (!tenant) notFound();
  if (tenant.platform_owner_id && view === "integrations")
    redirect("/app/" + tenant.id + "/playground");
  const shell = { all, tenant, section: view, email: user.email ?? "", admin };
  if (tenant.status !== "approved")
    return (
      <WorkspaceShell {...shell}>
        <Application tenant={tenant} />
      </WorkspaceShell>
    );
  const data = await workspaceData(tenant, user.id);
  const desired = (await searchParams).bot;
  const bot = data.bots.find(({ id }) => id === desired) ?? data.bots[0];
  const apiKeys =
    bot && view === "integrations" && ["owner", "admin"].includes(tenant.role)
      ? await workspace<ApiKey[]>(user.id, tenant.id, "key_list", {
          id: bot.id,
        })
      : [];
  return (
    <WorkspaceShell {...shell}>
      <WorkspaceContent
        key={businessId + view + (bot?.id ?? "")}
        view={view}
        tenant={tenant}
        data={data}
        bot={bot}
        apiKeys={apiKeys}
        origin={appOrigin()}
        userId={user.id}
      />
    </WorkspaceShell>
  );
}
