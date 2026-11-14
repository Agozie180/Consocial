import { useEffect, useState, type ComponentProps } from "react";

import { Button } from "@/components/ui/button";

import { usesSecondPhoto } from "../../../shared/consocial";
import { MemeArtwork } from "../../../shared/MemeArtwork";

export function MemePreview(props: ComponentProps<typeof MemeArtwork>) {
  const photo =
    props.photoHref ??
    (props.composition.backgroundAssetId
      ? props.assetHrefs?.[props.composition.backgroundAssetId]
      : props.composition.background?.src);
  const second = usesSecondPhoto(props.composition.layout)
    ? (props.secondHref ?? props.composition.secondPhoto?.src)
    : undefined;
  const logo = props.logoHref;
  const overlayUrls = (props.composition.imageLayers ?? [])
    .map((layer) => props.assetHrefs?.[layer.assetId])
    .filter(Boolean)
    .join("\n");
  const [attempt, setAttempt] = useState(0);
  const [status, setStatus] = useState<"loading" | "ready" | "error">(
    "loading",
  );

  useEffect(() => {
    let cancelled = false;
    const images: HTMLImageElement[] = [];
    const urls = [photo, second, logo, ...overlayUrls.split("\n")].filter(
      (url): url is string => Boolean(url),
    );
    setStatus(urls.length ? "loading" : "ready");
    const timeout = window.setTimeout(() => {
      if (!cancelled) setStatus("error");
    }, 25_000);
    Promise.all(
      urls.map(
        (url) =>
          new Promise<void>((resolve, reject) => {
            const image = new Image();
            images.push(image);
            image.onload = () => resolve();
            image.onerror = () => reject(new Error("Image unavailable"));
            image.src = url;
          }),
      ),
    )
      .then(
        () => {
          if (!cancelled) setStatus("ready");
        },
        () => {
          if (!cancelled) setStatus("error");
        },
      )
      .finally(() => window.clearTimeout(timeout));
    return () => {
      cancelled = true;
      window.clearTimeout(timeout);
      images.forEach((image) => {
        image.onload = null;
        image.onerror = null;
      });
    };
  }, [photo, second, logo, overlayUrls, attempt]);

  return (
    <>
      <MemeArtwork key={attempt} {...props} />
      {(photo || overlayUrls) && status !== "ready" && (
        <div
          className="meme-load-status"
          role={status === "error" ? "alert" : "status"}
        >
          {status === "loading" ? (
            "Loading photos…"
          ) : (
            <>
              <span>A photo could not load. Your saved design is safe.</span>
              <Button
                size="sm"
                variant="outline"
                onClick={() => setAttempt((n) => n + 1)}
              >
                Retry photos
              </Button>
            </>
          )}
        </div>
      )}
    </>
  );
}
