import { setTimeout as delay } from "node:timers/promises";
import { AppError } from "../errors";
import { modelFor } from "../models";
import { readSse } from "../sse";
import { rpc } from "./db";
import { unseal, type ProtectedKey } from "./security";

type Model = NonNullable<ReturnType<typeof modelFor>>;
type Usage = { inputTokens?: number; outputTokens?: number };
type Turn = { role: "user" | "assistant"; content: string };
type Generation = {
  system: string;
  turns: Turn[];
  maxTokens: number;
  signal: AbortSignal;
  onDelta: (delta: string) => void | Promise<void>;
};
type VectorDocument = { text: string; title?: string };

export function assertVector(
  vector: unknown,
  dimensions: number,
): asserts vector is number[] {
  if (
    !Array.isArray(vector) ||
    vector.length !== dimensions ||
    vector.some(
      (value) =>
        typeof value !== "number" ||
        !Number.isFinite(value) ||
        !Number.isFinite(Math.fround(value)),
    ) ||
    !vector.some((value) => Math.fround(value) !== 0)
  )
    throw new AppError("dimension_mismatch");
}
export function transient(error: unknown) {
  return (
    error instanceof AppError &&
    ["provider_timeout", "provider_unavailable", "fetch_failed"].includes(
      error.code,
    )
  );
}
export function requireModel(
  profile: string,
  capability?: Model["capability"],
) {
  const model = modelFor(profile);
  if (!model || (capability && model.capability !== capability))
    throw new AppError("models_required");
  return model;
}
export async function withCredential<T>(
  business: string,
  id: string,
  profile: string,
  call: (key: string) => Promise<T>,
  generation?: number,
) {
  const payload = await rpc<ProtectedKey | null>("rag_secret", {
    p_business: business,
    p_connection: id,
    p_generation: generation ?? null,
  });
  if (!payload) throw new AppError("connection_unavailable");
  const raw = await unseal(payload, business, id, profile).catch(() => {
    throw new AppError("connection_unavailable");
  });
  return call(raw);
}
const bearer = (key: string) => ({ Authorization: "Bearer " + key });
const google = (key: string) => ({ "x-goog-api-key": key });
const googleRoot = "https://generativelanguage.googleapis.com/v1beta/models/";
export function providerError(status: number, message = "") {
  if (status === 401) return new AppError("provider_credentials");
  if (status === 403 || status === 404) return new AppError("provider_model");
  if (status === 402 || status === 429) return new AppError("provider_quota");
  if (status === 408 || status === 504) return new AppError("provider_timeout");
  if (status >= 500) return new AppError("provider_unavailable");
  if (status === 400 && /key|auth/i.test(message))
    return new AppError("provider_credentials");
  if (status === 400 && /model|permission/i.test(message))
    return new AppError("provider_model");
  return new AppError("provider_response");
}
async function send(
  url: string,
  headers: Record<string, string>,
  payload: object,
  parent: AbortSignal,
  timeout: number,
) {
  for (let attempt = 0; ; attempt++) {
    const timer = AbortSignal.timeout(timeout);
    const signal = AbortSignal.any([parent, timer]);
    try {
      const response = await fetch(url, {
        method: "POST",
        headers: { ...headers, "Content-Type": "application/json" },
        body: JSON.stringify(payload),
        signal,
        redirect: "error",
        cache: "no-store",
      });
      if (response.ok) return response;
      const message =
        response.status === 400 ? (await response.text()).slice(0, 1200) : "";
      await response.body?.cancel().catch(() => undefined);
      throw providerError(response.status, message);
    } catch (error) {
      if (parent.aborted) throw new AppError("aborted");
      const safe =
        error instanceof AppError
          ? error
          : new AppError(
              timer.aborted ? "provider_timeout" : "provider_unavailable",
            );
      if (!transient(safe) || attempt >= 1) throw safe;
      await delay(250 + Math.random() * 250, undefined, {
        signal: parent,
      }).catch(() => {
        throw new AppError("aborted");
      });
    }
  }
}
async function responseJson<T>(response: Response): Promise<T> {
  try {
    return (await response.json()) as T;
  } catch {
    throw new AppError("provider_response");
  }
}
export async function embed(
  model: Model,
  key: string,
  inputs: VectorDocument[],
  query: boolean,
  signal: AbortSignal,
) {
  if (!model.dimension || !inputs.length || inputs.length > 16)
    throw new AppError("dimension_mismatch");
  const dimension = model.dimension;
  const texts = inputs.map(({ text }) => text);
  let vectors: unknown[];
  if (model.provider === "Google Gemini") {
    const resource = "models/" + model.model;
    const requests = inputs.map(({ text, title }) => ({
      model: resource,
      outputDimensionality: dimension,
      content: {
        parts: [
          {
            text: query
              ? "task: search result | query: " + text
              : "title: " + (title || "none") + " | text: " + text,
          },
        ],
      },
    }));
    const response = await send(
      googleRoot + model.model + ":batchEmbedContents",
      google(key),
      { requests },
      signal,
      15_000,
    );
    const data = await responseJson<{ embeddings?: { values: unknown }[] }>(
      response,
    );
    vectors = data.embeddings?.map((item) => item.values) ?? [];
  } else if (model.provider === "Cohere") {
    const response = await send(
      "https://api.cohere.com/v2/embed",
      bearer(key),
      {
        model: model.model,
        texts,
        input_type: query ? "search_query" : "search_document",
        output_dimension: dimension,
        embedding_types: ["float"],
        truncate: "NONE",
      },
      signal,
      15_000,
    );
    vectors =
      (await responseJson<{ embeddings?: { float?: unknown[] } }>(response))
        .embeddings?.float ?? [];
  } else {
    const openai = model.provider === "OpenAI";
    const response = await send(
      openai
        ? "https://api.openai.com/v1/embeddings"
        : "https://api.voyageai.com/v1/embeddings",
      bearer(key),
      {
        model: model.model,
        input: texts,
        ...(openai
          ? { dimensions: dimension, encoding_format: "float" }
          : {
              input_type: query ? "query" : "document",
              output_dimension: dimension,
              output_dtype: "float",
              truncation: false,
            }),
      },
      signal,
      15_000,
    );
    const data = await responseJson<{
      data?: { embedding: unknown; index: number }[];
    }>(response);
    const items = data.data?.sort((a, b) => a.index - b.index) ?? [];
    if (items.some((item, index) => item.index !== index))
      throw new AppError("provider_response");
    vectors = items.map((item) => item.embedding);
  }
  if (!Array.isArray(vectors) || vectors.length !== inputs.length)
    throw new AppError("dimension_mismatch");
  return vectors.map((vector) => {
    assertVector(vector, dimension);
    return vector;
  });
}

