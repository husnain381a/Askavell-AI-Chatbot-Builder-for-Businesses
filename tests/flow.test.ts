import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { POST as backendChat } from "../app/api/v1/bots/[botId]/chat/route";
import { POST as issueWidget } from "../app/api/widget/session/route";
import { POST as widgetChat } from "../app/api/widget/chat/route";
import { readSse } from "../lib/sse";
import { digest, seal } from "../lib/server/security";
import { defaultBot } from "../lib/validation";
import { processClaim, type Claim } from "../worker/indexing";
import { openDatabase } from "./database-harness";

test("JSON and SSE entry points share grounded mixed-provider RAG and tenant policies", async (t) => {
  const db = await openDatabase();
  const origin = "http://localhost:3010";
  const host = "https://support.fixture.test";
  const dbOrigin = "https://db.fixture.test";
  process.env.APP_ORIGIN = origin;
  process.env.RAG_ENV = "development";
  process.env.SUPABASE_URL = dbOrigin;
  process.env.SUPABASE_PUBLISHABLE_KEY = "fixture-publishable";
  process.env.SUPABASE_SERVICE_ROLE_KEY = "fixture-service";
  process.env.LOCAL_ENCRYPTION_KEY = Buffer.alloc(32, 13).toString("base64");
  process.env.SESSION_SIGNING_KEY = Buffer.alloc(32, 17).toString("base64");
  const query = async <T>(sql: string, params: unknown[] = []) =>
    (await db.query<{ result: T }>(sql, params)).rows[0].result;
  const workspace = (
    actor: string,
    business: string | null,
    action: string,
    data: object = {},
  ) =>
    query<{ id: string }>("select public.rag_workspace($1,$2,$3,$4) result", [
      actor,
      business,
      action,
      data,
    ]);
  const user = randomUUID();
  const gen = "gen:xai:grok-4.7";
  const emb = "embed:openai:text-embedding-3-small:1024:v1";
  const generationId = randomUUID();
  const embeddingId = randomUUID();
  const apiKey = "rag_" + "A".repeat(43);
  let grokCalls = 0;
  let embeddingCalls = 0;
  let quota = false;
  const trustedEvidence =
    "Unused items may be returned within 30 days of delivery.";
  const matchVector = [1, ...Array(1023).fill(0)];
  const noMatchVector = [0, 1, ...Array(1022).fill(0)];

  t.mock.method(
    globalThis,
    "fetch",
    async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = new URL(input instanceof Request ? input.url : String(input));
      if (url.origin === dbOrigin) {
        const payload = init?.body ? JSON.parse(String(init.body)) : {};
        try {
          if (url.pathname.endsWith("/rag_runtime"))
            return Response.json(
              await query("select public.rag_runtime($1,$2) result", [
                payload.p_action,
                payload.p_data,
              ]),
            );
          if (url.pathname.endsWith("/rag_secret"))
            return Response.json(
              await query("select public.rag_secret($1,$2,$3) result", [
                payload.p_business,
                payload.p_connection,
                payload.p_generation,
              ]),
            );
          if (url.pathname.endsWith("/rag_job"))
            return Response.json(
              await query("select public.rag_job($1,$2,$3,$4) result", [
                payload.p_action, payload.p_job, payload.p_lease, payload.p_data,
              ]),
            );
          if (url.pathname.endsWith("/connections")) {
            const tenant = url.searchParams.get("business_id")?.slice(3);
            const ids =
              url.searchParams
                .get("id")
                ?.replace(/^in\.\(|\)$/g, "")
                .split(",") ?? [];
            return Response.json(
              (
                await db.query(
                  "select id,profile,generation from public.connections where business_id=$1 and id=any($2::uuid[]) and state='verified'",
                  [tenant, ids],
                )
              ).rows,
            );
          }
          throw new Error("Unexpected database URL");
        } catch (error) {
          const issue = error as Error & { code?: string };
          return Response.json(
            { message: issue.message, code: issue.code },
            { status: 400 },
          );
        }
      }
      const headers = new Headers(init?.headers);
      const body = JSON.parse(String(init?.body));
      if (url.hostname === "api.openai.com") {
        assert.equal(headers.get("authorization"), "Bearer fixture-openai-key");
        assert.equal(body.dimensions, 1024);
        embeddingCalls++;
        if (quota)
          return Response.json(
            { error: { message: "internal quota detail" } },
            { status: 429 },
          );
        return Response.json({
          data: [
            {
              index: 0,
              embedding: body.input[0].includes("astronomy")
                ? noMatchVector
                : matchVector,
            },
          ],
        });
      }
      if (url.hostname === "api.x.ai") {
        assert.equal(headers.get("authorization"), "Bearer fixture-grok-key");
        assert.ok(JSON.stringify(body.input).includes(trustedEvidence));
        assert.ok(!JSON.stringify(body.input).includes("Private escalations"));
        grokCalls++;
        return new Response(
          'data: {"type":"response.output_text.delta","delta":"Unused items can be returned within 30 days. [[1]]"}\n\n' +
            'data: {"type":"response.completed","response":{"usage":{"input_tokens":22,"output_tokens":8}}}\n\n',
          { headers: { "Content-Type": "text/event-stream" } },
        );
      }
      throw new Error("Unexpected upstream origin");
    },
  );
  try {
    await db.query(
      "insert into auth.users values($1,'test@fixture.test',now())",
      [user],
    );
    const { id: business } = await workspace(user, null, "apply", {
      name: "Support fixture",
      website: "",
      contact: "Test",
      industry: "Retail",
      description: "Local test data.",
    });
    await query("select public.rag_bootstrap_admin($1) result", [
      "test@fixture.test",
    ]);
    await query("select public.rag_admin($1,'approve',$2) result", [
      user,
      business,
    ]);
    for (const [id, profile, key] of [
      [generationId, gen, "fixture-grok-key"],
      [embeddingId, emb, "fixture-openai-key"],
    ]) {
      await workspace(user, business, "connection_save", {
        newId: id,
        profile,
        label: "Fixture",
        masked: "•••• test",
        payload: await seal(key, business, id, profile),
      });
    }
    const { id: sourceId } = await workspace(user, business, "source_create", {
      kind: "qa",
      title: "Returns policy",
      body: trustedEvidence,
      connectionId: embeddingId,
    });
    await workspace(user, business, "source_edit", {
      id: sourceId,
      title: "Returns policy",
      exposure: "visitor",
    });
    const { id: privateSource } = await workspace(
      user,
      business,
      "source_create",
      {
        kind: "text",
        title: "Private escalation",
        body: "Private escalations",
        connectionId: embeddingId,
      },
    );
    for (const source of [sourceId, privateSource]) {
      const claimed = await query<Claim>("select public.rag_job('claim') result");
      assert.equal(claimed.source.id, source);
      await processClaim(claimed,new AbortController().signal);
      assert.equal(await query("select state result from public.jobs where id=$1",[claimed.job.id]),"ready");
    }
    const config = { ...defaultBot("Support"), generationId, embeddingId };
    const { id: botId } = await workspace(user, business, "bot_create", {
      name: "Support",
      config,
    });
    await workspace(user, business, "bot_save", {
      id: botId,
      config,
      sourceIds: [sourceId, privateSource],
    });
    await workspace(user, business, "integration_save", {
      id: botId,
      origins: [host],
      scheduledPublish: false,
    });
    await workspace(user, business, "publish", { id: botId });
    const { id: keyId } = await workspace(user, business, "key_create", {
      id: botId,
      label: "Backend",
      masked: "rag_••••",
      scope: "visitor",
      digest: digest(apiKey),
    });
    const widgetId = await query<string>(
      "select widget_id result from public.bots where id=$1",
      [botId],
    );
    const params = Promise.resolve({ botId });
    function backend(
      body: unknown,
      key = apiKey,
      extra: Record<string, string> = {},
    ) {
      return backendChat(
        new Request(origin + "/api/v1/bots/" + botId + "/chat", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: "Bearer " + key,
            ...extra,
          },
          body: JSON.stringify(body),
        }),
        { params },
      );
    }
    const answered = await backend(
      { message: "How long can I return an order?" },
      apiKey,
      { "Idempotency-Key": "fixture-request-1" },
    );
    assert.equal(answered.status, 200);
    const answer = await answered.json();
    assert.equal(answer.outcome, "answered");
    assert.equal(
      answer.answer,
      "Unused items can be returned within 30 days. [1]",
    );
    assert.deepEqual(answer.citations, [{ id: 1, title: "Returns policy" }]);
    assert.equal(answer.usage.outputTokens, 8);
    assert.ok(answered.headers.get("X-RateLimit-Limit"));
    assert.equal(
      (
        await backend({ message: "How long can I return an order?" }, apiKey, {
          "Idempotency-Key": "fixture-request-1",
        })
      ).status,
      409,
    );
    assert.equal(grokCalls, 1);
    const fallback = await backend({
      message: "Tell me some astronomy.",
      sessionId: answer.sessionId,
    });
    assert.equal((await fallback.json()).outcome, "fallback");
    assert.equal(grokCalls, 1);
    assert.equal(embeddingCalls, 4);
    const grant = await issueWidget(
      new Request(origin + "/api/widget/session", {
        method: "POST",
        headers: { "Content-Type": "application/json", Origin: origin },
        body: JSON.stringify({ widgetId, parentOrigin: host }),
      }),
    );
    assert.equal(grant.status, 200);
    const { token } = await grant.json();
    const visitor = await widgetChat(
      new Request(origin + "/api/widget/chat", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Origin: origin,
          Authorization: "Bearer " + token,
        },
        body: JSON.stringify({
          message: "How long can I return an order?",
          stream: true,
        }),
      }),
    );
    assert.equal(visitor.status, 200);
    assert.match(
      visitor.headers.get("Content-Type") ?? "",
      /text\/event-stream/,
    );
    const events = [];
    if (!visitor.body) throw Error("Missing body");
    for await (const event of readSse(visitor.body)) events.push(event);
    assert.deepEqual(
      events.map(({ event }) => event),
      ["metadata", "delta", "citations", "usage", "complete"],
    );
    assert.equal(JSON.parse(events.at(-1)!.data).outcome, "answered");
    assert.equal(
      (await backend({ message: "Hi" }, "rag_" + "B".repeat(43))).status,
      404,
    );
    assert.equal((await backend({ message: "x".repeat(20_000) })).status, 413);
    quota = true;
    const limited = await backend({ message: "Returns?" });
    assert.equal(limited.status, 429);
    const detail = await limited.text();
    assert.match(detail, /provider_quota/);
    assert.doesNotMatch(detail, /internal quota detail/);
    await workspace(user, business, "key_revoke", { id: botId, keyId });
    assert.equal((await backend({ message: "Returns?" })).status, 404);
  } finally {
    await db.close();
  }
});
