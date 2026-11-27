import { createHash } from "node:crypto";
import { Worker } from "node:worker_threads";
import { getEncoding } from "js-tiktoken";
import { AppError } from "../lib/errors";
import { db, rpc } from "../lib/server/db";
import { getPage, webTarget } from "../lib/server/public-web";
import {
  embed,
  requireModel,
  transient,
  withCredential,
} from "../lib/server/providers";

export type Segment = { body: string; page?: number; heading?: string };
type Extracted = { sections: Segment[]; pages: number; title?: string; canonical?: string };
type Job = {
  id: string;
  business_id: string;
  source_id: string;
  revision: number;
  connection_id: string;
  connection_generation: number;
  lease: string;
};
type Source = {
  id: string;
  kind: string;
  title: string;
  url: string | null;
  body: string | null;
  object_path: string | null;
};
export type Claim = {
  job: Job;
  source: Source;
  profile: string;
  messageId: string;
  readyFingerprint: string | null;
};
const codec = getEncoding("cl100k_base");
const configuredSize = Number.parseInt(process.env.CHUNK_TOKENS ?? "", 10);
const configuredOverlap = Number.parseInt(process.env.CHUNK_OVERLAP ?? "", 10);
const size = Math.max(200, Math.min(800, configuredSize || 600));
const overlap = Math.max(0, Math.min(size - 100, Number.isNaN(configuredOverlap) ? 100 : configuredOverlap));
const hash = (value: string) =>
  createHash("sha256").update(value).digest("hex");
