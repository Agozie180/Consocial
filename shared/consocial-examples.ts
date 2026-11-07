import {
  emptyCampaignData,
  type CampaignData,
  type StockPhoto,
} from "./consocial.js";

// Curated, explicitly labelled samples. Photo metadata was retrieved from Pexels.
export const samplePhoto: StockPhoto = {
  id: 9052797,
  photographer: "SHVETS production",
  photographerUrl: "https://www.pexels.com/@shvets-production",
  url: "https://www.pexels.com/photo/a-man-throwing-white-papers-9052797/",
  src: "https://images.pexels.com/photos/9052797/pexels-photo-9052797.jpeg?auto=compress&cs=tinysrgb&w=1400",
  thumb:
    "https://images.pexels.com/photos/9052797/pexels-photo-9052797.jpeg?auto=compress&cs=tinysrgb&h=350",
  alt: "A frustrated man throws papers at his desk.",
};
export const researchExamples = [
  {
    id: "joob",
    name: "JoobEscrow",
    type: "Product humor",
    url: "https://x.com/joobescrow/status/2115560278716776845",
    note: "Smart escrow, delivery, and the client–freelancer relationship. #JoobEscrow #JOOB @JoobEscrow. Deadline Nov 5, 2026, 23:59 UTC. Provider fees differ from client fees. AI policy not established.",
  },
  {
    id: "auction",
    name: "Meme Auction",
    type: "Creator points",
    url: "https://x.com/_JayCT/status/2117289699731530092",
    note: "Four-player blind-bid auction game; demo money. Full rules at https://memeauction.fun/creators. Play 3 demo matches; publish a new X image/video with @MemeAuction #MemeAuctionContest #MemeAuction; submit URL in the contest form. TikTok requires video. Ends Nov 29, 2026, 13:00 UTC. Likes/views are not the scoring metric.",
  },
  {
    id: "sendu",
    name: "SENDU",
    type: "Character identity",
    url: "https://x.com/Sendu_on_Ely/status/2117628039446040965",
    note: "Recognizable blue/cyan, striped, wide-eyed SENDU character, reference https://www.sendu.fun/. Original meme, @Sendu_on_Ely #SENDUMemeContest, X plus Telegram delivery. Ends Nov 8, 2026; time, timezone, Telegram destination, and AI policy not established. Do not substitute a generic fish photo for the mascot.",
  },
  {
    id: "goobr",
    name: "GOOBR / Gamdom",
    type: "Relative deadline",
    url: "https://x.com/stevewilldoit/status/2117746607693467978",
    note: "Gambling promotion. #goobrgamdom10k, GOOBR and Gamdom. A 24-hour window from Nov 3, 2026 at 22:31:51 UTC implies Nov 4 at 22:31:51 UTC, subject to organizer updates. Treat the balance/winnings narrative as an organizer claim, not independent evidence of wins or ethnicity.",
  },
  {
    id: "faucet",
    name: "FaucetPay",
    type: "Historical contest",
    url: "https://x.com/FaucetPayio/status/1985475874029027758",
    note: "This announcement is from Nov 3, 2025, not 2026. Historical campaign. Organizer reply permits unlimited entries. Prize value, exact closing time, and AI policy are unspecified. 'Best meme' and later 'draw' wording conflict.",
  },
  {
    id: "conso",
    name: "CONSO Bear",
    type: "Completed contest",
    url: "https://x.com/conso_xyz/status/2111973801483538516",
    note: "Completed: 30 winners announced Oct 22, 2026 at https://x.com/conso_xyz/status/2113133190869328097. Reward: 30 BOTS GTD allocation spots, not cash. White polar bear, round sunglasses, yellow floral shirt. Organizer's 'Made with AI' media label does not establish entry policy.",
  },
  {
    id: "tigr",
    name: "TIGR",
    type: "Exact wording",
    url: "https://x.com/TigrToken/status/2116417780857618683",
    note: "Tiger of Wall Street, patience and discipline; no price promises. Tag @TigrToken, quote the contest post, include exact contract TigR9RwyxBGZGihZcsUmGTW81pZsyVsK7gbz2QWnxCY. Deadline Nov 5, 2026 noon UTC+1. 5,000,000 TIGR for 10 winners; equal split and AI policy not established.",
  },
  {
    id: "apepe",
    name: "APEPE × BingX",
    type: "Co-branding + updates",
    url: "https://x.com/apepeofficial/status/2112204969076269093",
    note: "Past campaign; by Nov 2 winners were supplying details. Two recognizable brands. Exact slogan: MEME WITH APEPE. TRADE WITH BingX. Tag @BingXOfficial @apepeofficial and quote the announcement. Oct 20–27 date conflicts with Oct 28 six-hours-remain reply. Rewards are APEPE tokens. Later winner-information form was replaced; do not mix in APEPE × TURBO rules.",
  },
  {
    id: "pump",
    name: "Pumpfun Creators",
    type: "External scoring",
    url: "https://x.com/PumpfunCreators/status/2116253333510127734",
    note: "Referral/trading-volume competition, not funniest-meme judging. Referred users' trading volume determines rank. Nov 2–16, 2026, 14:00 UTC. Creator-program application required. Complete terms/application pages returned 403, so eligibility not fully verified.",
  },
] as const;

