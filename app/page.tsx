import Link from "next/link";
import Image from "next/image";
import {
  ArrowDown,
  ArrowUpRight,
  BookOpenText,
  Braces,
  Check,
  CircleHelp,
  FileText,
  Globe2,
  KeyRound,
  Layers3,
  Network,
  PanelTop,
  Play,
  Waypoints,
} from "lucide-react";
import { LaunchVisual } from "@/components/launch-visual";
import { MarketingDemo } from "@/components/marketing-demo";
import { MarketingDemoStage } from "@/components/marketing-demo-stage";
import { MarketingFooter } from "@/components/marketing-footer";
import { MarketingMotion } from "@/components/marketing-motion";
import { PublicNav } from "@/components/public-nav";
import { StructuredData } from "@/components/structured-data";
import { MarketingControls, MarketingKnowledge } from "@/components/marketing-capabilities";
import { MarketingUseCases } from "@/components/marketing-use-cases";
import SpotlightCard from "@/components/react-bits/SpotlightCard";
import { brand } from "@/lib/config";
import { applicationId, publicPageMetadata, publicPages, siteOrigin, websiteId } from "@/lib/seo";

export const metadata = publicPageMetadata(publicPages.home);

const providers = [
  { label: "OpenAI", logo: "openai" },
  { label: "Google Gemini", logo: "gemini" },
  { label: "Anthropic", logo: "anthropic" },
  { label: "xAI", logo: "xai" },
  { label: "OpenRouter", logo: "openrouter" },
];

const steps = [
  {
    label: "Add your knowledge",
    icon: BookOpenText,
    body: "Import documents, help pages, or written answers. Choose which sources the bot can share with visitors.",
    items: [
      { icon: FileText, text: "Policy documents" },
      { icon: Globe2, text: "Public help pages" },
    ],
  },
  {
    label: "Connect AI providers",
    icon: Network,
    body: "Bring your own API keys. Choose a model to find relevant passages and another to write the reply.",
    items: [
      { icon: Layers3, text: "Search model" },
      { icon: KeyRound, text: "Answer model" },
    ],
  },
  {
    label: "Test and publish",
    icon: Waypoints,
    body: "Review answers and their sources in Playground. Publish a version when you’re ready for customers to use it.",
    items: [
      { icon: Play, text: "Playground" },
      { icon: Check, text: "Published release" },
    ],
  },
];

const integrations = [
  {
    title: "Website widget",
    icon: PanelTop,
    href: "/docs#website",
    action: "Read widget guide",
    body: "Add a branded support chat to your site with one script. Choose which domains can load it.",
    sample: '<script src="/widget.js">…</script>',
  },
  {
    title: "WordPress",
    icon: Globe2,
    href: "/docs#wordpress",
    action: "Read WordPress guide",
    body: `Install the widget with a Custom HTML block or use the ${brand.name} shortcode plugin.`,
    sample: "[rag_studio_widget …]",
  },
  {
    title: "REST API",
    icon: Braces,
    href: "/docs#api",
    action: "Read API guide",
    body: "Connect your app or backend with a bot-scoped key. Stream responses and receive citations as structured data.",
    sample: "POST /api/v1/bots/{id}/chat",
  },
];

const faqs = [
  {
    q: `What is ${brand.name}?`,
    a: `${brand.name} is an AI chatbot builder for businesses in Pakistan. It uses your documents and help pages to answer customer questions and show the sources behind its replies. Publish the bot as a website widget, install it on WordPress, or connect through the API.`,
  },
  {
    q: "What can I use as a knowledge source?",
    a: "Add PDFs, DOCX, Markdown, TXT, CSV, public web pages, or text you write directly in the workspace.",
  },
  {
    q: "Can I use an AI provider I already pay for?",
    a: "Yes. Connect your own API keys and choose your search and chat models separately. Your provider bills usage under your account.",
  },
  {
    q: "How do citations work?",
    a: "The bot retrieves relevant passages from the sources assigned to it. A citation lets a visitor open the passage used to support an answer.",
  },
  {
    q: "Can customers see my internal documents?",
    a: "The public widget and visitor-scoped API retrieve only sources you approve for visitors. You control which sources belong to each bot and release.",
  },
  {
    q: "How do I get a workspace?",
    a: "Apply with your business details and a password. A platform administrator reviews the application. Once approved, sign in to start building.",
  },
];

