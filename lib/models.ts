type Provider =
  | "OpenAI"
  | "Google Gemini"
  | "xAI Grok"
  | "Anthropic Claude"
  | "Cohere"
  | "Voyage AI";
type Model = {
  id: string;
  provider: Provider;
  model: string;
  capability: "generation" | "embedding";
  dimension?: 768 | 1024 | 1536;
  method?: string;
};
export const models: Model[] = [
  {
    id: "gen:openai:gpt-4.1-mini",
    provider: "OpenAI",
    model: "gpt-4.1-mini",
    capability: "generation",
  },
  {
    id: "gen:gemini:gemini-3.5-flash",
    provider: "Google Gemini",
    model: "gemini-3.5-flash",
    capability: "generation",
  },
  {
    id: "gen:xai:grok-4.7",
    provider: "xAI Grok",
    model: "grok-4.7",
    capability: "generation",
  },
  {
    id: "gen:anthropic:claude-sonnet-4-6",
    provider: "Anthropic Claude",
    model: "claude-sonnet-4-6",
    capability: "generation",
  },
  {
    id: "embed:openai:text-embedding-3-small:1024:v1",
    provider: "OpenAI",
    model: "text-embedding-3-small",
    capability: "embedding",
    dimension: 1024,
    method: "Explicit float dimensions and standard text input",
  },
  {
    id: "embed:openai:text-embedding-3-small:1536:v1",
    provider: "OpenAI",
    model: "text-embedding-3-small",
    capability: "embedding",
    dimension: 1536,
    method: "Explicit float dimensions and standard text input",
  },
  {
    id: "embed:gemini:gemini-embedding-2:768:asymmetric-v1",
    provider: "Google Gemini",
    model: "gemini-embedding-2",
    capability: "embedding",
    dimension: 768,
    method: "Search-result query prefix and title/text document input",
  },
  {
    id: "embed:cohere:embed-v4.0:1024:retrieval-v1",
    provider: "Cohere",
    model: "embed-v4.0",
    capability: "embedding",
    dimension: 1024,
    method: "search_document and search_query inputs",
  },
  {
    id: "embed:voyage:voyage-4-lite:1024:retrieval-v1",
    provider: "Voyage AI",
    model: "voyage-4-lite",
    capability: "embedding",
    dimension: 1024,
    method: "document and query inputs",
  },
];
export function modelFor(id: string) {
  return models.find((model) => model.id === id);
}
