import Link from "next/link";
import { ArrowUpRight } from "lucide-react";
import { PublicNav } from "@/components/public-nav";
import { MarketingFooter } from "@/components/marketing-footer";
import { StructuredData } from "@/components/structured-data";
import { CopyBlock } from "@/components/workspace/shared";
import { brand } from "@/lib/config";
import { applicationId, publicPageMetadata, publicPages, siteOrigin, websiteId } from "@/lib/seo";

export const metadata = publicPageMetadata(publicPages.docs);

export default function Docs() {
  return (
    <>
      <StructuredData data={{
        "@context": "https://schema.org",
        "@type": "TechArticle",
        "@id": `${siteOrigin}/docs#guide`,
        url: `${siteOrigin}/docs`,
        headline: "Setup and integration guide",
        description: publicPages.docs.description,
        isPartOf: { "@id": websiteId },
        about: { "@id": applicationId },
        inLanguage: "en-PK",
      }} />
      <PublicNav />
      <main id="main" className="public-inner docs-wrap">
        <h1 className="docs-title">Setup and integration guide</h1>
        <p>
          Publish an {brand.name} chatbot to your website, WordPress site, or backend.
          Each integration uses the release you approve in your workspace.
        </p>
        <nav className="docs-links" aria-label="On this page">
          <a className="inline-link" href="#setup">
            First bot
          </a>
          <a className="inline-link" href="#website">
            Website
          </a>
          <a className="inline-link" href="#wordpress">
            WordPress
          </a>
          <a className="inline-link" href="#api">
            REST API
          </a>
        </nav>
        <section id="setup">
          <h2>Publish your first bot</h2>
          <ol className="docs-steps">
            <li>
              Register with a password and your business details. After a
              platform administrator approves the application, sign in with that
              password.
            </li>
            <li>Verify a chat model and an embedding model in AI providers.</li>
            <li>
              Import a source in Knowledge. Check that indexing completes and an
              owner or admin approves it for visitors.
            </li>
            <li>
              Create a bot, select both models, assign indexed sources, and test
              the draft in Playground.
            </li>
            <li>
              Add a website origin in Integrations. Open Bots and publish the
              release.
            </li>
          </ol>
        </section>
        <section id="website">
          <h2>Install on a website</h2>
          <p>
            In Integrations, add the exact website origin. Copy the bot’s embed
            snippet into your HTML before the closing body tag.
          </p>
          <CopyBlock
            content={
              `<script defer src="${siteOrigin}/widget.js"\n  data-rag-widget="YOUR_WIDGET_ID"></script>`
            }
            label="Copy HTML example"
          />
          <p>Use the same values with Next.js Script or a regular React app.</p>
          <CopyBlock
            content={
              `import Script from "next/script";\n\n<Script src="${siteOrigin}/widget.js"\n  data-rag-widget="YOUR_WIDGET_ID"\n  strategy="afterInteractive" />`
            }
            label="Copy Next.js example"
          />
          <p>
            Allow the platform origin in your site’s script-src and frame-src
            policies if set. The iframe manages its layout and accessibility
            independently.
          </p>
        </section>
        <section id="wordpress">
          <h2>Install on WordPress</h2>
          <p>
            Copy the embed snippet from Integrations into a Custom HTML block or
            your site-wide script area. Allow the production site’s exact
            origin, including www when applicable.
          </p>
          <p>
            On sites that strip scripts from editable content but permit
            plugins, install the shortcode plugin and add the shortcode below
            with your values.
          </p>
          <CopyBlock
            content={
              `[rag_studio_widget origin="${siteOrigin}" id="YOUR_WIDGET_ID"]`
            }
            label="Copy shortcode"
          />
          <div className="docs-links">
            <a
              className="button outline"
              href="/wordpress/rag-studio.zip"
              download
            >
              Download shortcode plugin
            </a>
          </div>
          <p>
            Sites that block both custom scripts and plugin installation need a
            plan or administrator that permits one of those options.
          </p>
        </section>
        <section id="api">
          <h2>Use the server API</h2>
          <p>
            Create a bot-scoped key in Integrations and save it in your
            backend’s secret store. Visitor keys use approved visitor sources.
            Private keys can also use internal sources pinned to the release.
          </p>
          <CopyBlock
            content={
              `curl --request POST "${siteOrigin}/api/v1/bots/YOUR_BOT_ID/chat" \\\n  --header "Authorization: Bearer $RAG_API_KEY" \\\n  --header "Content-Type: application/json" \\\n  --data '{"message":"What is the returns policy?","stream":false}'`
            }
            label="Copy cURL example"
          />
          <p>
            Set stream to true for Server-Sent Events. Treat complete as the
            final answer and citations. No browser CORS access is granted for
            backend keys.
          </p>
          <div className="docs-links">
            <a className="button outline" href="/openapi.yaml">
              Open OpenAPI spec <ArrowUpRight size={15} />
            </a>
            <Link className="button dark" href="/app">
              Open workspace
            </Link>
          </div>
        </section>
      </main>
      <MarketingFooter />
    </>
  );
}
