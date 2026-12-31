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

test("Federation v1.1 supports permissionless UUID-map subscriptions, ETag 304, renames, WebSub webhooks, feeds, and core-model bumps", async () => {
  const dbA = makeTestDb();
  const dbB = makeTestDb();
  process.env.MSWIKI_API_TOKEN = "test-v11-admin";
  try {
    const authHeaders = { Authorization: "Bearer test-v11-admin", "Content-Type": "application/json" };
    const routeFetch = async (input, init) => {
      const url = typeof input === "string" ? input : input.url;
      const req = new Request(url, init);
      if (url.startsWith("http://wiki-a.test")) {
        return handleApiRequest(req, { db: dbA, fetchImpl: routeFetch });
      }
      if (url.startsWith("http://wiki-b.test")) {
        return handleApiRequest(req, { db: dbB, fetchImpl: routeFetch });
      }
      throw new Error(`Unexpected URL in test: ${url}`);
    };

    // 1. Discovery descriptor exposes v1.1 capability matrix & public endpoints
    const disc = await (await routeFetch("http://wiki-a.test/.well-known/wiki-federation.json")).json();
    assert.equal(disc.protocolVersion, "1.1");
    assert.ok(disc.capabilityMatrix.permissionless.some((c) => c.id === "uuid_map_crosslink"));
    assert.ok(disc.capabilityMatrix.approvalRequired.some((c) => c.id === "official_partner"));

    // 2. Public UUID map supports ETag + 304 Not Modified
    const mapRes = await routeFetch("http://wiki-a.test/api/v1/federation/uuid-map");
    assert.equal(mapRes.status, 200);
    const etag = mapRes.headers.get("etag");
    assert.ok(etag);
    const mapData = await mapRes.json();
    assert.ok(mapData.entries.length >= 20);
    const notMod = await routeFetch("http://wiki-a.test/api/v1/federation/uuid-map", {
      headers: { "If-None-Match": etag },
    });
    assert.equal(notMod.status, 304);

    // 3. Wiki B creates a one-way subscription to Wiki A (NO approval required on Wiki A) + registers WebSub webhook
    const subRes = await routeFetch("http://wiki-b.test/api/v1/federation/subscriptions", {
      method: "POST",
      headers: authHeaders,
      body: JSON.stringify({
        baseUrl: "http://wiki-a.test",
        prefix: "wikia",
        displayName: "Wiki A",
        showInFooter: true,
        registerWebhook: true,
      }),
    });
    assert.equal(subRes.status, 201);
    const subJson = await subRes.json();
    assert.equal(subJson.webhookRegistered, true);
    assert.ok(subJson.syncedCount >= 20);

    // Related Wikis footer endpoint returns Wiki A with zero approval
    const footerRes = await (await routeFetch("http://wiki-b.test/api/v1/federation/subscriptions?footer=1")).json();
    assert.equal(footerRes.subscriptions.length, 1);
    assert.equal(footerRes.subscriptions[0].prefix, "wikia");

    // 4. Rename a page on Wiki A -> UUID preserved, HMAC webhook pushes to Wiki B
    const targetSlug = "WinSxS_and_Component_Store";
    const beforeEntry = mapData.entries.find((e) => e.slug === targetSlug);
    assert.ok(beforeEntry);

    const moveRes = await routeFetch(`http://wiki-a.test/api/v1/pages/${targetSlug}/move`, {
      method: "POST",
      headers: authHeaders,
      body: JSON.stringify({ to: "Windows_Component_Store", summary: "Canonical rename test" }),
    });
    assert.equal(moveRes.status, 200);
    const moved = await moveRes.json();
    assert.equal(moved.uuid, beforeEntry.uuid);

    // 5. Wiki B resolves both by UUID and old slug (drifted: true)
    const byUuid = await (
      await routeFetch(`http://wiki-b.test/api/v1/federation/resolve?prefix=wikia&target=${encodeURIComponent(beforeEntry.uuid)}`)
    ).json();
    assert.equal(byUuid.found, true);
    assert.equal(byUuid.resolvedBy, "uuid");
    assert.equal(byUuid.slug, "Windows_Component_Store");

    const byOld = await (
      await routeFetch(`http://wiki-b.test/api/v1/federation/resolve?prefix=wikia&target=${encodeURIComponent(targetSlug)}`)
    ).json();
    assert.equal(byOld.found, true);
    assert.equal(byOld.resolvedBy, "previous_slug");
    assert.equal(byOld.drifted, true);
    assert.equal(byOld.slug, "Windows_Component_Store");

    // 6. Core model version bump pushes webhook and surfaces in Atom, RSS, and per-page Atom feeds
    const bumpRes = await routeFetch("http://wiki-a.test/api/v1/federation/core-model/bump", {
      method: "POST",
      headers: authHeaders,
      body: JSON.stringify({ version: "1.1.0", summary: "Added provenance claim fields" }),
    });
    assert.equal(bumpRes.status, 200);

    const atomRes = await routeFetch("http://wiki-a.test/feeds/uuid-map.atom");
    assert.equal(atomRes.status, 200);
    assert.match(atomRes.headers.get("content-type") || "", /application\/atom\+xml/i);
    const atomXml = await atomRes.text();
    assert.ok(atomXml.includes("core_model.changed"));
    assert.ok(atomXml.includes("1.1.0"));

    const rssRes = await routeFetch("http://wiki-a.test/feeds/changes.rss");
    assert.equal(rssRes.status, 200);
    assert.match(rssRes.headers.get("content-type") || "", /application\/rss\+xml/i);
    const rssXml = await rssRes.text();
    assert.ok(rssXml.includes('<rss version="2.0"'));
    assert.ok(rssXml.includes("page.renamed"));

    const pageAtom = await routeFetch(`http://wiki-a.test/feeds/page/${encodeURIComponent(beforeEntry.uuid)}.atom`);
    assert.equal(pageAtom.status, 200);
    const pageAtomXml = await pageAtom.text();
    assert.ok(pageAtomXml.includes("Windows_Component_Store"));

    // 7. Scoped partnership handshake preserves requested/granted scopes and enforces admin gate
    const hsReq = await routeFetch("http://wiki-a.test/api/v1/federation/handshake/request", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        handshakeId: "hs_scoped_1",
        peerUrl: "http://wiki-b.test",
        peerName: "Wiki B",
        proposedPrefix: "wikib",
        requestedScopes: ["official_partner", "badge_trust"],
      }),
    });
    assert.equal(hsReq.status, 202);
    const approveRes = await routeFetch("http://wiki-a.test/api/v1/federation/handshake/hs_scoped_1/approve", {
      method: "POST",
      headers: authHeaders,
      body: JSON.stringify({ grantedScopes: ["badge_trust"], skipCallback: true }),
    });
    assert.equal(approveRes.status, 200);
    const approved = await approveRes.json();
    assert.deepEqual(approved.peer.granted_scopes, ["badge_trust"]);
  } finally {
    delete process.env.MSWIKI_API_TOKEN;
  }
});

