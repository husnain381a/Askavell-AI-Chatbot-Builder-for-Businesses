"use client";
import { useState } from "react";
import Link from "next/link";
import { BookOpen, FileText, RefreshCw } from "lucide-react";
import { sourceTypes, uploadLimit } from "@/lib/config";
import type { Connection, Source, WorkspaceData } from "@/lib/workspace-types";
import {
  ActionForm,
  actionData,
  date,
  Empty,
  getOptionalNumber,
  getText,
  Heading,
  jobError,
  StatusPill,
} from "./shared";

export function ConnectionOptions({
  connections,
}: {
  connections: Connection[];
}) {
  return (
    <>
      {connections.map((connection) => (
        <option key={connection.id} value={connection.id}>
          {connection.label}
        </option>
      ))}
    </>
  );
}
function ImportSource({
  business,
  connections,
}: {
  business: string;
  connections: Connection[];
}) {
  const [kind, setKind] = useState("text");
  const [sitemap, setSitemap] = useState<{ url: string; pages: string[] }>();
  const [pendingUpload, setPendingUpload] = useState<{
    id: string;
    uploadUrl: string;
    publishable: string;
  }>();
  return (
    <details className="panel disclosure">
      <summary>
        <BookOpen size={19} /> Add knowledge
      </summary>
      <p className="muted">
        Files up to 12 MiB. PDFs up to 200 pages with selectable text. Text
        files use UTF-8. Sitemap previews show up to 50 public pages.
      </p>
      <label className="input-type">
        Import type
        <select
          value={kind}
          onChange={(event) => {
            setKind(event.target.value);
            setPendingUpload(undefined);
          }}
        >
          <option value="text">Pasted text</option>
          <option value="qa">Question and answer</option>
          <option value="url">Public webpage</option>
          <option value="file">Upload a file</option>
          <option value="sitemap">Sitemap</option>
        </select>
      </label>
      {kind === "sitemap" ? (
        <>
          <ActionForm
            label="Preview sitemap"
            refresh={false}
            onSubmit={async (form) => {
              const url = getText(form, "url");
              const response = await actionData<{ urls: string[] }>(
                business,
                "sitemap",
                { url },
              );
              setSitemap({ url, pages: response.urls });
              return response.urls.length + " eligible pages found.";
            }}
          >
            <label>
              Sitemap URL
              <input
                name="url"
                type="url"
                required
                placeholder="https://your-business.com/sitemap.xml"
              />
            </label>
          </ActionForm>
          {sitemap && (
            <ActionForm
              label="Import selected pages"
              onSubmit={async (form) => {
                const selected = form.getAll("pages");
                if (!selected.length)
                  throw new Error("Select at least one page.");
                const result = await actionData<{ count: number }>(
                  business,
                  "sitemap_import",
                  {
                    url: sitemap.url,
                    selected,
                    connectionId: getText(form, "connectionId"),
                  },
                );
                setSitemap(undefined);
                return result.count + " pages queued.";
              }}
            >
              <fieldset className="scroll-options">
                <legend>Select the pages to queue</legend>
                {sitemap.pages.map((url) => (
                  <label className="check-option" key={url}>
                    <input
                      type="checkbox"
                      name="pages"
                      value={url}
                      defaultChecked
                    />
                    {url}
                  </label>
                ))}
              </fieldset>
              <label>
                Embedding connection
                <select name="connectionId" required>
                  <ConnectionOptions connections={connections} />
                </select>
              </label>
            </ActionForm>
          )}
        </>
      ) : (
        <ActionForm
          key={kind}
          label={kind === "file" ? "Upload and index" : "Queue source"}
          reset
          onSubmit={async (form) => {
            const title = getText(form, "title");
            const connectionId = getText(form, "connectionId");
            if (kind === "file") {
              const file = form.get("file");
              if (
                !(file instanceof File) ||
                file.size === 0 ||
                file.size > uploadLimit
              )
                throw new Error("Select a file no larger than 12 MiB.");
              const extension = file.name.toLowerCase().split(".").at(-1) ?? "";
              if (!(sourceTypes as readonly string[]).includes(extension))
                throw new Error(
                  "Choose PDF, DOCX, TXT, Markdown (.md), or CSV.",
                );
              const upload =
                pendingUpload ??
                (await actionData<{
                  id: string;
                  uploadUrl: string;
                  publishable: string;
                }>(business, "source_create", {
                  kind: extension,
                  title,
                  connectionId,
                }));
              setPendingUpload(upload);
              const body = new FormData();
              body.append("cacheControl", "0");
              body.append("", file);
              const res = await fetch(upload.uploadUrl, {
                method: "PUT",
                headers: { apikey: upload.publishable, "x-upsert": "false" },
                body,
              });
              if (!res.ok && res.status !== 409)
                throw new Error(
                  "Upload failed. Submit the same file again to retry.",
                );
              await actionData(business, "source_upload_confirm", {
                id: upload.id,
              });
              setPendingUpload(undefined);
            } else {
              const body =
                kind === "qa"
                  ? "Question: " +
                    getText(form, "question") +
                    "\nAnswer: " +
                    getText(form, "answer")
                  : getText(form, "body");
              await actionData(business, "source_create", {
                title,
                kind,
                connectionId,
                body,
                url: getText(form, "url"),
                refreshHours: getOptionalNumber(form, "refreshHours"),
              });
            }
            return "Source queued for indexing.";
          }}
        >
          <div className="field-grid">
            <label>
              Source title
              <input
                name="title"
                required
                maxLength={150}
                placeholder="Returns policy"
              />
            </label>
            <label>
              Embedding connection
              <select name="connectionId" required>
                <ConnectionOptions connections={connections} />
              </select>
            </label>
          </div>
          {kind === "file" && (
            <>
              <label>
                Knowledge file
                <input
                  name="file"
                  type="file"
                  required
                  accept=".pdf,.docx,.txt,.md,.csv"
                />
              </label>
              {pendingUpload && (
                <button
                  className="button outline"
                  type="button"
                  onClick={() => setPendingUpload(undefined)}
                >
                  Start a new upload
                </button>
              )}
            </>
          )}
          {kind === "text" && (
            <label>
              Source text
              <textarea name="body" required maxLength={100000} rows={5} />
            </label>
          )}
          {kind === "qa" && (
            <>
              <label>
                Question
                <input name="question" required maxLength={1000} />
              </label>
              <label>
                Answer
                <textarea name="answer" required maxLength={90000} />
              </label>
            </>
          )}
          {kind === "url" && (
            <div className="field-grid">
              <label>
                Public URL
                <input
                  name="url"
                  type="url"
                  required
                  placeholder="https://your-business.com/help"
                />
              </label>
              <label>
                Refresh every (hours)
                <input
                  name="refreshHours"
                  type="number"
                  min={6}
                  max={720}
                  placeholder="Manual refresh"
                />
              </label>
            </div>
          )}
        </ActionForm>
      )}
    </details>
  );
}
function SourceCard({
  source,
  data,
  business,
  edit,
  admin,
}: {
  source: Source;
  data: WorkspaceData;
  business: string;
  edit: boolean;
  admin: boolean;
}) {
  const [preview, setPreview] = useState<{
    body?: string;
    chunks: { body: string; page?: number; heading?: string }[];
  }>();
  const version = data.versions.find(({ id }) => id === source.ready_id);
  const job = data.jobs.find(({ source_id }) => source_id === source.id);
  const bots = data.assignments
    .filter(({ source_id }) => source_id === source.id)
    .map(({ bot_id }) => data.bots.find(({ id }) => id === bot_id)?.name)
    .filter(Boolean);
  const working = job?.state === "queued" || job?.state === "running";
  const connections = data.connections.filter(
    ({ state, profile }) =>
      state === "verified" && profile.startsWith("embed:"),
  );
  return (
    <details className="panel source-card" open={undefined}>
      <summary>
        <span className="row-symbol">
          <FileText size={18} />
        </span>
        <span className="source-name">
          <strong>{source.title}</strong>
          <small>
            {source.kind.toUpperCase()} ·{" "}
            {source.exposure === "visitor" ? "Visitor approved" : "Internal"}
            {version ? " · " + version.chunk_count + " chunks" : ""}
          </small>
        </span>
        <StatusPill
          value={
            source.state === "active" ? (job?.state ?? "queued") : source.state
          }
        />
      </summary>
      <div className="source-detail">
        {working && (
          <div className="progress-line">
            <progress
              max={100}
              value={job.progress}
              aria-label={source.title + " indexing progress"}
            />
            <span>{job.progress}%</span>
          </div>
        )}
        {job?.error_code && (
          <p className="error-banner">
            {jobError(job.error_code)}
            {version ? " The previous index is still available." : ""}
          </p>
        )}
        <dl className="facts">
          <div>
            <dt>Last indexed</dt>
            <dd>{date(version?.created_at)}</dd>
          </div>
          <div>
            <dt>Index version</dt>
            <dd>{version?.revision ?? "—"}</dd>
          </div>
          <div>
            <dt>Pages or documents</dt>
            <dd>{version?.pages ?? "—"}</dd>
          </div>
          <div>
            <dt>Assigned bots</dt>
            <dd>{bots.join(", ") || "None"}</dd>
          </div>
        </dl>
        {source.url && <p className="muted break-text">{source.url}</p>}
        {edit && (
          <>
            {source.state === "active" && (
              <ActionForm
                label="Save source settings"
                onSubmit={(form) =>
                  actionData(business, "source_edit", {
                    id: source.id,
                    title: getText(form, "title"),
                    exposure: admin
                      ? getText(form, "exposure")
                      : source.exposure,
                    refreshHours:
                      source.kind === "url"
                        ? getOptionalNumber(form, "refreshHours")
                        : null,
                  })
                }
              >
                <div className="field-grid">
                  <label>
                    Source label
                    <input
                      name="title"
                      required
                      maxLength={150}
                      defaultValue={source.title}
                    />
                  </label>
                  {admin && (
                    <label>
                      Exposure
                      <select name="exposure" defaultValue={source.exposure}>
                        <option value="internal">Internal</option>
                        <option value="visitor">Approved for visitors</option>
                      </select>
                    </label>
                  )}
                  {source.kind === "url" && (
                    <label>
                      Refresh every (hours)
                      <input
                        name="refreshHours"
                        type="number"
                        min={6}
                        max={720}
                        defaultValue={source.refresh_hours ?? ""}
                        placeholder="Manual refresh"
                      />
                    </label>
                  )}
                </div>
              </ActionForm>
            )}
            <div className="action-row">
              <ActionForm
                quiet
                label={preview ? "Reload preview" : "Preview text"}
                refresh={false}
                onSubmit={async () => {
                  const result = await actionData<{
                    body?: string;
                    chunks: { body: string; page?: number; heading?: string }[];
                  }>(business, "source_preview", { id: source.id });
                  setPreview(result);
                  return "Preview loaded.";
                }}
              />
              {admin && source.state === "uploading" && (
                <ActionForm
                  quiet
                  label="Confirm upload"
                  onSubmit={() =>
                    actionData(business, "source_upload_confirm", {
                      id: source.id,
                    })
                  }
                />
              )}
              {admin && source.state === "active" && (
                <ActionForm
                  quiet
                  label="Archive source"
                  confirm="Archive this source and remove it from live retrieval?"
                  onSubmit={() =>
                    actionData(business, "source_archive", { id: source.id })
                  }
                />
              )}
              {admin && (
                <ActionForm
                  quiet
                  danger
                  label="Delete source"
                  confirm="Permanently delete this source and its indexes?"
                  onSubmit={() =>
                    actionData(business, "source_delete", { id: source.id })
                  }
                />
              )}
            </div>
            {!working &&
              source.state === "active" &&
              connections.length > 0 && (
                <ActionForm
                  label="Queue refresh"
                  onSubmit={(form) =>
                    actionData(business, "source_refresh", {
                      id: source.id,
                      connectionId: getText(form, "connectionId"),
                    })
                  }
                >
                  <label>
                    Embedding connection for refresh
                    <select
                      name="connectionId"
                      defaultValue={source.connection_id}
                    >
                      <ConnectionOptions connections={connections} />
                    </select>
                  </label>
                </ActionForm>
              )}
          </>
        )}
        {preview && (
          <div className="source-preview">
            <button
              className="button outline"
              onClick={() => setPreview(undefined)}
            >
              Close preview
            </button>
            {preview.chunks.length ? (
              preview.chunks.map((chunk, index) => (
                <article key={index}>
                  <strong>
                    {chunk.heading ||
                      (chunk.page
                        ? "Page " + chunk.page
                        : "Passage " + (index + 1))}
                  </strong>
                  <p>{chunk.body}</p>
                </article>
              ))
            ) : (
              <p>{preview.body || "No text has been indexed yet."}</p>
            )}
          </div>
        )}
      </div>
    </details>
  );
}
export function Knowledge({
  data,
  business,
  edit,
  admin,
}: {
  data: WorkspaceData;
  business: string;
  edit: boolean;
  admin: boolean;
}) {
  const connections = data.connections.filter(
    ({ state, profile }) =>
      state === "verified" && profile.startsWith("embed:"),
  );
  return (
    <>
      <Heading
        title="Knowledge"
        body="Manage the sources your bots can retrieve."
        action={
          <button
            className="button outline"
            type="button"
            onClick={() => location.reload()}
          >
            <RefreshCw size={15} /> Refresh status
          </button>
        }
      />
      {edit && connections.length > 0 && (
        <ImportSource business={business} connections={connections} />
      )}
      {edit && connections.length === 0 && (
        <p className="info-banner">
          Add a verified embedding connection in{" "}
          <Link
            className="inline-link"
            href={"/app/" + business + "/providers"}
          >
            AI providers
          </Link>{" "}
          to import sources.
        </p>
      )}
      {data.sources.length ? (
        <div className="list-stack">
          {data.sources.map((source) => (
            <SourceCard
              key={source.id}
              source={source}
              data={data}
              business={business}
              edit={edit}
              admin={admin}
            />
          ))}
        </div>
      ) : (
        <Empty
          title="No knowledge sources"
          body="Import a public page, document, or answer to build your first index."
        />
      )}
    </>
  );
}
