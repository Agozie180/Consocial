import {
  actionErrorMessage,
  callAction,
} from "@agent-native/core/client/hooks";
import { IconSearch, IconArrowUpRight } from "@tabler/icons-react";
import { useState } from "react";

import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";

import type { StockPhoto } from "../../../shared/consocial";

export function StockPicker({
  open,
  onClose,
  onChoose,
  initialQuery,
}: {
  open: boolean;
  onClose: () => void;
  onChoose: (photo: StockPhoto) => void;
  initialQuery: string;
}) {
  const [query, setQuery] = useState(initialQuery || "office reaction"),
    [photos, setPhotos] = useState<StockPhoto[]>([]),
    [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  async function search() {
    setBusy(true);
    setError("");
    try {
      const result = await callAction(
        "search-stock-photos",
        { query, page: 1 },
        { method: "GET" },
      );
      setPhotos(result.photos);
      if (!result.photos.length)
        setError("No photos found. Try a different situation or subject.");
    } catch (e) {
      setError(
        actionErrorMessage(e) ?? "Photo search could not connect. Try again.",
      );
    } finally {
      setBusy(false);
    }
  }
  return (
    <Dialog open={open} onOpenChange={(v) => !v && onClose()}>
      <DialogContent className="stock-dialog consocial">
        <DialogHeader>
          <DialogTitle>Find the right reaction</DialogTitle>
          <DialogDescription>
            Search photos by Pexels. Try a situation, an expression, or a
            subject.
          </DialogDescription>
        </DialogHeader>
        <form
          className="stock-search"
          onSubmit={(e) => {
            e.preventDefault();
            void search();
          }}
        >
          <Input
            autoFocus
            aria-label="Search Pexels"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="e.g. frustrated office worker"
          />
          <Button type="submit" disabled={busy || query.trim().length < 2}>
            <IconSearch size={17} />
            {busy ? "Searching…" : "Search"}
          </Button>
        </form>
        {error && (
          <p role="alert" className="error-message">
            {error}
          </p>
        )}
        <div className="stock-grid">
          {photos.map((photo) => (
            <div key={photo.id}>
              <button
                onClick={() => {
                  onChoose(photo);
                  onClose();
                }}
                aria-label={`Use photo by ${photo.photographer}: ${photo.alt}`}
              >
                <img src={photo.thumb} alt={photo.alt} />
              </button>
              <a href={photo.url} target="_blank" rel="noreferrer">
                {photo.photographer}
                <IconArrowUpRight size={12} />
              </a>
            </div>
          ))}
        </div>
        {!photos.length && !busy && !error && (
          <div className="stock-empty">
            <IconSearch size={28} />
            <p>A good expression is half the joke.</p>
          </div>
        )}
        <a
          className="pexels-credit"
          href="https://www.pexels.com"
          target="_blank"
          rel="noreferrer"
        >
          Photos provided by Pexels
        </a>
      </DialogContent>
    </Dialog>
  );
}
