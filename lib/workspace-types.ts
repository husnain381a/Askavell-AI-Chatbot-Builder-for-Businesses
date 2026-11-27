import type { BotConfig } from "./validation";
export type Status = "pending" | "approved" | "rejected" | "suspended";
export type TeamRole = "owner" | "admin" | "editor" | "viewer";
export type Business = {
  id: string;
  name: string;
  website: string | null;
  contact: string;
  industry: string;
  description: string;
  status: Status;
  applicant_note: string | null;
  retain_history: boolean;
  session_hours: number;
  created_at: string;
  platform_owner_id?: string | null;
};
export type Tenant = Business & { role: TeamRole };
export type Connection = {
  id: string;
  profile: string;
  label: string;
  masked: string;
  state: "verified" | "revoked";
  tested_at: string;
};
export type Source = {
  id: string;
  title: string;
  kind: string;
  url: string | null;
  ready_id: string | null;
  state: "active" | "uploading" | "archived";
  exposure: "internal" | "visitor";
  connection_id: string;
  refresh_hours: number | null;
  created_at: string;
};
export type Version = {
  id: string;
  source_id: string;
  revision: number;
  profile: string;
  dimension: number;
  pages: number;
  chunk_count: number;
  created_at: string;
};
export type Job = {
  id: string;
  source_id: string;
  state: string;
  progress: number;
  error_code: string | null;
  updated_at: string;
};
export type Bot = {
  id: string;
  name: string;
  draft: BotConfig;
  active_release: string | null;
  origins: string[];
  widget_id: string;
  live_enabled: boolean;
  scheduled_publish: boolean;
  created_at: string;
};
export type Release = {
  id: string;
  bot_id: string;
  version: number;
  created_at: string;
};
export type Team = {
  user_id: string;
  email: string;
  role: TeamRole;
  created_at: string;
};
export type ApiKey = {
  id: string;
  label: string;
  masked: string;
  scope: string;
  revoked_at: string | null;
  last_used_at: string | null;
  created_at: string;
};
export type Audit = {
  id: number;
  actor: string | null;
  action: string;
  detail: Record<string, unknown>;
  created_at: string;
};
export type UsageRow = {
  id: string;
  bot_id: string;
  channel: string;
  outcome: string;
  latency_ms: number;
  input_tokens: number | null;
  output_tokens: number | null;
  error_code: string | null;
  feedback: number | null;
  created_at: string;
};
export type Summary = {
  requests: number;
  answered: number;
  fallback: number;
  errors: number;
  byBot: Record<
    string,
    { requests: number; answered: number; fallback: number; errors: number }
  >;
};
export type WorkspaceData = {
  bots: Bot[];
  sources: Source[];
  versions: Version[];
  connections: Connection[];
  jobs: Job[];
  assignments: { bot_id: string; source_id: string }[];
  releases: Release[];
  usage: UsageRow[];
  summary: Summary;
  team: Team[];
  audit: Audit[];
};
