import type { Metadata } from "next";
import { BrandMark } from "@/components/brand";
import { SmoothScroll } from "@/components/smooth-scroll";
import { brand } from "@/lib/config";
import { siteOrigin } from "@/lib/seo";
import "lenis/dist/lenis.css";
import "./styles.css";
import "./identity.css";
import "./marketing.css";
import "./marketing-extension.css";
import "./marketing-stories.css";
import "./site-preloader.css";

export const metadata: Metadata = {
  metadataBase: new URL(siteOrigin),
  title: { default: brand.name, template: `${brand.name} | %s` },
  applicationName: brand.name,
  other: { "page-type": "software", "site-kind": "software" },
};
export default function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en-PK" data-type="software" className="m-enter">
      <body>
        <div className="site-preloader" aria-hidden="true">
          <div className="site-preloader-logo">
            <BrandMark className="site-preloader-outline" />
            <BrandMark className="site-preloader-fill" />
          </div>
        </div>
        <a className="skip" href="#main">
          Skip to content
        </a>
        <SmoothScroll>{children}</SmoothScroll>
      </body>
    </html>
  );
}
