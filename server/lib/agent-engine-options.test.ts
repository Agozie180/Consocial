import { randomUUID } from "node:crypto";

import {
  getAgentEngineEntry,
  registerBuiltinEngines,
  type AgentEngine,
  type EngineEvent,
} from "@agent-native/core/agent/engine";
import { afterEach, describe, expect, it, vi } from "vitest";

import {
  configureConsocialEngine,
  withGoogleOverloadFallback,
} from "./agent-engine-options.js";

// Use the installed registry and SDK: mocking the module previously hid an
// import that type declarations exposed but the runtime did not export.
registerBuiltinEngines();
const entry = getAgentEngineEntry("ai-sdk:openai")!;
const originalCreate = entry.create;
const googleEntry = getAgentEngineEntry("ai-sdk:google")!;
const originalGoogleCreate = googleEntry.create;
afterEach(() => {
  entry.create = originalCreate;
  googleEntry.create = originalGoogleCreate;
  vi.unstubAllEnvs();
});

function fakeEngine(
  stream: AgentEngine["stream"],
  supportedModels = ["gemini-primary", "gemini-backup"],
): AgentEngine {
  return {
    name: "ai-sdk:google",
    label: "Google Gemini",
    defaultModel: "gemini-backup",
    supportedModels,
    capabilities: {
      thinking: true,
      promptCaching: false,
      vision: true,
      computerUse: false,
      parallelToolCalls: true,
    },
    stream,
  };
}

const streamOptions = {
  model: "gemini-primary",
  systemPrompt: "Test",
  messages: [
    {
      role: "user" as const,
      content: [{ type: "text" as const, text: "Hello" }],
    },
  ],
  tools: [],
  abortSignal: AbortSignal.timeout(5_000),
};

