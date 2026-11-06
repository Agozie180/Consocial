import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
  getPresignedS3ObjectUrl,
  getS3Object,
  s3FileUploadProvider,
  s3StorageKey,
} from "./s3-upload-provider.js";

function restoreEnv() {
  vi.unstubAllEnvs();
}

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
    vi.useRealTimers();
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

  describe("S3 gateways with an endpoint path", () => {
    beforeEach(() => {
      configureS3();
      vi.stubEnv(
        "ASSETS_STORAGE_ENDPOINT",
        "https://storage.example.com/storage/v1/s3/",
      );
      vi.stubEnv("ASSETS_STORAGE_REGION", "us-east-1");
      vi.useFakeTimers({ toFake: ["Date"] });
      vi.setSystemTime(new Date("2026-11-06T12:00:00Z"));
    });

    // Fixed SigV4 vectors use only the placeholder credentials in configureS3.
    // Checking the signature catches signing /bucket/key while sending /prefix/bucket/key.
    it("uploads with the full gateway path signed exactly once", async () => {
      vi.spyOn(Math, "random").mockReturnValue(0.5);
      vi.mocked(fetch).mockResolvedValue(new Response("", { status: 200 }));

      const result = await s3FileUploadProvider.upload({
        data: new Uint8Array([1, 2, 3]),
        filename: "preview.png",
        mimeType: "image/png",
      });

      expect(fetch).toHaveBeenCalledWith(
        "https://storage.example.com/storage/v1/s3/assets-bucket/assets/1793966400000-i.png",
        expect.objectContaining({
          method: "PUT",
          headers: expect.objectContaining({
            Authorization: expect.stringContaining(
              "Signature=b92f116af16ba06db9ab38799881f569b29417f1b26fbaf10a2008a4df02bcdc",
            ),
          }),
        }),
      );
      expect(new URL(result.url).pathname).toBe(
        "/storage/v1/s3/assets-bucket/assets/1793966400000-i.png",
      );
    });

    it("signs gateway reads with the encoded object path", async () => {
      vi.mocked(fetch).mockResolvedValue(
        new Response(new Uint8Array([4, 5, 6])),
      );

      const body = await getS3Object(s3StorageKey("assets/brand logo+.png"));

      expect([...body]).toEqual([4, 5, 6]);
      expect(fetch).toHaveBeenCalledWith(
        "https://storage.example.com/storage/v1/s3/assets-bucket/assets/brand%20logo%2B.png",
        expect.objectContaining({
          headers: expect.objectContaining({
            Authorization: expect.stringContaining(
              "Signature=639dfb9a636cc960240385828f420b7c1cb5950780f19aa59e1d80f5595b9855",
            ),
          }),
        }),
      );
    });

    it("presigns the complete gateway download URL", async () => {
      const signed = await getPresignedS3ObjectUrl(
        s3StorageKey("assets/brand logo+.png"),
        120,
      );
      const url = new URL(signed.url);

      expect(url.pathname).toBe(
        "/storage/v1/s3/assets-bucket/assets/brand%20logo%2B.png",
      );
      expect(url.searchParams.get("X-Amz-Signature")).toBe(
        "97c2a3be7dcf1d331db164d4ffb02adf6b77e386b741b13545ec49e1498d52c0",
      );
      expect(signed.expiresAt).toBe("2026-11-06T12:02:00.000Z");
    });
  });
});