export function stableChunkId(source: string, revision: number, index: number) {
  const raw = hash([source, revision, index].join(":"));
  return [
    raw.slice(0, 8),
    raw.slice(8, 12),
    "5" + raw.slice(13, 16),
    "8" + raw.slice(17, 20),
    raw.slice(20, 32),
  ].join("-");
}
export function chunkSegments(segments: Segment[], max = 600, overlap = 100) {
  const groups: Segment[] = [];
  for (const section of segments) {
    const body = section.body.trim();
    if (!body) continue;
    const tail = groups.at(-1);
    if (
      tail &&
      tail.page === section.page &&
      tail.heading === section.heading &&
      tail.body.length + body.length <= 3200
    ) {
      tail.body += "\n\n" + body;
    } else groups.push({ ...section, body });
  }
  return groups.flatMap((segment) => {
    const tokens = codec.encode(segment.body, [], []);
    const chunks: Segment[] = [];
    for (let start = 0; start < tokens.length; start += max - overlap) {
      const body = codec.decode(tokens.slice(start, start + max)).trim();
      if (body) chunks.push({ ...segment, body });
      if (start + max >= tokens.length) break;
    }
    return chunks;
  });
}
export function parseIsolated(
  kind: string,
  input: Uint8Array | string,
  signal: AbortSignal,
) {
  return new Promise<Extracted>((resolve, reject) => {
    const worker = new Worker(new URL("./file-parser.mjs", import.meta.url), {
      workerData: { kind, input },
      resourceLimits: {
        maxOldGenerationSizeMb: 192,
        maxYoungGenerationSizeMb: 32,
        stackSizeMb: 4,
      },
      execArgv: [],
    });
    const stop = AbortSignal.any([signal, AbortSignal.timeout(18_000)]);
    const abort = () => {
      void worker.terminate();
      reject(new AppError(signal.aborted ? "aborted" : "invalid_file"));
    };
    stop.addEventListener("abort", abort, { once: true });
    if (stop.aborted) abort();
    worker.once(
      "message",
      (payload: { result?: Extracted; error?: string }) => {
        stop.removeEventListener("abort", abort);
        void worker.terminate();
        if (payload.result) resolve(payload.result);
        else {
          const error = new AppError(payload.error ?? "invalid_file");
          reject(
            error.code === "unexpected" ? new AppError("invalid_file") : error,
          );
        }
      },
    );
    worker.once("error", () => {
      stop.removeEventListener("abort", abort);
      reject(new AppError("invalid_file"));
    });
    worker.once("exit", () => {
      stop.removeEventListener("abort", abort);
      reject(new AppError("invalid_file"));
    });
  });
}
async function extract(
  source: Source,
  signal: AbortSignal,
): Promise<Extracted & { canonicalUrl?: string }> {
  if (source.kind === "text" || source.kind === "qa") {
    const sections = (source.body ?? "")
      .split(/\n{2,}/)
      .map((body) => ({ body }));
    return { sections, pages: 1 };
  }
  if (source.kind === "url" && source.url) {
    const page = await getPage(source.url, signal);
    const { canonical, ...extracted } = await parseIsolated("html", page.text, signal);
    let canonicalUrl = page.url.href;
    if (canonical) {
      try { canonicalUrl = webTarget(new URL(canonical, page.url).href, page.url.origin).href; }
      catch { /* Keep the successfully fetched URL when the declared canonical falls outside the scope. */ }
    }
    return { ...extracted, canonicalUrl };
  }
  if (!source.object_path) throw new AppError("upload_missing");
  const { data, error } = await db()
    .storage.from("rag-sources")
    .download(source.object_path);
  if (error || !data) throw new AppError("upload_missing");
  return parseIsolated(
    source.kind,
    new Uint8Array(await data.arrayBuffer()),
    signal,
  );
}
export async function processClaim(claim: Claim, shutdown: AbortSignal) {
  const { job, source, profile, messageId, readyFingerprint } = claim;
  const controller = new AbortController();
  const signal = AbortSignal.any([
    shutdown,
    controller.signal,
    AbortSignal.timeout(110_000),
  ]);
  const call = <T>(action: string, data: Record<string, unknown> = {}) =>
    rpc<T>("rag_job", {
      p_action: action,
      p_job: job.id,
      p_lease: job.lease,
      p_data: { ...data, messageId },
    });
  let progress = 8;
  let pending: Promise<void> | null = null;
  const heartbeat = () => {
    pending ??= call("heartbeat", { progress })
      .then((result) => {
        if (result === null) controller.abort();
      })
      .catch(() => controller.abort())
      .finally(() => {
        pending = null;
      });
    return pending;
  };
  const ticker = setInterval(() => {
    void heartbeat();
  }, 6500);
  try {
    const model = requireModel(profile, "embedding");
    const data = await extract(source, signal);
    const chunks = chunkSegments(data.sections, size, overlap);
    if (!chunks.length) throw new AppError("empty_content");
    if (chunks.length > 220) throw new AppError("chunk_limit");
    const fingerprint = hash(
      JSON.stringify({
        format: 1,
        profile,
        size,
        overlap,
        title: data.title || source.title,
        data,
      }),
    );
    if (readyFingerprint === fingerprint) {
      await call("complete", {
        profile,
        dimension: model.dimension,
        fingerprint,
        pages: data.pages,
        chunks: [],
      });
      return;
    }
    const embeddings: number[][] = [];
    for (let start = 0; start < chunks.length; start += 12) {
      signal.throwIfAborted();
      progress = 20 + Math.floor((start / chunks.length) * 65);
      await heartbeat();
      signal.throwIfAborted();
      const batch = chunks
        .slice(start, start + 12)
        .map(({ body, heading }) => ({
          text: body,
          title: heading || data.title || source.title,
        }));
      embeddings.push(
        ...(await withCredential(
          job.business_id,
          job.connection_id,
          profile,
          (key) => embed(model, key, batch, false, signal),
          job.connection_generation,
        )),
      );
    }
    progress = 92;
    await heartbeat();
    signal.throwIfAborted();
    await call("complete", {
      profile,
      dimension: model.dimension,
      fingerprint,
      pages: data.pages,
      canonicalUrl: data.canonicalUrl,
      extractedTitle: data.title?.slice(0, 250),
      chunks: chunks.map((chunk, ordinal) => ({
        ...chunk,
        ordinal,
        id: stableChunkId(source.id, job.revision, ordinal),
        embedding: JSON.stringify(embeddings[ordinal]),
      })),
    });
  } catch (error) {
    if (!shutdown.aborted && !controller.signal.aborted) {
      const code =
        error instanceof AppError
          ? error.code
          : signal.aborted
            ? "provider_timeout"
            : "unexpected";
      await call("fail", {
        code,
        retry: transient(error) || code === "provider_timeout",
      });
    }
  } finally {
    clearInterval(ticker);
  }
}
