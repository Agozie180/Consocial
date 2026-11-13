import {
  createAISDKEngine,
  getAgentEngineEntry,
  registerBuiltinEngines,
  type AgentEngine,
  type EngineEvent,
} from "@agent-native/core/agent/engine";

type EngineFactory = NonNullable<
  ReturnType<typeof getAgentEngineEntry>
>["create"];
type ErrorStop = Extract<EngineEvent, { type: "stop"; reason: "error" }>;

const CONSOCIAL_GOOGLE_FALLBACK = Symbol("consocial-google-fallback");
const CONSOCIAL_OPENAI_RESPONSES = Symbol("consocial-openai-responses");

type MarkedEngineFactory = EngineFactory & {
  [CONSOCIAL_GOOGLE_FALLBACK]?: true;
  [CONSOCIAL_OPENAI_RESPONSES]?: true;
};

function isImmediateGoogleOverload(event: EngineEvent): event is ErrorStop {
  if (event.type !== "stop" || event.reason !== "error") return false;
  const code = event.errorCode?.toLowerCase();
  return (
    event.statusCode === 429 ||
    event.statusCode === 503 ||
    event.statusCode === 529 ||
    code === "http_429" ||
    code === "http_503" ||
    code === "http_529" ||
    code === "overloaded_error" ||
    code === "provider_transient_rejection"
  );
}

function googleFallbackModel(engine: AgentEngine, requested: string) {
  const supported = [...new Set(engine.supportedModels)].filter(
    (model) => model !== requested,
  );
  if (!supported.length) return undefined;
  const family = requested.includes("flash-lite")
    ? "flash-lite"
    : requested.includes("flash")
      ? "flash"
      : requested.includes("pro")
        ? "pro"
        : undefined;
  const sameFamily = family
    ? supported.find((model) => model.includes(family))
    : undefined;
  if (sameFamily) return sameFamily;
  return supported.includes(engine.defaultModel)
    ? engine.defaultModel
    : supported[0];
}

function isModelOutput(event: EngineEvent) {
  if (event.type === "gateway-heartbeat" || event.type === "usage") {
    return false;
  }
  if (event.type === "assistant-content") return event.parts.length > 0;
  return event.type !== "stop";
}

/**
 * Gemini can reject one model as temporarily overloaded after the AI SDK has
 * already retried it. Fail over only when the request produced no model output,
 * so tool calls and visible text can never be duplicated.
 */
export function withGoogleOverloadFallback(engine: AgentEngine): AgentEngine {
  return {
    ...engine,
    async *stream(options) {
      const fallbackModel = googleFallbackModel(engine, options.model);
      if (!fallbackModel) {
        yield* engine.stream(options);
        return;
      }

      let immediateOverload: ErrorStop | undefined;
      let emptyAssistantContent:
        | Extract<EngineEvent, { type: "assistant-content" }>
        | undefined;
      let producedOutput = false;
      try {
        for await (const event of engine.stream(options)) {
          // The AI SDK engine emits an empty final-content frame before some
          // provider error stops. Buffer it so a successful fallback still
          // satisfies the one-assistant-content-per-stream contract.
          if (
            !producedOutput &&
            event.type === "assistant-content" &&
            event.parts.length === 0
          ) {
            emptyAssistantContent = event;
            continue;
          }
          if (!producedOutput && isImmediateGoogleOverload(event)) {
            immediateOverload = event;
            continue;
          }
          if (isModelOutput(event)) {
            producedOutput = true;
            emptyAssistantContent = undefined;
          } else if (event.type === "stop" && emptyAssistantContent) {
            yield emptyAssistantContent;
            emptyAssistantContent = undefined;
          }
          yield event;
        }
      } catch (error) {
        if (!immediateOverload || producedOutput) {
          if (emptyAssistantContent) yield emptyAssistantContent;
          throw error;
        }
        console.warn(
          `[agent-engine] ${options.model} was overloaded before producing output; retrying with ${fallbackModel}.`,
        );
        yield* engine.stream({ ...options, model: fallbackModel });
        return;
      }

      if (!immediateOverload || producedOutput) {
        if (emptyAssistantContent) yield emptyAssistantContent;
        return;
      }
      console.warn(
        `[agent-engine] ${options.model} was overloaded before producing output; retrying with ${fallbackModel}.`,
      );
      yield* engine.stream({ ...options, model: fallbackModel });
    },
  };
}

function configureGoogleOverloadFallback() {
  const entry = getAgentEngineEntry("ai-sdk:google");
  if (!entry) throw new Error("The Google engine is unavailable.");
  const current = entry.create as MarkedEngineFactory;
  if (current[CONSOCIAL_GOOGLE_FALLBACK]) return;
  const create = ((config) =>
    withGoogleOverloadFallback(current(config))) as MarkedEngineFactory;
  create[CONSOCIAL_GOOGLE_FALLBACK] = true;
  entry.create = create;
}

/** The chat picker sends an engine name, bypassing plugin-level engine config.
 * Configure the public registry factory so chat, titles, tools and diagnostics
 * agree on transport. Core still resolves and scopes every key and endpoint.
 */
export function configureConsocialEngine(mode: string | undefined) {
  if (mode && mode !== "responses" && mode !== "chat-completions") {
    throw new Error("OPENAI_API_MODE must be responses or chat-completions.");
  }
  registerBuiltinEngines();
  configureGoogleOverloadFallback();
  if (!mode || mode === "chat-completions") return;
  const entry = getAgentEngineEntry("ai-sdk:openai");
  if (!entry) throw new Error("The OpenAI engine is unavailable.");
  const current = entry.create as MarkedEngineFactory;
  if (current[CONSOCIAL_OPENAI_RESPONSES]) return;
  // The public getter returns the registered entry. Re-registering an existing
  // name is ignored outside tests; unregister is not a public package export.
  const create = ((config) =>
    createAISDKEngine("openai", {
      ...config,
      forceResponses: true,
    })) as MarkedEngineFactory;
  create[CONSOCIAL_OPENAI_RESPONSES] = true;
  entry.create = create;
}
