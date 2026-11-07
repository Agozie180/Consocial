import { chromium } from "@playwright/test";
import { mkdir, writeFile } from "node:fs/promises";
const browser = await chromium.launch({ headless: true });
try {
  const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
  const errors = [];
  page.on("pageerror", error => errors.push(error.message));
  await page.goto("http://localhost:8100/projects", { waitUntil: "domcontentloaded", timeout: 90000 });
  await page.waitForFunction(() => /Understands the brief|Something went wrong|Sign in|Internal Server Error/i.test(document.body?.innerText ?? ""), undefined, { timeout: 30000 }).catch(() => {});
  const localSignIn = page.getByRole("button", { name: "Continue as local dev" });
  if (new URL(page.url()).pathname === "/sign-in") await localSignIn.waitFor({ timeout: 60000 });
  if (await localSignIn.isVisible()) {
    await localSignIn.click();
    await page.getByRole("heading", { name: "Understands the brief. Gets the joke." }).waitFor({ timeout: 60000 });
  }
  await mkdir(".tmp", { recursive: true });
  await page.screenshot({ path: ".tmp/projects-desktop.png", fullPage: true });
  console.log(JSON.stringify({ url: page.url(), text: (await page.locator("body").innerText()).slice(0, 9000), errors }));
  await writeFile(".tmp/qa-storage.json", JSON.stringify(await page.context().storageState()));
} finally { await browser.close(); }
