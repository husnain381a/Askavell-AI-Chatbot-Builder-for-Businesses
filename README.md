<div align="center">
  <img src="docs/assets/askavell-banner.webp" alt="Askavell. AI chatbots for your business." width="100%" />

  <h1>Askavell</h1>

  <p>Build a customer-support chatbot that answers from your business documents and cites the source.</p>

  <p>
    <a href="#quick-start">Quick start</a> ·
    <a href="docs/architecture.md">Architecture</a> ·
    <a href="docs/deployment.md">Deployment</a> ·
    <a href="public/openapi.yaml">API reference</a> ·
    <a href="#license">License</a>
  </p>
</div>

Askavell is a self-hostable chatbot builder for businesses. A team can connect its own AI providers, turn help pages and documents into a knowledge base, and publish a tested bot to a website, WordPress, or a backend.

## Product demo

The homepage includes a sample support bot. Pick a question and open the citation to see the passage behind the answer. The preview uses fictional store policies and works without provider credentials.

![Askavell Playground showing a sample returns answer and the cited policy passage](docs/assets/citation-demo.webp)

## What you can build

- **Customer support** grounded in PDFs, DOCX, CSV, Markdown, TXT, and public web pages.
- **Business workspaces** with an approval queue, team roles, and controls for internal and visitor-visible sources.
- **Versioned bots** that pin model settings and knowledge sources to a tested release.
- **Website integrations** through an embeddable widget, a WordPress shortcode, or a bot-scoped REST API with streaming.
- **Your own model setup** with separate chat and embedding connections. See the [supported providers](docs/architecture.md#providers).

## How it runs

The Next.js app serves the public site, workspace, and API. Supabase provides Auth, PostgreSQL with pgvector, Storage, and the pgmq job queue. A separate Node.js worker processes document ingestion and indexing.

| Location | Purpose |
| --- | --- |
| [app/](app/) | Next.js pages, API handlers, and widget endpoint |
| [lib/](lib/) | Model catalog, validation, retrieval, and server services |
| [supabase/migrations/](supabase/migrations/) | Workspace policies, schema, releases, and jobs |
| [worker/](worker/) | Document extraction, embeddings, and indexing |
| [examples/](examples/) | Widget and API examples |
| [tests/](tests/) | Application, database, and browser tests |

## Quick start

Use Node.js 22 or newer and npm.

```bash
npm ci
npm run dev
```

Open [http://localhost:3000](http://localhost:3000) to explore the homepage and citation demo.

### Run the workspace locally

1. Install the Supabase CLI and Docker. From the repository root, run `supabase start` to create a local stack and apply the checked-in migrations.
2. Copy [`.env.example`](.env.example) to `.env.local`. Set the Supabase URL, publishable key, and service role key from the local stack output. Generate separate values for `SESSION_SIGNING_KEY` and `LOCAL_ENCRYPTION_KEY` using the command below once per key.
3. Create a confirmed user in the local Supabase Studio. Grant it platform administrator access with `npm run admin -- reviewer@example.test`, substituting the user’s email address.
4. Run `npm run dev` and `npm run worker` in separate terminals. Open `/admin` to review business applications.

```bash
node -e "console.log(require('node:crypto').randomBytes(32).toString('base64'))"
```

After approval, sign in as the business, verify a chat provider and an embedding provider, and import the [sample support policy](fixtures/support.md). Once the source is indexed, approve it for visitors, attach it to a draft bot, and test it in Playground. Add the target website origin to publish the widget.

## Deploy

The [deployment guide](docs/deployment.md) covers the GitHub-to-Vercel setup, the `askavell.comova.live` domain, production environment variables, AWS KMS, and the separate ingestion worker.

## Contributing

Open an issue for a bug or proposal, or submit a pull request with a clear description and reproduction steps. Use a disposable Supabase project when testing migrations and include the checks you ran. Keep credentials, customer content, and provider API keys out of issues, commits, and screenshots.

```bash
npm run lint
npm run typecheck
npm test
npm run build
npx playwright install chromium
npm run test:browser
```

The unit and database suite uses embedded PostgreSQL and fixture provider responses. To test against upstream pgmq SQL, set `RAG_TEST_PGMQ_SQL` to a local [pgmq v1.11.1 SQL file](https://raw.githubusercontent.com/pgmq/pgmq/v1.11.1/pgmq-extension/sql/pgmq.sql).

## License

Askavell’s original code and documentation are available under the [MIT License](LICENSE). See [third-party notices](THIRD_PARTY_NOTICES.md) for bundled components, fonts, and logos.