test("MSWiki integrates @dev-centr/graphwiki version-signed Config Digest export and dry-run compatibility check", async () => {
  const db = makeTestDb();
  process.env.MSWIKI_API_TOKEN = "test-digest-admin";
  try {
    const authHeaders = { Authorization: "Bearer test-digest-admin", "Content-Type": "application/json" };
    const expRes = await handleApiRequest(
      new Request("http://127.0.0.1:4340/api/v1/config/digest/export", {
        method: "POST",
        headers: authHeaders,
        body: JSON.stringify({
          overrides: { siteName: "MSWiki Custom", unknownDemoField: "skip-me" },
        }),
      }),
      { db }
    );
    assert.equal(expRes.status, 200);
    const { digest } = await expRes.json();
    assert.equal(digest.format, "graphwiki-config-digest");

    const inspRes = await handleApiRequest(
      new Request("http://127.0.0.1:4340/api/v1/config/digest/inspect", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ digest }),
      }),
      { db }
    );
    assert.equal(inspRes.status, 200);
    const analysis = await inspRes.json();
    assert.equal(analysis.signatureStatus, "verified_portable");
    assert.equal(analysis.willImport.length, 1);
    assert.equal(analysis.willNotImport.length, 1);
    assert.equal(analysis.willNotImport[0].key, "unknownDemoField");
  } finally {
    delete process.env.MSWIKI_API_TOKEN;
  }
});

