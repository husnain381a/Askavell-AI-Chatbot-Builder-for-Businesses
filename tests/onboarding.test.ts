import assert from "node:assert/strict";
import test from "node:test";
import { randomUUID } from "node:crypto";
import { defaultBot } from "../lib/validation";
import { openDatabase } from "./database-harness";

test("approval gates applicant sessions and keeps the React bot and credentials private", async () => {
  const db = await openDatabase();
  const admin = randomUUID();
  const applicant = randomUUID();
  const tenantEmail = "owner@sample.example";
  const one = async <T>(sql: string, params: unknown[] = []) =>
    (await db.query<{ result: T }>(sql, params)).rows[0]?.result;
  try {
    const request = {
      name: "Test business",
      contact: "Test owner",
      website: "",
      industry: "Retail",
      description: "An approval workflow fixture.",
    };
    await db.query(
      "insert into auth.users(id,email,email_confirmed_at) values($1,$2,now())",
      [admin, "platform@example.test"],
    );
    await one("select public.rag_bootstrap_admin($1) result", [
      "platform@example.test",
    ]);
    await db.query(
      "insert into auth.users(id,email) values($1,$2)",
      [applicant, tenantEmail],
    );
    const applicationMetadata = { rag_business_registration: request };
    const attach = () => db.query("update auth.users set raw_app_meta_data=$2 where id=$1", [applicant, applicationMetadata]);
    await attach();
    await attach();
    assert.equal(
      await one<number>("select count(*)::int result from public.memberships where user_id=$1", [applicant]),
      1,
    );
    const business = await one<string>(
      "select business_id result from private.registration_accounts where user_id=$1",
      [applicant],
    );
    assert.ok(business);
    assert.equal(
      await one("select status result from public.businesses where id=$1", [
        business,
      ]),
      "pending",
    );
    const login = () =>
      one<boolean>("select public.rag_login_access($1) result", [applicant]);
    const review = (decision: string) =>
      one("select public.rag_admin($1,$2,$3) result", [
        admin,
        decision,
        business,
      ]);
    assert.equal(await login(), false);
    const details = await one<{
      email: string;
      accountId: string;
      needsActivation: boolean;
    }>("select public.rag_review_contact($1,$2) result", [admin, business]);
    assert.deepEqual(details, {
      email: tenantEmail,
      accountId: applicant,
      needsActivation: true,
    });
    await assert.rejects(review("approve"), /account_activation_required/);
    await db.query(
      "update auth.users set email_confirmed_at=now() where id=$1",
      [applicant],
    );
    assert.equal(await login(), false);
    await review("approve");
    assert.equal(await login(), true);
    const createPlatform = (user: string) =>
      one<{ businessId: string; botId: string }>(
        "select public.rag_create_admin_workspace($1,$2) result",
        [user, defaultBot("React")],
      );
    await assert.rejects(createPlatform(applicant), /forbidden/);
    const workspace = await createPlatform(admin);
    assert.deepEqual(await createPlatform(admin), workspace);
    assert.equal(
      await one("select name result from public.bots where id=$1", [
        workspace.botId,
      ]),
      "React",
    );
    const queue = await one<{ id: string }[]>(
      "select public.rag_admin($1,'list') result",
      [admin],
    );
    assert.deepEqual(
      queue.map(({ id }) => id),
      [business],
    );
    await assert.rejects(
      db.query("update public.bots set live_enabled=true where id=$1", [
        workspace.botId,
      ]),
      /platform_workspace_private/,
    );
    await assert.rejects(
      db.query(
        "insert into private.invitations(digest,business_id,email,role) values('internal',$1,$2,'editor')",
        [workspace.businessId, tenantEmail],
      ),
      /platform_workspace_private/,
    );
    await assert.rejects(
      db.query(
        "insert into private.api_keys(business_id,bot_id,label,masked,digest,scope) values($1,$2,'Test','****', 'test-digest','visitor')",
        [workspace.businessId, workspace.botId],
      ),
      /platform_workspace_private/,
    );
    await db.query("select set_config('request.jwt.claim.sub',$1,false)", [
      applicant,
    ]);
    await db.exec("set role authenticated");
    assert.deepEqual(
      (
        await db.query<{ id: string }>("select id from public.businesses")
      ).rows.map(({ id }) => id),
      [business],
    );
    assert.equal((await db.query("select id from public.bots")).rows.length, 0);
    await db.exec("reset role");
    await review("suspend");
    assert.equal(await login(), false);
  } finally {
    await db.close();
  }
});
