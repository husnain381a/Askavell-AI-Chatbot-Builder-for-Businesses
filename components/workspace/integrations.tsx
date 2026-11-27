"use client";
import Link from "next/link";
import { useState } from "react";
import { Code2, ExternalLink, Globe2, KeyRound } from "lucide-react";
import type { ApiKey, Bot } from "@/lib/workspace-types";
import { BotPicker, WidgetLook } from "./bots";
import {
  ActionForm,
  actionData,
  CopyBlock,
  date,
  Empty,
  getText,
  Heading,
  StatusPill,
} from "./shared";

export function Integrations({
  business,
  bot,
  bots,
  keys,
  origin,
  admin,
}: {
  business: string;
  bot?: Bot;
  bots: Bot[];
  keys: ApiKey[];
  origin: string;
  admin: boolean;
}) {
  const [issued, setIssued] = useState("");
  if (!bot)
    return (
      <>
        <Heading
          title="Integrations"
          body="Connect published bots to your website and backend."
        />
        <Empty
          title="No bot to connect"
          body="Create a draft in Bots, then add your website origins here."
        />
      </>
    );
  const snippet =
    '<script defer src="' +
    origin +
    '/widget.js" data-rag-widget="' +
    bot.widget_id +
    '" data-position="' +
    bot.draft.position +
    '"></script>';
  return (
    <>
      <Heading
        title="Integrations"
        body="Install the widget and manage backend access."
        action={
          <BotPicker
            bots={bots}
            selected={bot}
            path={"/app/" + business + "/integrations"}
          />
        }
      />
      <div className="workspace-grid bot-grid">
        <div className="panel-stack">
          <section className="panel">
            <div className="between">
              <h2>
                <Globe2 size={19} /> Allowed website origins
              </h2>
              <StatusPill value={bot.live_enabled ? "live" : "draft"} />
            </div>
            <p className="muted">
              Enter each exact website origin on its own line, including the
              scheme and port if present. Add both www and apex origins if you
              use both.
            </p>
            {admin ? (
              <ActionForm
                label="Save allowed origins"
                onSubmit={(form) =>
                  actionData(business, "integration_save", {
                    id: bot.id,
                    origins: getText(form, "origins")
                      .split(/\r?\n/)
                      .map((line) => line.trim())
                      .filter(Boolean),
                    scheduledPublish: form.has("scheduled"),
                  })
                }
              >
                <label>
                  Allowed origins
                  <textarea
                    name="origins"
                    defaultValue={bot.origins.join("\n")}
                    placeholder="https://www.your-business.com"
                  />
                </label>
                <label className="check-option">
                  <input
                    name="scheduled"
                    type="checkbox"
                    defaultChecked={bot.scheduled_publish}
                  />{" "}
                  Publish successful refreshes to the active release
                </label>
              </ActionForm>
            ) : (
              <ul className="plain-list">
                {bot.origins.map((value) => (
                  <li key={value}>{value}</li>
                ))}
              </ul>
            )}
          </section>
          <section className="panel">
            <h2>
              <Code2 size={19} /> Website and WordPress
            </h2>
            <p className="muted">
              Add this snippet to a page on an allowed origin. The bot must be
              published for the chat to load.
            </p>
            <CopyBlock content={snippet} label="Copy embed snippet" />
            <div className="action-row">
              <Link className="inline-link" href="/docs#wordpress">
                WordPress setup <ExternalLink size={14} />
              </Link>
              <Link className="inline-link" href="/docs#website">
                HTML and React setup <ExternalLink size={14} />
              </Link>
            </div>
          </section>
          <section className="panel">
            <h2>
              <KeyRound size={19} /> Server API keys
            </h2>
            <p className="muted">
              Use these keys on your backend. Visitor scope uses only approved
              sources. Private scope can retrieve internal sources pinned to the
              release.
            </p>
            <CopyBlock
              content={origin + "/api/v1/bots/" + bot.id + "/chat"}
              label="Copy API endpoint"
            />
            {admin ? (
              <>
                <ActionForm
                  label="Create API key"
                  reset
                  onSubmit={async (form) => {
                    const { key } = await actionData<{ key: string }>(
                      business,
                      "key_create",
                      {
                        id: bot.id,
                        label: getText(form, "label"),
                        scope: getText(form, "scope"),
                      },
                    );
                    setIssued(key);
                    return "API key created.";
                  }}
                >
                  <div className="field-grid">
                    <label>
                      Key label
                      <input
                        required
                        maxLength={80}
                        name="label"
                        placeholder="Support backend"
                      />
                    </label>
                    <label>
                      Scope
                      <select name="scope">
                        <option value="visitor">Visitor knowledge</option>
                        <option value="private">Private knowledge</option>
                      </select>
                    </label>
                  </div>
                </ActionForm>
                {issued && (
                  <div className="info-banner">
                    <strong>Copy the key now. It is shown once.</strong>
                    <CopyBlock content={issued} label="Copy API key" />
                    <button
                      className="button outline"
                      type="button"
                      onClick={() => setIssued("")}
                    >
                      Hide key
                    </button>
                  </div>
                )}
                {keys.length > 0 && (
                  <ul className="plain-list key-list">
                    {keys.map((key) => (
                      <li key={key.id}>
                        <div className="between">
                          <span>
                            <strong>{key.label}</strong>{" "}
                            <span className="muted">{key.masked}</span>
                          </span>
                          <StatusPill
                            value={key.revoked_at ? "revoked" : "active"}
                          />
                        </div>
                        <small>
                          {key.scope} scope · Last used{" "}
                          {key.last_used_at ? date(key.last_used_at) : "never"}
                        </small>
                        {!key.revoked_at && (
                          <div className="action-row">
                            <ActionForm
                              quiet
                              label="Rotate key"
                              confirm="Replace this API key? The previous key will stop working."
                              onSubmit={async () => {
                                const result = await actionData<{
                                  key: string;
                                }>(business, "key_rotate", {
                                  id: bot.id,
                                  keyId: key.id,
                                });
                                setIssued(result.key);
                                return "API key rotated.";
                              }}
                            />
                            <ActionForm
                              quiet
                              danger
                              label="Revoke key"
                              confirm="Revoke this API key immediately?"
                              onSubmit={() =>
                                actionData(business, "key_revoke", {
                                  id: bot.id,
                                  keyId: key.id,
                                })
                              }
                            />
                          </div>
                        )}
                      </li>
                    ))}
                  </ul>
                )}
              </>
            ) : (
              <p className="info-banner">Owners and admins manage API keys.</p>
            )}
          </section>
        </div>
        <aside className="panel-stack">
          <section className="panel">
            <h2>Draft widget preview</h2>
            <WidgetLook {...bot.draft} />
            <Link
              className="inline-link"
              href={"/app/" + business + "/playground?bot=" + bot.id}
            >
              Test a visitor reply <ExternalLink size={14} />
            </Link>
          </section>
        </aside>
      </div>
    </>
  );
}
