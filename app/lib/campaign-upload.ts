import type { PendingCampaignFile } from "../../shared/campaign-intake";

export async function uploadCampaignFile(
  file: File,
  signal: AbortSignal,
): Promise<PendingCampaignFile> {
  const form = new FormData();
  form.append("file", file);
  const response = await fetch("/api/consocial/attachments", {
    method: "POST",
    body: form,
    signal,
  });
  if (!response.ok) {
    const body = await response.json().catch(() => null);
    throw new Error(
      body?.message && body.message !== "HTTPError"
        ? body.message
        : body?.statusMessage ||
            `Upload failed (${response.status}). Try again.`,
    );
  }
  return response.json();
}

export function campaignSourceFileUrl(id: string, sourceId: string) {
  return `/api/consocial/${encodeURIComponent(id)}/sources/${encodeURIComponent(sourceId)}`;
}
