import { useT } from "@agent-native/core/client/i18n";
import {
  IconLock,
  IconLockOpen,
  IconPlus,
  IconTrash,
} from "@tabler/icons-react";
import { useState } from "react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

import type { Composition, ImageLayer } from "../../../shared/consocial";

type Asset = { id: string; title: string | null };
export function ImageLayersEditor({
  composition: c,
  assets,
  required,
  selected,
  disabled,
  onChange,
  onSelect,
  onLock,
  onRequired,
}: {
  composition: Composition;
  assets: Asset[];
  required: string[];
  selected: string;
  disabled: boolean;
  onChange: (composition: Composition) => void;
  onSelect: (id: string) => void;
  onLock: (composition: Composition) => void;
  onRequired: (ids: string[]) => void;
}) {
  const t = useT();
  const [assetId, setAssetId] = useState("");
  const layers = c.imageLayers ?? [];
  const chosen = layers.find((l) => `image:${l.id}` === selected);
  function edit(patch: Partial<ImageLayer>) {
    if (!chosen || chosen.locked) return;
    onChange({
      ...c,
      imageLayers: layers.map((l) =>
        l.id === chosen.id ? { ...l, ...patch } : l,
      ),
    });
  }
  return (
    <div className="image-layer-editor">
      <label className="form-field">
        {t("consocial.backgroundImage")}
        <select
          aria-label="Kit background image"
          disabled={c.backgroundLocked}
          value={c.backgroundAssetId ?? ""}
          onChange={(e) =>
            onChange({ ...c, backgroundAssetId: e.target.value || null })
          }
        >
          <option value="">{t("consocial.stockOrColor")}</option>
          {assets.map((a) => (
            <option key={a.id} value={a.id}>
              {a.title || t("consocial.untitledImage")}
            </option>
          ))}
        </select>
      </label>
      <div className="image-layer-list">
        {layers.map((l) => (
          <Button
            key={l.id}
            variant={selected === `image:${l.id}` ? "secondary" : "outline"}
            onClick={() => onSelect(`image:${l.id}`)}
          >
            <span>{l.label}</span>
            {l.locked && <IconLock size={13} />}
          </Button>
        ))}
      </div>
      <div className="add-image-row">
        <select
          aria-label="Image to add"
          value={assetId}
          onChange={(e) => setAssetId(e.target.value)}
        >
          <option value="">{t("consocial.chooseImage")}</option>
          {assets.map((a) => (
            <option key={a.id} value={a.id}>
              {a.title || t("consocial.untitledImage")}
            </option>
          ))}
        </select>
        <Button
          size="icon"
          variant="outline"
          aria-label="Add image layer"
          disabled={!assetId || layers.length >= 6}
          onClick={() => {
            const id = `asset-${crypto.randomUUID().slice(0, 8)}`;
            onChange({
              ...c,
              imageLayers: [
                ...layers,
                {
                  id,
                  assetId,
                  label:
                    assets
                      .find((a) => a.id === assetId)
                      ?.title?.slice(0, 100) || "Character / logo",
                  role: "character",
                  x: 25,
                  y: 30,
                  width: 50,
                  height: 50,
                  locked: false,
                },
              ],
            });
            onSelect(`image:${id}`);
            setAssetId("");
          }}
        >
          <IconPlus size={15} />
        </Button>
      </div>
      {chosen && (
        <div className="image-layer-controls">
          <label className="form-field">
            {t("consocial.layerName")}
            <Input
              value={chosen.label}
              maxLength={100}
              disabled={chosen.locked}
              onChange={(e) => edit({ label: e.target.value })}
            />
          </label>
          <label className="form-field">
            {t("consocial.role")}
            <select
              aria-label="Image role"
              value={chosen.role}
              disabled={chosen.locked}
              onChange={(e) =>
                edit({ role: e.target.value as ImageLayer["role"] })
              }
            >
              <option value="character">{t("consocial.character")}</option>
              <option value="logo">{t("consocial.logo")}</option>
              <option value="reference">{t("consocial.referenceImage")}</option>
            </select>
          </label>
          <div className="field-pair">
            {(["x", "y", "width", "height"] as const).map((key) => (
              <label className="form-field" key={key}>
                {
                  {
                    x: t("consocial.horizontal"),
                    y: t("consocial.vertical"),
                    width: t("consocial.width"),
                    height: t("consocial.height"),
                  }[key]
                }
                <Input
                  type="number"
                  aria-label={`Image ${key}`}
                  min={key === "x" || key === "y" ? 0 : 5}
                  max={key === "x" || key === "y" ? 95 : 100}
                  value={chosen[key]}
                  disabled={chosen.locked}
                  onChange={(e) => {
                    const value = Number(e.target.value);
                    if (Number.isFinite(value))
                      edit({
                        [key]: Math.min(
                          key === "x" || key === "y" ? 95 : 100,
                          Math.max(key === "x" || key === "y" ? 0 : 5, value),
                        ),
                      });
                  }}
                />
              </label>
            ))}
          </div>
          <label className="required-image">
            <input
              type="checkbox"
              checked={required.includes(chosen.assetId)}
              onChange={(e) =>
                onRequired(
                  e.target.checked
                    ? [...required, chosen.assetId]
                    : required.filter((id) => id !== chosen.assetId),
                )
              }
            />
            {t("consocial.requiredByBrief")}
          </label>
          <div className="image-layer-actions">
            <Button
              size="sm"
              variant="ghost"
              disabled={disabled}
              onClick={() =>
                onLock({
                  ...c,
                  imageLayers: layers.map((l) =>
                    l.id === chosen.id ? { ...l, locked: !l.locked } : l,
                  ),
                })
              }
            >
              {chosen.locked ? (
                <IconLock size={14} />
              ) : (
                <IconLockOpen size={14} />
              )}
              {chosen.locked
                ? t("consocial.unlockImage")
                : t("consocial.lockImage")}
            </Button>
            <Button
              size="sm"
              variant="ghost"
              disabled={chosen.locked}
              onClick={() => {
                onChange({
                  ...c,
                  imageLayers: layers.filter((l) => l.id !== chosen.id),
                });
                onSelect("setup");
              }}
            >
              <IconTrash size={14} /> {t("consocial.remove")}
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}
