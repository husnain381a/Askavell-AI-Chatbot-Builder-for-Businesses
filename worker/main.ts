import { hostname } from "node:os";
import { setTimeout as wait } from "node:timers/promises";
import { db, rpc } from "../lib/server/db";
import { checkRuntime } from "../lib/server/env";
import { safeError } from "../lib/errors";
import { processClaim, type Claim } from "./indexing";

const stop = new AbortController();
for (const event of ["SIGTERM", "SIGINT"] as const)
  process.once(event, () => stop.abort());
checkRuntime();
const worker = hostname() + "-" + process.pid;
const poll = Math.max(
  250,
  Math.min(10_000, Number(process.env.WORKER_POLL_MS) || 1500),
);
console.info("RAG ingestion worker started.");
let nextMaintenance = 0;
while (!stop.signal.aborted) {
  try {
    if (Date.now() >= nextMaintenance) {
      const pending = await rpc<string[]>("rag_maintenance", {
        p_worker: worker,
      });
      if (pending.length) {
        const { error } = await db()
          .storage.from("rag-sources")
          .remove(pending);
        if (!error)
          await rpc("rag_maintenance", { p_worker: worker, p_purged: pending });
      }
      nextMaintenance = Date.now() + 30_000;
    }
    const job = await rpc<Claim | null>("rag_job", { p_action: "claim" });
    if (job) {
      await processClaim(job, stop.signal);
      continue;
    }
  } catch (error) {
    console.error("Worker operation failed", safeError(error).code);
  }
  await wait(poll, undefined, { signal: stop.signal }).catch(() => undefined);
}
