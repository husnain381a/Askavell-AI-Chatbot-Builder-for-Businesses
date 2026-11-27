"use client";
import Link from "next/link";
import type { Audit, Business, Status } from "@/lib/workspace-types";
import {
  ActionForm,
  date,
  Empty,
  getText,
  Heading,
  requestData,
  StatusPill,
} from "./shared";
const actions = {
  pending: ["approve", "reject"],
  approved: ["suspend"],
  rejected: [],
  suspended: ["reinstate"],
};
const statusList = ["pending", "approved", "rejected", "suspended"] as const;
const title = (value: string) => value[0].toUpperCase() + value.slice(1);
export function ReviewQueue({
  status,
  list,
  selected,
  contactEmail,
  audit,
  metrics,
}: {
  status?: Status;
  list: Business[];
  selected?: Business;
  contactEmail?: string;
  audit: Audit[];
  metrics: {
    workers: number;
    queued: number;
    running: number;
    failed24h: number;
  };
}) {
  return (
    <>
      <Heading
        title="Business review"
        body="Review applications and monitor ingestion across the platform."
      />
      <div className="stats-grid">
        {Object.entries({
          "Active workers": metrics.workers,
          "Queued jobs": metrics.queued,
          "Running jobs": metrics.running,
          "Failures (24h)": metrics.failed24h,
        }).map(([label, value]) => (
          <div className="stat" key={label}>
            <p>{label}</p>
            <strong>{value}</strong>
          </div>
        ))}
      </div>
      <nav aria-label="Filter applications" className="admin-filters">
        {["all", ...statusList].map((value) => (
          <Link
            key={value}
            href={"/admin" + (value === "all" ? "" : "?status=" + value)}
            aria-current={(status ?? "all") === value ? "page" : undefined}
          >
            {title(value)}
          </Link>
        ))}
      </nav>
      <div className="workspace-grid bot-grid">
        <section className="panel">
          <h2>Applications</h2>
          {list.length ? (
            <ul className="plain-list admin-list">
              {list.map((row) => (
                <li key={row.id}>
                  <Link
                    href={
                      "/admin?" +
                      (status ? "status=" + status + "&" : "") +
                      "business=" +
                      row.id
                    }
                    aria-current={selected?.id === row.id ? "page" : undefined}
                  >
                    <div>
                      <strong>{row.name}</strong>
                      <small>
                        {row.industry} · {date(row.created_at)}
                      </small>
                    </div>
                    <StatusPill value={row.status} />
                  </Link>
                </li>
              ))}
            </ul>
          ) : (
            <Empty
              title="No applications"
              body={
                status
                  ? "There are no businesses with this status."
                  : "New business registrations will appear here for review."
              }
            />
          )}
        </section>
        <aside className="panel-stack">
          {selected && (
            <section className="panel">
              <h2>{selected.name}</h2>
              <StatusPill value={selected.status} />
              <dl className="facts">
                {contactEmail && (
                  <div>
                    <dt>Application email</dt>
                    <dd className="break-text">{contactEmail}</dd>
                  </div>
                )}
                <div>
                  <dt>Primary contact</dt>
                  <dd>{selected.contact}</dd>
                </div>
                <div>
                  <dt>Industry</dt>
                  <dd>{selected.industry}</dd>
                </div>
                <div>
                  <dt>Website</dt>
                  <dd className="break-text">{selected.website ?? "—"}</dd>
                </div>
              </dl>
              <p>{selected.description}</p>
              {selected.applicant_note && (
                <p className="info-banner">{selected.applicant_note}</p>
              )}
              {actions[selected.status].length > 0 && (
                <ActionForm
                  key={selected.id + selected.status}
                  label="Record decision"
                  confirm="Record this business status change?"
                  onSubmit={(form) =>
                    requestData("/api/admin", {
                      businessId: selected.id,
                      action: getText(form, "action"),
                      note: getText(form, "note"),
                      reason: getText(form, "reason"),
                    })
                  }
                >
                  <label>
                    Decision
                    <select name="action">
                      {actions[selected.status].map((action) => (
                        <option value={action} key={action}>
                          {title(action)}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label>
                    Applicant-facing note
                    <textarea name="note" maxLength={700} />
                  </label>
                  <label>
                    Internal reason
                    <textarea name="reason" maxLength={700} />
                  </label>
                </ActionForm>
              )}
              <h3>Review history</h3>
              {audit.length ? (
                <ul className="plain-list key-list">
                  {audit.map((line) => (
                    <li key={line.created_at + String(line.detail.to)}>
                      <strong>
                        {String(line.detail.from)} to {String(line.detail.to)}
                      </strong>
                      <small>
                        {date(line.created_at)} · {line.actor}
                      </small>
                      {typeof line.detail.internalReason === "string" &&
                        line.detail.internalReason && (
                          <p>{line.detail.internalReason}</p>
                        )}
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="muted">No decisions recorded.</p>
              )}
            </section>
          )}
        </aside>
      </div>
    </>
  );
}
