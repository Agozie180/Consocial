import {
  IconFileText,
  IconPaperclip,
  IconX,
  IconLoader2,
  IconCheck,
  IconRefresh,
} from "@tabler/icons-react";
import { useEffect, useRef, useState } from "react";

import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { uploadCampaignFile } from "@/lib/campaign-upload";

import {
  CAMPAIGN_FILE_ACCEPT,
  MAX_CAMPAIGN_FILES,
  campaignFileProblem,
  type PendingCampaignFile,
} from "../../../shared/campaign-intake";

type Item = {
  id: string;
  file: File;
  preview?: string;
  status: "uploading" | "ready" | "error";
  error?: string;
  result?: PendingCampaignFile;
};
export function CampaignIntake({
  value,
  onChange,
  onFilesChange,
  onBusyChange,
  placeholder,
  label = "Creative brief",
  disabled = false,
}: {
  value: string;
  onChange: (value: string) => void;
  onFilesChange: (files: PendingCampaignFile[]) => void;
  onBusyChange: (busy: boolean) => void;
  placeholder: string;
  label?: string;
  disabled?: boolean;
}) {
  const [items, setItems] = useState<Item[]>([]);
  const [dragging, setDragging] = useState(false);
  const [notice, setNotice] = useState("");
  const input = useRef<HTMLInputElement>(null);
  const files = useRef<Item[]>([]);
  const controllers = useRef(new Map<string, AbortController>());
  const previews = useRef(new Set<string>());
  const dragDepth = useRef(0);
  useEffect(() => {
    files.current = items;
    onFilesChange(items.flatMap((item) => (item.result ? [item.result] : [])));
    onBusyChange(items.some((item) => item.status !== "ready"));
  }, [items, onFilesChange, onBusyChange]);
  useEffect(
    () => () => {
      controllers.current.forEach((controller) => controller.abort());
      previews.current.forEach((url) => URL.revokeObjectURL(url));
    },
    [],
  );
  async function upload(item: Item) {
    const controller = new AbortController();
    controllers.current.set(item.id, controller);
    setItems((all) =>
      all.map((v) =>
        v.id === item.id ? { ...v, status: "uploading", error: undefined } : v,
      ),
    );
    try {
      const result = await uploadCampaignFile(item.file, controller.signal);
      setItems((all) =>
        all.map((v) =>
          v.id === item.id ? { ...v, status: "ready", result } : v,
        ),
      );
    } catch (error) {
      if (!controller.signal.aborted)
        setItems((all) =>
          all.map((v) =>
            v.id === item.id
              ? { ...v, status: "error", error: (error as Error).message }
              : v,
          ),
        );
    } finally {
      controllers.current.delete(item.id);
    }
  }
  function addFiles(incoming: File[]) {
    if (disabled) return;
    setNotice("");
    const accepted: Item[] = [];
    for (const file of incoming) {
      if (files.current.length + accepted.length >= MAX_CAMPAIGN_FILES) {
        setNotice("You can add up to six files at a time.");
        break;
      }
      const problem = campaignFileProblem(file);
      if (problem) {
        setNotice(`${file.name}: ${problem}`);
        continue;
      }
      if (
        [...files.current, ...accepted].some(
          (i) =>
            i.file.name === file.name &&
            i.file.size === file.size &&
            i.file.lastModified === file.lastModified,
        )
      )
        continue;
      const preview = /^image\//.test(file.type)
        ? URL.createObjectURL(file)
        : undefined;
      if (preview) previews.current.add(preview);
      accepted.push({
        id: crypto.randomUUID(),
        file,
        preview,
        status: "uploading",
      });
    }
    files.current = [...files.current, ...accepted];
    setItems(files.current);
    if (accepted.length) onBusyChange(true);
    accepted.forEach((item) => void upload(item));
  }
  function remove(item: Item) {
    controllers.current.get(item.id)?.abort();
    if (item.preview) {
      URL.revokeObjectURL(item.preview);
      previews.current.delete(item.preview);
    }
    files.current = files.current.filter((v) => v.id !== item.id);
    setItems(files.current);
  }
  return (
    <div
      className={`campaign-intake ${dragging ? "is-dragging" : ""}`}
      onDragEnter={(e) => {
        if (e.dataTransfer.types.includes("Files")) {
          e.preventDefault();
          dragDepth.current++;
          setDragging(true);
        }
      }}
      onDragOver={(e) => {
        if (e.dataTransfer.types.includes("Files")) e.preventDefault();
      }}
      onDragLeave={() => {
        if (--dragDepth.current <= 0) {
          dragDepth.current = 0;
          setDragging(false);
        }
      }}
      onDrop={(e) => {
        e.preventDefault();
        dragDepth.current = 0;
        setDragging(false);
        addFiles(Array.from(e.dataTransfer.files));
      }}
      onPaste={(e) => {
        const images = Array.from(e.clipboardData.files);
        if (images.length) {
          e.preventDefault();
          addFiles(images);
          const text = e.clipboardData.getData("text/plain");
          if (text) onChange(`${value}\n${text}`.slice(0, 15000));
        }
      }}
    >
      <Textarea
        aria-label={label}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        maxLength={15000}
        disabled={disabled}
      />
      <div className="intake-attachments" aria-live="polite">
        {items.map((item) => (
          <div className={`intake-file ${item.status}`} key={item.id}>
            {item.preview ? (
              <img src={item.preview} alt={`Preview of ${item.file.name}`} />
            ) : (
              <IconFileText size={26} />
            )}
            <div>
              <strong>{item.file.name}</strong>
              <small>
                {item.status === "uploading"
                  ? "Uploading…"
                  : item.status === "error"
                    ? item.error
                    : `${Math.max(1, Math.round(item.file.size / 1024))} KB · Ready`}
              </small>
            </div>
            {item.status === "uploading" ? (
              <IconLoader2 className="animate-spin" size={16} />
            ) : item.status === "ready" ? (
              <IconCheck size={16} />
            ) : (
              <Button
                variant="ghost"
                size="icon"
                aria-label={`Retry ${item.file.name}`}
                onClick={() => void upload(item)}
                disabled={disabled}
              >
                <IconRefresh size={16} />
              </Button>
            )}
            <Button
              variant="ghost"
              size="icon"
              aria-label={`Remove ${item.file.name}`}
              onClick={() => remove(item)}
              disabled={disabled}
            >
              <IconX size={16} />
            </Button>
          </div>
        ))}
      </div>
      <div className="intake-upload-row">
        <input
          ref={input}
          type="file"
          multiple
          accept={CAMPAIGN_FILE_ACCEPT}
          aria-label="Upload campaign files"
          className="sr-only"
          tabIndex={-1}
          onChange={(e) => {
            addFiles(Array.from(e.target.files || []));
            e.target.value = "";
          }}
          disabled={disabled}
        />
        <Button
          variant="outline"
          size="sm"
          onClick={() => input.current?.click()}
          disabled={disabled || items.length >= MAX_CAMPAIGN_FILES}
        >
          <IconPaperclip size={16} /> Add files
        </Button>
        <span>or drop files / paste a screenshot</span>
      </div>
      <p className="intake-hint">
        Paste X post text or upload screenshots. Public website links can be
        read directly. PNG, JPG, WebP, PDF, Word, TXT, MD · 8 MB each
      </p>
      {notice && (
        <p className="error-message" role="alert">
          {notice}
        </p>
      )}
    </div>
  );
}