export function exampleData(kind: "joob" | "brand"): CampaignData {
  const brand = kind === "brand",
    data = emptyCampaignData(
      brand ? "Monday Club" : "JoobEscrow",
      brand ? "brand" : "contest",
    );
  data.sample = true;
  data.brief = {
    ...data.brief,
    summary: brand
      ? "A fictional coffee brand for people whose calendars start before their brains do. This is a sample campaign, not a real company brief."
      : "JoobEscrow describes a non-custodial escrow service on BNB Chain: locked funds, delivery deadlines, and dispute resolution. Client fees and provider fees differ. Research snapshot from November 4, 2026; recheck current organizer instructions.",
    audience: brand
      ? "People with early meetings and strong coffee opinions"
      : "Freelancers, clients, and the BNB Chain community",
    tone: "Relatable, dry, playful",
    objective: brand
      ? "Make Monday Club part of the Monday-morning conversation."
      : "Make the delivery and payment tension instantly relatable.",
    competitionType: brand
      ? "Brand awareness campaign"
      : "Product-themed meme contest",
    deadline: brand ? "No deadline supplied" : "November 5, 2026, 23:59 UTC",
    deadlineIso: brand ? null : "2026-11-05T23:59:00Z",
    campaignStatus: brand ? "unknown" : "announced",
    requiredStrings: brand
      ? ["#MondayClub"]
      : ["#JoobEscrow", "#JOOB", "@JoobEscrow"],
    format: "image-or-video",
    unknowns: brand
      ? []
      : [
          "AI assistance policy and entry limits are not established in the reviewed sources.",
        ],
    rules: brand
      ? ["Use playful office humor. No health or productivity promises."]
      : [
          "Original meme about JoobEscrow, smart escrow, or non-custodial transactions.",
          "Humor, creativity, and genuine engagement; copied content and bot spam are disqualified.",
          "Do not describe all transactions as fee-free or risk-free.",
        ],
  };
  data.concepts = [
    {
      id: "reaction",
      title: brand ? "Before the first sip" : "The trust-me contract",
      hook: brand
        ? "A calendar with absolutely no mercy."
        : "The client brought reassurance. The freelancer brought terms.",
      rationale: brand
        ? "A familiar Monday ritual makes the brand feel part of everyday life."
        : "JoobEscrow's locked funds and delivery deadlines turn a vague promise into a defined agreement. The joke treats 'trust me' as an absurd substitute for funding it.",
      stockQuery: "stressed office man",
      layout: "reaction",
      setup: brand
        ? "9:00 AM: “Let's start with a quick brainstorm.”"
        : "Client: “My word is my bond.”",
      payoff: brand
        ? "MY BRAIN IS STILL BREWING."
        : "GREAT. CAN YOU DEPOSIT THAT IN ESCROW?",
    },
    {
      id: "comparison",
      title: brand ? "Two kinds of Monday" : "Trust me vs. escrow",
      hook: "Same desk. Very different energy.",
      rationale: brand
        ? "A before/after contrast makes the coffee ritual recognizable without making a health claim."
        : "Contrast vague payment promises with a defined escrow agreement, without promising zero risk.",
      stockQuery: "relaxed office worker",
      layout: "split",
      setup: brand ? "8:59 AM" : "“I'll pay you later.”",
      payoff: brand ? "9:01 AM. COFFEE." : "“The funds are in escrow.”",
    },
    {
      id: "poster",
      title: brand ? "Meeting survival kit" : "The payment detective",
      hook: brand
        ? "One mug. Seventeen tabs."
        : "Freelancer by day. Invoice detective by night.",
      rationale: brand
        ? "An exaggerated workday gives the brand a playful role in the story."
        : "The joke contrasts chasing invoices with agreeing delivery deadlines and funding escrow up front. It does not claim that disputes or payment risk disappear.",
      stockQuery: "man looking laptop",
      layout: "poster",
      setup: brand
        ? "THIS MEETING COULD HAVE BEEN A COFFEE."
        : "SENT THE FILES.",
      payoff: brand
        ? "#MondayClub"
        : "NOW TRACKING THE INVOICE LIKE A CRIME SCENE.",
    },
  ];
  data.selectedConceptId = "reaction";
  data.composition.background = samplePhoto;
  data.composition.layers[0].text = data.concepts[0].setup;
  data.composition.layers[1].text = data.concepts[0].payoff;
  data.caption = brand
    ? "Powered by coffee and a suspicious number of browser tabs. #MondayClub"
    : "“Trust me” is not a funding method. JoobEscrow describes locked funds, delivery deadlines and dispute resolution on BNB Chain. Agree the terms before the files fly. Fees and risks still apply. #JoobEscrow #JOOB @JoobEscrow";
  data.altText = `${data.concepts[0].setup} A frustrated office worker throws papers into the air. Text: ${data.concepts[0].payoff}`;
  data.delivery = brand
    ? [
        {
          id: "approve",
          text: "Review campaign copy before publishing",
          confirmed: false,
        },
      ]
    : [
        {
          id: "follow",
          text: "Follow @JoobEscrow and join the official Telegram community",
          confirmed: false,
        },
        {
          id: "publish",
          text: "Publish your meme on X with the required tags",
          confirmed: false,
        },
        {
          id: "reply",
          text: "Put the entry post URL in the announcement comments",
          confirmed: false,
        },
      ];
  return data;
}