test("MSWiki enforces enabledFormats on page saves and runs atomic OAuth signup", async () => {
  const db = makeTestDb();
  process.env.MSWIKI_API_TOKEN = "test-oauth-admin";
  process.env.OAUTH_DEV_SIMULATION = "1";
  try {
    const authHeaders = { Authorization: "Bearer test-oauth-admin", "Content-Type": "application/json" };

    // Alternate format rejected by default
    const rejected = await handleApiRequest(
      new Request("http://127.0.0.1:4340/api/v1/pages/WinSxS_and_Component_Store", {
        method: "PUT",
        headers: authHeaders,
        body: JSON.stringify({ title: "WinSxS", content: "== Test ==", contentModel: "wikitext" }),
      }),
      { db }
    );
    assert.equal(rejected.status, 400);

    // Enable wikitext via site config -> now succeeds
    await handleApiRequest(
      new Request("http://127.0.0.1:4340/api/v1/site/config", {
        method: "PUT",
        headers: authHeaders,
        body: JSON.stringify({ enabledFormats: ["markdown", "wikitext"] }),
      }),
      { db }
    );
    const allowed = await handleApiRequest(
      new Request("http://127.0.0.1:4340/api/v1/pages/WinSxS_and_Component_Store", {
        method: "PUT",
        headers: authHeaders,
        body: JSON.stringify({ title: "WinSxS", content: "== Test ==", contentModel: "wikitext" }),
      }),
      { db }
    );
    assert.equal(allowed.status, 200);
    assert.equal((await allowed.json()).contentModel, "wikitext");

    // Atomic OAuth signup: callback creates pending token ONLY (0 rows in users)
    const startRes = await handleApiRequest(
      new Request("http://127.0.0.1:4340/api/v1/auth/oauth/dev/start"),
      { db }
    );
    assert.equal(startRes.status, 302);
    const stateCookie = (startRes.headers.get("set-cookie") || "").split(";")[0];
    const locUrl = new URL(startRes.headers.get("location"));
    locUrl.searchParams.set("sub", "mswiki-oidc-1");
    locUrl.searchParams.set("email", "ryan@userdata.cloud");

    const cbRes = await handleApiRequest(
      new Request(locUrl.toString(), { headers: { Cookie: stateCookie, Accept: "application/json" } }),
      { db }
    );
    assert.equal(cbRes.status, 202);
    const cbJson = await cbRes.json();
    assert.equal(cbJson.status, "pending_signup");
    assert.equal(db.prepare("SELECT COUNT(*) AS c FROM users").get().c, 0);

    // Complete atomically with username + password
    const doneRes = await handleApiRequest(
      new Request("http://127.0.0.1:4340/api/v1/auth/oauth/complete", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token: cbJson.pendingToken, username: "ryan_ms", password: "strongpassword123" }),
      }),
      { db }
    );
    assert.equal(doneRes.status, 201);
    const done = await doneRes.json();
    assert.equal(done.user.username, "ryan_ms");
    assert.equal(done.user.role, "admin");
    assert.equal(db.prepare("SELECT COUNT(*) AS c FROM users").get().c, 1);
    assert.equal(db.prepare("SELECT COUNT(*) AS c FROM oauth_identities").get().c, 1);
  } finally {
    delete process.env.MSWIKI_API_TOKEN;
    delete process.env.OAUTH_DEV_SIMULATION;
  }
});

