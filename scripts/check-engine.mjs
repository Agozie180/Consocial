import { request } from "@playwright/test";
const api = await request.newContext({ baseURL: "http://localhost:8100", storageState: ".tmp/qa-storage.json", extraHTTPHeaders: { Origin: "http://localhost:8100" } });
try {
  const list = await api.post("/_agent-native/actions/manage-agent-engine", { data: { action: "list" } });
  if (!list.ok()) throw new Error(`Engine lookup failed: HTTP ${list.status()}`);
  const state = await list.json();
  console.log("Current engine", state.current);
  const test = await api.post("/_agent-native/actions/manage-agent-engine", { data: { action: "test", engine: state.current.engine, model: process.argv[2] ?? state.current.model }, timeout: 60000 });
  console.log("Connection test", test.status(), (await test.text()).slice(0, 2000));
} finally { await api.dispose(); }