type UpstreamEvent = {
  type?: string;
  delta?: string | { text?: string };
  response?: { usage?: { input_tokens?: number; output_tokens?: number } };
  message?: { usage?: { input_tokens?: number } };
  usage?: { input_tokens?: number; output_tokens?: number };
  usageMetadata?: {
    promptTokenCount?: number;
    candidatesTokenCount?: number;
    thoughtsTokenCount?: number;
  };
  candidates?: {
    content?: { parts?: { text?: string; thought?: boolean }[] };
    finishReason?: string;
  }[];
  error?: unknown;
};

export async function generate(model: Model, key: string, options: Generation) {
  const { turns, system, maxTokens, signal, onDelta } = options;
  let response: Response;
  const isGoogle = model.provider === "Google Gemini";
  const isClaude = model.provider === "Anthropic Claude";
  if (isGoogle) {
    response = await send(
      googleRoot + model.model + ":streamGenerateContent?alt=sse",
      google(key),
      {
        systemInstruction: { parts: [{ text: system }] },
        contents: turns.map(({ role, content }) => ({
          role: role === "assistant" ? "model" : "user",
          parts: [{ text: content }],
        })),
        generationConfig: { maxOutputTokens: maxTokens },
      },
      signal,
      75_000,
    );
  } else if (isClaude) {
    response = await send(
      "https://api.anthropic.com/v1/messages",
      { "x-api-key": key, "anthropic-version": "2023-06-01" },
      {
        model: model.model,
        system,
        messages: turns,
        max_tokens: maxTokens,
        stream: true,
      },
      signal,
      75_000,
    );
  } else {
    const isGrok = model.provider === "xAI Grok";
    response = await send(
      isGrok
        ? "https://api.x.ai/v1/responses"
        : "https://api.openai.com/v1/responses",
      bearer(key),
      {
        model: model.model,
        input: [{ role: "system", content: system }, ...turns],
        store: false,
        stream: true,
        max_output_tokens: isGrok ? maxTokens + 384 : maxTokens,
        ...(isGrok ? { reasoning: { effort: "low" } } : {}),
      },
      signal,
      75_000,
    );
  }
  if (
    !response.body ||
    !response.headers.get("content-type")?.includes("text/event-stream")
  )
    throw new AppError("provider_response");
  const usage: Usage = {};
  let complete = false;
  try {
    for await (const chunk of readSse(response.body)) {
      if (chunk.data === "[DONE]") break;
      const event = JSON.parse(chunk.data) as UpstreamEvent;
      if (
        event.error ||
        event.type === "response.failed" ||
        event.type === "error"
      )
        throw new AppError("provider_response");
      if (isGoogle) {
        const candidate = event.candidates?.[0];
        const content = candidate?.content?.parts
          ?.filter((part) => !part.thought)
          .map((part) => part.text ?? "")
          .join("");
        if (content) await onDelta(content);
        if (candidate?.finishReason)
          complete = ["STOP", "MAX_TOKENS"].includes(candidate.finishReason);
        if (event.usageMetadata) {
          usage.inputTokens = event.usageMetadata.promptTokenCount;
          usage.outputTokens =
            (event.usageMetadata.candidatesTokenCount ?? 0) +
            (event.usageMetadata.thoughtsTokenCount ?? 0);
        }
      } else if (isClaude) {
        if (
          event.type === "content_block_delta" &&
          typeof event.delta === "object" &&
          event.delta.text
        )
          await onDelta(event.delta.text);
        if (event.type === "message_start")
          usage.inputTokens = event.message?.usage?.input_tokens;
        if (event.type === "message_delta")
          usage.outputTokens = event.usage?.output_tokens;
        if (event.type === "message_stop") complete = true;
      } else {
        if (
          event.type === "response.output_text.delta" &&
          typeof event.delta === "string"
        )
          await onDelta(event.delta);
        if (
          event.type === "response.completed" ||
          event.type === "response.incomplete"
        ) {
          complete = true;
          usage.inputTokens = event.response?.usage?.input_tokens;
          usage.outputTokens = event.response?.usage?.output_tokens;
        }
      }
    }
  } catch (error) {
    if (error instanceof AppError) throw error;
    if (signal.aborted) throw new AppError("aborted");
    if (
      error instanceof Error &&
      ["TimeoutError", "AbortError"].includes(error.name)
    )
      throw new AppError("provider_timeout");
    throw new AppError("provider_response");
  }
  if (!complete) throw new AppError("provider_response");
  return usage;
}
export async function testKey(model: Model, key: string, signal: AbortSignal) {
  if (model.capability === "embedding")
    await embed(model, key, [{ text: "Connection check" }], true, signal);
  else
    await generate(model, key, {
      system: "Reply with OK.",
      turns: [{ role: "user", content: "Connection check." }],
      maxTokens: 64,
      signal,
      onDelta: () => {},
    });
}
