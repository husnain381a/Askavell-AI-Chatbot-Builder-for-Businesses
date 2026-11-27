import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { defaultBot } from "../lib/validation";
import { openDatabase } from "./database-harness";

const genProfile = "gen:xai:grok-4.7";
const embedProfile = "embed:openai:text-embedding-3-small:1024:v1";
const vector = JSON.stringify([1, ...Array(1023).fill(0)]);
type Tenant = { id: string };
type Change = { id: string };
type Claim = {
  messageId: string;
  profile: string;
  job: { id: string; lease: string; source_id: string };
};
type Scope = {
  caller: string;
  releaseId: string | null;
  epoch: number;
  integrationEpoch: number;
  draftFingerprint: string;
  profile: string;
};
type Turn = { slot: string; sessionId: string; history: unknown[] };

test("tenant approval, queues, releases, retrieval, sessions and revocation in PostgreSQL", async () => {
  const db = await openDatabase();
  const exec = async <T>(statement: string, args: unknown[] = []) =>
    (await db.query<{ value: T }>(statement, args)).rows[0]?.value;
  const w = <T = unknown>(
    actor: string,
    business: string | null,
    action: string,
    data: unknown = {},
  ) =>
    exec<T>("select public.rag_workspace($1,$2,$3,$4) value", [
      actor,
      business,
      action,
      data,
    ]);
  const a = <T = unknown>(
    actor: string,
    action: string,
    business: string | null,
    data: unknown = {},
  ) =>
    exec<T>("select public.rag_admin($1,$2,$3,$4) value", [
      actor,
      action,
      business,
      data,
    ]);
  const r = <T = unknown>(action: string, data: unknown = {}) =>
    exec<T>("select public.rag_runtime($1,$2) value", [action, data]);
  const job = <T = unknown>(
    action: string,
    claim?: Claim,
    data: Record<string, unknown> = {},
  ) =>
    exec<T>("select public.rag_job($1,$2,$3,$4) value", [
      action,
      claim?.job.id ?? null,
      claim?.job.lease ?? null,
      { ...data, messageId: claim?.messageId },
    ]);
  const register = async (email: string) => {
    const id = randomUUID();
    await db.query("insert into auth.users values($1,$2,now())", [id, email]);
    return id;
  };
  const business = (name: string) => ({
    name,
    website: "",
    contact: "Support",
    industry: "Retail",
    description: "Testing fixture.",
  });
  const source = (
    kind: string,
    title: string,
    connectionId: string,
    other: object = {},
  ) => ({
    kind,
    title,
    connectionId,
    body: "Returns accepted within 30 days.",
    ...other,
  });
  function finish(
    newJob: Claim,
    fingerprint: string,
    body: string,
    embed = vector,
  ) {
    return job("complete", newJob, {
      dimension: 1024,
      profile: embedProfile,
      pages: 1,
      fingerprint,
      chunks: [
        { id: randomUUID(), ordinal: 0, body, page: 1, embedding: embed },
      ],
    });
  }
  try {
    const admin = await register("reviewer@fixture.test");
    const first = await register("one@fixture.test");
    const second = await register("two@fixture.test");
    const editor = await register("editor@fixture.test");
    const { id: one } = await w<Tenant>(first, null, "apply", business("One"));
    const { id: two } = await w<Tenant>(second, null, "apply", business("Two"));
    const { id: temp } = await w<Tenant>(
      first,
      null,
      "apply",
      business("Returned"),
    );
    const uuid = randomUUID();
    await assert.rejects(
      w(first, one, "source_create", source("text", "Blocked", uuid)),
      /approval_required/,
    );
    await assert.rejects(
      w(first, one, "bot_create", {
        name: "Blocked",
        config: defaultBot("Blocked"),
      }),
      /approval_required/,
    );
    await assert.rejects(a(first, "approve", one), /forbidden/);
    await exec("select public.rag_bootstrap_admin($1) value", [
      "reviewer@fixture.test",
    ]);
    await a(admin, "reject", temp, {
      note: "Please resubmit",
      reason: "internal note",
    });
    await assert.rejects(
      w(first, temp, "source_create", source("text", "Blocked", uuid)),
      /approval_required/,
    );
    await w(first, temp, "application_update", business("Returned edited"));
    await a(admin, "approve", one, { note: "Welcome", reason: "Staff note" });
    await a(admin, "approve", two);
    await w(first, one, "team_invite", {
      digest: "token-fixture",
      email: "editor@fixture.test",
      role: "editor",
    });
    await assert.rejects(
      w(second, null, "accept", { digest: "token-fixture" }),
      /invitation_unavailable/,
    );
    await w(editor, null, "accept", { digest: "token-fixture" });
    await assert.rejects(
      w(first, one, "team_update", { id: first, role: "viewer" }),
      /last_owner/,
    );
    await assert.rejects(w(first, null, "delete_account", {}), /last_owner/);
    await assert.rejects(
      w(second, one, "authorize_knowledge", {}),
      /forbidden/,
    );
    await assert.rejects(w(editor, one, "authorize_provider", {}), /forbidden/);
    async function connection(actor: string, tenant: string, profile: string) {
      return (
        await w<Change>(actor, tenant, "connection_save", {
          newId: randomUUID(),
          profile,
          label: profile,
          masked: "•••• demo",
          payload: { opaque: true },
        })
      ).id;
    }
    const generationId = await connection(first, one, genProfile);
    const embeddingId = await connection(first, one, embedProfile);
    const otherEmbedding = await connection(second, two, embedProfile);
    assert.equal(
      await exec("select public.rag_secret($1,$2,null) value", [
        two,
        embeddingId,
      ]),
      null,
    );
    const pub = (
      await w<Change>(
        editor,
        one,
        "source_create",
        source("qa", "Returns", embeddingId),
      )
    ).id;
    await assert.rejects(
      w(editor, one, "source_edit", {
        id: pub,
        title: "Returns",
        exposure: "visitor",
      }),
      /forbidden/,
    );
    await w(first, one, "source_edit", {
      id: pub,
      title: "Returns policy",
      exposure: "visitor",
    });
    const priv = (
      await w<Change>(
        editor,
        one,
        "source_create",
        source("text", "Internal scripts", embeddingId),
      )
    ).id;
    const other = (
      await w<Change>(
        second,
        two,
        "source_create",
        source("text", "Other tenant", otherEmbedding),
      )
    ).id;
    const upload = await w<Change & { path: string }>(
      first,
      one,
      "source_create",
      source("pdf", "Returns PDF", embeddingId),
    );
    assert.match(upload.path, new RegExp("^" + one + "/"));
    await assert.rejects(
      w(second, two, "source_upload_confirm", { id: upload.id }),
      /source_unavailable/,
    );
    await assert.rejects(
      w(first, one, "source_upload_confirm", { id: upload.id }),
      /upload_missing/,
    );
    await db.query(
      "insert into storage.objects(bucket_id,name) values('rag-sources',$1)",
      [upload.path],
    );
    await w(first, one, "source_upload_confirm", { id: upload.id });
    const mockRows: Record<string, string> = {
      [pub]: "Returns are allowed within 30 days.",
      [priv]: "Internal escalation passphrase.",
      [other]: "Other business policy.",
      [upload.id]: "PDF source.",
    };
    for (let i = 0; i < 4; i++) {
      const claimed = await job<Claim>("claim");
      assert.ok(Object.hasOwn(mockRows, claimed.job.source_id));
      assert.equal(claimed.profile, embedProfile);
      await finish(
        claimed,
        "fingerprint-" + i,
        mockRows[claimed.job.source_id],
      );
      assert.equal(await job("complete", claimed, {}), null);
    }
    assert.equal(await job("claim"), null);
    const draft = { ...defaultBot("Support"), generationId, embeddingId };
    const { id: bot } = await w<Change>(first, one, "bot_create", {
      name: draft.name,
      config: draft,
    });
    await assert.rejects(
      w(first, one, "bot_save", { id: bot, config: draft, sourceIds: [other] }),
      /source_unavailable/,
    );
    await w(editor, one, "bot_save", {
      id: bot,
      config: draft,
      sourceIds: [pub, priv],
    });
    await assert.rejects(
      w(first, one, "publish", { id: bot }),
      /origin_required/,
    );
    await w(first, one, "integration_save", {
      id: bot,
      origins: ["https://support.fixture.test"],
      scheduledPublish: false,
    });
    const release = (await w<Change>(first, one, "publish", { id: bot })).id;
    const key = (
      await w<Change>(first, one, "key_create", {
        id: bot,
        label: "API",
        masked: "•••• demo",
        digest: "only-digest",
        scope: "visitor",
      })
    ).id;
    const privateKey = (
      await w<Change>(first, one, "key_create", {
        id: bot,
        label: "Internal",
        masked: "•••• priv",
        digest: "private-digest",
        scope: "private",
      })
    ).id;
    assert.ok(privateKey);
    assert.equal(
      (await w<unknown[]>(first, one, "key_list", { id: bot })).length,
      2,
    );
    const publicAuth = { channel: "api", botId: bot, digest: "only-digest" };
    const privateAuth = {
      channel: "api",
      botId: bot,
      digest: "private-digest",
    };
    const workspaceAuth = {
      channel: "playground",
      actor: editor,
      botId: bot,
      businessId: one,
      caller: "workspace",
      live: false,
      visitorOnly: false,
    };
    async function authorized(auth: object) {
      const scope = await r<Scope>("resolve", auth);
      return {
        ...auth,
        caller: scope.caller,
        releaseId: scope.releaseId,
        resolvedEpoch: scope.epoch,
        resolvedIntegrationEpoch: scope.integrationEpoch,
        draftFingerprint: scope.draftFingerprint,
      };
    }
    const search = (auth: object) =>
      r<{ title: string; body: string; page: number }[]>("search", {
        ...auth,
        dimension: 1024,
        vector,
        message: "returns",
      });
    const publicScope = await authorized(publicAuth);
    assert.deepEqual(
      (await search(publicScope)).map(({ title }) => title),
      ["Returns policy"],
    );
    assert.equal((await search(publicScope))[0].page, 1);
    assert.equal((await search(await authorized(privateAuth))).length, 2);
    assert.equal((await search(await authorized(workspaceAuth))).length, 2);
    await assert.rejects(
      r("resolve", { ...workspaceAuth, actor: second, businessId: two }),
      /unavailable/,
    );
    const firstTurn = await r<Turn>("claim", {
      ...publicScope,
      requestKey: "repeat-fixture",
      fingerprint: "a",
    });
    assert.deepEqual(firstTurn.history, []);
    await assert.rejects(
      r("claim", {
        ...publicScope,
        requestKey: "repeat-fixture",
        fingerprint: "a",
      }),
      /chat_busy/,
    );
    await assert.rejects(
      r("claim", {
        ...(await authorized(privateAuth)),
        sessionId: firstTurn.sessionId,
      }),
      /session_unavailable/,
    );
    await r("release_slot", {
      caller: publicScope.caller,
      slot: firstTurn.slot,
    });
    await assert.rejects(
      r("claim", {
        ...publicScope,
        requestKey: "repeat-fixture",
        fingerprint: "a",
      }),
      /idempotency_used/,
    );
    const widgetId = await exec<string>(
      "select widget_id value from public.bots where id=$1",
      [bot],
    );
    const widget = await r<{
      epoch: number;
      integrationEpoch: number;
      origins: string[];
    }>("resolve", { channel: "widget_lookup", widgetId });
    assert.deepEqual(widget.origins, ["https://support.fixture.test"]);
    const widgetAuth = {
      channel: "widget",
      botId: bot,
      caller: "widget:session",
      origin: widget.origins[0],
      epoch: widget.epoch,
      integrationEpoch: widget.integrationEpoch,
    };
    assert.equal((await search(await authorized(widgetAuth))).length, 1);
    await assert.rejects(
      r("resolve", { ...widgetAuth, origin: "https://other.fixture.test" }),
      /unavailable/,
    );
    await w(editor, one, "bot_save", {
      id: bot,
      config: { ...draft, instructions: "Edited draft" },
      sourceIds: [pub],
    });
    assert.equal((await r<Scope>("resolve", publicAuth)).releaseId, release);
    await w(editor, one, "source_refresh", { id: pub });
    await assert.rejects(
      w(editor, one, "source_refresh", { id: pub }),
      /already_indexing/,
    );
    const refresh = await job<Claim>("claim");
    await assert.rejects(
      finish(refresh, "bad", "Incorrect vector", "[1,2]"),
      /dimensions/,
    );
    await job("fail", refresh, { code: "dimension_mismatch", retry: false });
    assert.equal((await search(publicScope))[0].body, mockRows[pub]);
    await w(editor, one, "source_refresh", { id: pub });
    const abandoned = await job<Claim>("claim");
    await db.query(
      "update public.jobs set lease_until=now()-interval '1 second' where id=$1",
      [abandoned.job.id],
    );
    await exec("select pgmq.set_vt('rag_ingest',$1::bigint,0) value", [
      abandoned.messageId,
    ]);
    const retry = await job<Claim>("claim");
    assert.equal(retry.job.id, abandoned.job.id);
    assert.notEqual(retry.job.lease, abandoned.job.lease);
    assert.equal(await finish(abandoned, "stale", "Stale"), null);
    await finish(retry, "new", "New returns policy");
    assert.equal((await search(publicScope))[0].body, mockRows[pub]);
    await w(first, one, "source_edit", {
      id: pub,
      title: "Returns policy",
      exposure: "internal",
    });
    assert.deepEqual(await search(publicScope), []);
    await assert.rejects(
      r("check", { ...publicScope, sessionId: firstTurn.sessionId }),
      /session_unavailable/,
    );
    await w(first, one, "source_edit", {
      id: pub,
      title: "Returns policy",
      exposure: "visitor",
    });
    assert.deepEqual(await search(publicScope), []);
    await w(first, one, "publish", { id: bot });
    await w(editor, one, "source_refresh", { id: pub });
    const inFlight = await job<Claim>("claim");
    await w(first, one, "source_delete", { id: pub });
    assert.equal(await finish(inFlight, "stale", "Must not activate"), null);
    assert.deepEqual(await search(await authorized(publicAuth)), []);
    await assert.rejects(
      w(first, one, "rollback", { id: bot, releaseId: release }),
      /release_ineligible/,
    );
    await w(first, one, "key_rotate", {
      id: bot,
      keyId: key,
      masked: "•••• new",
      digest: "next-digest",
    });
    await assert.rejects(r("resolve", publicAuth), /unavailable/);
    assert.ok(await r("resolve", { ...publicAuth, digest: "next-digest" }));
    await w(first, one, "connection_revoke", { id: generationId });
    await assert.rejects(
      r("resolve", { ...publicAuth, digest: "next-digest" }),
      /unavailable/,
    );
    assert.equal(
      await exec("select public.rag_secret($1,$2,null) value", [
        one,
        generationId,
      ]),
      null,
    );
    await a(admin, "suspend", one);
    await assert.rejects(
      w(first, one, "bot_refresh", { id: bot }),
      /approval_required/,
    );
    await a(admin, "reinstate", one);
    await assert.rejects(r("resolve", privateAuth), /unavailable/);

    await db.query("select set_config('request.jwt.claim.sub',$1,false)", [
      first,
    ]);
    await db.exec("set role authenticated");
    assert.deepEqual(
      (await db.query<{ id: string }>("select id from public.bots")).rows.map(
        ({ id }) => id,
      ),
      [bot],
    );
    assert.equal(
      (
        await db.query(
          "select id from public.audit where action='business.review'",
        )
      ).rows.length,
      0,
    );
    assert.equal(
      (await db.query("select * from storage.objects")).rows.length,
      0,
    );
    await assert.rejects(
      db.query("select public.rag_secret(null,null,null)"),
      /permission denied/,
    );
    await assert.rejects(
      db.query("select * from public.sources"),
      /permission denied/,
    );
    await db.exec("reset role");
    assert.equal((await a<unknown[]>(admin, "history", one)).length, 3);
    assert.equal(
      (
        await exec<{ requests: number }>(
          "select public.rag_summary($1,$2) value",
          [first, one],
        )
      ).requests,
      0,
    );
  } finally {
    await db.close();
  }
});
