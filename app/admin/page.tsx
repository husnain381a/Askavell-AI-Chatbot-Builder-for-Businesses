import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { Brand } from "@/components/brand";
import { currentUser } from "@/lib/server/auth";
import { serviceConfigured } from "@/lib/server/env";
import { rpc } from "@/lib/server/db";
import type { Audit, Business, Status } from "@/lib/workspace-types";
import { ReviewQueue } from "@/components/workspace/review";
import { openAdminWorkspace } from "./actions";
import { signOut } from "@/app/auth/actions";
export const metadata = { title: "Platform review" };
export const dynamic = "force-dynamic";
const states = ["pending", "approved", "rejected", "suspended"];
export default async function Admin({
  searchParams,
}: {
  searchParams: Promise<{ status?: string; business?: string }>;
}) {
  if (!serviceConfigured()) redirect("/app");
  const user = await currentUser();
  if (!user) redirect("/sign-in");
  if (!(await rpc<boolean>("rag_is_admin", { p_actor: user.id }))) notFound();
  const query = await searchParams;
  const status = states.includes(query.status ?? "")
    ? (query.status as Status)
    : undefined;
  const [list, metrics] = await Promise.all([
    rpc<Business[]>("rag_admin", {
      p_actor: user.id,
      p_action: "list",
      p_data: { status },
    }),
    rpc<{
      workers: number;
      queued: number;
      running: number;
      failed24h: number;
    }>("rag_worker_status", {}),
  ]);
  const selected = list.find(({ id }) => id === query.business);
  const audit = selected
    ? await rpc<Audit[]>("rag_admin", {
        p_actor: user.id,
        p_action: "history",
        p_business: selected.id,
      })
    : [];
  const contact = selected
    ? await rpc<{ email: string } | null>("rag_review_contact", {
        p_actor: user.id,
        p_business: selected.id,
      })
    : null;
  return (
    <div className="admin-page">
      <header className="public-header">
        <div className="public-inner admin-nav">
          <Brand inverse />
          <div className="action-row">
            <Link className="button outline" href="/reset-password">
              Change password
            </Link>
            <form action={openAdminWorkspace}>
              <button className="button dark">Open React bot workspace</button>
            </form>
            <form action={signOut}>
              <button className="button outline">Sign out</button>
            </form>
          </div>
        </div>
      </header>
      <main id="main" className="public-inner admin-main">
        <ReviewQueue
          status={status}
          list={list}
          selected={selected}
          contactEmail={contact?.email}
          audit={audit}
          metrics={metrics}
        />
      </main>
    </div>
  );
}
