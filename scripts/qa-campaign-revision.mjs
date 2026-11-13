// Live browser regression for revising a generated campaign, preserving a
// locked human edit, exporting both files, and reopening the saved result.
import assert from "node:assert/strict";
import { readFile, writeFile } from "node:fs/promises";
import { parseArgs } from "node:util";

import { chromium, expect as baseExpect } from "@playwright/test";

const { values, positionals } = parseArgs({
  allowPositionals: true,
  options: {
    "storage-state": { type: "string" },
    "initial-report": { type: "string" },
    report: { type: "string" },
  },
});
const base = positionals[0] || "http://localhost:8100";
const storageState = values["storage-state"] || ".tmp/qa-storage.json";
const initialReportPath =
  values["initial-report"] || ".tmp/campaign-agent-qa.json";
const reportPath = values.report || ".tmp/campaign-revision-qa.json";
const expect = baseExpect.configure({ timeout: 60_000 });
const initial = JSON.parse(await readFile(initialReportPath, "utf8"));
const id = initial.campaignId;
const threadId = initial.requests?.find(
  (request) => request.threadId,
)?.threadId;
assert.ok(
  id && threadId,
  "The creation report must include campaign and thread IDs",
);

const report = {
  base,
  campaignId: id,
  threadId,
  creationReportOk: initial.ok === true,
  creationReportError: initial.ok === true ? undefined : initial.error,
  checkedAt: new Date().toISOString(),
  errors: [],
  failures: [],
  requests: [],
};
const browser = await chromium.launch({ headless: true });
let context;
let page;
try {
  const sessionState = JSON.parse(await readFile(storageState, "utf8"));
  sessionState.cookies = sessionState.cookies.filter(
    (cookie) => !cookie.name.endsWith(".session_data"),
  );
  context = await browser.newContext({
    storageState: sessionState,
    extraHTTPHeaders: { Origin: base },
    viewport: { width: 1440, height: 1000 },
    acceptDownloads: true,
  });
  page = await context.newPage();
  page.setDefaultTimeout(60_000);
  page.on("pageerror", (error) => report.errors.push(error.message));
  page.on("response", (response) => {
    if (response.status() >= 400 && new URL(response.url()).origin === base) {
      report.failures.push({
        status: response.status(),
        path: new URL(response.url()).pathname,
      });
    }
  });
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
        at: new Date().toISOString(),
      });
    }
  });

  const read = async () => {
    const response = await context.request.get(
      `${base}/_agent-native/actions/get-campaign`,
      { params: { id }, timeout: 30_000 },
    );
    assert.equal(response.status(), 200, await response.text());
    return response.json();
  };
  const creativeBlockers = (saved) =>
    saved.checks.filter(
      (check) => check.group === "creative" && check.kind === "block",
    );

  await page.goto(`${base}/studio/${id}`, {
    waitUntil: "domcontentloaded",
    timeout: 90_000,
  });
  await page.locator(".studio-header").waitFor({ timeout: 90_000 });
  const before = await read();
  assert.deepEqual(creativeBlockers(before), []);
  const originalPhotoId = before.campaign.data.composition.background?.id;
  assert.ok(originalPhotoId, "The generated draft must have a Pexels photo");

  const manualText = "LIVE QA: This meeting could have been an email.";
  const setup = page.getByLabel("The setup", { exact: true });
  if (await setup.isEnabled()) {
    await setup.fill(manualText);
    await page
      .getByRole("button", { name: "Save changes", exact: true })
      .click();
    await expect(
      page.getByRole("button", { name: "Save changes", exact: true }),
    ).toBeDisabled();
    const lock = page.getByRole("button", {
      name: "Lock selected layer",
      exact: true,
    });
    if (await lock.isVisible()) await lock.click();
  } else {
    await expect(setup).toHaveValue(manualText);
  }
  await expect(setup).toBeDisabled();
  const locked = await read();
  assert.equal(locked.campaign.data.composition.layers[0].text, manualText);
  assert.equal(locked.campaign.data.composition.layers[0].locked, true);
  const exactVisibleTexts = locked.campaign.data.composition.layers.map(
    ({ text }) => text,
  );

  await page.goto(`${base}/chat/${threadId}`, {
    waitUntil: "domcontentloaded",
    timeout: 90_000,
  });
  const composer = page.locator('[role="textbox"][contenteditable="true"]');
  await composer.waitFor({ timeout: 90_000 });
  await composer.fill(
    `For campaign ${id}, read get-campaign and replace only the background with a DIFFERENT real Pexels office photo. Preserve every text layer exactly, especially my locked setup wording, and preserve all concepts and locks. Update the alt text for the actual new photo and literally include every exact visible string: ${exactVisibleTexts.map((text) => JSON.stringify(text)).join(", ")}. Review the preserved caption, save reviewCopy for both checked fields only after checking them against the final design, then read back and resolve every creative blocker. Do not approve or publish.`,
  );
  const revisionStarted = Date.now();
  await composer.press("Enter");

  let revised;
  for (let attempt = 0; attempt < 60; attempt++) {
    await page.waitForTimeout(5_000);
    revised = await read();
    const body = await page.locator("body").innerText();
    assert.doesNotMatch(
      body,
      /Response failed|The agent run failed|agent is not available|agent unavailable/i,
      "The chat reported a failed revision",
    );
    const photoId = revised.campaign.data.composition.background?.id;
    const running = await page
      .getByRole("button", { name: /^Stop( generating| response)?$/i })
      .count();
    if (
      revised.campaign.version > locked.campaign.version &&
      photoId &&
      photoId !== originalPhotoId &&
      creativeBlockers(revised).length === 0 &&
      running === 0 &&
      body.includes("Response ready")
    ) {
      report.revisionMs = Date.now() - revisionStarted;
      break;
    }
  }
  assert.ok(
    report.revisionMs,
    "The agent revision did not finish in five minutes",
  );
  assert.equal(
    report.requests.filter(
      (request) =>
        !request.autoContinueOfRunId && !request.internalContinuation,
    ).length,
    1,
    "The revision must submit exactly one user-authored agent request",
  );
  assert.equal(
    new Set(report.requests.map((request) => request.turnId)).size,
    1,
    "Internal continuation must stay on the original revision turn",
  );
  assert.deepEqual(
    revised.campaign.data.composition.layers,
    locked.campaign.data.composition.layers,
    "The agent must preserve every locked/manual text layer",
  );
  assert.notEqual(
    revised.campaign.data.composition.background.id,
    originalPhotoId,
  );
  assert.deepEqual(creativeBlockers(revised), []);
  for (const text of exactVisibleTexts) {
    assert.ok(
      revised.campaign.data.altText.includes(text),
      `The reviewed alt text omitted exact visible wording: ${text}`,
    );
  }

  await page.goto(`${base}/studio/${id}`, {
    waitUntil: "domcontentloaded",
    timeout: 90_000,
  });
  await expect(page.getByLabel("The setup", { exact: true })).toHaveValue(
    manualText,
  );
  await expect(page.locator(".meme-load-status")).toHaveCount(0);
  await page.getByRole("button", { name: "Export", exact: true }).click();
  const imageLink = page.getByRole("link", { name: /Download PNG/ });
  const copyLink = page.getByRole("link", { name: /Download copy/ });
  await imageLink.waitFor();
  const imageUrl = await imageLink.getAttribute("href");
  const copyUrl = await copyLink.getAttribute("href");
  assert.ok(imageUrl && copyUrl);
  const png = await context.request.get(new URL(imageUrl, base).toString(), {
    timeout: 60_000,
  });
  const pngBytes = await png.body();
  assert.equal(png.status(), 200, pngBytes.subarray(0, 400).toString());
  assert.deepEqual(
    [...pngBytes.subarray(0, 8)],
    [137, 80, 78, 71, 13, 10, 26, 10],
  );
  const copy = await context.request.get(new URL(copyUrl, base).toString());
  const copyText = await copy.text();
  assert.equal(copy.status(), 200, copyText);
  await writeFile(reportPath.replace(/\.json$/, ".png"), pngBytes);
  await writeFile(reportPath.replace(/\.json$/, ".txt"), copyText);
  assert.ok(copyText.includes(revised.campaign.data.caption));
  assert.match(copyText, /(?:IMAGE|PHOTO) CREDITS[\s\S]*Pexels/i);
  await page.keyboard.press("Escape");
  await page.reload({ waitUntil: "domcontentloaded", timeout: 90_000 });
  await expect(page.getByLabel("The setup", { exact: true })).toHaveValue(
    manualText,
  );
  await expect(page.locator(".meme-load-status")).toHaveCount(0);
  await page.screenshot({
    path: reportPath.replace(/\.json$/, ".studio.png"),
    fullPage: true,
    animations: "disabled",
  });

  const persistedState = await context.storageState();
  const reopened = await browser.newContext({
    storageState: persistedState,
    extraHTTPHeaders: { Origin: base },
    viewport: { width: 1440, height: 1000 },
  });
  const reopenedPage = await reopened.newPage();
  await reopenedPage.goto(`${base}/studio/${id}`, {
    waitUntil: "domcontentloaded",
    timeout: 90_000,
  });
  await expect(
    reopenedPage.getByLabel("The setup", { exact: true }),
  ).toHaveValue(manualText);
  await reopened.close();

  assert.deepEqual(report.errors, []);
  assert.equal(
    report.failures.filter(({ status }) => status === 401 || status >= 500)
      .length,
    0,
  );
  report.saved = {
    version: revised.campaign.version,
    originalPhotoId,
    revisedPhotoId: revised.campaign.data.composition.background.id,
    lockedTextPreserved: true,
    creativeBlockers: 0,
  };
  report.ok = true;
  console.log(
    "PASS live revision, locked text, exports, reload and session",
    JSON.stringify(report.saved),
  );
} catch (error) {
  report.ok = false;
  report.error = error.message.split("\n")[0];
  if (page) {
    report.ui = await page
      .locator("body")
      .innerText()
      .catch(() => "");
    await page
      .screenshot({
        path: reportPath.replace(/\.json$/, ".error.png"),
        fullPage: true,
      })
      .catch(() => {});
  }
  console.error(report.error);
  process.exitCode = 1;
} finally {
  await writeFile(reportPath, JSON.stringify(report, null, 2));
  await context?.close().catch(() => {});
  await browser.close();
}
