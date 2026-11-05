import { randomUUID } from "node:crypto";
import fs from "node:fs/promises";
import path from "node:path";

import {
  PrivateBlobError,
  registerPrivateBlobProvider,
  type PrivateBlobProvider,
} from "@agent-native/core/private-blob";

// A private, explicitly development-only blob provider. Hosted deployments must
// use a configured durable provider; this never backs hosted SQL with local files.
export function createCampaignDevStorage(root: string): PrivateBlobProvider {
  const filePath = (id: string) => {
    if (!/^[a-f0-9-]{36}$/.test(id))
      throw new PrivateBlobError("Invalid file handle.", "corrupt");
    return path.join(root, id);
  };
  const missing = (error: unknown): never => {
    if ((error as NodeJS.ErrnoException).code === "ENOENT")
      throw new PrivateBlobError(
        "The uploaded file was not found.",
        "not_found",
      );
    throw new PrivateBlobError(
      "File storage is temporarily unavailable.",
      "unavailable",
      { cause: error },
    );
  };
  return {
    id: "consocial-development-files",
    name: "Consocial local development uploads",
    isConfigured: () =>
      process.env.NODE_ENV === "development" && !process.env.DATABASE_URL,
    handles: (request) =>
      request.metadata?.purpose === "consocial-campaign-source",
    async put(input) {
      const id = randomUUID();
      await fs.mkdir(root, { recursive: true });
      await fs.writeFile(filePath(id), input.data, { flag: "wx", mode: 0o600 });
      return {
        id,
        provider: this.id,
        opaque: true,
        encrypted: false,
        mimeType: input.mimeType,
        size: input.data.length,
        createdAt: new Date().toISOString(),
      };
    },
    async read(handle) {
      const data = await fs.readFile(filePath(handle.id)).catch(missing);
      return { data, mimeType: handle.mimeType, handle };
    },
    async delete(handle) {
      try {
        await fs.unlink(filePath(handle.id));
        return { deleted: true, provider: this.id };
      } catch (error) {
        if ((error as NodeJS.ErrnoException).code === "ENOENT")
          return { deleted: false, provider: this.id };
        return missing(error);
      }
    },
  };
}

export function registerCampaignDevStorage() {
  if (process.env.NODE_ENV === "development" && !process.env.DATABASE_URL)
    registerPrivateBlobProvider(
      createCampaignDevStorage(path.resolve("data", "campaign-files")),
    );
}
