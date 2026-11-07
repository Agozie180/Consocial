// Explicit editorial pass after the measured live run. Never count this as autonomous output.
import { request } from "@playwright/test";
import { readFile, writeFile } from "node:fs/promises";
import assert from "node:assert/strict";
const { id } = JSON.parse(await readFile(".tmp/researched-agent-proof.json", "utf8"));
const base = "http://localhost:8100";
const api = await request.newContext({ storageState: ".tmp/qa-storage.json" });
try {
  const response = await api.get(`${base}/_agent-native/actions/get-campaign`, { params: { id } });
  assert.equal(response.status(), 200);
  const { campaign, sources } = await response.json();
  const source = sources.find(s => s.status === "read" && s.url.startsWith("https://docs.github.com/"));
  assert.ok(source);
  const quote = "For example, you can run a workflow to automatically add the appropriate labels whenever someone creates a new issue in your repository.";
  assert.ok(source.text.replace(/\s+/g, " ").includes(quote));
  const data = structuredClone(campaign.data);
  data.brief.facts[0].text = "Each GitHub Actions runner can run one job at a time.";
  const eventFact = data.brief.facts.length;
  data.brief.facts.push({ text: "A workflow can automatically label a newly created issue.", status: "source-backed", sourceIds: [source.id], evidence: [{ sourceId: source.id, quote }] });
  data.concepts = [
    { id: "concept-1", title: "Deploy won the race", hook: "I wrote a sequence. My jobs saw a race.", rationale: "The docs say jobs with no dependencies run in parallel. The deploy job bragging about finishing first makes the missing order the joke.", stockQuery: "frustrated developer desktop monitor", layout: "reaction", setup: data.composition.layers[0].text, payoff: "Deploy job: “FIRST.”", factIndexes: [2] },
    { id: "concept-2", title: "One job. Literally.", hook: "Fifty assignments. One very literal runner.", rationale: "A runner handles one job at a time. The payoff personifies that precise limit instead of inventing a speed or capacity guarantee.", stockQuery: "person carrying stack paperwork", layout: "reaction", setup: "I gave one runner 50 jobs.", payoff: "IT TOOK “ONE JOB AT A TIME” PERSONALLY.", factIndexes: [0] },
    { id: "concept-3", title: "After lunch", hook: "The issue got a label before I got a sandwich.", rationale: "The official example automatically labels new issues. A delayed human promise versus an already-finished workflow makes that event-driven use concrete.", stockQuery: "office worker eating sandwich laptop", layout: "reaction", setup: "Me: “I'll label that issue after lunch.”", payoff: "GitHub Actions: “Already done.”", factIndexes: [eventFact] },
  ];
  data.selectedConceptId = "concept-1";
  data.composition.layers[1] = { ...data.composition.layers[1], text: data.concepts[0].payoff, y: 81, fontSize: 62 };
  data.caption = "I arranged the YAML like a queue. GitHub Actions saw jobs with no dependencies and started a race. Set the job dependencies when order matters. #GitHubActions";
  data.altText = `A man in glasses holds his forehead beside a desktop monitor. Header text: ${data.composition.layers[0].text} Bottom text: ${data.concepts[0].payoff}`;
  const savedResponse = await api.post(`${base}/_agent-native/actions/update-campaign`, { data: { id, expectedVersion: campaign.version, patch: data, reviewCopy: ["caption", "altText"], note: "Codex editorial pass: concise payoff and correctly linked alternative concepts" } });
  assert.equal(savedResponse.status(), 200, await savedResponse.text());
  const saved = await savedResponse.json();
  assert.deepEqual(saved.campaign.data.composition.layers[0], campaign.data.composition.layers[0]);
  assert.equal(saved.checks.filter(c => c.group === "creative" && c.kind === "block").length, 0);
  const reread = await api.get(`${base}/_agent-native/actions/get-campaign`, { params: { id } });
  const persisted = await reread.json();
  assert.equal(persisted.campaign.version, saved.campaign.version);
  const exported = await api.post(`${base}/_agent-native/actions/export-campaign`, { data: { id, version: saved.campaign.version } });
  assert.equal(exported.status(), 200);
  const links = await exported.json();
  const png = await api.get(base + links.imageUrl, { timeout: 90_000 });
  assert.equal(png.status(), 200);
  await writeFile(".tmp/showcase-export.png", await png.body());
  await writeFile(".tmp/showcase-result.json", JSON.stringify(persisted, null, 2));
  await writeFile(".tmp/showcase-proof.json", JSON.stringify({ id, version: saved.campaign.version, editorialPass: "Codex after live Gemini draft and revision", lockedSetupPreserved: true, exported: true }, null, 2));
  console.log("PASS editorial showcase saved and exported", { id, version: saved.campaign.version });
} finally { await api.dispose(); }