export default function Home() {
  return (
    <>
      <StructuredData data={{
        "@context": "https://schema.org",
        "@graph": [
          { "@type": "WebSite", "@id": websiteId, url: siteOrigin, name: brand.name, inLanguage: "en-PK" },
          {
            "@type": "WebApplication",
            "@id": applicationId,
            name: brand.name,
            url: siteOrigin,
            description: brand.description,
            applicationCategory: "BusinessApplication",
            operatingSystem: "Web browser",
            isPartOf: { "@id": websiteId },
            audience: { "@type": "BusinessAudience", geographicArea: { "@type": "Country", name: "Pakistan" } },
            featureList: ["Answers with source citations", "Bring your own AI provider keys", "Website widget and WordPress shortcode", "REST API"],
          },
        ],
      }} />
      <PublicNav />
      <MarketingMotion>
        <section className="market-hero hero" data-enter>
          <div className="public-inner wrap market-hero-grid">
            <div className="market-hero-copy hero-text">
              <h1>
                Build an AI chatbot for <span>your business.</span>
              </h1>
              <p>
                Askavell turns your documents and help pages into a support assistant that
                answers with sources. Bring your own AI keys and publish it on
                your site.
              </p>
              <div className="market-actions">
                <Link className="button accent" href="/register">
                  Apply for access <ArrowUpRight size={17} />
                </Link>
                <Link className="market-secondary" href="#demo">
                  <Play size={16} /> Try the demo
                </Link>
              </div>
            </div>
            <LaunchVisual />
          </div>
          <div
            className="public-inner market-providers"
            aria-label="AI provider logos"
          >
            <span>AI model providers</span>
            <ul>
              {providers.map(({ label, logo }) => (
                <li key={logo}>
                  <span className="market-provider-icon">
                    <Image
                      src={`/providers/${logo}.svg`}
                      alt=""
                      width={17}
                      height={17}
                      unoptimized
                    />
                  </span>
                  <strong>{label}</strong>
                </li>
              ))}
            </ul>
            <Link href="#demo" aria-label="Scroll to the product demo">
              <ArrowDown size={17} />
            </Link>
          </div>
        </section>

        <section className="market-section market-demo" id="demo">
          <div className="public-inner wrap">
            <div className="market-section-head">
              <div>
                <span className="market-label">Product demo</span>
                <h2>Answers with citations.</h2>
              </div>
              <p>
                Pick a question and open the citation to see the exact passage
                behind the reply.
              </p>
            </div>
            <MarketingDemoStage>
              <MarketingDemo />
            </MarketingDemoStage>
          </div>
        </section>

        <MarketingUseCases />
        <section className="market-section market-workflow" id="workflow">
          <div className="public-inner wrap market-workflow-grid">
            <div className="market-workflow-intro" data-cascade>
              <span className="market-label">Workflow</span>
              <h2>From knowledge to answers.</h2>
              <p>
                Set up sources, choose your models, and review what the bot says
                before it goes live.
              </p>
              <Link href="/docs" className="inline-link">
                See the setup guide <ArrowUpRight size={16} />
              </Link>
            </div>
            <ol className="flow-stages" aria-label="Steps to publish a chatbot" data-scroll-sequence>
              {steps.map(({ label, icon: Icon, body, items }, index) => (
                <li key={label} className="flow-stage">
                  <span className="flow-number" aria-hidden="true">0{index + 1}</span>
                  <div className="flow-copy">
                    <h3>{label}</h3>
                    <p>{body}</p>
                  </div>
                  <div className="flow-visual">
                    <Icon className="flow-icon" size={25} aria-hidden="true" />
                    <div className="flow-documents">
                      {items.map(({ icon: ItemIcon, text }) => (
                        <span key={text}>
                          <ItemIcon size={14} aria-hidden="true" />
                          {text}
                        </span>
                      ))}
                    </div>
                  </div>
                </li>
              ))}
            </ol>
          </div>
        </section>

        <MarketingKnowledge />
        <section
          className="market-section market-integrations"
          id="integrations"
        >
          <div className="public-inner wrap">
            <div className="market-section-head">
              <div>
                <span className="market-label">Integrations</span>
                <h2>Website and API integrations.</h2>
              </div>
              <p>
                Use the same approved release on a website, in WordPress, or
                inside your own product.
              </p>
            </div>
            <div className="channel-grid" data-cascade>
              {integrations.map(
                ({ title, icon: Icon, href, action, body, sample }) => (
                  <SpotlightCard
                    className="channel-card"
                    key={title}
                    spotlightColor="#73dfc8"
                    spotlightSize={210}
                    intensity={0.17}
                    borderGlow={0.34}
                    proximity={0}
                    flare={false}
                  >
                    <div className="channel-icon">
                      <Icon size={27} />
                    </div>
                    <h3>{title}</h3>
                    <p>{body}</p>
                    <code className="channel-sample">{sample}</code>
                    <Link href={href}>
                      {action} <ArrowUpRight size={15} />
                    </Link>
                  </SpotlightCard>
                ),
              )}
            </div>
          </div>
        </section>

        <MarketingControls />
        <section className="market-section market-faq" id="faq">
          <div className="public-inner wrap faq-grid">
            <div>
              <span className="market-label">Before you apply</span>
              <h2>Common questions.</h2>
              <Link href="/docs" className="faq-link">
                Read the setup guide <ArrowUpRight size={16} />
              </Link>
            </div>
            <div className="faq-questions">
              {faqs.map(({ q, a }) => (
                <details key={q}>
                  <summary>
                    <CircleHelp size={18} />
                    <span>{q}</span>
                    <span className="faq-expand" aria-hidden="true" />
                  </summary>
                  <p>{a}</p>
                </details>
              ))}
            </div>
          </div>
        </section>
      </MarketingMotion>
      <MarketingFooter />
    </>
  );
}
