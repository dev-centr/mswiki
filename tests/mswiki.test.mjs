import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { test } from "node:test";
import { handleApiRequest } from "../src/server/api.ts";
import { openMsWikiDb } from "../src/server/schema.ts";
import { seedMsWikiDatabase } from "../src/server/seed-ms.ts";

function makeTestDb() {
  const db = openMsWikiDb(":memory:");
  seedMsWikiDatabase(db);
  return db;
}

test("MSWiki starter seed populates Tier-1 anchors, slices, ego-graph, and FTS5 search", async () => {
  const db = makeTestDb();

  const overviewRes = await handleApiRequest(new Request("http://127.0.0.1:4340/api/v1/overview"), { db });
  assert.equal(overviewRes.status, 200);
  const overview = await overviewRes.json();
  assert.ok(overview.stats.pages >= 20);
  assert.ok(overview.stats.edges >= 30);

  // Abstraction slice hides contextual edges
  const absRes = await handleApiRequest(new Request("http://127.0.0.1:4340/api/v1/graph/slice/abstraction"), { db });
  const abs = await absRes.json();
  assert.ok(abs.roots.length >= 3);
  assert.ok(abs.hiddenContextualEdgeCount >= 5);

  // Ego-graph centered on WinSxS shows BOTH inbound tree edges and contextual depends_on edge
  const egoRes = await handleApiRequest(new Request("http://127.0.0.1:4340/api/v1/graph/ego/impl%3Awinsxs"), { db });
  const ego = await egoRes.json();
  assert.equal(ego.focus.node_key, "impl:winsxs");
  assert.ok(ego.outbound.some((e) => e.edge_type === "depends_on" && !e.root_eligible));

  // FTS5 search finds WinSxS
  const searchRes = await handleApiRequest(new Request("http://127.0.0.1:4340/api/v1/search?q=WinSxS"), { db });
  const search = await searchRes.json();
  assert.ok(search.results.some((r) => r.slug === "WinSxS_and_Component_Store"));
});

test("Auth lifecycle includes first-user admin role and single-use password reset", async () => {
  const db = makeTestDb();
  const regRes = await handleApiRequest(
    new Request("http://127.0.0.1:4340/api/v1/auth/register", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ username: "ryan", email: "ryan@example.org", password: "password123" }),
    }),
    { db }
  );
  assert.equal(regRes.status, 201);
  const reg = await regRes.json();
  assert.equal(reg.user.role, "admin");

  const resetReq = await handleApiRequest(
    new Request("http://127.0.0.1:4340/api/v1/auth/reset/request", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ identifier: "ryan" }),
    }),
    { db }
  );
  const resetData = await resetReq.json();
  assert.ok(resetData.devResetToken);

  const confirm = await handleApiRequest(
    new Request("http://127.0.0.1:4340/api/v1/auth/reset/confirm", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ token: resetData.devResetToken, newPassword: "newpassword456" }),
    }),
    { db }
  );
  assert.equal(confirm.status, 200);

  // Old password fails, new password succeeds
  const badLogin = await handleApiRequest(
    new Request("http://127.0.0.1:4340/api/v1/auth/login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ username: "ryan", password: "password123" }),
    }),
    { db }
  );
  assert.equal(badLogin.status, 401);

  const goodLogin = await handleApiRequest(
    new Request("http://127.0.0.1:4340/api/v1/auth/login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ username: "ryan", password: "newpassword456" }),
    }),
    { db }
  );
  assert.equal(goodLogin.status, 200);
});

test("MSWiki federation handshake enforces admin gate and notifies inbox", async () => {
  const db = makeTestDb();
  process.env.MSWIKI_API_TOKEN = "test-mswiki-admin";
  try {
    const reqRes = await handleApiRequest(
      new Request("http://127.0.0.1:4340/api/v1/federation/handshake/request", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          handshakeId: "hs_test_1",
          peerUrl: "https://wiki.antora-supplemental.org",
          peerName: "Antora Wiki",
          proposedPrefix: "antora",
        }),
      }),
      { db }
    );
    assert.equal(reqRes.status, 202);

    const unauth = await handleApiRequest(
      new Request("http://127.0.0.1:4340/api/v1/federation/handshake/hs_test_1/approve", { method: "POST" }),
      { db }
    );
    assert.equal(unauth.status, 403);

    const notifs = await (
      await handleApiRequest(
        new Request("http://127.0.0.1:4340/api/v1/admin/notifications", {
          headers: { Authorization: "Bearer test-mswiki-admin" },
        }),
        { db }
      )
    ).json();
    assert.equal(notifs.unreadCount, 1);

    const approve = await handleApiRequest(
      new Request("http://127.0.0.1:4340/api/v1/federation/handshake/hs_test_1/approve", {
        method: "POST",
        headers: { Authorization: "Bearer test-mswiki-admin", "Content-Type": "application/json" },
        body: JSON.stringify({ skipCallback: true }),
      }),
      { db }
    );
    assert.equal(approve.status, 200);
  } finally {
    delete process.env.MSWIKI_API_TOKEN;
  }
});

test("generate-helium-batch.mjs --dry-run emits valid Batch estimate", () => {
  const res = spawnSync(process.execPath, ["scripts/generate-helium-batch.mjs", "--mode", "draft", "--dry-run"], {
    encoding: "utf8",
  });
  assert.equal(res.status, 0);
  const parsed = JSON.parse(res.stdout);
  assert.equal(parsed.model, "gemini-helium");
  assert.equal(parsed.thinkingLevel, "medium");
  assert.equal(parsed.batchCacheWriteFee, 0);
  assert.ok(parsed.estimatedBatchUsd < parsed.estimatedStandardUsd);
});
