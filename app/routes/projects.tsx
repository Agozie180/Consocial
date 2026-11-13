import {
  actionErrorMessage,
  useActionMutation,
  useActionQuery,
} from "@agent-native/core/client/hooks";
import {
  IconArrowUpRight,
  IconArrowRight,
  IconBrandX,
  IconBuildingStore,
  IconPhoto,
  IconPlus,
  IconMessage,
  IconClock,
} from "@tabler/icons-react";
import { useState } from "react";
import { useNavigate } from "react-router";
import { toast } from "sonner";

import { CampaignIntake } from "@/components/consocial/CampaignIntake";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  CREATE_CAMPAIGN_DRAFT_MESSAGE,
  sendCampaignToAgent,
} from "@/lib/campaign-agent";

import type { PendingCampaignFile } from "../../shared/campaign-intake";
import { researchExamples, samplePhoto } from "../../shared/consocial-examples";

export function meta() {
  return [{ title: "Consocial — Memes that understand the assignment" }];
}
export default function Projects() {
  const navigate = useNavigate();
  const [mode, setMode] = useState<"contest" | "brand">("contest"),
    [title, setTitle] = useState(""),
    [intake, setIntake] = useState("");
  const [starting, setStarting] = useState(false);
  const [files, setFiles] = useState<PendingCampaignFile[]>([]);
  const [filesBusy, setFilesBusy] = useState(false);
  const { data: campaigns, error } = useActionQuery("list-campaigns", {});
  const create = useActionMutation("create-campaign"),
    example = useActionMutation("create-example-campaign");
  async function start(withAgent: boolean) {
    if (!intake.trim() && !files.length) {
      toast.error("Add a link, pasted announcement, creative brief, or file.");
      return;
    }
    setStarting(true);
    try {
      const result = await create.mutateAsync({
        title:
          title.trim() ||
          (mode === "contest" ? "Untitled contest" : "Untitled brand campaign"),
        mode,
        intake,
        attachments: files.map((file) => file.ref),
      });
      navigate(`/studio/${result.campaign.id}`);
      if (withAgent) {
        try {
          await sendCampaignToAgent(
            CREATE_CAMPAIGN_DRAFT_MESSAGE,
            `Consocial campaign ID: ${result.campaign.id}. Read get-campaign first, then call read-campaign-source for each relevant full source. Only call read-campaign-attachment when a saved source has an image attachment, using that source's real ID. Follow the consocial-studio skill.`,
            true,
          );
        } catch (error) {
          toast.error(
            error instanceof Error
              ? error.message
              : "Your campaign is saved. Open Agent chat to retry.",
          );
        }
      }
    } catch (e) {
      toast.error(
        actionErrorMessage(e) ?? "The campaign could not be saved. Try again.",
      );
    } finally {
      setStarting(false);
    }
  }
  async function openExample(kind: "joob" | "brand") {
    setStarting(true);
    try {
      const result = await example.mutateAsync({ example: kind });
      navigate(`/studio/${result.campaign.id}`);
    } catch (e) {
      toast.error(
        actionErrorMessage(e) ?? "The sample could not be opened. Try again.",
      );
    } finally {
      setStarting(false);
    }
  }
  return (
    <div className="consocial projects-page">
      <div className="projects-top">
        <span className="studio-wordmark">
          <span className="brand-glyph">
            c<span>•</span>
          </span>{" "}
          consocial
        </span>
        <span className="quiet-tag">Your creative workspace</span>
      </div>
      <section className="start-section">
        <div className="start-intro">
          <span className="eyebrow">A LITTLE CONTEXT. A BETTER MEME.</span>
          <h1>
            Understands the brief.
            <br />
            <em>Gets the joke.</em>
          </h1>
          <p>
            Turn a project link or an idea into a meme worth sharing. Research,
            create, and make it yours.
          </p>
        </div>
        <div className="start-composer">
          <div className="mode-switch" role="group" aria-label="Campaign type">
            <Button
              variant={mode === "contest" ? "default" : "ghost"}
              onClick={() => setMode("contest")}
            >
              <IconBrandX size={17} /> For a contest
            </Button>
            <Button
              variant={mode === "brand" ? "default" : "ghost"}
              onClick={() => setMode("brand")}
            >
              <IconBuildingStore size={17} /> For a brand
            </Button>
          </div>
          <Input
            aria-label="Campaign name"
            placeholder="Give your campaign a name (optional)"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            maxLength={160}
          />
          <CampaignIntake
            value={intake}
            onChange={setIntake}
            onFilesChange={setFiles}
            onBusyChange={setFilesBusy}
            disabled={starting}
            placeholder={
              mode === "contest"
                ? "Paste the announcement, add a screenshot, or link the official rules…"
                : "Tell us about your brand, audience, and the idea you want to get across…"
            }
          />
          <div className="composer-bottom">
            <span>
              <IconPhoto size={15} /> Stock photos by Pexels
            </span>
            <Button
              disabled={starting || filesBusy}
              onClick={() => void start(true)}
            >
              {starting ? "Opening your studio…" : "Create with agent"}
              <IconArrowRight size={17} />
            </Button>
          </div>
          <Button
            variant="ghost"
            size="sm"
            disabled={starting || filesBusy}
            onClick={() => void start(false)}
            className="manual-start"
          >
            Start with a blank canvas
          </Button>
        </div>
      </section>
      <section className="samples-section">
        <div className="section-heading">
          <h2>Take a look around</h2>
          <span>Two samples. One studio.</span>
        </div>
        <div className="sample-grid">
          <button
            className="sample-card"
            onClick={() => void openExample("joob")}
            disabled={starting}
          >
            <div className="sample-image">
              <img
                src={samplePhoto.thumb}
                alt="Office worker throws papers in frustration"
              />
              <span className="sample-meme-text">“My word is my bond.”</span>
              <span className="sample-badge">CONTEST SAMPLE</span>
            </div>
            <div className="sample-card-text">
              <div>
                <strong>The trust-me contract</strong>
                <span>JoobEscrow · source-backed product humor</span>
              </div>
              <IconArrowUpRight size={22} />
            </div>
          </button>
          <button
            className="sample-card brand-sample"
            onClick={() => void openExample("brand")}
            disabled={starting}
          >
            <div className="sample-image">
              <span className="sample-badge">BRAND SAMPLE</span>
              <span className="coffee-art">
                monday<span>club.</span>
                <small>
                  THIS MEETING COULD
                  <br />
                  HAVE BEEN A COFFEE.
                </small>
              </span>
              <span className="coffee-circle">↗</span>
            </div>
            <div className="sample-card-text">
              <div>
                <strong>Before the first sip</strong>
                <span>Monday Club · fictional coffee brand</span>
              </div>
              <IconArrowUpRight size={22} />
            </div>
          </button>
        </div>
      </section>
      <section>
        <div className="section-heading">
          <h2>Your campaigns</h2>
          <span>{campaigns?.length ?? 0} projects</span>
        </div>
        {error && (
          <p role="alert" className="error-message">
            {error.message}
          </p>
        )}
        {!campaigns?.length ? (
          <div className="empty-projects">
            <IconPlus size={20} />
            <span>Your next good idea starts above.</span>
          </div>
        ) : (
          <div className="campaign-list">
            {campaigns.map((c) => (
              <button key={c.id} onClick={() => navigate(`/studio/${c.id}`)}>
                <span className={`project-icon ${c.mode}`}>
                  {c.mode === "contest" ? (
                    <IconBrandX size={18} />
                  ) : (
                    <IconBuildingStore size={18} />
                  )}
                </span>
                <span className="project-name">
                  <strong>{c.title}</strong>
                  <small>
                    {c.mode === "contest" ? "Contest" : "Brand campaign"} ·
                    Version {c.version}
                  </small>
                </span>
                <span
                  className={`status-pill ${c.approvedVersion === c.version ? "approved" : ""}`}
                >
                  {c.approvedVersion === c.version ? "Approved" : "Draft"}
                </span>
                <IconArrowUpRight size={18} />
              </button>
            ))}
          </div>
        )}
      </section>
      <details className="research-examples">
        <summary>
          <IconMessage size={18} /> The research behind Consocial{" "}
          <span>Nine briefs, nine different lessons</span>
        </summary>
        <div className="research-grid">
          {researchExamples.map((r) => (
            <div key={r.id}>
              <span className="eyebrow">{r.type}</span>
              <h3>{r.name}</h3>
              <p>{r.note}</p>
              <a href={r.url} target="_blank" rel="noreferrer">
                Original announcement <IconArrowUpRight size={14} />
              </a>
              <Button
                size="sm"
                variant="outline"
                onClick={() => {
                  setMode("contest");
                  setTitle(r.name);
                  setIntake(
                    `Use this historical research as context and recheck current sources. Research date: November 4, 2026.\n${r.url}\n${r.note}`,
                  );
                  window.scrollTo({ top: 0, behavior: "smooth" });
                }}
              >
                Use this brief
              </Button>
            </div>
          ))}
        </div>
        <p>
          <IconClock size={14} /> Research snapshot: November 4, 2026. Status
          and rules may have changed.
        </p>
      </details>
    </div>
  );
}
