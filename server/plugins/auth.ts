import { createToolkitAuthPlugin } from "@agent-native/toolkit/app/auth/server";

export default createToolkitAuthPlugin({
  workspaceAppPublicPaths: ["/"],
  marketing: {
    appName: "Consocial",
    learnMoreUrl:
      "https://github.com/Agozie180/Consocial",
    tagline:
      "Turn a project link or creative brief into a meme that understands the assignment.",
    features: [
      "Turn contest rules and brand briefs into sourced requirements and three meme concepts",
      "Edit real stock photos and captions together with the agent, keeping your locked edits safe",
      "Review an exact revision and download the image, post copy, and delivery checklist",
    ],
  },
});
