// Checks the real authenticated runtime, including configured Google/Pexels usage.
// Creates one clearly labelled private QA campaign. Never approves or publishes.
// Supply an authenticated Playwright storage state with --storage-state.
import assert from "node:assert/strict";
import { readFile, writeFile } from "node:fs/promises";
import { parseArgs } from "node:util";

import { request } from "@playwright/test";

const { values, positionals } = parseArgs({
  allowPositionals: true,
  options: {
    "storage-state": { type: "string" },
    report: { type: "string" },
    "session-only": { type: "boolean" },
    "session-rounds": { type: "string" },
  },
});
const baseURL = positionals[0] || "http://localhost:8100";
const storageState = values["storage-state"] || ".tmp/qa-storage.json";
const reportPath = values.report || ".tmp/runtime-connectivity.json";
const sessionOnly = values["session-only"] === true;
const sessionRounds = Number(values["session-rounds"] || 8);
assert.ok(
  Number.isInteger(sessionRounds) && sessionRounds >= 1 && sessionRounds <= 120,
  "--session-rounds must be an integer from 1 to 120",
);
// A cached login can conceal a broken database-backed session for five minutes.
// Pin the Cookie header as well as removing the initial cache: otherwise a
// Set-Cookie response restores session_data and later requests skip the database.
const sessionState = JSON.parse(await readFile(storageState, "utf8"));
const cookieHeader = sessionState.cookies
  .filter((cookie) => !cookie.name.endsWith(".session_data"))
  .map((cookie) => `${cookie.name}=${cookie.value}`)
  .join("; ");
const api = await request.newContext({
  baseURL,
  extraHTTPHeaders: { Origin: baseURL, Cookie: cookieHeader },
  timeout: 60000,
});
const report = {
  baseURL,
  checkedAt: new Date().toISOString(),
  sessionOnly,
  sessionRounds,
  checks: [],
  sessionReads: [],
};
async function action(name, data = {}, method = "GET") {
  const path = `/_agent-native/actions/${name}`;
  const response =
    method === "GET"
      ? await api.get(path, { params: data })
      : await api.post(path, { data });
  assert.equal(
    response.status(),
    200,
    `${name} returned HTTP ${response.status()}`,
  );
  return response.json();
}
function passed(check) {
  report.checks.push(check);
  console.log(`PASS ${check}`);
}
async function readSession(stage) {
  const started = Date.now();
  const sample = { stage, at: new Date().toISOString() };
  report.sessionReads.push(sample);
  try {
    const response = await api.get("/_agent-native/auth/session");
    sample.status = response.status();
    sample.elapsedMs = Date.now() - started;
    assert.equal(
      sample.status,
      200,
      `Session check returned HTTP ${sample.status}`,
    );
    const session = await response.json();
    sample.authenticated = Boolean(
      session.authenticated || session.email || session.user || session.session,
    );
    assert.ok(sample.authenticated, "Database-backed session was lost");
  } catch (error) {
    sample.elapsedMs = Date.now() - started;
    sample.error = String(error.message).split("\n")[0];
    throw error;
  }
}
try {
  if (!sessionOnly) {
    const engines = await action(
      "manage-agent-engine",
      { action: "list" },
      "POST",
    );
    assert.ok(
      engines.current?.engine && engines.current?.model,
      "No configured default agent",
    );
    const tested = await action(
      "manage-agent-engine",
      { action: "test", ...engines.current },
      "POST",
    );
    assert.equal(
      tested.ok,
      true,
      `The configured agent connection failed: ${tested.error || "no provider response"}`,
    );
    passed("configured agent responds");

    const photos = await action("search-stock-photos", {
      query: "office worker",
      page: 1,
    });
    assert.ok(photos.photos.length > 0, "Pexels returned no usable photos");
    passed("configured Pexels connection returns real photos");
  }

  let failedSessionReads = 0;
  for (let round = 0; round < sessionRounds; round++) {
    const results = await Promise.allSettled(
      Array.from({ length: 4 }, () => readSession(`round-${round + 1}`)),
    );
    failedSessionReads += results.filter(
      (result) => result.status === "rejected",
    ).length;
    if (round + 1 < sessionRounds) {
      await new Promise((resolve) => setTimeout(resolve, 2500));
    }
  }
  assert.equal(
    failedSessionReads,
    0,
    `${failedSessionReads} uncached session reads failed`,
  );
  passed(`${sessionRounds * 4} sustained uncached session reads`);

  const requests = await Promise.allSettled(
    Array.from({ length: 18 }, (_, index) =>
      index % 2 === 0
        ? action("list-campaigns")
        : readSession("concurrent-mixed-reads"),
    ),
  );
  assert.equal(
    requests.filter((result) => result.status === "rejected").length,
    0,
    "One or more concurrent session/campaign reads failed",
  );
  passed("18 concurrent authenticated reads");

  const batch = await action(
    "get-actions-batch",
    {
      requests: [
        "get-user-profile",
        "get-lab-states",
        "list-campaigns",
        "get-theme-family",
      ].map((action) => ({ action, query: "" })),
    },
    "POST",
  );
  assert.ok(
    batch.results.every((item) => item.status === 200),
    "A batched read lost its database-backed session",
  );
  passed("batched reads validate the session without a login cache");

  // The serverless SQL connection idles out after 20 seconds. Reusing the real
  // session afterward checks reconnection instead of just the warm happy path.
  await new Promise((resolve) => setTimeout(resolve, 25_000));
  await readSession("after-idle");
  await action("list-campaigns");
  passed("database-backed session survives an idle connection");

  if (!sessionOnly) {
    const created = await action(
      "create-campaign",
      {
        title: `Runtime connectivity QA — ${new Date().toISOString()}`,
        mode: "brand",
        intake:
          "Synthetic QA brief: a coffee meme for remote workers. Include #DeskCoffee in post copy only. No logo, deadline or contest submission required.",
      },
      "POST",
    );
    report.campaignId = created.campaign.id;
    const id = report.campaignId;
    const inaccessible = await action(
      "import-campaign-source",
      { id, url: "https://x.com/consocial_qa/status/1234567890" },
      "POST",
    );
    assert.equal(inaccessible.status, "inaccessible");
    passed("X URL is saved with an honest access limitation");
    const pasted = await action(
      "import-campaign-source",
      {
        id,
        title: "Pasted QA announcement",
        text: "Desk Coffee is a fictional campaign for remote workers. Required post hashtag: #DeskCoffee.",
      },
      "POST",
    );
    assert.equal(pasted.status, "user-supplied");
    const saved = await action("get-campaign", { id });
    assert.ok(
      saved.sources.some(
        (source) =>
          source.id === pasted.id && source.text.includes("#DeskCoffee"),
      ),
    );
    assert.ok(
      saved.sources.some(
        (source) =>
          source.id === inaccessible.id && source.status === "inaccessible",
      ),
    );
    passed("pasted text persists independently of X access");
  }
  report.ok = true;
} catch (error) {
  // Playwright errors can include cookies in their call log. Print only the first line.
  report.ok = false;
  report.error = String(error.message).split("\n")[0];
  console.error(report.error);
  process.exitCode = 1;
} finally {
  await writeFile(reportPath, JSON.stringify(report, null, 2));
  await api.dispose();
}
