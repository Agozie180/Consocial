// Checks manual edits, locks, partial photo revisions and real draft exports.
// Run only against a labelled private QA campaign with a complete draft.
import assert from "node:assert/strict";
import { writeFile } from "node:fs/promises";
import { parseArgs } from "node:util";

import { chromium, expect as baseExpect } from "@playwright/test";
import sharp from "sharp";

const { values, positionals } = parseArgs({
  allowPositionals: true,
  options: {
    campaign: { type: "string" },
    "storage-state": { type: "string" },
    report: { type: "string" },
  },
});
const baseURL = positionals[0] || "http://localhost:8100";
const id = values.campaign;
assert.ok(id, "Supply --campaign with a private QA campaign ID");
const reportPath = values.report || ".tmp/campaign-revision-qa.json";
const report = {
  baseURL,
  campaignId: id,
  checkedAt: new Date().toISOString(),
  checks: [],
  errors: [],
};
const browser = await chromium.launch({ headless: true });
const expect = baseExpect.configure({ timeout: 60_000 });
let page;
try {
  const context = await browser.newContext({
    baseURL,
    storageState: values["storage-state"] || ".tmp/qa-storage.json",
    extraHTTPHeaders: { Origin: baseURL },
    viewport: { width: 1440, height: 1000 },
  });
  const api = context.request;
  const action = async (name, data, method = "POST") => {
    const response =
      method === "GET"
        ? await api.get(`/_agent-native/actions/${name}`, { params: data })
        : await api.post(`/_agent-native/actions/${name}`, { data });
    assert.equal(
      response.status(),
      200,
      `${name} returned HTTP ${response.status()}`,
    );
    return response.json();
  };
  const read = () => action("get-campaign", { id }, "GET");
  const initial = await read();
  assert.match(
    initial.campaign.title,
    /audit|QA|test/i,
    "This check requires a labelled QA campaign",
  );
  assert.equal(
    initial.checks.filter(
      (check) =>
        check.group === "creative" &&
        check.kind === "block" &&
        // A previously interrupted manual edit can leave copy pending review.
        // This check reviews both fields against the final photo below.
        !["review-caption", "review-altText"].includes(check.id),
    ).length,
    0,
  );
  assert.equal(
    initial.campaign.data.composition.layers[0].locked,
    false,
    "Run the revision check on a QA draft with an unlocked setup layer",
  );
  page = await context.newPage();
  page.on("pageerror", (error) => report.errors.push(error.message));
  const startup = Date.now();
  await page.goto(`/studio/${id}`, {
    waitUntil: "commit",
    timeout: 90_000,
  });
  await page
    .getByRole("heading", { name: initial.campaign.title, exact: true })
    .waitFor({ state: "visible", timeout: 120_000 });
  report.startupMs = Date.now() - startup;
  console.log("STUDIO READY", report.startupMs, "ms");
  await expect(page.getByLabel("The setup", { exact: true })).toHaveValue(
    initial.campaign.data.composition.layers[0].text,
  );
  await expect(page.getByLabel("Post copy", { exact: true })).toHaveValue(
    initial.campaign.data.caption,
  );
  report.checks.push("studio text and caption match the agent's saved draft");
  const manual =
    initial.campaign.data.composition.layers[0].text ===
    "This meeting could have been a coffee break."
      ? "A coffee break would have been more useful than this meeting."
      : "This meeting could have been a coffee break.";
  const caption = "Another meeting that could have been an email. #DeskCoffee";
  await page.getByLabel("The setup", { exact: true }).fill(manual);
  await page.getByLabel("Post copy", { exact: true }).fill(caption);
  const saveStarted = Date.now();
  await page.getByRole("button", { name: "Save changes", exact: true }).click();
  await expect(
    page.getByRole("button", { name: "Lock selected layer", exact: true }),
  ).toBeEnabled();
  const savedManual = (await read()).campaign;
  assert.ok(savedManual.version > initial.campaign.version);
  assert.equal(savedManual.data.composition.layers[0].text, manual);
  assert.equal(savedManual.data.caption, caption);
  report.manualSaveMs = Date.now() - saveStarted;
  await page
    .getByRole("button", { name: "Lock selected layer", exact: true })
    .click();
  await expect(page.getByLabel("The setup", { exact: true })).toBeDisabled();
  const locked = (await read()).campaign;
  assert.equal(locked.data.composition.layers[0].text, manual);
  assert.equal(locked.data.composition.layers[0].locked, true);
  assert.equal(locked.data.caption, caption);
  const photos = await action(
    "search-stock-photos",
    { query: "office worker desk", page: 1 },
    "GET",
  );
  const photo = photos.photos.find(
    (candidate) => candidate.id !== locked.data.composition.background?.id,
  );
  assert.ok(photo, "Pexels did not return an alternative photo");
  const baselineResponse = await api.get("/_agent-native/poll", {
    params: { since: 0 },
  });
  assert.equal(
    baselineResponse.status(),
    200,
    "Sync baseline could not be read",
  );
  const baseline = await baselineResponse.json();
  assert.ok(Number.isFinite(baseline.version), "Sync baseline has no version");
  const changed = (
    await action("update-campaign", {
      id,
      expectedVersion: locked.version,
      patch: { composition: { background: photo } },
      note: "QA partial photo revision",
    })
  ).campaign;
  assert.deepEqual(
    changed.data.composition.layers,
    locked.data.composition.layers,
  );
  assert.equal(changed.data.caption, caption);
  assert.equal(changed.data.altText, locked.data.altText);
  assert.deepEqual(changed.data.copyReview, { caption: false, altText: false });
  report.checks.push(
    "manual text and copy persist through a partial photo change",
  );
  await expect
    .poll(
      async () => {
        const response = await api.get("/_agent-native/poll", {
          params: { since: baseline.version },
        });
        assert.equal(response.status(), 200, "Sync check lost its session");
        const changes = await response.json();
        return changes.events.some(
          (event) =>
            event.source === "action" && event.key === "update-campaign",
        );
      },
      { message: "The saved campaign edit did not reach the sync transport" },
    )
    .toBe(true);
  report.checks.push("poll transport delivers the saved campaign change");
  const unlock = await api.post("/_agent-native/actions/update-campaign", {
    data: {
      id,
      expectedVersion: changed.version,
      patch: {
        composition: {
          layers: changed.data.composition.layers.map((layer) => ({
            ...layer,
            locked: false,
          })),
        },
      },
      note: "QA unapproved unlock",
    },
  });
  assert.equal(unlock.status(), 409, "Agent/API unlock must require approval");
  assert.equal((await read()).campaign.version, changed.version);
  report.checks.push("unapproved unlock refused without changing the revision");
  const stale = await api.post("/_agent-native/actions/export-campaign", {
    data: { id, version: changed.version },
  });
  assert.equal(stale.status(), 400, "Stale delivery copy must block export");
  assert.match(
    await stale.text(),
    /export_not_ready/,
    "Export must fail for creative readiness, not an unrelated request error",
  );
  const altText = `${photo.alt} Visible text: ${changed.data.composition.layers.map((layer) => `“${layer.text}”`).join("; ")}`;
  const reviewed = (
    await action("update-campaign", {
      id,
      expectedVersion: changed.version,
      patch: { altText },
      reviewCopy: ["caption", "altText"],
      note: "QA reviewed copy against the revised photo and exact visible wording",
    })
  ).campaign;
  report.checks.push(
    "stale copy blocks export until reviewed against the revised design",
  );
  const links = await action("export-campaign", {
    id,
    version: reviewed.version,
  });
  const png = await api.get(links.imageUrl, { timeout: 60_000 });
  assert.equal(png.status(), 200);
  const bytes = await png.body();
  assert.deepEqual(
    [...bytes.subarray(0, 8)],
    [137, 80, 78, 71, 13, 10, 26, 10],
  );
  if (reviewed.data.composition.layout === "reaction") {
    const metadata = await sharp(bytes).metadata();
    const pixels = await sharp(bytes)
      .extract({
        left: 0,
        top: 0,
        width: metadata.width,
        height: Math.floor(metadata.height / 4),
      })
      .removeAlpha()
      .raw()
      .toBuffer();
    let ink = 0;
    for (let i = 0; i < pixels.length; i += 3) {
      if (Math.min(pixels[i], pixels[i + 1], pixels[i + 2]) < 200) ink++;
    }
    assert.ok(ink > 500, "The exported PNG omitted its visible setup caption");
    report.checks.push("exported PNG contains visible caption text");
  }
  const copy = await api.get(links.copyUrl);
  assert.equal(copy.status(), 200);
  assert.ok((await copy.text()).includes(caption));
  await writeFile(reportPath.replace(/\.json$/, "-export.png"), bytes);
  await writeFile(
    reportPath.replace(/\.json$/, "-export.txt"),
    await copy.text(),
  );
  await page.reload({ waitUntil: "commit" });
  await expect(page.getByLabel("The setup", { exact: true })).toHaveValue(
    manual,
  );
  await expect(page.getByLabel("The setup", { exact: true })).toBeDisabled();
  await expect(page.locator(".meme-load-status")).toHaveCount(0);
  await page.screenshot({
    path: reportPath.replace(/\.json$/, ".png"),
    fullPage: true,
  });
  report.checks.push(
    "PNG/text downloads and reloaded UI match the saved revision",
  );
  report.version = reviewed.version;
  assert.deepEqual(
    report.errors,
    [],
    "The browser reported a runtime error during campaign revision",
  );
  report.ok = true;
  console.log(JSON.stringify(report));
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
  if (page && !report.ok) {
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
  await writeFile(reportPath, JSON.stringify(report, null, 2));
  await browser.close();
}
