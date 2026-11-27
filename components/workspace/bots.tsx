"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Bot as BotIcon, ExternalLink } from "lucide-react";
import { modelFor } from "@/lib/models";
import type { Bot, Release, WorkspaceData } from "@/lib/workspace-types";
import type { BotConfig } from "@/lib/validation";
import { ConnectionOptions } from "./knowledge";
import {
  ActionForm,
  actionData,
  date,
  Empty,
  getNumber,
  getText,
  Heading,
  StatusPill,
} from "./shared";

export function BotPicker({
  bots,
  selected,
  path,
}: {
  bots: Bot[];
  selected?: Bot;
  path: string;
}) {
  const router = useRouter();
  return (
    <label className="bot-picker">
      Bot
      <select
        value={selected?.id ?? ""}
        onChange={(event) => {
          router.push(path + "?bot=" + event.target.value);
        }}
      >
        {bots.map((bot) => (
          <option key={bot.id} value={bot.id}>
            {bot.name}
          </option>
        ))}
      </select>
    </label>
  );
}
export function WidgetLook({
  name,
  greeting,
  theme,
}: Pick<BotConfig, "name" | "greeting" | "theme">) {
  return (
    <div className={"widget-look widget-look-" + theme}>
      <div>
        <span className="row-symbol">
          <BotIcon size={18} />
        </span>
        <strong>{name}</strong>
      </div>
      <p>{greeting}</p>
      <div className="widget-look-compose">Ask a question…</div>
    </div>
  );
}
function ReleaseButtons({
  bot,
  business,
  releases,
}: {
  bot: Bot;
  business: string;
  releases: Release[];
}) {
  return (
    <>
      <div className="action-row">
        <ActionForm
          quiet
          label={bot.live_enabled ? "Publish new version" : "Publish bot"}
          onSubmit={() => actionData(business, "publish", { id: bot.id })}
        />
        {bot.live_enabled && (
          <ActionForm
            quiet
            danger
            label="Disable live bot"
            confirm="Disable live access to this bot?"
            onSubmit={() => actionData(business, "unpublish", { id: bot.id })}
          />
        )}
      </div>
      {releases.length > 0 && (
        <ActionForm
          label="Activate saved release"
          quiet
          confirm="Activate this saved release for visitors?"
          onSubmit={(form) =>
            actionData(business, "rollback", {
              id: bot.id,
              releaseId: getText(form, "releaseId"),
            })
          }
        >
          <label>
            Saved release
            <select name="releaseId">
              {releases.map((release) => (
                <option key={release.id} value={release.id}>
                  Version {release.version} · {date(release.created_at)}
                </option>
              ))}
            </select>
          </label>
        </ActionForm>
      )}
    </>
  );
}
export function Bots({
  data,
  business,
  bot,
  edit,
  admin,
  privateWorkspace = false,
}: {
  data: WorkspaceData;
  business: string;
  bot?: Bot;
  edit: boolean;
  admin: boolean;
  privateWorkspace?: boolean;
}) {
  const router = useRouter();
  const path = "/app/" + business + "/bots";
  const g = data.connections.filter(
    (connection) =>
      connection.state === "verified" && connection.profile.startsWith("gen:"),
  );
  const e = data.connections.filter(
    (connection) =>
      connection.state === "verified" &&
      connection.profile.startsWith("embed:"),
  );
  const assignments = data.assignments
    .filter(({ bot_id }) => bot_id === bot?.id)
    .map(({ source_id }) => source_id);
  const releases = data.releases.filter(({ bot_id }) => bot_id === bot?.id);
  const active = releases.find(({ id }) => id === bot?.active_release);
  const draft = bot?.draft;
  return (
    <>
      <Heading
        title="Bots"
        body={
          privateWorkspace
            ? "Configure private assistants and test them against your knowledge."
            : "Configure drafts, assign sources, and publish versioned assistants."
        }
        action={
          bot && <BotPicker bots={data.bots} selected={bot} path={path} />
        }
      />
      {edit && (
        <details className="panel disclosure">
          <summary>
            <BotIcon size={19} /> Create a bot
          </summary>
          <ActionForm
            label="Create draft"
            reset
            onSubmit={async (form) => {
              const result = await actionData<{ id: string }>(
                business,
                "bot_create",
                { name: getText(form, "name") },
              );
              router.push(path + "?bot=" + result.id);
            }}
          >
            <label>
              Bot name
              <input
                name="name"
                maxLength={80}
                required
                placeholder="Support assistant"
              />
            </label>
          </ActionForm>
        </details>
      )}
      {bot && draft ? (
        <div className="workspace-grid bot-grid">
          <section className="panel">
            <h2>Draft configuration</h2>
            {edit ? (
              <ActionForm
                label="Save draft"
                onSubmit={(form) => {
                  const read = (name: string) => getText(form, name);
                  const config = {
                    name: read("name"),
                    instructions: read("instructions"),
                    tone: read("tone"),
                    greeting: read("greeting"),
                    language: read("language"),
                    fallback: read("fallback"),
                    supportUrl: read("supportUrl"),
                    theme: read("theme"),
                    position: read("position"),
                    generationId: read("generationId") || null,
                    embeddingId: read("embeddingId") || null,
                    threshold: getNumber(form, "threshold"),
                    topK: getNumber(form, "topK"),
                    contextTokens: getNumber(form, "contextTokens"),
                    maxOutputTokens: getNumber(form, "maxOutputTokens"),
                    hybrid: form.has("hybrid"),
                  };
                  return actionData(business, "bot_save", {
                    id: bot.id,
                    config,
                    sourceIds: form.getAll("sources"),
                  });
                }}
              >
                <label>
                  Bot name
                  <input
                    name="name"
                    required
                    maxLength={80}
                    defaultValue={draft.name}
                  />
                </label>
                <label>
                  Style instructions
                  <textarea
                    name="instructions"
                    maxLength={5000}
                    defaultValue={draft.instructions}
                  />
                </label>
                <div className="field-grid">
                  <label>
                    Tone
                    <select name="tone" defaultValue={draft.tone}>
                      {["Friendly", "Direct", "Formal"].map((item) => (
                        <option key={item}>{item}</option>
                      ))}
                    </select>
                  </label>
                  <label>
                    Reply language
                    <select name="language" defaultValue={draft.language}>
                      <option>Visitor language</option>
                      <option>English</option>
                    </select>
                  </label>
                  <label>
                    Chat generation
                    <select
                      name="generationId"
                      defaultValue={draft.generationId ?? ""}
                    >
                      <option value="">Select connection</option>
                      <ConnectionOptions connections={g} />
                    </select>
                  </label>
                  <label>
                    Embeddings
                    <select
                      name="embeddingId"
                      defaultValue={draft.embeddingId ?? ""}
                    >
                      <option value="">Select connection</option>
                      <ConnectionOptions connections={e} />
                    </select>
                  </label>
                </div>
                <label>
                  Welcome message
                  <input
                    name="greeting"
                    required
                    maxLength={400}
                    defaultValue={draft.greeting}
                  />
                </label>
                <label>
                  Fallback answer
                  <textarea
                    name="fallback"
                    required
                    rows={2}
                    maxLength={500}
                    defaultValue={draft.fallback}
                  />
                </label>
                <label>
                  Support link <small>Optional</small>
                  <input
                    name="supportUrl"
                    type="url"
                    maxLength={2048}
                    defaultValue={draft.supportUrl}
                  />
                </label>
                <div className="field-grid">
                  <label>
                    Widget theme
                    <select name="theme" defaultValue={draft.theme}>
                      <option value="light">Light</option>
                      <option value="dark">Dark</option>
                    </select>
                  </label>
                  <label>
                    Widget position
                    <select name="position" defaultValue={draft.position}>
                      <option value="right">Bottom right</option>
                      <option value="left">Bottom left</option>
                    </select>
                  </label>
                </div>
                <details className="settings-details">
                  <summary>Retrieval and output</summary>
                  <div className="field-grid">
                    <label>
                      Cosine threshold
                      <input
                        name="threshold"
                        type="number"
                        required
                        min={0.15}
                        max={0.95}
                        step={0.01}
                        defaultValue={draft.threshold}
                      />
                    </label>
                    <label>
                      Top passages
                      <input
                        name="topK"
                        type="number"
                        required
                        min={1}
                        max={12}
                        defaultValue={draft.topK}
                      />
                    </label>
                    <label>
                      Context token budget
                      <input
                        name="contextTokens"
                        type="number"
                        required
                        min={300}
                        max={6000}
                        defaultValue={draft.contextTokens}
                      />
                    </label>
                    <label>
                      Output tokens
                      <input
                        name="maxOutputTokens"
                        type="number"
                        required
                        min={64}
                        max={1200}
                        defaultValue={draft.maxOutputTokens}
                      />
                    </label>
                  </div>
                  <label className="check-option">
                    <input
                      type="checkbox"
                      name="hybrid"
                      defaultChecked={draft.hybrid}
                    />{" "}
                    Combine keyword and vector search
                  </label>
                </details>
                <fieldset className="scroll-options">
                  <legend>Assigned knowledge sources</legend>
                  {data.sources
                    .filter(({ state }) => state === "active")
                    .map((source) => (
                      <label key={source.id} className="check-option">
                        <input
                          type="checkbox"
                          name="sources"
                          value={source.id}
                          defaultChecked={assignments.includes(source.id)}
                        />
                        <span>
                          {source.title}{" "}
                          <small>
                            ·{" "}
                            {source.exposure === "visitor"
                              ? "Visitor"
                              : "Internal"}
                            {source.ready_id ? "" : " · Index pending"}
                          </small>
                        </span>
                      </label>
                    ))}
                  {!data.sources.some(({ state }) => state === "active") && (
                    <p className="muted">Add sources in Knowledge first.</p>
                  )}
                </fieldset>
              </ActionForm>
            ) : (
              <dl className="facts">
                <div>
                  <dt>Tone</dt>
                  <dd>{draft.tone}</dd>
                </div>
                <div>
                  <dt>Sources</dt>
                  <dd>{assignments.length}</dd>
                </div>
                <div>
                  <dt>Welcome</dt>
                  <dd>{draft.greeting}</dd>
                </div>
              </dl>
            )}
          </section>
          <aside className="panel-stack">
            {privateWorkspace ? (
              <section className="panel">
                <h2>Private bot</h2>
                <p className="muted">
                  Test the draft in Playground with the models and sources
                  assigned to this workspace.
                </p>
                <Link
                  className="inline-link"
                  href={"/app/" + business + "/playground?bot=" + bot.id}
                >
                  Open Playground <ExternalLink size={14} />
                </Link>
              </section>
            ) : (
              <section className="panel">
                <h2>Release status</h2>
                <div className="between">
                  <StatusPill value={bot.live_enabled ? "live" : "draft"} />
                  {active && <span>Version {active.version}</span>}
                </div>
                <p className="muted">
                  A release pins the bot settings and indexed source versions.
                  Publishing requires verified models, an allowed origin, and an
                  indexed visitor source.
                </p>
                {admin && (
                  <ReleaseButtons
                    bot={bot}
                    business={business}
                    releases={releases}
                  />
                )}
                <Link
                  className="inline-link"
                  href={"/app/" + business + "/integrations?bot=" + bot.id}
                >
                  Configure integrations <ExternalLink size={14} />
                </Link>
              </section>
            )}
            <section className="panel">
              <h2>Saved appearance</h2>
              <WidgetLook {...draft} />
              {draft.embeddingId && (
                <p className="muted">
                  {
                    modelFor(
                      e.find(({ id }) => id === draft.embeddingId)?.profile ??
                        "",
                    )?.method
                  }
                </p>
              )}
            </section>
            {edit && (
              <section className="panel">
                <h2>Draft actions</h2>
                <ActionForm
                  quiet
                  label="Duplicate draft"
                  onSubmit={async (form) => {
                    const result = await actionData<{ id: string }>(
                      business,
                      "bot_duplicate",
                      { id: bot.id, name: getText(form, "name") },
                    );
                    router.push(path + "?bot=" + result.id);
                  }}
                >
                  <label>
                    Copy name
                    <input
                      name="name"
                      required
                      maxLength={80}
                      defaultValue={(draft.name + " copy").slice(0, 80)}
                    />
                  </label>
                </ActionForm>
                <ActionForm
                  quiet
                  label="Refresh assigned sources"
                  onSubmit={() =>
                    actionData(business, "bot_refresh", { id: bot.id })
                  }
                />
              </section>
            )}
          </aside>
        </div>
      ) : (
        <Empty
          title="No bots in this workspace"
          body="Create a draft to assign sources and test responses."
        />
      )}
    </>
  );
}
