import { z } from "zod";

export const MAX_CAMPAIGN_FILE_BYTES = 8 * 1024 * 1024;
export const MAX_CAMPAIGN_FILES = 6;
export const CAMPAIGN_FILE_ACCEPT = ".png,.jpg,.jpeg,.webp,.pdf,.docx,.txt,.md";
export const attachmentInfoSchema = z.object({
  filename: z.string(),
  mimeType: z.string(),
  size: z.number(),
});
export type CampaignAttachmentInfo = z.infer<typeof attachmentInfoSchema>;
export type PendingCampaignFile = CampaignAttachmentInfo & { ref: string };

export function campaignFileProblem(file: {
  name: string;
  size: number;
}): string | null {
  if (!/\.(png|jpe?g|webp|pdf|docx|txt|md)$/i.test(file.name))
    return "Choose a PNG, JPG, WebP, PDF, Word, text, or Markdown file.";
  if (!file.size) return "This file is empty.";
  if (file.size > MAX_CAMPAIGN_FILE_BYTES)
    return "Each file can be up to 8 MB.";
  return null;
}
