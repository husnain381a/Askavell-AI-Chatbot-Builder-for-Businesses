"use client";
import Link from "next/link";
import {
  Activity as ActivityIcon,
  ArrowUpRight,
  BookOpen,
  Bot as BotIcon,
  Check,
  ChevronRight,
  Circle,
  MessagesSquare,
} from "lucide-react";
import type { Section } from "@/lib/config";
import type { ApiKey, Bot, Tenant, WorkspaceData } from "@/lib/workspace-types";
import { Bots } from "./bots";
import { Integrations } from "./integrations";
import { Knowledge } from "./knowledge";
import { Playground } from "./playground";
import { Providers } from "./providers";
import { Settings } from "./settings";
import { date, Empty, Heading, jobError, StatusPill } from "./shared";

function Stats({ data }: { data: WorkspaceData }) {
  return (
    <div className="stats-grid">
      <div className="stat">
        <MessagesSquare size={18} />
        <p>Chat requests</p>
        <strong>{data.summary.requests}</strong>
        <small>Past 7 days</small>
      </div>
      <div className="stat">
        <Check size={18} />
        <p>Answered</p>
        <strong>{data.summary.answered}</strong>
        <small>Past 7 days</small>
      </div>
      <div className="stat">
        <BotIcon size={18} />
        <p>Fallbacks</p>
        <strong>{data.summary.fallback}</strong>
        <small>Past 7 days</small>
      </div>
      <div className="stat">
        <ActivityIcon size={18} />
        <p>Errors</p>
        <strong>{data.summary.errors}</strong>
        <small>Past 7 days</small>
      </div>
    </div>
  );
}
function Jobs({ data, limit = 12 }: { data: WorkspaceData; limit?: number }) {
  return data.jobs.length ? (
    <ul className="plain-list job-list">
      {data.jobs.slice(0, limit).map((job) => (
        <li key={job.id}>
          <span className="row-symbol">
            <BookOpen size={16} />
          </span>
          <div>
            <strong>
              {data.sources.find(({ id }) => id === job.source_id)?.title ??
                "Removed source"}
            </strong>
            <small>
              {job.error_code ? jobError(job.error_code) : date(job.updated_at)}
            </small>
          </div>
          <StatusPill value={job.state} />
        </li>
      ))}
    </ul>
  ) : (
    <Empty
      title="No indexing jobs"
      body="Source imports and refreshes will appear here."
    />
  );
}
function Overview({ tenant, data }: { tenant: Tenant; data: WorkspaceData }) {
  const base = "/app/" + tenant.id;
  const setup = [
    {
      key: "providers",
      name: "Connect models",
      description: "Verify a generation and an embedding connection.",
      done: ["gen:", "embed:"].every((prefix) =>
        data.connections.some(
          ({ profile, state }) =>
            profile.startsWith(prefix) && state === "verified",
        ),
      ),
    },
    {
      key: "knowledge",
      name: "Index knowledge",
      description: "Add a source and index its text.",
      done: data.sources.some(
        ({ ready_id, state }) => ready_id && state === "active",
      ),
    },
    {
      key: "bots",
      name: tenant.platform_owner_id
        ? "Configure a private bot"
        : "Publish a bot",
      description: tenant.platform_owner_id
        ? "Assign indexed sources and choose models for Playground."
        : "Assign visitor sources, set origins, and publish.",
      done: data.bots.some((bot) =>
        tenant.platform_owner_id
          ? Boolean(
              bot.draft.generationId &&
              bot.draft.embeddingId &&
              data.assignments.some(({ bot_id }) => bot_id === bot.id),
            )
          : bot.live_enabled,
      ),
    },
  ];
  return (
    <>
      <Heading
        title="Workspace overview"
        body="Track your knowledge, assistant releases, and recent usage."
        action={<StatusPill value={tenant.status} />}
      />
      <Stats data={data} />
      <div className="workspace-grid overview-grid">
        <section className="panel setup-panel">
          <div className="between">
            <h2>Setup checklist</h2>
            <small>
              {setup.filter((step) => step.done).length} of {setup.length}{" "}
              complete
            </small>
          </div>
          <ul className="plain-list setup-steps">
            <li>
              <span className="setup-state done">
                <Check size={16} />
              </span>
              <div>
                <strong>Business approved</strong>
                <small>Your workspace is active.</small>
              </div>
            </li>
            {setup.map((step) => (
              <li key={step.key}>
                <Link href={base + "/" + step.key}>
                  <span className={"setup-state " + (step.done ? "done" : "")}>
                    {step.done ? <Check size={16} /> : <Circle size={14} />}
                  </span>
                  <div>
                    <strong>{step.name}</strong>
                    <small>{step.description}</small>
                  </div>
                  <ChevronRight size={17} />
                </Link>
              </li>
            ))}
          </ul>
        </section>
        <section className="panel">
          <div className="between">
            <h2>Bot health</h2>
            <Link href={base + "/bots"} className="inline-link">
              Manage bots <ArrowUpRight size={14} />
            </Link>
          </div>
          {data.bots.length ? (
            <ul className="plain-list job-list">
              {data.bots.map((bot) => (
                <li key={bot.id}>
                  <span className="row-symbol">
                    <BotIcon size={17} />
                  </span>
                  <div>
                    <strong>{bot.name}</strong>
                    <small>
                      {
                        data.assignments.filter(
                          ({ bot_id }) => bot_id === bot.id,
                        ).length
                      }{" "}
                      draft sources
                    </small>
                  </div>
                  <StatusPill value={bot.live_enabled ? "live" : "draft"} />
                </li>
              ))}
            </ul>
          ) : (
            <Empty
              title="No bots yet"
              body="Start a draft from the Bots screen."
            />
          )}
        </section>
      </div>
      <section className="panel">
        <div className="between">
          <h2>Recent ingestion jobs</h2>
          <Link className="inline-link" href={base + "/activity"}>
            View activity <ArrowUpRight size={14} />
          </Link>
        </div>
        <Jobs data={data} />
      </section>
    </>
  );
}
function Activity({ data }: { data: WorkspaceData }) {
  return (
    <>
      <Heading
        title="Activity"
        body="Review request outcomes, usage, and indexing failures."
      />
      <Stats data={data} />
      <section className="panel">
        <h2>Requests by bot</h2>
        {data.bots.length ? (
          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Bot</th>
                  <th>Requests</th>
                  <th>Answered</th>
                  <th>Fallback</th>
                  <th>Errors</th>
                </tr>
              </thead>
              <tbody>
                {data.bots.map(({ id, name }) => {
                  const bot = data.summary.byBot[id];
                  return (
                    <tr key={id}>
                      <th scope="row">{name}</th>
                      <td>{bot?.requests ?? 0}</td>
                      <td>{bot?.answered ?? 0}</td>
                      <td>{bot?.fallback ?? 0}</td>
                      <td>{bot?.errors ?? 0}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        ) : (
          <Empty
            title="No bot activity"
            body="Usage appears once a bot answers its first request."
          />
        )}
      </section>
      <section className="panel">
        <h2>Recent chat requests</h2>
        {data.usage.length ? (
          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Bot</th>
                  <th>Channel</th>
                  <th>Outcome</th>
                  <th>Latency</th>
                  <th>Tokens in/out</th>
                  <th>Date</th>
                </tr>
              </thead>
              <tbody>
                {data.usage.map((item) => (
                  <tr key={item.id}>
                    <th scope="row">
                      {data.bots.find(({ id }) => id === item.bot_id)?.name ??
                        "Removed bot"}
                    </th>
                    <td>{item.channel}</td>
                    <td>
                      {item.outcome}
                      {item.error_code ? " · " + jobError(item.error_code) : ""}
                      {item.feedback === 1
                        ? " · Helpful"
                        : item.feedback === -1
                          ? " · Unhelpful"
                          : ""}
                    </td>
                    <td>{item.latency_ms} ms</td>
                    <td>
                      {item.input_tokens ?? "—"} / {item.output_tokens ?? "—"}
                    </td>
                    <td>{date(item.created_at)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <Empty
            title="No requests recorded"
            body="Test a bot in Playground or send a live request."
          />
        )}
      </section>
      <section className="panel">
        <h2>Ingestion history</h2>
        <Jobs data={data} limit={30} />
      </section>
    </>
  );
}
export function WorkspaceContent({
  view,
  tenant,
  data,
  bot,
  apiKeys,
  origin,
  userId,
}: {
  view: Section;
  tenant: Tenant;
  data: WorkspaceData;
  bot?: Bot;
  apiKeys: ApiKey[];
  origin: string;
  userId: string;
}) {
  const business = tenant.id;
  const admin = ["owner", "admin"].includes(tenant.role);
  const edit = tenant.role !== "viewer";
  switch (view) {
    case "overview":
      return <Overview tenant={tenant} data={data} />;
    case "knowledge":
      return (
        <Knowledge data={data} business={business} edit={edit} admin={admin} />
      );
    case "providers":
      return (
        <Providers
          connections={data.connections}
          business={business}
          admin={admin}
        />
      );
    case "bots":
      return (
        <Bots
          data={data}
          business={business}
          bot={bot}
          edit={edit}
          admin={admin && !tenant.platform_owner_id}
          privateWorkspace={Boolean(tenant.platform_owner_id)}
        />
      );
    case "playground":
      return (
        <Playground
          business={business}
          bot={bot}
          bots={data.bots}
          edit={edit}
          privateWorkspace={Boolean(tenant.platform_owner_id)}
        />
      );
    case "integrations":
      return (
        <Integrations
          business={business}
          bot={bot}
          bots={data.bots}
          keys={apiKeys}
          origin={origin}
          admin={admin}
        />
      );
    case "activity":
      return <Activity data={data} />;
    case "settings":
      return (
        <Settings tenant={tenant} data={data} userId={userId} admin={admin} />
      );
  }
}
