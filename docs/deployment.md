# Deploy Askavell

## GitHub to Vercel

1. Push the contents of this project folder to a GitHub repository. Import it into Vercel, select the repository folder that contains `package.json` as the root, and keep the Next.js preset and the `npm run build` command. Keep `.env.local`, generated admin login files, and any provider credentials outside the repository. [Vercel GitHub integration](https://vercel.com/docs/git/vercel-for-github).
2. In Vercel Production, set `APP_ORIGIN=https://askavell.comova.live`, `RAG_ENV=production`, and `TRUSTED_IP_HEADER=x-vercel-forwarded-for`. Add `SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, a dedicated base64-encoded 32-byte `SESSION_SIGNING_KEY`, `AWS_REGION`, and `AWS_KMS_KEY_ID`. Configure an AWS identity with access to that key. Set preview secrets and origins separately if deploying a working preview. [Vercel environment variables](https://vercel.com/docs/environment-variables) · [Vercel request headers](https://vercel.com/docs/headers/request-headers).
3. Add `askavell.comova.live` in the Vercel project’s Domains settings. Create the `askavell` CNAME (and the verification record if Vercel asks for one) in the DNS panel for `comova.live` using Vercel’s exact values. Keep Fluid Compute enabled to allow the application’s chat streams to finish. [Vercel custom domains](https://vercel.com/docs/domains/set-up-custom-domain) · [Fluid Compute](https://vercel.com/docs/fluid-compute).
4. Set the Supabase Auth Site URL to `https://askavell.comova.live` and allow `https://askavell.comova.live/auth/callback` in Redirect URLs. Run the ingestion worker on a separate long-running host with the same production origin and access to the same Supabase and KMS resources. The deployment requirements below apply to both services.
5. Once HTTPS resolves, verify the homepage, `/docs`, `/robots.txt`, `/sitemap.xml`, and `/api/health` on the custom domain. Add and verify that domain in Google Search Console and Bing Webmaster Tools, then submit `https://askavell.comova.live/sitemap.xml` in each. The sitemap includes the home and documentation pages. [Google sitemap guidance](https://developers.google.com/search/docs/crawling-indexing/sitemaps/build-sitemap) · [Bing Webmaster Tools](https://www.bing.com/webmasters/).

If you launch on the Vercel domain first, use that HTTPS address in `APP_ORIGIN` and add its `/auth/callback` URL to Supabase Auth. Update both settings when the custom domain goes live. With Vercel system variables enabled, Askavell uses the deployment domain if `APP_ORIGIN` is unset. Redeploy after editing Vercel environment variables. [Vercel system environment variables](https://vercel.com/docs/environment-variables/system-environment-variables) · [Supabase Auth redirect URLs](https://supabase.com/docs/guides/auth/redirect-urls).

`/api/health` returns `setup_required` when Supabase variables are missing, `configuration_required` when runtime settings such as session signing or KMS are incomplete, and `unavailable` when the database readiness check fails.

## Runtime requirements

1. Create or select a Supabase project with pgvector and pgmq available. Apply the checked-in migrations from a trusted CLI session after checking the target. Enable confirmed email, configure appropriate SMTP, and allow the public HTTPS /auth/callback. Test signup and recovery email links from your production domain.
2. Deploy a Node.js Next.js server and set RAG_ENV=production and APP_ORIGIN to the canonical HTTPS origin. Configure the three Supabase values and a dedicated 32-byte SESSION_SIGNING_KEY. Configure the reverse proxy to overwrite the trusted client-IP header and set TRUSTED_IP_HEADER to its name. Protect direct access to the application behind that trusted proxy. Preserve streaming and disable proxy buffering on chat endpoints.
3. Provision an AWS KMS symmetric key and set AWS_REGION and AWS_KMS_KEY_ID. Grant the app and worker identities the minimum required KMS actions, scoped to the key and application encryption context. Manage key rotations through KMS and keep earlier material available while ciphertext depends on it. A local AES-encrypted credential must be added again for a production account to use it.
4. Run the worker as a separate long-lived service. Pass runtime secrets through your deployment secret manager. The sample worker Dockerfile is built from the repo root. Restrict worker egress to the configured provider and platform endpoints plus public port 80/443 web targets. Deny internal, link-local, and metadata destinations at the network layer as well.
5. Use /api/health for app readiness and the admin console for worker heartbeat and backlog. Logs should exclude request bodies, provider keys, reply text, and signed upload URLs. Monitor error class, worker liveness, queue age, provider timeouts, and storage consumption.

~~~sh
npm run build
npm run start
docker build -f worker/Dockerfile -t rag-studio-worker .
docker build -t rag-studio-app .
~~~

Use `npm run start` on a host with the project’s installed dependencies or deploy the application image from the root Dockerfile. Keep the app and worker on the same schema revision. If proxy timeouts are configurable, allow at least 100 seconds for a chat stream.

## Default retention and recovery

Conversation history is off by default. Session IDs and optional history expire after the configured period, 24 hours by default. When enabled, only the six most recent turns are retained. Source deletion invalidates relevant sessions and release evidence, removes chunks and vectors, and schedules object removal after signed upload grants have expired. Raw uploads for active or archived knowledge remain until source deletion. Unreferenced indexes age out after 30 days. Pinned indexes remain available to support eligible rollbacks. Usage metadata is retained for 90 days and audit events for 365 days. Queue leases and idempotency markers expire. Worker maintenance applies retention.

Back up PostgreSQL and Storage separately using your Supabase plan and environment. Store signing and KMS recovery information independently of database backups. Test restoring into an isolated project with new integration keys and verify access policies before enabling traffic. Review deployment log retention with your host.
