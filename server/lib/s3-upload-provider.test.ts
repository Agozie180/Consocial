import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
  getPresignedS3ObjectUrl,
  getS3Object,
  s3FileUploadProvider,
  s3StorageKey,
} from "./s3-upload-provider.js";

function restoreEnv() { vi.unstubAllEnvs(); }

function configureS3(publicBaseUrl?: string) {
  vi.stubEnv("IMAGES_STORAGE_BUCKET", undefined);
  vi.stubEnv("IMAGES_STORAGE_ACCESS_KEY_ID", undefined);
  vi.stubEnv("IMAGES_STORAGE_SECRET_ACCESS_KEY", undefined);
  vi.stubEnv("IMAGES_STORAGE_ENDPOINT", undefined);
  vi.stubEnv("IMAGES_STORAGE_REGION", undefined);
  vi.stubEnv("IMAGES_STORAGE_PUBLIC_BASE_URL", undefined);
  vi.stubEnv("S3_BUCKET", undefined);
  vi.stubEnv("S3_ACCESS_KEY_ID", undefined);
  vi.stubEnv("S3_SECRET_ACCESS_KEY", undefined);
  vi.stubEnv("S3_ENDPOINT", undefined);
  vi.stubEnv("S3_REGION", undefined);
  vi.stubEnv("S3_PUBLIC_BASE_URL", undefined);
  vi.stubEnv("ASSETS_STORAGE_BUCKET", "assets-bucket");
  vi.stubEnv("ASSETS_STORAGE_ACCESS_KEY_ID", "access-key");
  vi.stubEnv("ASSETS_STORAGE_SECRET_ACCESS_KEY", "secret-key");
  vi.stubEnv("ASSETS_STORAGE_ENDPOINT", "https://r2.example.com");
  vi.stubEnv("ASSETS_STORAGE_REGION", "auto");
  if (publicBaseUrl) {
    vi.stubEnv("ASSETS_STORAGE_PUBLIC_BASE_URL", publicBaseUrl);
  } else {
    vi.stubEnv("ASSETS_STORAGE_PUBLIC_BASE_URL", undefined);
  }
}

describe("s3FileUploadProvider", () => {
  beforeEach(() => {
    restoreEnv();
    vi.stubGlobal("fetch", vi.fn());
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
    restoreEnv();
  });

  it("returns a durable object id plus a signed URL when no public base URL exists", async () => {
    configureS3();
    vi.mocked(fetch).mockResolvedValue(new Response("", { status: 200 }));

    const result = await s3FileUploadProvider.upload({
      data: new Uint8Array([1, 2, 3]),
      filename: "preview.png",
      mimeType: "image/png",
    });

    expect(result.provider).toBe("s3");
    expect(result.id).toMatch(/^assets\/\d+-[a-z0-9]+\.png$/);
    expect(result.url).toContain("https://r2.example.com/assets-bucket/");
    expect(result.url).toContain("X-Amz-Signature=");
    expect(result.url).not.toBe(
      `https://r2.example.com/assets-bucket/${result.id}`,
    );
  });

  it("uses the configured public base URL for public buckets", async () => {
    configureS3("https://cdn.example.com/media");
    vi.mocked(fetch).mockResolvedValue(new Response("", { status: 200 }));

    const result = await s3FileUploadProvider.upload({
      data: new Uint8Array([1, 2, 3]),
      filename: "preview.png",
      mimeType: "image/png",
    });

    expect(result.provider).toBe("s3");
    expect(result.id).toMatch(/^assets\/\d+-[a-z0-9]+\.png$/);
    expect(result.url).toBe(`https://cdn.example.com/media/${result.id}`);
  });

  it("signs S3 handle reads instead of fetching raw private endpoints", async () => {
    configureS3();
    vi.mocked(fetch).mockResolvedValue(
      new Response(new Uint8Array([4, 5, 6]), { status: 200 }),
    );

    const body = await getS3Object(s3StorageKey("assets/example.png"));

    expect([...body]).toEqual([4, 5, 6]);
    expect(fetch).toHaveBeenCalledWith(
      "https://r2.example.com/assets-bucket/assets/example.png",
      expect.objectContaining({
        headers: expect.objectContaining({
          Authorization: expect.stringContaining("AWS4-HMAC-SHA256"),
        }),
      }),
    );
  });

  it("returns presigned URLs for private S3 handles", async () => {
    configureS3();

    const signed = await getPresignedS3ObjectUrl(
      s3StorageKey("assets/example.png"),
      120,
    );

    expect(signed.url).toContain(
      "https://r2.example.com/assets-bucket/assets/example.png",
    );
    expect(signed.url).toContain("X-Amz-Expires=120");
    expect(signed.url).toContain("X-Amz-Signature=");
  });
});
