// Fresh live-agent proof. The model must retrieve a real public source via app actions.
// This is a product-humor exercise, not an official campaign or contest entry.
import { chromium, expect as baseExpect } from "@playwright/test";
import assert from "node:assert/strict";
import { writeFile } from "node:fs/promises";
const expect = baseExpect.configure({ timeout: 60_000 });
const base = "http://localhost:8100";
const browser = await chromium.launch({ headless: true });
try {
  const context = await browser.newContext({ storageState: ".tmp/qa-storage.json", viewport: { width: 1440, height: 1100 } });
  const page = await context.newPage();
  let threadId;
  page.on("request", request => {
    if (request.method() === "POST" && request.url().endsWith("/_agent-native/agent-chat")) threadId = request.postDataJSON()?.threadId ?? threadId;
  });
  const response = await context.request.post(`${base}/_agent-native/actions/create-campaign`, { data: {
    title: "Research proof — GitHub Actions", mode: "brand",
    intake: "Create an unofficial product-humor exercise about GitHub Actions for developers. This is QA, not a contest or a commissioned GitHub campaign. Read https://docs.github.com/en/actions/about-github-actions/understanding-github-actions with import-campaign-source. Extract three specific product facts with source-backed status and verbatim evidence quotes. Save three genuinely distinct concepts using factIndexes and a clear rationale connecting a product mechanism to the setup/payoff. Choose the strongest and complete an editable meme using real Pexels stock photography. Include #GitHubActions in post copy, no logos required. Avoid performance claims. Use a coherent setup and punchline, keep the image text concise and readable, and describe the actual photo and exact visible wording in alt text. Save and read back until all creative checks pass. Leave all layers unlocked. No creative approval, publishing or submission."
  }, timeout: 90_000 });
  assert.equal(response.status(), 200, await response.text());
  const { campaign } = await response.json(), id = campaign.id;
  const read = async () => {
    const r = await context.request.get(`${base}/_agent-native/actions/get-campaign`, { params: { id }, timeout: 30_000 });
    assert.equal(r.status(), 200); return r.json();
  };
  await page.goto(`${base}/studio/${id}`, { waitUntil: "domcontentloaded", timeout: 90_000 });
  await page.getByRole("heading", { name: campaign.title, exact: true }).waitFor({ timeout: 90_000 });
  const start = Date.now();
  await page.getByRole("button", { name: "Create a draft with the agent", exact: true }).click();
  const complete = r => r.sources.some(s => s.status === "read")
    && r.campaign.data.brief.facts.filter(f => f.status === "source-backed" && f.evidence?.length).length >= 3
    && r.campaign.data.concepts.length === 3 && r.campaign.data.concepts.every(c => c.factIndexes?.length)
    && r.campaign.data.selectedConceptId && !r.checks.some(c => c.group === "creative" && c.kind === "block");
  let result, previousVersion = 0;
  const until = start + 480_000;
  while (Date.now() < until) {
    result = await read();
    if (result.campaign.version !== previousVersion) {
      previousVersion = result.campaign.version;
      console.log("Agent saved", { id, version: previousVersion, sources: result.sources.map(s => s.status), facts: result.campaign.data.brief.facts.length, concepts: result.campaign.data.concepts.length });
    }
    await writeFile(".tmp/researched-agent-state.json", JSON.stringify({ id, threadId, elapsedMs: Date.now() - start }));
    if (complete(result)) break;
    await page.waitForTimeout(3000);
  }
  await writeFile(".tmp/researched-agent-result.json", JSON.stringify(result, null, 2));
  await writeFile(".tmp/researched-agent-ui.txt", await page.locator("body").innerText());
  assert.ok(complete(result), `Fresh agent draft incomplete: ${id}`);
  const draftMs = Date.now() - start;
  await expect(page.getByRole("button", { name: /^Stop( generating| response)?$/i })).toHaveCount(0, { timeout: 90_000 });
  await page.goto(`${base}/studio/${id}`, { waitUntil: "domcontentloaded", timeout: 90_000 });
  await page.getByRole("heading", { name: campaign.title, exact: true }).waitFor({ timeout: 90_000 });
  await expect(page.locator(".meme-load-status")).toHaveCount(0);
  await page.screenshot({ path: ".tmp/researched-agent-studio.png", fullPage: true });
  const exported = await context.request.post(`${base}/_agent-native/actions/export-campaign`, { data: { id, version: result.campaign.version } });
  assert.equal(exported.status(), 200, await exported.text());
  const links = await exported.json();
  const png = await context.request.get(base + links.imageUrl, { timeout: 90_000 });
  assert.equal(png.status(), 200);
  await writeFile(".tmp/researched-agent-export.png", await png.body());
  const copy = await context.request.get(base + links.copyUrl);
  assert.equal(copy.status(), 200);
  await writeFile(".tmp/researched-agent-export.txt", await copy.text());
  await writeFile(".tmp/researched-agent-proof.json", JSON.stringify({ id, threadId, fresh: true, draftMs, version: result.campaign.version, sourcedFacts: result.campaign.data.brief.facts.length, exported: true }, null, 2));
  console.log("PASS fresh researched agent draft", { id, version: result.campaign.version, draftMs });
} finally { await browser.close(); }