test("MSWiki overview serves persisted daily Article of the Day that rotates day-to-day", async () => {
  const db = makeTestDb();
  const d1a = await (
    await handleApiRequest(new Request("http://127.0.0.1:4340/api/v1/overview?date=2026-12-29"), { db })
  ).json();
  const d1b = await (
    await handleApiRequest(new Request("http://127.0.0.1:4340/api/v1/overview?date=2026-12-29"), { db })
  ).json();
  const d2 = await (
    await handleApiRequest(new Request("http://127.0.0.1:4340/api/v1/overview?date=2026-12-30"), { db })
  ).json();

  assert.ok(d1a.articleOfTheDay);
  assert.equal(d1a.articleOfTheDay.featured_date, "2026-12-29");
  assert.equal(d1a.articleOfTheDay.slug, d1b.articleOfTheDay.slug);
  assert.equal(d2.articleOfTheDay.featured_date, "2026-12-30");
  assert.notEqual(d1a.articleOfTheDay.slug, d2.articleOfTheDay.slug);
  assert.equal(db.prepare("SELECT COUNT(*) AS c FROM daily_featured_articles").get().c, 2);
});

test("MSWiki two-direction subscriptions notify subscribers, promote mutual Friend Wikis, and downgrade on unsubscribe", async () => {
  const dbA = makeTestDb();
  const dbB = makeTestDb();
  process.env.MSWIKI_API_TOKEN = "test-mutual-admin";
  try {
    const authHeaders = { Authorization: "Bearer test-mutual-admin", "Content-Type": "application/json" };
    const routeFetch = async (input, init) => {
      const url = typeof input === "string" ? input : input.url;
      const req = new Request(url, init);
      if (url.startsWith("http://wiki-a.test")) {
        return handleApiRequest(req, { db: dbA, fetchImpl: routeFetch });
      }
      if (url.startsWith("http://wiki-b.test")) {
        return handleApiRequest(req, { db: dbB, fetchImpl: routeFetch });
      }
      throw new Error(`Unexpected URL in test: ${url}`);
    };

    // Wiki B subscribes to Wiki A -> Wiki A automatically records Wiki B as a subscriber
    const subBtoA = await routeFetch("http://wiki-b.test/api/v1/federation/subscriptions", {
      method: "POST",
      headers: authHeaders,
      body: JSON.stringify({ baseUrl: "http://wiki-a.test", prefix: "wikia", displayName: "Wiki A" }),
    });
    assert.equal(subBtoA.status, 201);
    const jB = await subBtoA.json();
    assert.equal(jB.subscriberNotified, true);
    assert.equal(jB.isFriendWiki, false);

    const a1 = await (await routeFetch("http://wiki-a.test/api/v1/federation/peers")).json();
    assert.equal(a1.subscribers.length, 1);
    assert.equal(a1.subscribers[0].base_url, "http://wiki-b.test");
    assert.equal(a1.subscribedTo.length, 0);
    assert.equal(a1.friends.length, 0);

    const b1 = await (await routeFetch("http://wiki-b.test/api/v1/federation/peers")).json();
    assert.equal(b1.subscribedTo.length, 1);
    assert.equal(b1.subscribedTo[0].base_url, "http://wiki-a.test");
    assert.equal(b1.subscribers.length, 0);
    assert.equal(b1.friends.length, 0);

    // Reciprocal subscription promotes both to Friend Wikis
    const subAtoB = await routeFetch("http://wiki-a.test/api/v1/federation/subscriptions", {
      method: "POST",
      headers: authHeaders,
      body: JSON.stringify({ baseUrl: "http://wiki-b.test", prefix: "wikib", displayName: "Wiki B" }),
    });
    assert.equal(subAtoB.status, 201);
    const jA = await subAtoB.json();
    assert.equal(jA.subscriberNotified, true);
    assert.equal(jA.isFriendWiki, true);

    const a2 = await (await routeFetch("http://wiki-a.test/api/v1/federation/peers")).json();
    assert.equal(a2.friends.length, 1);
    assert.equal(a2.subscribedTo.length, 0);
    assert.equal(a2.subscribers.length, 0);

    const b2 = await (await routeFetch("http://wiki-b.test/api/v1/federation/peers")).json();
    assert.equal(b2.friends.length, 1);
    assert.equal(b2.subscribedTo.length, 0);
    assert.equal(b2.subscribers.length, 0);

    // Unsubscribe notifies remote and downgrades cleanly
    const del = await routeFetch("http://wiki-b.test/api/v1/federation/subscriptions/wikia", {
      method: "DELETE",
      headers: authHeaders,
    });
    assert.equal(del.status, 200);

    const a3 = await (await routeFetch("http://wiki-a.test/api/v1/federation/peers")).json();
    assert.equal(a3.friends.length, 0);
    assert.equal(a3.subscribers.length, 0);
    assert.equal(a3.subscribedTo.length, 1);
    assert.equal(a3.subscribedTo[0].base_url, "http://wiki-b.test");

    const b3 = await (await routeFetch("http://wiki-b.test/api/v1/federation/peers")).json();
    assert.equal(b3.friends.length, 0);
    assert.equal(b3.subscribedTo.length, 0);
    assert.equal(b3.subscribers.length, 1);
    assert.equal(b3.subscribers[0].base_url, "http://wiki-a.test");
  } finally {
    delete process.env.MSWIKI_API_TOKEN;
  }
});

