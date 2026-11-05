import { parseOfficeDocument } from "@agent-native/core/ingestion";
import {
  resolveAttachment,
  unwrapAttachment,
  type AttachmentFile,
} from "@agent-native/core/private-blob";
import {
  getRequestOrgId,
  getRequestUserEmail,
} from "@agent-native/core/server/request-context";
import { unzipSync } from "fflate";
import sharp from "sharp";

import { campaignFileProblem } from "../../shared/campaign-intake.js";
import { studioErrors } from "./consocial.js";
import { extractUrls } from "./source-reader.js";

const MIME: Record<string, string> = {
  png: "image/png",
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  webp: "image/webp",
  pdf: "application/pdf",
  docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  txt: "text/plain",
  md: "text/markdown",
};
export async function inspectCampaignFile(file: AttachmentFile) {
  const problem = campaignFileProblem({
    name: file.filename,
    size: file.data.length,
  });
  if (problem) studioErrors.noWrite(problem, "invalid_attachment");
  const ext = file.filename.split(".").pop()!.toLowerCase();
  const mimeType = MIME[ext]!;
  if (mimeType.startsWith("image/")) {
    try {
      const meta = await sharp(file.data, {
        limitInputPixels: 30_000_000,
      }).metadata();
      if (
        !(ext === "jpg" || ext === "jpeg"
          ? meta.format === "jpeg"
          : meta.format === ext) ||
        (meta.pages ?? 1) > 1
      )
        studioErrors.noWrite(
          "Choose a still image whose contents match its file extension.",
          "invalid_attachment",
        );
    } catch {
      studioErrors.noWrite(
        "This image could not be opened. Try exporting it as PNG or JPG.",
        "invalid_attachment",
      );
    }
  } else if (ext === "pdf" && file.data.subarray(0, 5).toString() !== "%PDF-") {
    studioErrors.noWrite("This file is not a valid PDF.", "invalid_attachment");
  } else if (
    ext === "docx" &&
    !file.data.subarray(0, 4).equals(Buffer.from([80, 75, 3, 4]))
  ) {
    studioErrors.noWrite(
      "This file is not a valid Word document.",
      "invalid_attachment",
    );
  } else if ((ext === "txt" || ext === "md") && file.data.includes(0)) {
    studioErrors.noWrite(
      "Choose a UTF-8 text file, or upload the original document.",
      "invalid_attachment",
    );
  }
  if (ext === "docx") {
    try {
      let size = 0,
        count = 0,
        hasDocument = false;
      unzipSync(file.data, {
        filter: (entry) => {
          size += entry.originalSize;
          count++;
          if (size > 24 * 1024 * 1024 || count > 500)
            throw new Error("Document is too large after decompression.");
          if (entry.name === "word/document.xml") hasDocument = true;
          return false;
        },
      });
      if (!hasDocument) throw new Error("Missing Word document.");
    } catch {
      studioErrors.noWrite(
        "This Word file is damaged or too complex. Export the relevant pages as PDF or text.",
        "invalid_attachment",
      );
    }
  }
  return { filename: file.filename, mimeType, size: file.data.length };
}

export async function sourceFromAttachment(ref: string) {
  const ownerEmail = getRequestUserEmail();
  if (!ownerEmail)
    studioErrors.noWrite("Sign in to attach a file.", "not_authenticated", {
      statusCode: 401,
    });
  const orgId = getRequestOrgId() ?? null;
  const file = unwrapAttachment(
    await resolveAttachment(ref, { ownerEmail: ownerEmail!, orgId }),
  );
  const attachment = await inspectCampaignFile(file);
  let text = "";
  let note =
    "Uploaded by the user; external claims have not been independently checked.";
  if (attachment.mimeType.startsWith("image/")) {
    note +=
      " Screenshot or image: use read-campaign-attachment to inspect it. Transcribe visible requirements and mark unclear details as unknown.";
  } else {
    try {
      const parsed = await parseOfficeDocument({
        data: file.data,
        fileName: file.filename,
        mimeType: attachment.mimeType,
        signal: AbortSignal.timeout(20_000),
      });
      text = parsed.text.slice(0, 18000);
      if (parsed.text.length > 18000)
        note +=
          " Text preview limited to 18,000 characters; open the original for the rest.";
      if (!text.trim())
        note +=
          " No selectable text found. Add screenshots of the relevant pages or paste their text.";
      if (parsed.warnings.length)
        note += ` Parser notes: ${parsed.warnings.join("; ").slice(0, 500)}`;
    } catch {
      note +=
        " Text extraction was unavailable. The original is saved; paste the key requirements or add page screenshots.";
    }
  }
  return {
    title: attachment.filename,
    text,
    note,
    links: extractUrls(text),
    status: "user-supplied" as const,
    attachment,
    attachmentRef: ref,
    attachmentOwner: ownerEmail,
    attachmentOrg: orgId,
  };
}
