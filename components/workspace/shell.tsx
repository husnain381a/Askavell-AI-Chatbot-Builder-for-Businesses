import Link from "next/link";
import {
  Activity,
  BookOpen,
  Bot,
  Boxes,
  FlaskConical,
  LayoutGrid,
  Plus,
  Settings,
  Workflow,
} from "lucide-react";
import { Brand } from "@/components/brand";
import { signOut } from "@/app/auth/actions";
import { sectionNames, sections, type Section } from "@/lib/config";
import type { Tenant } from "@/lib/workspace-types";
import { WorkspaceSwitch } from "./switch";

const icons = {
  overview: LayoutGrid,
  knowledge: BookOpen,
  providers: Boxes,
  bots: Bot,
  playground: FlaskConical,
  integrations: Workflow,
  activity: Activity,
  settings: Settings,
};
export function WorkspaceShell({
  all,
  tenant,
  section,
  email,
  admin,
  children,
}: {
  all: Tenant[];
  tenant?: Tenant;
  section?: Section;
  email: string;
  admin: boolean;
  children: React.ReactNode;
}) {
  const base = tenant ? "/app/" + tenant.id : "/app";
  return (
    <div className="workspace-shell">
      <aside className="workspace-sidebar">
        <Brand inverse />
        <WorkspaceSwitch
          options={all.map(({ id, name }) => ({ id, name }))}
          current={tenant?.id}
          section={section}
        />
        <nav aria-label="Workspace" className="workspace-nav">
          {tenant?.status === "approved" ? (
            sections
              .filter(
                (value) =>
                  !tenant.platform_owner_id || value !== "integrations",
              )
              .map((value) => {
                const Icon = icons[value];
                return (
                  <Link
                    key={value}
                    href={base + "/" + value}
                    aria-current={section === value ? "page" : undefined}
                  >
                    <Icon size={18} />
                    <span>{sectionNames[value]}</span>
                  </Link>
                );
              })
          ) : tenant ? (
            <Link href={base + "/overview"} aria-current="page">
              <LayoutGrid size={18} /> Application
            </Link>
          ) : null}
          <Link href="/app?apply=1">
            <Plus size={17} /> New business
          </Link>
        </nav>
        <div className="workspace-side-foot">
          <span className="user-initial">
            {email.slice(0, 1).toUpperCase()}
          </span>
          <span title={email}>{email}</span>
        </div>
      </aside>
      <div className="workspace-body">
        <header className="workspace-top">
          <div className="app-mobile-brand">
            <Brand />
          </div>
          <span className="workspace-location">
            {tenant?.name ?? "Workspace"}
            {section ? " / " + sectionNames[section] : ""}
          </span>
          <div>
            <Link href="/docs" className="soft-link">
              Docs
            </Link>
            {admin && (
              <Link href="/admin" className="soft-link">
                Admin
              </Link>
            )}
            <form action={signOut}>
              <button className="button outline">Sign out</button>
            </form>
          </div>
        </header>
        <main className="workspace-main" id="main">
          {children}
        </main>
      </div>
    </div>
  );
}