test("MSWiki supports CentrMark format enablement, SDL frontmatter, directives, and links", async () => {
  const db = makeTestDb();
  process.env.MSWIKI_API_TOKEN = "test-cmk-admin";
  try {
    const authHeaders = { Authorization: "Bearer test-cmk-admin", "Content-Type": "application/json" };

    // CentrMark rejected until enabled by admin
    const cmkSample = [
      "---",
      'description "CentrMark test page for MSWiki"',
      'tags "centrmark" "windows"',
      "---",
      "",
      "# CentrMark Heading",
      "",
      "::: note",
      "A CentrMark directive callout linking to [[WinSxS_and_Component_Store|WinSxS]].",
      ":::",
    ].join("\n");

    const blocked = await handleApiRequest(
      new Request("http://127.0.0.1:4340/api/v1/pages/CentrMark_Smoke", {
        method: "PUT",
        headers: authHeaders,
        body: JSON.stringify({ title: "CentrMark Smoke", content: cmkSample, contentModel: "centrmark" }),
      }),
      { db }
    );
    assert.equal(blocked.status, 400);

    // Enable CentrMark and save
    const cfgRes = await handleApiRequest(
      new Request("http://127.0.0.1:4340/api/v1/site/config", {
        method: "PUT",
        headers: authHeaders,
        body: JSON.stringify({ enabledFormats: ["markdown", "centrmark"] }),
      }),
      { db }
    );
    assert.equal(cfgRes.status, 200);

    const saveRes = await handleApiRequest(
      new Request("http://127.0.0.1:4340/api/v1/pages/CentrMark_Smoke", {
        method: "PUT",
        headers: authHeaders,
        body: JSON.stringify({ title: "CentrMark Smoke", content: cmkSample, contentModel: "centrmark" }),
      }),
      { db }
    );
    assert.equal(saveRes.status, 200);
    const saved = await saveRes.json();
    assert.equal(saved.contentModel, "centrmark");

    const getRes = await handleApiRequest(
      new Request("http://127.0.0.1:4340/api/v1/pages/CentrMark_Smoke"),
      { db }
    );
    assert.equal(getRes.status, 200);
    const pageJson = await getRes.json();
    assert.equal(pageJson.page.content_model, "centrmark");
    assert.match(pageJson.page.rendered_html, /CentrMark Heading/);
    assert.match(pageJson.page.rendered_html, /WinSxS_and_Component_Store/);
  } finally {
    delete process.env.MSWIKI_API_TOKEN;
  }
});
