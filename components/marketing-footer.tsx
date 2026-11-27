import Link from "next/link";
import { ArrowUp, ArrowUpRight } from "lucide-react";
import { brand } from "@/lib/config";
import { Brand } from "./brand";

export function MarketingFooter() {
  return (
    <footer className="public-footer marketing-footer closing">
      <div className="public-inner wrap">
        <div className="footer-directory">
          <div className="footer-profile">
            <Brand inverse />
            <p>
              Build and publish AI chatbots that answer from your business
              knowledge.
            </p>
          </div>
          <nav aria-label="Product">
            <strong>Product</strong>
            <Link href="/#demo">Interactive demo</Link>
            <Link href="/#use-cases">Use cases</Link>
            <Link href="/#workflow">Workflow</Link>
            <Link href="/#knowledge">Knowledge sources</Link>
            <Link href="/#integrations">Integrations</Link>
          </nav>
          <nav aria-label="Resources">
            <strong>Resources</strong>
            <Link href="/docs">Setup guide</Link>
            <Link href="/docs#api">API reference</Link>
            <Link href="/docs#wordpress">WordPress guide</Link>
          </nav>
          <div className="footer-access">
            <h2>Build your business chatbot.</h2>
            <div className="footer-actions">
              <Link className="button accent" href="/register">
                Apply for access <ArrowUpRight size={16} />
              </Link>
              <Link className="footer-signin" href="/sign-in">Sign in</Link>
            </div>
          </div>
        </div>
        <div className="footer-wordmark-band" aria-hidden="true">
          <p className="footer-wordmark">{brand.name}</p>
        </div>
        <div className="footer-legal">
          <small>© {new Date().getFullYear()} {brand.name}</small>
          <small>
            Provider names and marks belong to their respective owners.
          </small>
          <a className="footer-top-link" href="#top">Back to top <ArrowUp size={15} /></a>
        </div>
      </div>
    </footer>
  );
}
