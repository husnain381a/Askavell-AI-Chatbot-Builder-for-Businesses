import Link from "next/link";
import { redirect } from "next/navigation";
import { Brand } from "@/components/brand";
import { Application } from "@/components/workspace/application";
import { WorkspaceShell } from "@/components/workspace/shell";
import { currentUser } from "@/lib/server/auth";
import { serviceConfigured } from "@/lib/server/env";
import { tenants } from "@/lib/server/workspace-data";
import { rpc } from "@/lib/server/db";

export const metadata = { title: "Workspace" };
export const dynamic = "force-dynamic";
export default async function App({
  searchParams,
}: {
  searchParams: Promise<{ apply?: string }>;
}) {
  if (!serviceConfigured())
    return (
      <main id="main" className="public-inner docs-wrap">
        <Brand />
        <section>
          <h1 className="docs-title">Connect a Supabase project</h1>
          <p>
            The workspace opens once the platform environment is configured. You
            can read the setup and integration guide now.
          </p>
          <div className="docs-links">
            <Link className="button dark" href="/docs">
              Read the setup guide
            </Link>
            <Link className="button outline" href="/">
              Go home
            </Link>
          </div>
        </section>
      </main>
    );
  const user = await currentUser();
  if (!user) redirect("/sign-in");
  const all = await tenants(user.id);
  if (all.length && (await searchParams).apply !== "1")
    redirect("/app/" + all[0].id + "/overview");
  const admin = await rpc<boolean>("rag_is_admin", { p_actor: user.id }).catch(
    () => false,
  );
  return (
    <WorkspaceShell all={all} email={user.email ?? ""} admin={admin}>
      <Application />
    </WorkspaceShell>
  );
}
