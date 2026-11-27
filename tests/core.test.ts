import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { readFile } from "node:fs/promises";
import {
  embed,
  generate,
  requireModel,
  assertVector,
  providerError,
} from "../lib/server/providers";
import { isPublicAddress, webTarget } from "../lib/server/public-web";
import { readVisitor, seal, signVisitor, unseal } from "../lib/server/security";
import { selectCitations } from "../lib/server/chat";
import { readSse } from "../lib/sse";
import {
  chunkSegments,
  parseIsolated,
  stableChunkId,
} from "../worker/indexing";

const signal = new AbortController().signal;

test("vectors reject wrong dimensions, zero norms and non-finite float4", () => {
  assert.throws(() => assertVector([1], 768), /incompatible/);
  for (const invalid of [[0], [NaN], [Infinity], [1e100], [1e-100]])
    assert.throws(() => assertVector(invalid, 1), /incompatible/);
  assert.doesNotThrow(() => assertVector([0, 1], 2));
});
test("public fetch policy blocks nonpublic and out-of-scope destinations", () => {
  for (const address of [
    "127.0.0.1",
    "0.0.0.0",
    "100.100.100.200",
    "192.0.2.1",
    "169.254.169.254",
    "::1",
    "::ffff:127.0.0.1",
    "fe80::a",
    "2001:db8::5",
  ])
    assert.equal(isPublicAddress(address), false, address);
  for (const address of ["8.8.8.8", "2606:4700:4700::1111"])
    assert.equal(isPublicAddress(address), true, address);
  for (const target of [
    "file:///etc/hosts",
    "http://127.0.0.1/",
    "http://a.example:8080/",
    "http://someone:secret@your-domain.com/",
    "http://internal/",
  ])
    assert.throws(() => webTarget(target), /outside/);
  assert.throws(
    () => webTarget("https://another-host.com/", "https://a-host.com"),
    /outside/,
  );
  assert.equal(
    webTarget("https://www.example.com/page#hash").href,
    "https://www.example.com/page",
  );
});
test("credential and widget seals bind their tenant/profile and reject tampering", async () => {
  process.env.APP_ORIGIN = "http://localhost:3000";
  process.env.SESSION_SIGNING_KEY = Buffer.alloc(32, 23).toString("base64");
  process.env.LOCAL_ENCRYPTION_KEY = Buffer.alloc(32, 17).toString("base64");
  const payload = await seal(
    "test-only-value",
    "tenant-1",
    "connection-1",
    "embed-profile",
  );
  assert.equal(
    await unseal(payload, "tenant-1", "connection-1", "embed-profile"),
    "test-only-value",
  );
  await assert.rejects(
    unseal(payload, "tenant-2", "connection-1", "embed-profile"),
  );
  await assert.rejects(
    unseal(payload, "tenant-1", "connection-2", "embed-profile"),
  );
  const token = {
    botId: randomUUID(),
    widgetId: randomUUID(),
    caller: randomUUID(),
    origin: "https://site.org",
    epoch: 2,
    integrationEpoch: 4,
    expires: Date.now() + 100_000,
  };
  const signed = signVisitor(token);
  assert.deepEqual(readVisitor(signed), token);
  assert.throws(() => readVisitor("A" + signed), /unavailable/);
  assert.throws(
    () => readVisitor(signVisitor({ ...token, expires: 0 })),
    /unavailable/,
  );
});
test("provider adapters use scoped official requests and normalize SSE/embedding responses", async (t) => {
  const profile = "embed:openai:text-embedding-3-small:1024:v1";
  const requests: {
    url: string;
    payload: Record<string, unknown>;
    headers: Headers;
  }[] = [];
  t.mock.method(
    globalThis,
    "fetch",
    async (url: URL | string, options: RequestInit) => {
      const payload = JSON.parse(String(options.body));
      const headers = new Headers(options.headers);
      requests.push({ url: String(url), payload, headers });
      if (String(url).includes("api.x.ai")) {
        return new Response(
          'data: {"type":"response.output_text.delta","delta":"Returns within 30 days. [[1]]"}\n\n' +
            'data: {"type":"response.completed","response":{"usage":{"input_tokens":21,"output_tokens":8}}}\n\n',
          { headers: { "Content-Type": "text/event-stream" } },
        );
      }
      if (String(url).includes("googleapis")) {
        return Response.json({
          embeddings: [{ values: [1, ...Array(767).fill(0)] }],
        });
      }
      if (String(url).includes("cohere")) {
        return Response.json({
          embeddings: { float: [[1, ...Array(1023).fill(0)]] },
        });
      }
      return Response.json({
        data: [{ index: 0, embedding: [1, ...Array(1023).fill(0)] }],
      });
    },
  );
  assert.equal(
    (
      await embed(
        requireModel(profile),
        "openai-fixture",
        [{ text: "returns" }],
        true,
        signal,
      )
    )[0].length,
    1024,
  );
  assert.equal(
    requests[0].headers.get("Authorization"),
    "Bearer openai-fixture",
  );
  assert.equal(requests[0].payload.dimensions, 1024);
  const chunks: string[] = [];
  const usage = await generate(
    requireModel("gen:xai:grok-4.7"),
    "grok-fixture",
    {
      system: "Policy",
      turns: [{ role: "user", content: "Returns?" }],
      maxTokens: 100,
      signal,
      onDelta: (delta) => {
        chunks.push(delta);
      },
    },
  );
  assert.equal(chunks.join(""), "Returns within 30 days. [[1]]");
  assert.deepEqual(usage, { inputTokens: 21, outputTokens: 8 });
  assert.equal(requests[1].headers.get("Authorization"), "Bearer grok-fixture");
  assert.equal(requests[1].payload.store, false);
  await embed(
    requireModel("embed:gemini:gemini-embedding-2:768:asymmetric-v1"),
    "gemini-fixture",
    [{ text: "returns" }],
    true,
    signal,
  );
  assert.match(
    JSON.stringify(requests[2].payload),
    /task: search result \| query: returns/,
  );
  await embed(
    requireModel("embed:cohere:embed-v4.0:1024:retrieval-v1"),
    "cohere-fixture",
    [{ text: "terms" }],
    false,
    signal,
  );
  assert.equal(requests[3].payload.input_type, "search_document");
  await embed(
    requireModel("embed:voyage:voyage-4-lite:1024:retrieval-v1"),
    "voyage-fixture",
    [{ text: "terms" }],
    true,
    signal,
  );
  assert.equal(requests[4].payload.input_type, "query");
  for (const [status, code] of [
    [401, "provider_credentials"],
    [403, "provider_model"],
    [429, "provider_quota"],
    [502, "provider_unavailable"],
  ]) {
    assert.equal(providerError(Number(status)).code, code);
  }
});
test("file parsing preserves CSV context, headings and page boundaries", async () => {
  const csv = await parseIsolated(
    "csv",
    Buffer.from('Item,Policy\n"Chair, blue",30 days\nTable,14 days'),
    signal,
  );
  assert.deepEqual(csv.sections[0], {
    body: "Item: Chair, blue | Policy: 30 days",
    heading: "CSV row 2",
  });
  const html = await parseIsolated(
    "html",
    "<title>Returns</title><nav>Menu</nav><main><h1>Returns</h1><p>Return within 30 days.</p><script>alert(1)</script></main>",
    signal,
  );
  assert.equal(html.title, "Returns");
  assert.equal(html.sections[1].heading, "Returns");
  assert.ok(!html.sections.some(({ body }) => /Menu|alert/.test(body)));
  await assert.rejects(
    parseIsolated("pdf", Buffer.from("not a pdf"), signal),
    /format/,
  );
  await assert.rejects(
    parseIsolated("docx", Buffer.from("not a document"), signal),
    /format/,
  );
  const result = chunkSegments([
    { body: "Return within 30 days.", page: 1 },
    { body: "Exchanges.", page: 2 },
  ]);
  assert.deepEqual(
    result.map(({ page }) => page),
    [1, 2],
  );
  assert.equal(stableChunkId("source", 1, 9), stableChunkId("source", 1, 9));
  assert.notEqual(stableChunkId("source", 1, 9), stableChunkId("source", 2, 9));
});
test("text PDF and DOCX fixtures extract real content", async () => {
  const [pdf, docx] = await Promise.all([
    readFile(new URL("../fixtures/returns.pdf", import.meta.url)).then((data) =>
      parseIsolated("pdf", data, signal),
    ),
    readFile(new URL("../fixtures/returns.docx", import.meta.url)).then(
      (data) => parseIsolated("docx", data, signal),
    ),
  ]);
  assert.equal(pdf.pages, 2);
  assert.match(pdf.sections[0].body, /within 30 days/);
  assert.equal(pdf.sections[1].page, 2);
  assert.ok(
    docx.sections.some((section) => section.body.includes("within 30 days")),
  );
});
test("citations reject fabricated IDs and unsafe links", () => {
  const match = {
    id: "1",
    title: "Returns",
    body: "30 days",
    page: 1,
    heading: null,
    score: 0.8,
    url: "javascript:alert(1)",
  };
  const { citations, answer } = selectCitations("Answer [[1]] [[2]]", [match]);
  assert.equal(answer, "Answer [1]");
  assert.deepEqual(citations, [
    { id: 1, title: "Returns", page: 1, url: undefined },
  ]);
});
test("stream decoder handles split SSE frames and preserves event order", async () => {
  const encoder = new TextEncoder();
  const data = new ReadableStream({
    start(controller) {
      for (const part of [
        "event: del",
        "ta\r\n",
        "data: one\r\n\r\nevent: complete\n",
        "data: two\n\n",
      ])
        controller.enqueue(encoder.encode(part));
      controller.close();
    },
  });
  const messages = [];
  for await (const item of readSse(data)) messages.push(item);
  assert.deepEqual(messages, [
    { event: "delta", data: "one" },
    { event: "complete", data: "two" },
  ]);
});
