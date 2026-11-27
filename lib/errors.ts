const known: Record<string, [number, string]> = {
  unavailable: [404, "This bot or integration is unavailable."],
  unauthorized: [401, "Sign in to continue."],
  forbidden: [403, "Your role does not allow this action."],
  approval_required: [403, "An approved business is required."],
  account_activation_required: [
    409,
    "The applicant's sign-in could not be activated. Please retry approval.",
  ],
  verified_user_required: [403, "Verify your email to continue."],
  invalid_request: [400, "Check the submitted fields and try again."],
  invalid_transition: [409, "This status has changed. Refresh and try again."],
  models_required: [409, "Select verified chat and embedding connections."],
  ready_visitor_source_required: [
    409,
    "Assign an indexed source approved for visitors.",
  ],
  assigned_source_requires_index: [
    409,
    "Index every active assigned source with the bot’s embedding profile.",
  ],
  origin_required: [409, "Add an allowed website origin in Integrations."],
  already_indexing: [409, "This source is already in the queue."],
  source_unavailable: [404, "The source is unavailable."],
  bot_unavailable: [404, "The bot is unavailable."],
  business_unavailable: [404, "The workspace is unavailable."],
  connection_unavailable: [
    409,
    "Choose an active provider connection and retry.",
  ],
  invitation_unavailable: [
    404,
    "This invitation is expired, used, or belongs to another email.",
  ],
  last_owner: [409, "Assign another owner before removing the last owner."],
  member_unavailable: [404, "The team member is unavailable."],
  key_unavailable: [404, "The API key is unavailable."],
  release_ineligible: [
    409,
    "This release requires active models and eligible visitor sources.",
  ],
  source_quota: [429, "This workspace has reached its source limit."],
  bot_quota: [429, "This workspace has reached its bot limit."],
  key_quota: [429, "This bot has reached its active API key limit."],
  limited: [429, "Too many requests. Try again shortly."],
  chat_busy: [429, "An answer is already in progress. Try again shortly."],
  upload_missing: [
    409,
    "The upload has not reached storage. Retry the upload.",
  ],
  upload_failed: [502, "The file could not be saved. Try again."],
  size_limit: [413, "The input exceeds the size limit."],
  invalid_file: [
    422,
    "The file does not match its declared format or could not be read.",
  ],
  encrypted_pdf: [422, "Remove the PDF password before importing."],
  ocr_required: [422, "This PDF needs OCR. Upload a text-searchable version."],
  empty_content: [422, "No readable text was found."],
  page_limit: [422, "The file exceeds the supported page limit."],
  chunk_limit: [
    422,
    "This source is too large to index as one item. Split it into smaller files.",
  ],
  url_blocked: [422, "The address is outside the supported public web scope."],
  robots_blocked: [422, "The website’s robots rules don’t allow this page."],
  unsupported_content: [
    422,
    "Only public HTML pages and XML sitemaps are supported.",
  ],
  fetch_failed: [502, "The public page could not be fetched."],
  session_unavailable: [
    409,
    "Start a new chat. The session expired or the bot changed.",
  ],
  idempotency_mismatch: [
    409,
    "This idempotency key belongs to another request.",
  ],
  idempotency_used: [409, "This idempotency key was already accepted."],
  provider_credentials: [422, "The provider rejected this key."],
  provider_model: [422, "This key cannot use the selected model."],
  provider_quota: [
    429,
    "The selected provider is rate-limiting this account or its quota is exhausted.",
  ],
  provider_timeout: [504, "The provider took too long to respond."],
  provider_unavailable: [502, "The provider is temporarily unavailable."],
  provider_response: [
    502,
    "The provider returned an incomplete or invalid response.",
  ],
  dimension_mismatch: [
    422,
    "The provider returned an incompatible embedding vector.",
  ],
  not_configured: [
    503,
    "Connect the platform’s Supabase project to use the workspace.",
  ],
  aborted: [499, "The request was interrupted."],
  unexpected: [500, "Something went wrong. Try again."],
};
export class AppError extends Error {
  code: string;
  status: number;
  constructor(code: string, detail?: string) {
    const [status, message] = known[code] ?? known.unexpected;
    super(detail ?? message);
    this.code = Object.hasOwn(known, code) ? code : "unexpected";
    this.status = status;
  }
}
export function safeError(error: unknown) {
  return error instanceof AppError ? error : new AppError("unexpected");
}
