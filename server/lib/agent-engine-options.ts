import {
  createAISDKEngine,
  getAgentEngineEntry,
  registerBuiltinEngines,
} from "@agent-native/core/agent/engine";

/** The chat picker sends an engine name, bypassing plugin-level engine config.
 * Configure the public registry factory so chat, titles, tools and diagnostics
 * agree on transport. Core still resolves and scopes every key and endpoint.
 */
export function configureConsocialEngine(mode: string | undefined) {
  if (!mode || mode === "chat-completions") return;
  if (mode !== "responses") throw new Error("OPENAI_API_MODE must be responses or chat-completions.");
  registerBuiltinEngines();
  const entry = getAgentEngineEntry("ai-sdk:openai");
  if (!entry) throw new Error("The OpenAI engine is unavailable.");
  // The public getter returns the registered entry. Re-registering an existing
  // name is ignored outside tests; unregister is not a public package export.
  entry.create = (config) =>
    createAISDKEngine("openai", { ...config, forceResponses: true });
}
