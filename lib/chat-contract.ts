export type Citation = {
  id: number;
  title: string;
  page?: number;
  url?: string;
};
export type Usage = {
  inputTokens?: number;
  outputTokens?: number;
  latencyMs: number;
};
export type Evidence = {
  excerpt: string;
  title: string;
  page?: number;
  heading?: string;
  score: number;
};
export type ChatResult = {
  requestId: string;
  sessionId: string;
  clientReference?: string;
  answer: string;
  outcome: "answered" | "fallback";
  citations: Citation[];
  usage: Usage;
  supportUrl?: string;
  evidence?: Evidence[];
};