describe("Consocial Gemini overload fallback", () => {
  it.each([
    { label: "rate limit", errorCode: "http_429", statusCode: 429 },
    { label: "overload", errorCode: "http_503", statusCode: 503 },
    { label: "provider overload", errorCode: "http_529", statusCode: 529 },
  ])(
    "uses a supported backup after an immediate $label without exposing the failed stop",
    async ({ errorCode, statusCode }) => {
      const calls: string[] = [];
      const base = fakeEngine(async function* (options) {
        calls.push(options.model);
        if (options.model === "gemini-primary") {
          yield { type: "gateway-heartbeat" } satisfies EngineEvent;
          yield {
            type: "usage",
            inputTokens: 0,
            outputTokens: 0,
          } satisfies EngineEvent;
          // This matches the AI SDK engine's real envelope when its full stream
          // reports an error without producing model content.
          yield {
            type: "assistant-content",
            parts: [],
          } satisfies EngineEvent;
          yield {
            type: "stop",
            reason: "error",
            error: "This model is currently experiencing high demand.",
            errorCode,
            statusCode,
          } satisfies EngineEvent;
          throw new Error("provider failed after retries");
        }
        yield { type: "text-delta", text: "Recovered" } satisfies EngineEvent;
        yield {
          type: "assistant-content",
          parts: [{ type: "text", text: "Recovered" }],
        } satisfies EngineEvent;
        yield { type: "stop", reason: "end_turn" } satisfies EngineEvent;
      });

      const events: EngineEvent[] = [];
      for await (const event of withGoogleOverloadFallback(base).stream(
        streamOptions,
      )) {
        events.push(event);
      }

      expect(calls).toEqual(["gemini-primary", "gemini-backup"]);
      expect(events).not.toContainEqual(
        expect.objectContaining({ type: "stop", reason: "error" }),
      );
      expect(events).toContainEqual({ type: "text-delta", text: "Recovered" });
      expect(events).toContainEqual({ type: "gateway-heartbeat" });
      expect(events.filter(({ type }) => type === "assistant-content")).toEqual(
        [
          {
            type: "assistant-content",
            parts: [{ type: "text", text: "Recovered" }],
          },
        ],
      );
    },
  );

  it("prefers a supported same-family backup over the engine default", async () => {
    const calls: string[] = [];
    const base = {
      ...fakeEngine(
        async function* (options) {
          calls.push(options.model);
          if (options.model === "gemini-3.1-flash-lite") {
            yield {
              type: "stop",
              reason: "error",
              error: "This model is currently experiencing high demand.",
              errorCode: "http_503",
              statusCode: 503,
            } satisfies EngineEvent;
            return;
          }
          yield { type: "text-delta", text: "Recovered" } satisfies EngineEvent;
          yield {
            type: "assistant-content",
            parts: [{ type: "text", text: "Recovered" }],
          } satisfies EngineEvent;
          yield { type: "stop", reason: "end_turn" } satisfies EngineEvent;
        },
        ["gemini-3.1-flash-lite", "gemini-3.5-flash-lite", "gemini-3.8-flash"],
      ),
      defaultModel: "gemini-3.8-flash",
    };

    for await (const _event of withGoogleOverloadFallback(base).stream({
      ...streamOptions,
      model: "gemini-3.1-flash-lite",
    })) {
      // Consume the synthetic stream.
    }

    expect(calls).toEqual(["gemini-3.1-flash-lite", "gemini-3.5-flash-lite"]);
  });

  it("does not retry after any model output", async () => {
    const calls: string[] = [];
    const base = fakeEngine(async function* (options) {
      calls.push(options.model);
      yield { type: "text-delta", text: "Partial" } satisfies EngineEvent;
      yield {
        type: "stop",
        reason: "error",
        error: "This model is currently experiencing high demand.",
        errorCode: "http_503",
        statusCode: 503,
      } satisfies EngineEvent;
      throw new Error("stream failed after output");
    });

    const events: EngineEvent[] = [];
    await expect(async () => {
      for await (const event of withGoogleOverloadFallback(base).stream(
        streamOptions,
      )) {
        events.push(event);
      }
    }).rejects.toThrow("stream failed after output");

    expect(calls).toEqual(["gemini-primary"]);
    expect(events).toContainEqual({ type: "text-delta", text: "Partial" });
  });

  it("does not retry after the model emits a tool call", async () => {
    const calls: string[] = [];
    const base = fakeEngine(async function* (options) {
      calls.push(options.model);
      yield {
        type: "tool-call",
        id: "call-1",
        name: "update-campaign",
        input: { id: "campaign-1" },
      } satisfies EngineEvent;
      yield {
        type: "stop",
        reason: "error",
        error: "This model is currently experiencing high demand.",
        errorCode: "http_503",
        statusCode: 503,
      } satisfies EngineEvent;
      throw new Error("stream failed after tool call");
    });

    await expect(async () => {
      for await (const _event of withGoogleOverloadFallback(base).stream(
        streamOptions,
      )) {
        // Consume the synthetic stream.
      }
    }).rejects.toThrow("stream failed after tool call");

    expect(calls).toEqual(["gemini-primary"]);
  });

  it("does not retry a non-overload provider failure", async () => {
    const calls: string[] = [];
    const base = fakeEngine(async function* (options) {
      calls.push(options.model);
      yield {
        type: "stop",
        reason: "error",
        error: "Invalid request",
        errorCode: "http_400",
        statusCode: 400,
      } satisfies EngineEvent;
      throw new Error("invalid request");
    });

    await expect(async () => {
      for await (const _event of withGoogleOverloadFallback(base).stream(
        streamOptions,
      )) {
        // Consume the synthetic failure.
      }
    }).rejects.toThrow("invalid request");
    expect(calls).toEqual(["gemini-primary"]);
  });

  it("installs the Google wrapper once", () => {
    configureConsocialEngine(undefined);
    const configured = googleEntry.create;
    configureConsocialEngine(undefined);
    expect(googleEntry.create).toBe(configured);
    expect(googleEntry.create).not.toBe(originalGoogleCreate);
  });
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
    const requestFetch = vi.fn<typeof fetch>(
      async () =>
        new Response(
          JSON.stringify({
            error: { message: "Transport test", type: "invalid_request_error" },
          }),
          {
            status: 400,
            headers: { "content-type": "application/json" },
          },
        ),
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
    })) {
      /* Consume the bounded, synthetic error response. */
    }

    expect(requestFetch).toHaveBeenCalledOnce();
    const [url, init] = requestFetch.mock.calls[0]!;
    expect(String(url)).toBe("https://gateway.example/v1/responses");
    expect(new Headers(init?.headers).get("authorization")).toBe(
      `Bearer ${credential}`,
    );
    expect(JSON.parse(String(init?.body))).toMatchObject({
      model: "gpt-6-astra",
      stream: true,
    });
  });

  it("keeps the framework default when no transport is forced", () => {
    configureConsocialEngine(undefined);
    configureConsocialEngine("chat-completions");
    expect(entry.create).toBe(originalCreate);
  });

  it("rejects invalid modes without changing the engine", () => {
    expect(() => configureConsocialEngine("response")).toThrow(
      "OPENAI_API_MODE",
    );
    expect(entry.create).toBe(originalCreate);
  });
});
