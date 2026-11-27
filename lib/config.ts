export const brand = {
  name: "Askavell",
  description: "Build an AI support chatbot for your business in Pakistan. Use your documents to answer with citations, then publish on your website, WordPress, or API.",
};
export const uploadLimit = 12 * 1024 * 1024;
export const sourceTypes = ["pdf", "docx", "txt", "md", "csv"] as const;
export const sections = [
  "overview",
  "knowledge",
  "providers",
  "bots",
  "playground",
  "integrations",
  "activity",
  "settings",
] as const;
export type Section = (typeof sections)[number];
export const sectionNames: Record<Section, string> = {
  overview: "Overview",
  knowledge: "Knowledge",
  providers: "AI providers",
  bots: "Bots",
  playground: "Playground",
  integrations: "Integrations",
  activity: "Activity",
  settings: "Settings",
};
