# Architecture and integration reference

## Permissions

| Operation | Owner | Admin | Editor | Viewer |
| --- | --- | --- | --- | --- |
| Read approved workspace metadata | Yes | Yes | Yes | Yes |
| Create, label, preview and refresh sources | Yes | Yes | Yes | |
| Approve visitor exposure, archive or delete sources | Yes | Yes | | |
| Create and duplicate bots, edit drafts and run Playground | Yes | Yes | Yes | |
| Manage credentials, publish, set origins and manage API keys | Yes | Yes | | |
| Manage team and retention | Yes | Yes | | |
| Assign or remove owners | Yes | | | |

An owner cannot remove the final owner. Invitations bind a one-time token to the invited verified email for seven days. Share the generated link through your usual channel. Platform administrators are separate from workspace roles. Approval, rejection, suspension, and reinstatement are audited. A suspension disables live bots, revokes integration keys, and cancels pending ingestion. After reinstatement, an owner or admin must activate a release and issue new server keys.

## Knowledge and releases

- Upload PDFs, DOCX, TXT, Markdown and CSV up to 12 MiB. PDF limit is 200 pages. Scanned or protected PDFs need a text-searchable, unlocked copy. UTF-8 text is required and a source can produce up to 220 chunks. The default chunk budget is approximately 600 tokens with 100 tokens of overlap. Set CHUNK_TOKENS and CHUNK_OVERLAP consistently across workers and refresh affected sources after changing them.
- Web imports are explicit public HTML requests on the submitted origin. Redirects stay on that origin. The fetcher honors robots rules, checks all resolved addresses, and pins the approved address at connection time. XML sitemaps preview at most 50 pages. Script-rendered or authenticated pages require an export to a supported file or text.
- An unchanged refresh reuses the current index. A failed refresh leaves the last good version available. Job leases are reclaimable, provider batches are bounded, and completed versions activate in a single database transaction.
- A release pins its bot settings, model connections, and ready source versions. Changing the embedding model or its documented profile requires a new index. A release that lost a source cannot recover access through rollback. To grant public exposure again, approve the source and publish a new release.
- New sources begin as internal. A public widget or visitor API key retrieves only visitor-approved content. Private keys can retrieve internal sources pinned to the release. Keep private integrations on trusted backends and apply your own caller authorization before passing answers to anyone else.
- Exact cosine search runs after tenant and source filtering. Optional hybrid mode combines deterministic lexical and vector ranks. Typed 768-, 1024-, and 1536-dimension tables have HNSW indexes for scaling. Benchmark a filtered ANN strategy with your data before changing the exact search path.

## Providers

| Provider | Generation | Embedding profile |
| --- | --- | --- |
| OpenAI | GPT-4.1 mini | text-embedding-3-small at 1024 or 1536 |
| Google Gemini | Gemini 3.5 Flash | Gemini Embedding 2 at 768 with separate query and document input |
| xAI Grok | Grok 4.7 | Select another provider |
| Anthropic Claude | Claude Sonnet 4.6 | Select another provider |
| Cohere | | Embed v4 at 1024 with retrieval input types |
| Voyage AI | | Voyage 4 Lite at 1024 with query/document inputs |

Model availability and billing are account-specific. App request deadlines are bounded. High-latency generation can time out, and provider calls may count toward usage even when the client disconnects.

Implementation references from the providers are available in their official docs. [OpenAI](https://developers.openai.com/api/docs/guides/embeddings), [Gemini embeddings](https://aistudio.google.com/docs/embeddings), [Gemini chat](https://aistudio.google.com/docs/models/gemini-3.5-flash), [Grok Responses API](https://docs.x.ai/developers/model-capabilities/text/best-practices), [Claude streaming](https://platform.claude.com/docs/en/build-with-claude/streaming), [Cohere Embed](https://docs.cohere.com/v2/reference/embed), [Voyage](https://docs.voyageai.com/docs/embeddings).

## Integration contract

The [OpenAPI spec](../public/openapi.yaml) defines the JSON and SSE endpoint. Messages are limited to 4,000 characters and JSON requests to 16 KiB. Stream clients should replace provisional text with the final complete event. Treat a terminal error as having no answer. A disconnect aborts the upstream request where supported. A client-generated Idempotency-Key keeps an accepted attempt from issuing a second upstream call for one hour. Replays return 409. The platform keeps no response replay cache.

The widget loader uses an iframe with a frame-ancestors policy for the exact host, a parent-origin handshake, and short-lived signed visitor grants. Rate buckets in PostgreSQL enforce bot, caller, and IP limits across app instances. A website origin allowlist controls embedding. Backend identity comes from the bot-scoped API key. The API intentionally sends no browser CORS grants.

For WordPress, install the [shortcode plugin](../public/wordpress/rag-studio.zip) or paste the generated snippet into an allowed Custom HTML block. For the plugin use `[rag_studio_widget origin="https://studio.example.com" id="YOUR_WIDGET_ID"]`. Register the public WordPress site’s origin and add platform script and frame sources to any host CSP. Hosts that allow neither scripts nor plugins need a different install environment.
