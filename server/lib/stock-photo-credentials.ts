import { getAppConfig } from "@agent-native/core/app-config";
import {
  readDeployCredentialEnv,
  resolveSecretDetailed,
} from "@agent-native/core/server";
import {
  getRequestContext,
  getRequestUserEmail,
} from "@agent-native/core/server/request-context";

import { studioErrors } from "./consocial.js";

/** Pexels serves a public catalog; the standalone deployment owns its service key.
 * Personal and organization overrides still use the framework's scoped vault.
 * Never extend this fallback to private provider data or shared workspace apps.
 */
export async function resolveStockPhotoKey(): Promise<string> {
  if (!getRequestUserEmail()) {
    return studioErrors.noWrite(
      "Sign in to search stock photos.",
      "not_authenticated",
      {
        statusCode: 401,
      },
    );
  }
  const credential = await resolveSecretDetailed("PEXELS_API_KEY");
  if (credential.lookupFailed) {
    return studioErrors.noWrite(
      "Your saved Pexels connection could not be read. Try again shortly.",
      "provider_unavailable",
      { statusCode: 503 },
    );
  }
  if (credential.value?.trim()) return credential.value.trim();

  const request = getRequestContext();
  const workspace = getAppConfig().workspace;
  if (
    !workspace.isWorkspace &&
    !workspace.appsJson?.trim() &&
    request?.isSyntheticTraffic !== true &&
    request?.agentRunAnonymous !== true
  ) {
    const serviceKey = readDeployCredentialEnv("PEXELS_API_KEY")?.trim();
    if (serviceKey) return serviceKey;
  }
  return studioErrors.noWrite(
    "Pexels is not connected. Add a Pexels key in Settings → API keys, or configure the app's Pexels service key.",
    "setup_required",
    { statusCode: 409 },
  );
}
