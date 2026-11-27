"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import type { Tenant, WorkspaceData } from "@/lib/workspace-types";
import {
  ActionForm,
  actionData,
  appFields,
  CopyBlock,
  date,
  getNumber,
  getText,
  Heading,
  ProfileFields,
  StatusPill,
} from "./shared";
export function Settings({
  tenant,
  data,
  userId,
  admin,
}: {
  tenant: Tenant;
  data: WorkspaceData;
  userId: string;
  admin: boolean;
}) {
  const [invitation, setInvitation] = useState("");
  const router = useRouter();
  return (
    <>
      <Heading
        title="Settings"
        body="Manage the business profile, team access, and conversation retention."
      />
      <div className="workspace-grid bot-grid">
        <div className="panel-stack">
          <section className="panel">
            <h2>Business profile</h2>
            {admin ? (
              <ActionForm
                label="Save settings"
                onSubmit={(form) =>
                  actionData(tenant.id, "settings", {
                    ...appFields(form),
                    sessionHours: getNumber(form, "sessionHours"),
                    retainHistory: form.has("retainHistory"),
                  })
                }
              >
                <ProfileFields item={tenant} />
                <label>
                  Session retention (hours)
                  <input
                    type="number"
                    name="sessionHours"
                    min={1}
                    max={168}
                    required
                    defaultValue={tenant.session_hours}
                  />
                </label>
                <label className="check-option">
                  <input
                    type="checkbox"
                    name="retainHistory"
                    defaultChecked={tenant.retain_history}
                  />{" "}
                  Retain up to six question-and-answer turns per session
                </label>
                <p className="muted">
                  Saving this setting starts new sessions and removes existing
                  conversation history. History is off by default.
                </p>
              </ActionForm>
            ) : (
              <dl className="facts">
                <div>
                  <dt>Business</dt>
                  <dd>{tenant.name}</dd>
                </div>
                <div>
                  <dt>Industry</dt>
                  <dd>{tenant.industry}</dd>
                </div>
                <div>
                  <dt>Session retention</dt>
                  <dd>{tenant.session_hours} h</dd>
                </div>
              </dl>
            )}
          </section>
          <section className="panel">
            <h2>Team members</h2>
            <ul className="plain-list key-list">
              {data.team.map((item) => {
                const canEdit =
                  admin &&
                  !tenant.platform_owner_id &&
                  (tenant.role === "owner" || item.role !== "owner");
                return (
                  <li key={item.user_id}>
                    <div className="between">
                      <span className="break-text">
                        {item.email}
                        {item.user_id === userId ? " (you)" : ""}
                      </span>
                      <StatusPill value={item.role} />
                    </div>
                    {canEdit && (
                      <ActionForm
                        quiet
                        label="Update member"
                        onSubmit={(form) =>
                          actionData(tenant.id, "team_update", {
                            id: item.user_id,
                            role: getText(form, "role") || null,
                          })
                        }
                      >
                        <label>
                          Role for {item.email}
                          <select name="role" defaultValue={item.role}>
                            {(tenant.role === "owner"
                              ? ["owner", "admin", "editor", "viewer"]
                              : ["admin", "editor", "viewer"]
                            ).map((role) => (
                              <option key={role}>{role}</option>
                            ))}
                            <option value="">Remove access</option>
                          </select>
                        </label>
                      </ActionForm>
                    )}
                  </li>
                );
              })}
            </ul>
            {admin && !tenant.platform_owner_id && (
              <>
                <ActionForm
                  label="Create invitation"
                  reset
                  onSubmit={async (form) => {
                    const { link } = await actionData<{ link: string }>(
                      tenant.id,
                      "team_invite",
                      {
                        email: getText(form, "email"),
                        role: getText(form, "role"),
                      },
                    );
                    setInvitation(link);
                    return "Share the invitation with the corresponding email. It expires in seven days.";
                  }}
                >
                  <div className="field-grid">
                    <label>
                      Invite email
                      <input
                        name="email"
                        type="email"
                        required
                        maxLength={180}
                      />
                    </label>
                    <label>
                      Role
                      <select name="role">
                        <option value="viewer">Viewer</option>
                        <option value="editor">Editor</option>
                        <option value="admin">Admin</option>
                      </select>
                    </label>
                  </div>
                </ActionForm>
                {invitation && (
                  <CopyBlock
                    content={invitation}
                    label="Copy invitation link"
                  />
                )}
              </>
            )}
          </section>
        </div>
        <aside className="panel-stack">
          <section className="panel">
            <h2>Account deletion</h2>
            <p className="muted">
              Account deletion removes your access to every workspace. Transfer
              ownership first if you’re the last owner of a business.
            </p>
            <ActionForm
              label="Delete my account"
              danger
              confirm="Permanently delete your account?"
              onSubmit={async (form) => {
                await actionData(null, "delete_account", {
                  confirm: getText(form, "confirm"),
                });
                router.push("/sign-in");
              }}
            >
              <label>
                Type DELETE to confirm
                <input
                  name="confirm"
                  required
                  pattern="DELETE"
                  autoComplete="off"
                />
              </label>
            </ActionForm>
          </section>
          {admin && (
            <section className="panel">
              <h2>Audit activity</h2>
              <ul className="plain-list audit-list">
                {data.audit.map((line) => (
                  <li key={line.id}>
                    <span>
                      {line.action.replaceAll("_", " ").replaceAll(".", " ")}
                    </span>
                    <small>{date(line.created_at)}</small>
                  </li>
                ))}
              </ul>
              {!data.audit.length && (
                <p className="muted">No audit events recorded.</p>
              )}
            </section>
          )}
        </aside>
      </div>
    </>
  );
}
