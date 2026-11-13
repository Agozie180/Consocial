// Real UI regression for fresh campaign creation, chat delivery and saved output.
// Uses configured model/Pexels quota and creates one labelled private QA draft.
import assert from "node:assert/strict";
import { readFile, writeFile } from "node:fs/promises";
import { parseArgs } from "node:util";

import { chromium, expect as baseExpect } from "@playwright/test";

const { values, positionals } = parseArgs({
  allowPositionals: true,
  options: {
    "storage-state": { type: "string" },
    report: { type: "string" },
    "with-x": { type: "boolean" },
    "start-delay-ms": { type: "string" },
  },
});
const base = positionals[0] || "http://localhost:8100";
const storageState = values["storage-state"] || ".tmp/qa-storage.json";
const reportPath = values.report || ".tmp/campaign-agent-qa.json";
const withX = values["with-x"] === true;
const startDelayMs = Number(values["start-delay-ms"] || 0);
assert.ok(
  Number.isInteger(startDelayMs) && startDelayMs >= 0 && startDelayMs <= 30_000,
);
const expect = baseExpect.configure({ timeout: 60_000 });
const report = {
  base,
  withX,
  startDelayMs,
  checkedAt: new Date().toISOString(),
  errors: [],
  failures: [],
  requests: [],
  streams: [],
};
const streamReads = [];
const browser = await chromium.launch({ headless: true });
let page;
let context;
try {
  const sessionState = JSON.parse(await readFile(storageState, "utf8"));
  // Validate the initial database-backed login. The runtime-connectivity check
  // separately pins an uncached Cookie header for sustained database checks.
  sessionState.cookies = sessionState.cookies.filter(
    (cookie) => !cookie.name.endsWith(".session_data"),
  );
  context = await browser.newContext({
    storageState: sessionState,
    extraHTTPHeaders: { Origin: base },
    viewport: { width: 1440, height: 1000 },
  });
  page = await context.newPage();
  page.setDefaultTimeout(60_000);
  if (startDelayMs) {
    let delayed = false;
    await page.route(`${base}/_agent-native/agent-chat`, async (route) => {
      if (!delayed && route.request().method() === "POST") {
        delayed = true;
        // Exercise slow hosted acknowledgement using the real request. Do not
        // replace provider responses or submit a second prompt.
        await new Promise((resolve) => setTimeout(resolve, startDelayMs));
      }
      await route.continue();
    });
  }
  page.on("pageerror", (error) => report.errors.push(error.message));
  page.on("request", (request) => {
    if (
      request.method() === "POST" &&
      new URL(request.url()).pathname === "/_agent-native/agent-chat"
    ) {
      const body = request.postDataJSON();
      report.requests.push({
        engine: body.engine,
        model: body.model,
        threadId: body.threadId,
        turnId: body.turnId,
        autoContinueOfRunId: body.autoContinueOfRunId,
        internalContinuation: body.internalContinuation === true,
        requestText: String(body.displayMessage ?? body.message ?? "").slice(
          0,
          1000,
        ),
        at: new Date().toISOString(),
      });
      console.log("CHAT REQUEST", JSON.stringify(report.requests.at(-1)));
    }
  });
  page.on("response", (response) => {
    if (response.status() >= 400 && new URL(response.url()).origin === base) {
      report.failures.push({
        status: response.status(),
        path: new URL(response.url()).pathname,
      });
    }
    if (
      response.request().method() === "POST" &&
      new URL(response.url()).pathname === "/_agent-native/agent-chat"
    ) {
      streamReads.push(
        response
          .text()
          .then((body) => {
            const events = body
              .split(/\r?\n/)
              .filter((line) => line.startsWith("data: "))
              .flatMap((line) => {
                try {
                  return [JSON.parse(line.slice(6))];
                } catch {
                  return [];
                }
              });
            report.streams.push({
              status: response.status(),
              events: events.map(
                ({ type, name, reason, errorCode, runId }) => ({
                  type,
                  name,
                  reason,
                  errorCode,
                  runId,
                }),
              ),
            });
          })
          .catch(() => {
            report.streams.push({
              status: response.status(),
              interrupted: true,
            });
          }),
      );
    }
  });
  await page.addInitScript(() => {
    window.__qaSubmissions = [];
    window.addEventListener("agentNative.chatSubmitResult", (event) =>
      window.__qaSubmissions.push({ ...event.detail, at: Date.now() }),
    );
  });
  const startup = Date.now();
  await page.goto(`${base}/projects`, {
    waitUntil: "commit",
    timeout: 90_000,
  });
  const brandButton = page.getByRole("button", {
    name: "For a brand",
    exact: true,
  });
  await brandButton.waitFor({ state: "visible", timeout: 120_000 });
  report.startupMs = Date.now() - startup;
  console.log("PROJECTS READY", report.startupMs, "ms");
  await brandButton.click();
  await page
    .getByLabel("Campaign name")
    .fill(
      `Agent failure audit — ${withX ? "X + pasted brief" : "pasted brief"}`,
    );
  await page
    .getByLabel("Creative brief")
    .fill(
      [
        withX
          ? "https://x.com/consocial_qa/status/1234567890\nPasted announcement:"
          : "",
        "Fictional QA brief for Desk Coffee. Make a dry office meme about a meeting that could have been an email. Audience: remote workers. Include #DeskCoffee in the post caption only. No logo required, no contest, no deadline, and no external submission. Use a real Pexels photo. This is a test draft.",
      ]
        .filter(Boolean)
        .join("\n"),
    );
  const started = Date.now();
  await page
    .getByRole("button", { name: "Create with agent", exact: true })
    .click();
  await page.waitForURL(/\/studio\//, { timeout: 60_000 });
  const id = new URL(page.url()).pathname.split("/").pop();
  report.campaignId = id;
  console.log("CAMPAIGN SAVED", id);
  let saved;
  for (let attempt = 0; attempt < 60; attempt++) {
    await page.waitForTimeout(5000);
    const response = await context.request.get(
      `${base}/_agent-native/actions/get-campaign`,
      { params: { id }, timeout: 30_000 },
    );
    assert.equal(
      response.status(),
      200,
      `Saved campaign could not be read (HTTP ${response.status()})`,
    );
    saved = await response.json();
    const blockers = saved.checks.filter(
      (check) => check.group === "creative" && check.kind === "block",
    );
    const body = await page.locator("body").innerText();
    if (attempt % 6 === 0)
      console.log(
        "DRAFT PROGRESS",
        JSON.stringify({
          version: saved.campaign.version,
          blockers: blockers.map((check) => check.id),
        }),
      );
    assert.doesNotMatch(
      body,
      /Failed to connect|agent is not available|agent unavailable|The agent stopped before finishing|Response failed|did not accept the request/i,
      "The chat reported a failed run",
    );
    const running = await page
      .getByRole("button", { name: /^Stop( generating| response)?$/i })
      .count();
    if (running === 0 && body.includes("Response ready")) {
      assert.deepEqual(
        blockers.map((check) => check.id),
        [],
        "The agent finished with unresolved creative blockers",
      );
      report.draftMs = Date.now() - started;
      break;
    }
  }
  assert.ok(report.draftMs, "The agent did not finish within five minutes");
  assert.equal(
    report.requests.filter((request) => !request.autoContinueOfRunId).length,
    1,
    "A fresh campaign must submit exactly one initial agent request",
  );
  assert.equal(
    new Set(report.requests.map((request) => request.threadId)).size,
    1,
  );
  assert.equal(
    new Set(report.requests.map((request) => request.turnId)).size,
    1,
  );
  report.submissions = await page.evaluate(() => window.__qaSubmissions);
  assert.ok(
    report.submissions.some((result) => result.delivered),
    "The shared chat runtime did not confirm delivery",
  );
  report.receiptMs =
    report.submissions.find((result) => result.delivered).at - started;
  if (startDelayMs)
    assert.ok(
      report.receiptMs >= startDelayMs,
      "The test did not exercise a delayed acknowledgement",
    );
  const { data, version } = saved.campaign;
  assert.equal(data.concepts.length, 3);
  assert.ok(
    data.brief.summary &&
      data.selectedConceptId &&
      data.caption &&
      data.altText,
  );
  assert.equal(data.composition.backgroundLocked, false);
  assert.ok(data.composition.layers.every((layer) => !layer.locked));
  assert.ok(data.caption.includes("#DeskCoffee"));
  assert.ok(
    !data.composition.layers.some((layer) =>
      layer.text.includes("#DeskCoffee"),
    ),
  );
  await expect(page.locator(".meme-load-status")).toHaveCount(0);
  assert.deepEqual(
    report.errors,
    [],
    "The browser reported a runtime error during campaign creation",
  );
  assert.equal(
    report.failures.filter(({ status }) => status === 401 || status >= 500)
      .length,
    0,
    "The hosted page lost authentication or encountered a server failure",
  );
  report.saved = {
    version,
    concepts: data.concepts.length,
    photoId: data.composition.background?.id,
    creativeBlockers: 0,
  };
  report.sourceStatuses = saved.sources.map((source) => source.status);
  report.ok = true;
  console.log(
    "PASS confirmed chat, complete unlocked draft and loaded photo",
    JSON.stringify(report.saved),
  );
} catch (error) {
  report.ok = false;
  report.error = error.message.split("\n")[0];
  await writeFile(
    reportPath.replace(/\.json$/, ".error.private.txt"),
    error.stack || error.message,
  );
  console.error(report.error);
  process.exitCode = 1;
} finally {
  if (context)
    await context
      .storageState({
        path: reportPath.replace(/\.json$/, ".storage.private.json"),
      })
      .catch(() => {});
  if (page) {
    report.submissions = await page
      .evaluate(() => window.__qaSubmissions)
      .catch(() => []);
    report.ui = await page
      .locator("body")
      .innerText()
      .catch(() => "");
    await page
      .screenshot({
        path: reportPath.replace(/\.json$/, ".png"),
        fullPage: true,
      })
      .catch(() => {});
  }
  // End any unfinished event stream before waiting for response bodies. A failed
  // test must not hang indefinitely while the agent response is still open.
  await page?.close().catch(() => {});
  await Promise.allSettled(streamReads);
  await writeFile(reportPath, JSON.stringify(report, null, 2));
  await browser.close();
}
