import { defineAgentNativeConfig } from "@agent-native/core/config";

export default defineAgentNativeConfig({
  changelog: { enabled: true },
  // This standalone service supplies its model, Pexels and storage connections.
  // The generic first-run wizard otherwise makes a ready campaign screen inert
  // until each account chooses a second provider setup. Settings and the normal
  // engine readiness checks remain available for personal overrides or failures.
  onboarding: { firstRun: "off" },
});
