"use client";
import { useState, type FormEvent, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { Check, Clipboard, Layers3 } from "lucide-react";
import { AppError } from "@/lib/errors";
import type { Business, Status } from "@/lib/workspace-types";

export async function requestData<T = Record<string, unknown>>(
  path: string,
  data: unknown,
  method = "POST",
): Promise<T> {
  const response = await fetch(path, {
    method,
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(data),
    cache: "no-store",
  });
  const payload = (await response.json()) as T & {
    error?: { message: string };
  };
  if (!response.ok)
    throw new Error(
      payload.error?.message ?? "The request could not be completed.",
    );
  return payload;
}
export function actionData<T = Record<string, unknown>>(
  businessId: string | null,
  action: string,
  data: unknown,
) {
  return requestData<T>("/api/workspace", { action, businessId, data });
}
export function getText(form: FormData, name: string) {
  return String(form.get(name) ?? "").trim();
}
export function getNumber(form: FormData, name: string) {
  return Number(getText(form, name));
}
export function getOptionalNumber(form: FormData, name: string) {
  return getText(form, name) ? getNumber(form, name) : null;
}
export function appFields(form: FormData) {
  return {
    name: getText(form, "name"),
    website: getText(form, "website"),
    contact: getText(form, "contact"),
    industry: getText(form, "industry"),
    description: getText(form, "description"),
  };
}
export function date(value?: string | null) {
  return value
    ? new Intl.DateTimeFormat("en", {
        month: "short",
        day: "numeric",
        year: "numeric",
        timeZone: "UTC",
      }).format(new Date(value))
    : "—";
}
export function jobError(error?: string | null) {
  return error ? new AppError(error).message : "";
}
export function StatusPill({ value }: { value: Status | string }) {
  return (
    <span className={"status-pill status-" + value}>
      <i aria-hidden="true"></i>
      {value.replaceAll("_", " ")}
    </span>
  );
}
export function Empty({
  title,
  body,
  action,
}: {
  title: string;
  body: string;
  action?: ReactNode;
}) {
  return (
    <div className="empty">
      <span>
        <Layers3 size={20} />
      </span>
      <h3>{title}</h3>
      <p>{body}</p>
      {action}
    </div>
  );
}
export function Heading({
  title,
  body,
  action,
}: {
  title: string;
  body: string;
  action?: ReactNode;
}) {
  return (
    <header className="workspace-heading">
      <div>
        <h1>{title}</h1>
        <p>{body}</p>
      </div>
      {action}
    </header>
  );
}
export function ProfileFields({ item }: { item?: Business }) {
  return (
    <>
      <div className="field-grid">
        <label>
          Business name
          <input
            name="name"
            required
            minLength={2}
            maxLength={120}
            defaultValue={item?.name}
          />
        </label>
        <label>
          Website <small>Optional</small>
          <input
            name="website"
            type="url"
            placeholder="https://your-business.com"
            defaultValue={item?.website ?? ""}
          />
        </label>
        <label>
          Primary contact
          <input
            name="contact"
            required
            maxLength={120}
            defaultValue={item?.contact}
          />
        </label>
        <label>
          Industry
          <input
            name="industry"
            required
            maxLength={100}
            defaultValue={item?.industry}
          />
        </label>
      </div>
      <label>
        Business description
        <textarea
          name="description"
          required
          minLength={5}
          maxLength={1500}
          defaultValue={item?.description}
        />
      </label>
    </>
  );
}
export function ActionForm({
  children,
  onSubmit,
  label,
  quiet = false,
  danger = false,
  reset = false,
  refresh = true,
  confirm,
}: {
  children?: ReactNode;
  onSubmit: (form: FormData) => Promise<unknown>;
  label: string;
  quiet?: boolean;
  danger?: boolean;
  reset?: boolean;
  refresh?: boolean;
  confirm?: string;
}) {
  const router = useRouter();
  const [state, setState] = useState<{
    pending: boolean;
    notice: string;
    error: string;
  }>({ pending: false, notice: "", error: "" });
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (state.pending || (confirm && !window.confirm(confirm))) return;
    const form = event.currentTarget;
    const submitter = (event.nativeEvent as SubmitEvent).submitter;
    const formData = new FormData(form, submitter);
    setState({ pending: true, notice: "", error: "" });
    try {
      const result = await onSubmit(formData);
      if (reset) form.reset();
      setState({
        pending: false,
        notice: typeof result === "string" ? result : "Saved.",
        error: "",
      });
      if (refresh) router.refresh();
    } catch (error) {
      setState({
        pending: false,
        notice: "",
        error: error instanceof Error ? error.message : "Try again.",
      });
    }
  }
  return (
    <form className={quiet ? "inline-form" : "stack-form"} onSubmit={submit}>
      {children}
      <button
        className={"button " + (danger ? "danger" : quiet ? "outline" : "dark")}
        disabled={state.pending}
        aria-busy={state.pending}
      >
        {state.pending ? "Working…" : label}
      </button>
      {state.error && (
        <p className="error-banner" role="alert">
          {state.error}
        </p>
      )}
      {state.notice && (
        <p className="success-banner" role="status">
          {state.notice}
        </p>
      )}
    </form>
  );
}
export function Copy({
  value,
  label = "Copy",
}: {
  value: string;
  label?: string;
}) {
  const [state, setState] = useState("ready");
  return (
    <div className="copy-control">
      <button
        className="button outline"
        type="button"
        onClick={async () => {
          try {
            await navigator.clipboard.writeText(value);
            setState("copied");
          } catch {
            setState("failed");
          }
        }}
      >
        {state === "copied" ? <Check size={15} /> : <Clipboard size={15} />}{" "}
        {state === "copied" ? "Copied" : label}
      </button>
      {state === "failed" && (
        <small role="status">Select the text and copy it manually.</small>
      )}
    </div>
  );
}
export function CopyBlock({
  content,
  label,
}: {
  content: string;
  label?: string;
}) {
  return (
    <div className="copy-block">
      <pre className="code">
        <code>{content}</code>
      </pre>
      <Copy value={content} label={label} />
    </div>
  );
}
