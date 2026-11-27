import type { Metadata } from "next";
import { brand } from "./config";

export const siteOrigin = "https://askavell.comova.live";

export const publicPages = {
  home: {
    url: siteOrigin,
    title: "AI Chatbot Builder for Businesses in Pakistan",
    description: brand.description,
    keywords: ["Askavell", "AI chatbot Pakistan", "website chatbot builder", "customer support chatbot", "AI chatbot with citations", "WordPress chatbot"],
  },
  docs: {
    url: `${siteOrigin}/docs`,
    title: "Chatbot Setup and Integration Guide",
    description: "Set up Askavell, connect your AI models and knowledge sources, and publish a chatbot on your website, WordPress, or through the REST API.",
    keywords: ["Askavell documentation", "embed AI chatbot on website", "WordPress chatbot setup", "chatbot REST API"],
  },
} as const;

export const websiteId = `${siteOrigin}/#website`;
export const applicationId = `${siteOrigin}/#application`;

export function publicPageMetadata(page: (typeof publicPages)[keyof typeof publicPages]): Metadata {
  const { url } = page;
  const title = `${brand.name} | ${page.title}`;
  const image = {
    url: "/opengraph-image",
    width: 1200,
    height: 630,
    alt: "Askavell, AI chatbots for your business",
  };

  return {
    title: { absolute: title },
    description: page.description,
    keywords: [...page.keywords],
    alternates: { canonical: url },
    openGraph: { type: "website", url, title, description: page.description, siteName: brand.name, locale: "en_PK", images: [image] },
    twitter: { card: "summary_large_image", title, description: page.description, images: [image] },
  };
}
