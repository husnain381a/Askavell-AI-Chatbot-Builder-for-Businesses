import {
  ArrowDown,
  CircleCheck,
  FileText,
  GitPullRequest,
  Globe2,
  ListChecks,
  LockKeyhole,
  Table2,
  TextQuote,
} from "lucide-react";

const sources = [
  { Icon: FileText, title: "Returns policy", kind: "PDF document", scope: "Visitor" },
  { Icon: Globe2, title: "Shipping guide", kind: "Public page", scope: "Visitor" },
  { Icon: Table2, title: "Product catalog", kind: "CSV file", scope: "Internal" },
  { Icon: TextQuote, title: "Team procedures", kind: "Written text", scope: "Internal" },
];

const controls = [
  { Icon: LockKeyhole, title: "Set source visibility", detail: "Approve sources for visitors or reserve them for internal use." },
  { Icon: ListChecks, title: "Test in Playground", detail: "Review the reply and its citations. Preview with visitor-only sources before publishing." },
  { Icon: GitPullRequest, title: "Publish a release", detail: "Choose when a tested draft goes live on your website or API." },
];

export function MarketingKnowledge() {
  return (
    <section className="market-section market-knowledge" id="knowledge">
      <div className="public-inner wrap market-capability-grid">
        <div className="market-capability-copy">
          <span className="market-label">Knowledge sources</span>
          <h2>Bring the content you already have.</h2>
          <p>Upload product documents, add help-center pages, or write answers directly. Your team can assign different sources to different bots.</p>
          <ul className="market-format-list" aria-label="Supported file formats">
            {["PDF", "DOCX", "CSV", "Markdown", "TXT"].map((format) => <li key={format}>{format}</li>)}
          </ul>
        </div>
        <div className="market-library" data-ui data-focus-reveal>
          <header><div><FileText size={20} /><strong>Knowledge library</strong></div><small>Example workspace</small></header>
          <ul>
            {sources.map(({ Icon, title, kind, scope }) => (
              <li key={title}>
                <span className="market-source-icon" aria-hidden="true"><Icon size={19} /></span>
                <span><strong>{title}</strong><small>{kind}</small></span>
                <span className={"market-source-scope " + (scope === "Visitor" ? "visitor" : "internal")}>{scope}</span>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </section>
  );
}

export function MarketingControls() {
  return (
    <section className="market-section market-publishing" id="publishing">
      <div className="public-inner wrap market-capability-grid market-publishing-grid">
        <div className="market-capability-copy">
          <span className="market-label">Publishing controls</span>
          <h2>Decide what your bot can share.</h2>
          <p>Keep internal knowledge in your workspace. Visitors only get answers from sources approved for public use.</p>
        </div>
        <ol className="market-release-steps" data-cascade>
          {controls.map(({ Icon, title, detail }, index) => (
            <li key={title}>
              <span className="market-release-icon" aria-hidden="true"><Icon size={20} /></span>
              <div><h3>{title}</h3><p>{detail}</p></div>
              {index < controls.length - 1 ? <ArrowDown className="market-release-arrow" size={16} /> : <CircleCheck className="market-release-check" size={19} />}
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}
