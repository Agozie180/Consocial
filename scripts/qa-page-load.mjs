// Read-only hosted rendering check. Exercises real SSR and browser hydration
// without consuming model quota or creating a campaign.
import assert from "node:assert/strict";
import { writeFile } from "node:fs/promises";
import { parseArgs } from "node:util";

import { chromium } from "@playwright/test";

const { values, positionals } = parseArgs({
  allowPositionals: true,
  options: {
    "storage-state": { type: "string" },
    report: { type: "string" },
  },
});
const baseURL = positionals[0] || "http://localhost:8100";
const reportPath = values.report || ".tmp/page-load-qa.json";
const report = {
  baseURL,
  checkedAt: new Date().toISOString(),
  loads: [],
  errors: [],
};
const browser = await chromium.launch({ headless: true });
let page;
try {
  const context = await browser.newContext({
    baseURL,
    storageState: values["storage-state"] || ".tmp/qa-storage.json",
    viewport: { width: 1440, height: 1000 },
  });
  page = await context.newPage();
  page.on("pageerror", (error) => report.errors.push(error.message));
  for (const reload of [false, true]) {
    const started = Date.now();
    const response = reload
      ? await page.reload({ waitUntil: "domcontentloaded", timeout: 90_000 })
      : await page.goto("/projects", {
          waitUntil: "domcontentloaded",
          timeout: 90_000,
        });
    assert.equal(response?.status(), 200, "The document failed to load");
    const html = await response.text();
    const serverStyles = [
      ...html.matchAll(
        /<link\b(?=[^>]*\brel="stylesheet")(?=[^>]*\bhref="([^"]+)")[^>]*>/g,
      ),
    ].map((match) => match[1]);
    assert.ok(serverStyles.length, "The server omitted the app's stylesheets");
    await page
      .getByRole("button", { name: "For a brand", exact: true })
      .waitFor({ state: "visible", timeout: 90_000 });
    // Trial click verifies that the loaded interface is actually interactive.
    await page
      .getByRole("button", { name: "For a brand", exact: true })
      .click({ trial: true, timeout: 30_000 });
    const browserStyles = await page
      .locator('link[rel="stylesheet"]')
      .evaluateAll((links) =>
        links.map((link) => ({
          href: link.getAttribute("href"),
          loaded: Boolean(link.sheet),
        })),
      );
    const loadedStyles = new Set(
      browserStyles.filter((style) => style.loaded).map((style) => style.href),
    );
    assert.ok(
      serverStyles.every((href) => loadedStyles.has(href)),
      "Hydration replaced or failed to load a server-rendered stylesheet",
    );
    assert.deepEqual(
      report.errors,
      [],
      "The browser reported a rendering error",
    );
    report.loads.push({
      reload,
      elapsedMs: Date.now() - started,
      serverStyles,
    });
  }
  report.ok = true;
  console.log("PASS server styles, hydration, interactive page and reload");
} catch (error) {
  report.ok = false;
  report.error = error.message.split("\n")[0];
  console.error(report.error);
  process.exitCode = 1;
} finally {
  if (page)
    await page
      .screenshot({
        path: reportPath.replace(/\.json$/, ".png"),
        fullPage: true,
      })
      .catch(() => {});
  await writeFile(reportPath, JSON.stringify(report, null, 2));
  await browser.close();
}
