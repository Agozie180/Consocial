import { useT } from "@agent-native/core/client/i18n";

import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";

import type { Brief } from "../../../shared/consocial";

const lines = (value: string, max: number) => value.split("\n").slice(0, max);

export function BriefRulesEditor({
  brief,
  onChange,
}: {
  brief: Brief;
  onChange: (patch: Partial<Brief>) => void;
}) {
  const t = useT();
  return (
    <details className="brief-rules">
      <summary>{t("consocial.rulesDeadline")}</summary>
      <div className="rule-editor-fields">
        <label className="form-field">
          {t("consocial.competitionType")}
          <Input
            value={brief.competitionType}
            maxLength={600}
            onChange={(e) => onChange({ competitionType: e.target.value })}
          />
        </label>
        <label className="form-field">
          {t("consocial.organizerDeadline")}
          <Input
            value={brief.deadline}
            maxLength={120}
            onChange={(e) => onChange({ deadline: e.target.value })}
          />
        </label>
        <label className="form-field">
          {t("consocial.confirmedDeadline")}
          <Input
            aria-label={t("consocial.confirmedDeadline")}
            type="datetime-local"
            value={brief.deadlineIso?.slice(0, 16) ?? ""}
            onChange={(e) => {
              const value = e.target.value;
              if (!value) onChange({ deadlineIso: null });
              else {
                const date = new Date(`${value}Z`);
                if (!Number.isNaN(date.getTime()))
                  onChange({ deadlineIso: date.toISOString() });
              }
            }}
          />
          <small>{t("consocial.uncertainDeadline")}</small>
        </label>
        <label className="form-field">
          {t("consocial.campaignStatus")}
          <select
            aria-label={t("consocial.campaignStatus")}
            value={brief.campaignStatus}
            onChange={(e) =>
              onChange({
                campaignStatus: e.target.value as Brief["campaignStatus"],
              })
            }
          >
            <option value="unknown">{t("consocial.notEstablished")}</option>
            <option value="announced">{t("consocial.announced")}</option>
            <option value="completed">{t("consocial.completed")}</option>
            <option value="historical">{t("consocial.historical")}</option>
          </select>
        </label>
        <label className="form-field">
          {t("consocial.aiPolicy")}
          <select
            aria-label={t("consocial.aiPolicy")}
            value={brief.aiPolicy}
            onChange={(e) =>
              onChange({ aiPolicy: e.target.value as Brief["aiPolicy"] })
            }
          >
            <option value="not-established">
              {t("consocial.notEstablished")}
            </option>
            <option value="allowed">{t("consocial.allowed")}</option>
            <option value="restricted">{t("consocial.restricted")}</option>
          </select>
        </label>
        <label className="form-field">
          {t("consocial.entryFormat")}
          <select
            aria-label={t("consocial.entryFormat")}
            value={brief.format}
            onChange={(e) =>
              onChange({ format: e.target.value as Brief["format"] })
            }
          >
            <option value="unknown">{t("consocial.notSpecified")}</option>
            <option value="image">{t("consocial.image")}</option>
            <option value="image-or-video">
              {t("consocial.imageOrVideo")}
            </option>
            <option value="video-only">{t("consocial.videoOnly")}</option>
          </select>
        </label>
        <label className="form-field">
          {t("consocial.requiredImageWording")}
          <Textarea
            aria-label={t("consocial.requiredImageWording")}
            value={brief.requiredImageStrings.join("\n")}
            onChange={(e) =>
              onChange({ requiredImageStrings: lines(e.target.value, 20) })
            }
            onBlur={() =>
              onChange({
                requiredImageStrings: brief.requiredImageStrings.filter((s) =>
                  s.trim(),
                ),
              })
            }
          />
          <small>{t("consocial.onePhrasePerLine")}</small>
        </label>
        <label className="form-field">
          {t("consocial.entryRules")}
          <Textarea
            aria-label={t("consocial.entryRules")}
            value={brief.rules.join("\n")}
            onChange={(e) => onChange({ rules: lines(e.target.value, 30) })}
            onBlur={() =>
              onChange({ rules: brief.rules.filter((s) => s.trim()) })
            }
          />
        </label>
        <label className="form-field">
          {t("consocial.unresolved")}
          <Textarea
            aria-label={t("consocial.unresolved")}
            value={brief.unknowns.join("\n")}
            onChange={(e) => onChange({ unknowns: lines(e.target.value, 20) })}
            onBlur={() =>
              onChange({ unknowns: brief.unknowns.filter((s) => s.trim()) })
            }
          />
        </label>
      </div>
    </details>
  );
}
