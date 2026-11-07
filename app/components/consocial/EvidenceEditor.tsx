import { useT } from "@agent-native/core/client/i18n";
import { IconExternalLink, IconPlus, IconTrash } from "@tabler/icons-react";

import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";

import { evidenceProblem } from "../../../shared/campaign-evidence";
import type { Brief, Source } from "../../../shared/consocial";

type Fact = Brief["facts"][number];
export function EvidenceEditor({
  facts,
  sources,
  onChange,
}: {
  facts: Fact[];
  sources: Source[];
  onChange: (facts: Fact[]) => void;
}) {
  const t = useT();
  const labels = {
    "source-backed": t("consocial.retrievedSource"),
    "user-supplied": t("consocial.userSupplied"),
    conflicting: t("consocial.conflicting"),
    "not-specified": t("consocial.notSpecified"),
  };
  function edit(index: number, patch: Partial<Fact>) {
    onChange(facts.map((f, i) => (i === index ? { ...f, ...patch } : f)));
  }
  return (
    <div className="evidence-editor">
      {!facts.length && <p className="microcopy">{t("consocial.noFacts")}</p>}
      {facts.map((fact, index) => {
        const problem = evidenceProblem(fact, sources);
        return (
          <details className="fact-card" key={index}>
            <summary>
              <span className="evidence-label">{labels[fact.status]}</span>
              <span>{fact.text || "New fact"}</span>
            </summary>
            {(fact.evidence ?? []).map((e, i) => (
              <blockquote key={i}>{e.quote}</blockquote>
            ))}
            {fact.sourceIds.map((id) => {
              const source = sources.find((s) => s.id === id);
              return (
                source && (
                  <div className="evidence-source" key={id}>
                    {source.url ? (
                      <a href={source.url} target="_blank" rel="noreferrer">
                        {source.title}
                        <IconExternalLink size={12} />
                      </a>
                    ) : (
                      <span>{source.title}</span>
                    )}
                    <small>
                      {source.status === "research-snapshot"
                        ? "Research snapshot"
                        : source.status === "read"
                          ? "Retrieved"
                          : source.status === "inaccessible"
                            ? "Unavailable"
                            : "User supplied"}{" "}
                      · {source.retrievedAt.slice(0, 10)}
                    </small>
                  </div>
                )
              );
            })}
            <label className="form-field">
              {t("consocial.factRequirement")}
              <Textarea
                aria-label={`Fact ${index + 1}`}
                value={fact.text}
                maxLength={1200}
                onChange={(e) => edit(index, { text: e.target.value })}
              />
            </label>
            <label className="form-field">
              {t("consocial.evidenceStatus")}
              <select
                aria-label={`Evidence status ${index + 1}`}
                value={fact.status}
                onChange={(e) =>
                  edit(index, { status: e.target.value as Fact["status"] })
                }
              >
                {Object.entries(labels).map(([value, label]) => (
                  <option key={value} value={value}>
                    {label}
                  </option>
                ))}
              </select>
            </label>
            <div className="fact-sources">
              <span className="field-label">
                {t("consocial.supportingSources")}
              </span>
              {sources.map((source) => (
                <label key={source.id}>
                  <input
                    type="checkbox"
                    checked={fact.sourceIds.includes(source.id)}
                    disabled={
                      source.status === "inaccessible" &&
                      !fact.sourceIds.includes(source.id)
                    }
                    onChange={(e) =>
                      edit(index, {
                        sourceIds: e.target.checked
                          ? [...fact.sourceIds, source.id]
                          : fact.sourceIds.filter((id) => id !== source.id),
                        evidence: e.target.checked
                          ? fact.evidence
                          : fact.evidence?.filter(
                              (q) => q.sourceId !== source.id,
                            ),
                      })
                    }
                  />
                  {source.title}
                  {source.status === "inaccessible" ? " · unavailable" : ""}
                </label>
              ))}
            </div>
            {fact.sourceIds.map((sourceId) => (
              <label className="form-field" key={sourceId}>
                {t("consocial.supportingExcerpt")} ·{" "}
                {sources.find((s) => s.id === sourceId)?.title}
                <Textarea
                  aria-label={`Excerpt ${index + 1} ${sourceId}`}
                  value={
                    fact.evidence?.find((e) => e.sourceId === sourceId)
                      ?.quote ?? ""
                  }
                  maxLength={1800}
                  onChange={(e) =>
                    edit(index, {
                      evidence: [
                        ...(fact.evidence ?? []).filter(
                          (q) => q.sourceId !== sourceId,
                        ),
                        ...(e.target.value.trim()
                          ? [{ sourceId, quote: e.target.value }]
                          : []),
                      ],
                    })
                  }
                />
              </label>
            ))}
            {problem && (
              <p className="error-message" role="alert">
                {problem}
              </p>
            )}
            <Button
              variant="ghost"
              size="sm"
              onClick={() => onChange(facts.filter((_, i) => i !== index))}
            >
              <IconTrash size={13} /> {t("consocial.removeFact")}
            </Button>
          </details>
        );
      })}
      <Button
        size="sm"
        variant="outline"
        disabled={facts.length >= 30}
        onClick={() =>
          onChange([
            ...facts,
            { text: "", status: "user-supplied", sourceIds: [], evidence: [] },
          ])
        }
      >
        <IconPlus size={14} /> {t("consocial.addFact")}
      </Button>
    </div>
  );
}
