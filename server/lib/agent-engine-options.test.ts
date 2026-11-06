import { randomUUID } from "node:crypto";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  getAgentEngineEntry,
  registerBuiltinEngines,
} from "@agent-native/core/agent/engine";
import { configureConsocialEngine } from "./agent-engine-options.js";

// Use the installed registry and SDK: mocking the module previously hid an
// import that type declarations exposed but the runtime did not export.
registerBuiltinEngines();
const entry = getAgentEngineEntry("ai-sdk:openai")!;
const originalCreate = entry.create;
afterEach(() => {
  entry.create = originalCreate;
  vi.unstubAllEnvs();
});

describe("Consocial OpenAI transport", () => {
  it("uses Responses through the real registry and preserves the scoped request", async () => {
    vi.stubEnv("NODE_ENV", "production");
    const requiredEnvVars = entry.requiredEnvVars;
    configureConsocialEngine("responses");
    configureConsocialEngine("responses");
    registerBuiltinEngines();
    expect(getAgentEngineEntry("ai-sdk:openai")).toBe(entry);
    expect(entry.requiredEnvVars).toBe(requiredEnvVars);

    const credential = randomUUID();
    const requestFetch = vi.fn<typeof fetch>(async () =>
      new Response(JSON.stringify({ error: { message: "Transport test", type: "invalid_request_error" } }), {
        status: 400,
        headers: { "content-type": "application/json" },
      }),
    );
    const engine = entry.create({
      apiKey: credential,
      baseUrl: "https://gateway.example/v1",
      allowEnvFallback: false,
      skipCredentialFailureTracking: true,
      requestFetch,
    });
    for await (const _event of engine.stream({
      model: "gpt-6-astra",
      systemPrompt: "Transport test",
      messages: [{ role: "user", content: [{ type: "text", text: "Hello" }] }],
      tools: [],
      abortSignal: AbortSignal.timeout(5_000),
    })) { /* Consume the bounded, synthetic error response. */ }

    expect(requestFetch).toHaveBeenCalledOnce();
    const [url, init] = requestFetch.mock.calls[0]!;
    expect(String(url)).toBe("https://gateway.example/v1/responses");
    expect(new Headers(init?.headers).get("authorization")).toBe(`Bearer ${credential}`);
    expect(JSON.parse(String(init?.body))).toMatchObject({ model: "gpt-6-astra", stream: true });
  });

  it("keeps the framework default when no transport is forced", () => {
    configureConsocialEngine(undefined);
    configureConsocialEngine("chat-completions");
    expect(entry.create).toBe(originalCreate);
  });

  it("rejects invalid modes without changing the engine", () => {
    expect(() => configureConsocialEngine("response")).toThrow("OPENAI_API_MODE");
    expect(entry.create).toBe(originalCreate);
  });
});
