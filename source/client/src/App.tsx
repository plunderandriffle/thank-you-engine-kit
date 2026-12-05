import { useEffect, useRef, useState, type ChangeEvent, type FormEvent } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { SafeAreaTopScrim } from "@hatch/space-sdk/client";
import { actionFields } from "@hatch/space-sdk/fields" with { type: "macro" };
import { api, type ApiResponse } from "./api";
import type { Actions } from "../../server/src/actions";

const FIELDS = actionFields<typeof Actions>();

type Board = ApiResponse<typeof api, "getBoard">;
type Prospect = Board["prospects"][number];
type Campaign = Board["campaigns"][number];
type Customer = Board["send"]["customers"][number];
type Batch = Board["send"]["batches"][number];
type Artwork = Board["send"]["artworks"][number];
type LeadVideo = Board["lead_videos"][number];

const STUDIO_CHIP_PICKS = [
  { id: "warm", label: "Warm & friendly" },
  { id: "clean", label: "Clean & modern" },
  { id: "holiday", label: "Holiday" },
  { id: "brand", label: "Our brand" },
] as const;

const RENDER_STYLE_PICKS = [
  { id: "ink-wash", label: "Ink & wash — the signature" },
  { id: "watercolor-realism", label: "Loose watercolor" },
  { id: "fine-art-watercolor", label: "Fine-art watercolor" },
  { id: "oil-painting", label: "Oil painting" },
] as const;

const BASE_COLUMNS: { id: string; label: string; stages: string[] }[] = [
  { id: "prospects", label: "Prospects", stages: ["prospect"] },
  { id: "drafting", label: "Drafting", stages: ["drafting"] },
  { id: "ready", label: "Ready to Approve", stages: ["ready"] },
  { id: "approved", label: "Approved", stages: ["approved"] },
  { id: "previewed", label: "Previewed", stages: ["previewed"] },
  { id: "sent", label: "Sent", stages: ["sent"] },
  { id: "closed", label: "Replied / Not a fit", stages: ["replied", "not_a_fit"] },
];

// The angle rotation (ANGLES.md) — static summary copy for the Grow side.
// DM-only: no card, no mail, no email to a prospect; one real fact, one
// matched Space; the link moves only inside the DM, after a reply.
const ANGLES: { name: string; space: string; fits: string; opener: string }[] = [
  {
    name: "The Manners Angle",
    space: "Thank You Engine",
    fits: "Repeat-customer / referral businesses whose reviews mention personal touches, or who post thanking customers publicly.",
    opener: "“[Name] — your reviews keep mentioning [the real fact]. When did a customer last get an actual thank-you in the mail from you? I can set you up to send the first few free — your Muse drafts them, you approve, they mail real cards to your customers.”",
  },
  {
    name: "The Gap Angle",
    space: "SEO Audit Stage",
    fits: "A live_confirmed gap on their site — or a replay_stable signal, phrased as a signal only.",
    opener: "“[Name] — quick one, I ran a free audit on [site] and found [one measured fact]. There's a short list behind it with how to fix each one. Want me to send the audit here?”",
  },
  {
    name: "The Dead List Angle",
    space: "Dead Lead Revival / Lead Activation",
    fits: "Owners posting about slow weeks or quiet quotes; trades with a past-customer list and no follow-up system.",
    opener: "“[Name] — who follows up with last year's quotes when you're on the tools? That's usually a list of jobs already paid to find. We revive it: Muse works the old leads, you approve every message before it goes.”",
  },
  {
    name: "The Reviews Angle",
    space: "Google Review Engine",
    fits: "Good service, thin or stale Google reviews; a recent happy-customer post with no review ask.",
    opener: "“[Name] — [the real fact: e.g. '4.9 stars but only 12 Google reviews']. Customers are happy, they're just not being asked at the right moment. There's a system that asks them for you, properly. Want the short version?”",
  },
  {
    name: "The Pay-It-Forward Angle",
    space: "Affiliate Manager — the unlock, never the headline",
    fits: "A member or warm contact, after a first win lands — never a cold opener.",
    opener: "“Once your first Space is running, your Muse saves your own links — sign up with Whop, your affiliate code saves, and that unlocks your Affiliate Manager with this same campaign ready for your Muse.”",
  },
];

const STEP_LABELS = ["Connect Thanks.io", "Connect your customers", "Pick the card", "Muse writes the notes"];

// Grow copy-button prompts (Dave, 2026-12-03) — exact texts the member
// pastes to their own Muse. No links, no vendor name, nothing sent or
// spent by copying — the prompts tell Muse to resolve any link from the
// member's own record at the moment of use.
const GROW_PROMPT_FINISH =
  "Let's finish my onboarding. Continue my Thank You Engine checklist from wherever I left off, one step at a time, and check each item off only when it's actually done and verified: (1) my Plunder & Riffle bridge record — connect me if I'm not connected; (2) my Muse Mail address confirmed; (3) my customer list connected and cleaned; (4) my mail account signed in (passwords and any phone verification are mine to do, with my own hands); (5) my affiliate code — you get it yourself, save it to my record, then read it back to prove it landed; (6) my links collected once and read back; (7) my first batch of thank-yous to 4–5 past clients — drafts and the exact total shown to me, and nothing ordered until I approve. Then check my Find Leads access and tell me exactly what's left.";
const GROW_PROMPT_UNLOCK =
  "Help me unlock Find Leads in my Thank You Engine. It has two gates and both have to be true — either one alone stays locked: (1) the Find Leads purchase, a one-time $19, and (2) my Plunder & Riffle bridge record. Walk me through whichever one I'm missing: if I don't have a bridge record yet, connect me first. For the purchase, resolve the checkout from my Plunder & Riffle record through Affiliate Manager at that moment — never use a link pasted into a Space or into a chat. Any payment or password step is mine to do with my own hands. When both gates are done, prove it: read my Find Leads access back and show me it's open before we use it.";
const GROW_PROMPT_LEADS =
  "Run Find Leads for me. My business type and town are in my notes — ask me if you don't have them. Find real businesses — each one saved with the facts you found, where you found them, and an email address where one is published — anywhere in the world. Find Leads is unlimited: when this run is saved, show me the list and ask me if I want another niche or town. Do not contact anyone during the search; outreach drafts come after, and every message waits for my approval.";

async function copyPromptText(text: string): Promise<boolean> {
  try {
    if (typeof navigator !== "undefined" && navigator.clipboard && typeof navigator.clipboard.writeText === "function") {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // Space iframes can deny the async Clipboard API silently — fall through.
  }
  try {
    const ta = document.createElement("textarea");
    ta.value = text;
    ta.setAttribute("readonly", "");
    ta.style.position = "fixed";
    ta.style.top = "0";
    ta.style.left = "0";
    ta.style.opacity = "0";
    document.body.appendChild(ta);
    ta.focus();
    ta.select();
    const ok = document.execCommand("copy");
    document.body.removeChild(ta);
    return !!ok;
  } catch {
    return false;
  }
}

function GrowCopyCtas() {
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [fallback, setFallback] = useState<{ id: string; text: string } | null>(null);
  const timerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (timerRef.current) window.clearTimeout(timerRef.current);
    };
  }, []);

  async function handleCopy(id: string, text: string) {
    const ok = await copyPromptText(text);
    if (ok) {
      setFallback(null);
      setCopiedId(id);
      if (timerRef.current) window.clearTimeout(timerRef.current);
      timerRef.current = window.setTimeout(() => setCopiedId(null), 3500);
    } else {
      setCopiedId(null);
      setFallback({ id, text });
    }
  }

  const copiedLabel = "Copied — paste it to your Muse";

  return (
    <div className="mt-5 rounded-lg border-2 border-[var(--accent)] bg-[var(--surface-alt)] p-4">
      <h3 className="font-display text-xl font-bold leading-tight">Take it to your Muse</h3>
      <p className="mt-1 max-w-3xl text-sm leading-relaxed text-[var(--dim)]">
        Tap a button to copy a ready-made prompt, then paste it to your Muse. Nothing is sent, ordered, or spent by these buttons — they only copy text.
      </p>
      <div className="mt-4 grid gap-3">
        <button
          type="button"
          onClick={() => handleCopy("finish", GROW_PROMPT_FINISH)}
          className="min-h-12 w-full rounded-lg bg-[var(--accent)] px-4 py-3 font-display text-base font-bold text-[var(--accent-ink)]"
          aria-label="Finish my onboarding — copy the prompt"
        >
          {copiedId === "finish" ? copiedLabel : "Finish my onboarding"}
        </button>
        <button
          type="button"
          onClick={() => handleCopy("unlock", GROW_PROMPT_UNLOCK)}
          className="min-h-12 w-full rounded-lg border-2 border-[var(--text)] bg-[var(--surface)] px-4 py-3 font-display text-base font-bold"
          aria-label="Unlock Find Leads — copy the prompt"
        >
          {copiedId === "unlock" ? copiedLabel : "Unlock Find Leads"}
        </button>
        <div>
          <p className="mb-2 text-sm font-semibold text-[var(--dim)]">After Find Leads is unlocked</p>
          <button
            type="button"
            onClick={() => handleCopy("leads", GROW_PROMPT_LEADS)}
            className="min-h-12 w-full rounded-lg border-2 border-[var(--border)] bg-[var(--surface)] px-4 py-3 font-display text-base font-bold"
            aria-label="Find my leads — copy the prompt"
          >
            {copiedId === "leads" ? copiedLabel : "Find my leads"}
          </button>
        </div>
      </div>
      {fallback ? (
        <div className="mt-4">
          <p className="text-sm leading-relaxed text-[var(--dim)]" role="status">
            Automatic copy was blocked — select the text below and copy it manually.
          </p>
          <textarea
            readOnly
            value={fallback.text}
            rows={6}
            aria-label="Prompt text — copy manually"
            onFocus={(e) => e.currentTarget.select()}
            className="mt-2 w-full rounded-lg border border-[var(--border)] bg-[var(--surface)] p-3 text-sm leading-relaxed"
          />
        </div>
      ) : null}
    </div>
  );
}

export function App() {
  const queryClient = useQueryClient();
  const [notice, setNotice] = useState("");
  const [side, setSide] = useState<"send" | "leads" | "grow">("send");
  const board = useQuery({ queryKey: ["board"], queryFn: () => api.getBoard({}) });

  const invalidate = () => queryClient.invalidateQueries({ queryKey: ["board"] });
  const mutOpts = {
    onSuccess: invalidate,
    onError: (e: Error) => setNotice(e.message),
  };

  /* ----- Grow mutations ----- */
  const startRun = useMutation({
    mutationFn: (query: string) => api.startProspectRun({ query }),
    ...mutOpts,
  });
  const retryRun = useMutation({
    mutationFn: (run_id: number) => api.retryRun({ run_id }),
    ...mutOpts,
  });
  const draft = useMutation({
    mutationFn: (v: { prospect_id: number; offer_id: string }) => api.draftOutreach(v),
    ...mutOpts,
  });
  const setStage = useMutation({
    mutationFn: (v: { prospect_id: number; stage: "approved" | "not_a_fit" | "replied" }) =>
      api.setProspectStage(v),
    ...mutOpts,
  });
  const startVideo = useMutation({
    mutationFn: (prospect_id: number) => api.startLeadVideo({ prospect_id }),
    ...mutOpts,
  });
  const setVideoStage = useMutation({
    mutationFn: (v: { video_id: number; stage: "approved" | "sent" }) => api.setLeadVideoStage(v),
    ...mutOpts,
  });
  const queueSync = useMutation({ mutationFn: () => api.queueOffersSync({}), ...mutOpts });
  // The sign-up door runs on the REFERRAL-CHAIN lane (2026-12-03): it
  // resolves the INVITER's thanks.io link (or the admin default when no
  // inviter is recorded) — never the member's own link. The promotion
  // resolve lane (queuePromotionResolve) stays for campaigns.
  const runSignupResolve = useMutation({ mutationFn: () => api.runSignupResolve({}), ...mutOpts });
  const queueSignup = useMutation({
    mutationFn: () => api.queueSignupResolve({}),
    onSuccess: () => { runSignupResolve.mutate(); invalidate(); },
    onError: (e: Error) => setNotice(e.message),
  });
  const chooseFallback = useMutation({
    mutationFn: (choice: "wait" | "unreferred") => api.chooseSignupFallback({ choice }),
    ...mutOpts,
  });
  const runSync = useMutation({ mutationFn: () => api.runOffersSync({}), ...mutOpts });
  const refreshTracking = useMutation({ mutationFn: () => api.refreshTracking({}), ...mutOpts });
  const saveSettings = useMutation({
    mutationFn: (v: { default_format: string; default_offer_id: string }) =>
      api.updateSettings(v as { default_format: never; default_offer_id: string }),
    ...mutOpts,
  });
  const saveBrief = useMutation({
    mutationFn: (v: { business_types: string[]; towns: string[]; batch_size: number; cadence: string; auto_draft: boolean; audit_cap: number }) =>
      api.saveAutopilotBrief(v as { business_types: string[]; towns: string[]; batch_size: number; cadence: never; auto_draft: boolean; audit_cap: number }),
    ...mutOpts,
  });
  const setAutopilot = useMutation({
    mutationFn: (enabled: boolean) => api.setAutopilotEnabled({ enabled }),
    ...mutOpts,
  });
  const runSweep = useMutation({
    mutationFn: () => api.runAutopilotSweep({}),
    onSuccess: (r) => {
      invalidate();
      if (!r.dispatched && r.error) setNotice(r.error);
    },
    onError: (e: Error) => setNotice(e.message),
  });

  /* ----- Send mutations ----- */
  const checkThanks = useMutation({
    mutationFn: () => api.checkThanksConnection({}),
    onSuccess: (r) => {
      invalidate();
      if (!r.connected) setNotice(r.error || "thanks.io didn't answer as connected yet — finish the sign-up, then check again.");
    },
    onError: (e: Error) => setNotice(e.message),
  });
  const saveCardPick = useMutation({
    mutationFn: (v: { mail_format: string; qr_pick: "none" | "website" | "review"; qr_link: string }) =>
      api.saveCardPick(v as { mail_format: never; qr_pick: "none" | "website" | "review"; qr_link: string }),
    ...mutOpts,
  });
  const saveBrandMut = useMutation({
    mutationFn: (v: { business_name: string; website: string; signoff_name: string }) => api.saveBrand(v),
    onSuccess: (r) => {
      // The response is the server's READ-BACK of the saved row — the
      // "Verified saved" line shows these values, not what was typed.
      setBrandVerified(r);
      invalidate();
    },
    onError: (e: Error) => setBrandError(e.message),
  });
  const setArtPublish = useMutation({
    mutationFn: async (enabled: boolean) => await api.setArtPublishOptIn({ enabled }),
    ...mutOpts,
  });
  const startImport = useMutation({
    mutationFn: (v: { kind: "upload" | "paste" | "pull"; content: string; filename: string }) =>
      api.startCustomerImport(v),
    ...mutOpts,
  });
  const draftNotes = useMutation({ mutationFn: () => api.draftCustomerNotes({}), ...mutOpts });
  const setSkipped = useMutation({
    mutationFn: (v: { customer_id: number; skipped: boolean }) => api.setCustomerSkipped(v),
    ...mutOpts,
  });
  const createBatch = useMutation({
    mutationFn: () => api.createSendBatch({}),
    ...mutOpts,
  });
  const previewBatch = useMutation({
    mutationFn: (batch_id: number) => api.previewSendBatch({ batch_id }),
    ...mutOpts,
  });
  const sendBatch = useMutation({
    mutationFn: (batch_id: number) => api.sendSendBatch({ batch_id }),
    ...mutOpts,
  });
  const payForward = useMutation({ mutationFn: () => api.queuePayItForward({}), ...mutOpts });

  /* ----- Art mutations ----- */
  const startStudio = useMutation({
    mutationFn: (v: { prompt: string; chip: "" | "warm" | "clean" | "holiday" | "brand"; website_url: string }) =>
      api.startStudioDesign(v),
    ...mutOpts,
  });
  const refreshStudio = useMutation({
    mutationFn: (artwork_id: number) => api.refreshStudioDesign({ artwork_id }),
    onSuccess: invalidate,
    onError: () => undefined,
  });
  const refineStudio = useMutation({
    mutationFn: (v: { artwork_id: number; message: string }) => api.refineStudioDesign(v),
    ...mutOpts,
  });
  const useStudio = useMutation({
    mutationFn: (artwork_id: number) => api.useStudioArt({ artwork_id }),
    ...mutOpts,
  });
  const setArtRoute = useMutation({
    mutationFn: (route: "simple" | "studio") => api.setArtRoute({ route }),
    ...mutOpts,
  });
  const startRender = useMutation({
    mutationFn: (v: { customer_id: number; style: "ink-wash" | "watercolor-realism" | "fine-art-watercolor" | "oil-painting" }) =>
      api.startHomeRender(v),
    ...mutOpts,
  });
  const useStreetView = useMutation({
    mutationFn: (customer_id: number) => api.useStreetViewArt({ customer_id }),
    ...mutOpts,
  });
  const trackQr = useMutation({
    mutationFn: (v: { artwork_id: number; qr_redirect_url: string }) => api.trackArtworkQr(v),
    ...mutOpts,
  });

  /* ----- Grow local state ----- */
  const [query, setQuery] = useState("");
  const [queryError, setQueryError] = useState("");
  const [campaignOffer, setCampaignOffer] = useState("");
  const [campaignFormat, setCampaignFormat] = useState("");

  const [briefTypes, setBriefTypes] = useState("");
  const [briefTowns, setBriefTowns] = useState("");
  const [briefBatch, setBriefBatch] = useState(8);
  const [briefCadence, setBriefCadence] = useState("daily");
  const [briefAutoDraft, setBriefAutoDraft] = useState(true);
  const [briefAuditCap, setBriefAuditCap] = useState(5);
  const [briefError, setBriefError] = useState("");
  const briefSeeded = useRef(false);

  /* ----- Send local state ----- */
  const [pasteText, setPasteText] = useState("");
  const [pasteError, setPasteError] = useState("");
  const [cardFormat, setCardFormat] = useState("");
  const [qrPick, setQrPick] = useState<"none" | "website" | "review">("none");
  const [qrLink, setQrLink] = useState("");
  const [cardError, setCardError] = useState("");
  const cardSeeded = useRef(false);
  const fileRef = useRef<HTMLInputElement>(null);

  /* ----- Brand local state (saved once on the profile) ----- */
  const [brandName, setBrandName] = useState("");
  const [brandWebsite, setBrandWebsite] = useState("");
  const [brandSignoff, setBrandSignoff] = useState("");
  const [brandError, setBrandError] = useState("");
  const [brandVerified, setBrandVerified] = useState<{ business_name: string; website: string; signoff_name: string } | null>(null);
  const brandSeeded = useRef(false);

  /* ----- Art local state ----- */
  const [artDescribe, setArtDescribe] = useState("");
  const [artChip, setArtChip] = useState<"" | "warm" | "clean" | "holiday" | "brand">("");
  const [artWebsite, setArtWebsite] = useState("");
  const [artError, setArtError] = useState("");
  const [refineText, setRefineText] = useState<Record<number, string>>({});
  const [renderStyles, setRenderStyles] = useState<Record<number, string>>({});
  const [qrSwapUrl, setQrSwapUrl] = useState<Record<number, string>>({});

  const boardData = board.data;
  useEffect(() => {
    if (!boardData) return;
    if (!briefSeeded.current) {
      briefSeeded.current = true;
      setBriefTypes(boardData.autopilot.business_types.join(", "));
      setBriefTowns(boardData.autopilot.towns.join(", "));
      setBriefBatch(boardData.autopilot.batch_size);
      setBriefCadence(boardData.autopilot.cadence);
      setBriefAutoDraft(boardData.autopilot.auto_draft);
      setBriefAuditCap(boardData.autopilot.audit_cap);
    }
    if (!cardSeeded.current) {
      cardSeeded.current = true;
      setCardFormat(boardData.settings.default_format);
      setQrPick((boardData.send.qr.pick as "none" | "website" | "review") || "none");
      setQrLink(boardData.send.qr.link);
    }
    if (!brandSeeded.current) {
      brandSeeded.current = true;
      setBrandName(boardData.send.brand.business_name);
      setBrandWebsite(boardData.send.brand.website);
      setBrandSignoff(boardData.send.brand.signoff_name);
    }
  }, [boardData]);

  // Art polling: while a Studio design is Drawing, read its status from
  // thanks.io every 15 seconds (the executor backstop polls too — this
  // is the in-Space read, and it never blocks a tap). While a painting
  // renders, just refresh the board so its state lands when it writes
  // back.
  const drawingIds = (boardData?.send.artworks ?? [])
    .filter((a) => a.route === "studio" && a.status === "drawing")
    .map((a) => a.id);
  const anyRendering = (boardData?.send.artworks ?? []).some((a) => a.status === "rendering" || a.status === "publishing");
  const drawingKey = drawingIds.join(",");
  useEffect(() => {
    if (!drawingKey && !anyRendering) return;
    const t = window.setInterval(() => {
      for (const id of drawingKey ? drawingKey.split(",").map(Number) : []) {
        refreshStudio.mutate(id);
      }
      if (anyRendering) invalidate();
    }, 15000);
    return () => window.clearInterval(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [drawingKey, anyRendering]);

  function submitBrand() {
    if (!brandName.trim()) {
      setBrandError("Your brand needs your business name — that's the name your cards speak for.");
      return;
    }
    if (!/^https?:\/\/\S+$/i.test(brandWebsite.trim())) {
      setBrandError("Your brand needs your website — paste its full address (starting https://) so Studio can pull your logo and colours from it.");
      return;
    }
    setBrandError("");
    setBrandVerified(null);
    saveBrandMut.mutate({
      business_name: brandName.trim(),
      website: brandWebsite.trim(),
      signoff_name: brandSignoff.trim(),
    });
  }

  function submitStudio() {
    if (!artChip && !artDescribe.trim()) {
      setArtError("Describe your card in one line — or pick a starter style. One line is enough.");
      return;
    }
    // The saved brand's website counts — the member never re-pastes it.
    const savedBrandWebsite = boardData?.send.brand.website ?? "";
    if (artChip === "brand" && !/^https?:\/\/\S+$/i.test(artWebsite.trim()) && !/^https?:\/\/\S+$/i.test(savedBrandWebsite)) {
      setArtError("The “Our brand” pick needs your website — save your brand above, or paste its full address (starting https://).");
      return;
    }
    setArtError("");
    setNotice("");
    startStudio.mutate({ prompt: artDescribe.trim(), chip: artChip, website_url: artWebsite.trim() });
    setArtDescribe("");
  }

  function submitBrief(e: FormEvent) {
    e.preventDefault();
    const split = (s: string) => s.split(/[,\n]/).map((x) => x.trim()).filter(Boolean);
    const types = split(briefTypes);
    const towns = split(briefTowns);
    if (types.length === 0 || towns.length === 0) {
      setBriefError("Name at least one business type and one town — that's the whole brief.");
      return;
    }
    setBriefError("");
    saveBrief.mutate({
      business_types: types,
      towns,
      batch_size: briefBatch,
      cadence: briefCadence,
      auto_draft: briefAutoDraft,
      audit_cap: briefAuditCap,
    });
  }

  function submitRun(e: FormEvent) {
    e.preventDefault();
    if (!query.trim()) {
      setQueryError("Type a business type + town — or paste one business's website.");
      return;
    }
    setQueryError("");
    setNotice("");
    startRun.mutate(query.trim());
    setQuery("");
  }

  async function onFilePicked(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    const content = await file.text();
    setNotice("");
    startImport.mutate({ kind: "upload", content, filename: file.name });
  }

  function submitPaste() {
    if (pasteText.trim().length < 3) {
      setPasteError("Paste the list first — names and addresses in any rough shape is fine. Muse cleans it up.");
      return;
    }
    setPasteError("");
    setNotice("");
    startImport.mutate({ kind: "paste", content: pasteText, filename: "" });
    setPasteText("");
  }

  function submitCardPick() {
    if (qrPick !== "none" && !/^https?:\/\/\S+$/i.test(qrLink.trim())) {
      setCardError("That QR pick needs your link — paste the full address (starting https://), or pick “No QR”.");
      return;
    }
    setCardError("");
    saveCardPick.mutate({ mail_format: cardFormat || "postcard_6x9", qr_pick: qrPick, qr_link: qrLink.trim() });
  }

  const data = board.data;
  const effectiveCampaignOffer = campaignOffer || data?.settings.default_offer_id || "thanks_signup";
  const effectiveCampaignFormat = campaignFormat || data?.settings.default_format || "postcard_6x9";
  const stageColumns = BASE_COLUMNS.map((c) =>
    c.stages.includes("sent") ? { ...c, label: data?.thanks.testing_mode ? "Sent (test)" : "Sent" } : c,
  );
  const eligibleCustomers = data
    ? data.send.customers.filter((c) => c.status === "ready" && !c.skipped && c.note.trim() !== "" && c.sent_order_id === "")
    : [];
  const effectiveCardFormat = cardFormat || data?.settings.default_format || "postcard_6x9";
  // The starter picks (Dave, 2026-12-03): from the member's own synced
  // book, the two popular first offers the quiz leads to — Fish Audio and
  // Agent37, both commissionable. Matched by name from the record;
  // identities only — no links are stored or shown in this Space
  // (Affiliate Manager resolves them at the moment of use). The rest
  // of the book is options, not needs — never a checklist to complete.
  const starterPicks = data
    ? data.offers.filter((o) => o.source === "record" && (/fish audio/i.test(o.name) || /agent\s?37/i.test(o.name)))
    : [];
  // The sign-up door's referral state (referral chain, 2026-12-03):
  // whose referral this member's thanks.io sign-up will use. The link
  // itself is never on the board — only this plain-language state.
  const sr = data?.thanks.signup_referral;
  const inviterLabel = sr?.referrer_name || "your inviter";

  return (
    <div className="min-h-screen bg-[var(--bg)] text-[var(--text)]">
      <SafeAreaTopScrim backgroundColor="#101418" />

      {/* ---------- Hero ---------- */}
      <header className="bg-[#101418] text-[#f6f7f9]">
        <div className="mx-auto max-w-6xl px-4 pb-6 pt-10">
          <h1 className="font-display text-4xl font-bold leading-tight">The Thank You Engine</h1>
          <p className="mt-2 max-w-2xl text-base text-[#a7b0b8]">
            Send thank-yous to your own customers — Muse does all the work. Find Leads finds new customers — unlimited leads, saved with their sources, and it never contacts anyone; outreach is your own Muse's separate lane. Three areas, one engine: Send is open, Find Leads is the Grow unlock, Grow joins the ecosystem. And this Space is the first stop — before Mission Control: Muse does the marketing here, and the first sign-up can land on day zero.
          </p>
          {data?.thanks.testing_mode ? (
            <p className="mt-5 rounded-[10px] border border-[#e8a33d] bg-[#171d23] p-3 text-sm" role="status">
              Test mode is ON: orders are accepted and auto-cancelled by thanks.io. Nothing is mailed and nothing is charged — practice is free.
            </p>
          ) : null}
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-4 pb-16">
        {notice ? (
          <p className="mt-4 rounded-[10px] border border-[var(--danger)] bg-[var(--surface)] p-3 text-sm text-[var(--danger)]" role="alert">
            {notice}
          </p>
        ) : null}

        {board.isPending && !data ? (
          <p className="mt-10 text-center text-sm text-[var(--dim)]">Loading…</p>
        ) : null}
        {board.error && !data ? (
          <div className="mt-10 text-center">
            <p className="text-sm text-[var(--danger)]">The board didn't load: {String(board.error.message ?? board.error)}</p>
            <button
              type="button"
              className="mt-4 rounded-lg bg-[var(--accent)] px-4 py-2 font-semibold text-[var(--accent-ink)]"
              onClick={() => board.refetch()}
            >
              Try again
            </button>
          </div>
        ) : null}

        {data ? (
          <>
            {/* ---------- The three declared areas ---------- */}
            <nav aria-label="The three areas" className="mt-6 grid gap-3 md:grid-cols-3">
              {data.areas.map((area) => {
                const areaSide = area.id === "find_leads" ? "leads" : (area.id as "send" | "grow");
                const active = side === areaSide;
                return (
                  <button
                    key={area.id}
                    type="button"
                    aria-pressed={active}
                    onClick={() => setSide(areaSide)}
                    className={`rounded-[10px] border-2 p-4 text-left ${active ? "border-[var(--accent)] bg-[var(--surface)]" : "border-[var(--border)] bg-[var(--surface)]"}`}
                  >
                    <span className="flex items-center justify-between gap-2">
                      <span className="font-display text-2xl font-bold">
                        {area.id === "send" ? "Send Thank-Yous" : area.id === "find_leads" ? "Find Leads" : "Grow"}
                      </span>
                      <span
                        className={`shrink-0 rounded-full px-2 py-1 text-xs font-bold ${
                          area.state === "open"
                            ? "bg-[var(--teal)] text-white"
                            : area.state === "unlock"
                              ? "bg-[var(--accent)] text-[var(--accent-ink)]"
                              : "bg-[var(--surface-alt)] text-[var(--dim)]"
                        }`}
                      >
                        {area.state_label}
                      </span>
                    </span>
                    <span className="mt-1 block text-sm leading-relaxed text-[var(--dim)]">{area.blurb}</span>
                    <span className="mt-2 block text-sm font-semibold">{area.hook}</span>
                    {area.id === "send" ? (
                      <span className="mt-3 flex flex-wrap gap-2 text-sm">
                        <span className="rounded-full bg-[var(--surface-alt)] px-3 py-1 font-medium">{data.send.counts.customers} customers</span>
                        <span className="rounded-full bg-[var(--surface-alt)] px-3 py-1 font-medium">{data.send.counts.ready} ready</span>
                        <span className="rounded-full bg-[var(--surface-alt)] px-3 py-1 font-medium">{data.send.counts.sent_customers} sent</span>
                        <span className="rounded-full bg-[var(--surface-alt)] px-3 py-1 font-medium">Trial balance {data.send.trial_balance || "—"}</span>
                      </span>
                    ) : null}
                    {area.id === "find_leads" ? (
                      <span className="mt-3 flex flex-wrap gap-2 text-sm">
                        <span className="rounded-full bg-[var(--surface-alt)] px-3 py-1 font-medium">{data.counts.prospects} prospects</span>
                        <span className="rounded-full bg-[var(--surface-alt)] px-3 py-1 font-medium">{data.counts.audited} audited</span>
                        <span className="rounded-full bg-[var(--surface-alt)] px-3 py-1 font-medium">{data.counts.drafts_waiting} DM drafts waiting</span>
                        <span className="rounded-full bg-[var(--surface-alt)] px-3 py-1 font-medium">{data.lead_videos.filter((v) => v.status === "ready").length} videos to approve</span>
                      </span>
                    ) : null}
                  </button>
                );
              })}
            </nav>

            {side === "send" ? (
              <>
                {/* ================= SEND SIDE ================= */}
                <section aria-label="Send your first thank-yous" className="mt-8">
                  <h2 className="font-display text-3xl font-bold leading-tight">Send your first thank-yous today</h2>
                  <p className="mt-2 max-w-3xl text-base leading-relaxed">
                    Your first 50 sends run with no upgrade ask — the work runs on your own Muse and your own thanks.io account, so there's no package to buy before you start. Muse does all the work: it connects your list, writes every note, and shows you the proofs. You just approve.
                  </p>

                  <div className="mt-4 grid gap-2 sm:grid-cols-2">
                    <div className="rounded-[10px] border border-[var(--border)] bg-[var(--surface)] p-4">
                      <p className="text-sm text-[var(--dim)]">Trial balance — on your thanks.io account</p>
                      <p className="mt-1 font-display text-3xl font-bold">{data.send.trial_balance || "—"}</p>
                    </div>
                    <div className="rounded-[10px] border border-[var(--border)] bg-[var(--surface)] p-4">
                      <p className="text-sm text-[var(--dim)]">Credits</p>
                      <p className="mt-1 font-display text-3xl font-bold">{data.send.credits_display}</p>
                    </div>
                  </div>
                  <p className="mt-3 max-w-3xl text-sm leading-relaxed">
                    No upgrade ask while you get going — your first 50 sends just run, on your own Muse and your own account. You always see the exact total before you send — no surprises, ever: the only total you'll ever be quoted is the exact one on your own preview, before you spend a cent.
                  </p>
                </section>

                {/* ---------- The scoped setup, 4 steps ---------- */}
                <section aria-label="Setup" className="mt-8 rounded-[10px] border-2 border-[var(--text)] bg-[var(--surface)] p-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h3 className="font-display text-2xl font-bold">The setup — Muse does the work</h3>
                    <span className="rounded-full bg-[var(--surface-alt)] px-3 py-1 font-display text-sm font-bold" role="status">
                      {data.send.setup.complete
                        ? "Setup complete — send when you're ready"
                        : `Step ${data.send.setup.current_step} of 4 — ${STEP_LABELS[data.send.setup.current_step - 1]}`}
                    </span>
                  </div>
                  <p className="mt-1 text-sm text-[var(--dim)]">
                    Four steps, one pick or one input each. Every step is skippable except connecting Thanks.io — and nothing here needs a P&amp;R account, a record, or an affiliate code.
                  </p>

                  {/* Step 1 — Connect Thanks.io */}
                  <div className="mt-5 border-t border-[var(--border)] pt-4">
                    <h4 className="font-display text-lg font-bold">
                      Step 1 — Connect Thanks.io {data.send.setup.steps.connect ? <span className="text-[var(--teal)]">· done</span> : null}
                    </h4>
                    {data.thanks.status === "connected" ? (
                      <dl className="mt-2 space-y-1 text-sm">
                        <div className="flex justify-between gap-4"><dt className="text-[var(--dim)]">Status</dt><dd className="font-medium">Connected{data.thanks.account_name ? ` — ${data.thanks.account_name}` : ""}</dd></div>
                        <div className="flex justify-between gap-4"><dt className="text-[var(--dim)]">Plan</dt><dd className="font-medium">{data.thanks.plan || "—"}</dd></div>
                        <div className="flex justify-between gap-4"><dt className="text-[var(--dim)]">Trial balance</dt><dd className="font-medium">{data.thanks.credit_balance || "—"}</dd></div>
                        <div className="flex justify-between gap-4"><dt className="text-[var(--dim)]">Test mode</dt><dd className="font-medium">{data.thanks.testing_mode ? "ON — practice sends mail nothing" : "Off"}</dd></div>
                      </dl>
                    ) : (
                      <p className="mt-2 max-w-3xl text-sm leading-relaxed">
                        Open a free thanks.io account and start free — test mode lets you practice the whole send, proofs and all, and it costs nothing and mails nothing. When you're ready, real cards start at thanks.io's published prices.
                        {data.thanks.error ? <span className="mt-1 block text-[var(--danger)]">{data.thanks.error}</span> : null}
                      </p>
                    )}
                    {sr && data.thanks.status !== "connected" ? (
                      <div className="mt-3 rounded-lg border border-[var(--border)] bg-[var(--surface-alt)] p-3" role="status">
                        {sr.status === "resolved" && sr.resolved_kind === "inviter" ? (
                          <p className="text-sm leading-relaxed">
                            <span className="font-semibold">You&rsquo;ll sign up under {sr.resolved_for_name || inviterLabel}&rsquo;s thanks.io referral.</span>{" "}
                            Your Muse resolved their saved link through Affiliate Manager — the link itself is never shown or stored here.
                          </p>
                        ) : sr.status === "resolved" ? (
                          <p className="text-sm leading-relaxed">
                            <span className="font-semibold">You&rsquo;ll sign up under the admin default thanks.io referral</span> — no inviter was recorded for you. Your Muse resolved it through Affiliate Manager; the link itself is never shown or stored here.
                          </p>
                        ) : sr.status === "gap" && sr.has_referrer ? (
                          <>
                            <p className="text-sm leading-relaxed">
                              <span className="font-semibold">{inviterLabel} hasn&rsquo;t saved their thanks.io link yet</span> — so your sign-up can&rsquo;t go under their referral yet. Nobody else&rsquo;s link will be substituted for theirs. The choice is yours:
                            </p>
                            {sr.gap_reason ? <p className="mt-1 text-sm text-[var(--dim)]">What Muse found: {sr.gap_reason}</p> : null}
                            <div className="mt-2 flex flex-wrap gap-2">
                              <button
                                type="button"
                                disabled={chooseFallback.isPending}
                                onClick={() => chooseFallback.mutate("unreferred")}
                                className="min-h-11 rounded-lg border-2 border-[var(--text)] px-3 text-sm font-semibold disabled:opacity-60"
                              >
                                Sign up un-referred instead
                              </button>
                              <button
                                type="button"
                                disabled={chooseFallback.isPending}
                                onClick={() => chooseFallback.mutate("wait")}
                                className="min-h-11 rounded-lg border-2 border-[var(--text)] px-3 text-sm font-semibold disabled:opacity-60"
                              >
                                I&rsquo;ll wait for their link
                              </button>
                              <button
                                type="button"
                                disabled={queueSignup.isPending}
                                onClick={() => queueSignup.mutate()}
                                className="min-h-11 rounded-lg px-3 text-sm font-semibold text-[var(--teal)] underline disabled:opacity-60"
                              >
                                {queueSignup.isPending ? "Asking your Muse…" : "Check again"}
                              </button>
                            </div>
                          </>
                        ) : sr.status === "waiting" ? (
                          <>
                            <p className="text-sm leading-relaxed">
                              <span className="font-semibold">You&rsquo;re waiting for {inviterLabel}&rsquo;s link</span> — as you chose. When they&rsquo;ve saved it, check again and your sign-up will go under their referral.
                            </p>
                            <div className="mt-2 flex flex-wrap gap-2">
                              <button
                                type="button"
                                disabled={queueSignup.isPending}
                                onClick={() => queueSignup.mutate()}
                                className="min-h-11 rounded-lg border-2 border-[var(--text)] px-3 text-sm font-semibold disabled:opacity-60"
                              >
                                {queueSignup.isPending ? "Asking your Muse…" : "Check again"}
                              </button>
                              <button
                                type="button"
                                disabled={chooseFallback.isPending}
                                onClick={() => chooseFallback.mutate("unreferred")}
                                className="min-h-11 rounded-lg px-3 text-sm font-semibold text-[var(--teal)] underline disabled:opacity-60"
                              >
                                Sign up un-referred instead
                              </button>
                            </div>
                          </>
                        ) : sr.status === "unreferred" ? (
                          <>
                            <p className="text-sm leading-relaxed">
                              <span className="font-semibold">You&rsquo;ll sign up without a referral</span> — {inviterLabel} hasn&rsquo;t saved their link yet, and you chose not to wait. No one else&rsquo;s link will be used.
                            </p>
                            <button
                              type="button"
                              disabled={queueSignup.isPending}
                              onClick={() => queueSignup.mutate()}
                              className="mt-2 min-h-11 rounded-lg px-3 text-sm font-semibold text-[var(--teal)] underline disabled:opacity-60"
                            >
                              {queueSignup.isPending ? "Asking your Muse…" : "Changed my mind — resolve my referral"}
                            </button>
                          </>
                        ) : sr.status === "gap" ? (
                          <>
                            <p className="text-sm leading-relaxed">
                              <span className="font-semibold">The admin default sign-up link couldn&rsquo;t be resolved yet.</span> Nothing was substituted or made up — try again in a bit.
                            </p>
                            {sr.gap_reason ? <p className="mt-1 text-sm text-[var(--dim)]">What Muse found: {sr.gap_reason}</p> : null}
                            <button
                              type="button"
                              disabled={queueSignup.isPending}
                              onClick={() => queueSignup.mutate()}
                              className="mt-2 min-h-11 rounded-lg border-2 border-[var(--text)] px-3 text-sm font-semibold disabled:opacity-60"
                            >
                              {queueSignup.isPending ? "Asking your Muse…" : "Check again"}
                            </button>
                          </>
                        ) : sr.status === "resolving" ? (
                          <p className="text-sm leading-relaxed">
                            Your Muse is resolving {sr.has_referrer ? `${inviterLabel}'s thanks.io referral link` : "the admin default sign-up link"} now — this page will show whose referral your sign-up uses as soon as it lands.
                          </p>
                        ) : sr.has_referrer ? (
                          <p className="text-sm leading-relaxed">
                            <span className="font-semibold">You were referred by {inviterLabel}.</span> Your sign-up will go under their thanks.io referral — tap below and your Muse resolves their saved link first, before you sign up.
                          </p>
                        ) : (
                          <p className="text-sm leading-relaxed">
                            No inviter was recorded for you, so your sign-up will use the admin default referral — your Muse resolves it through Affiliate Manager when you tap below.
                          </p>
                        )}
                      </div>
                    ) : null}
                    <div className="mt-3 flex flex-wrap gap-2">
                      <button
                        type="button"
                        disabled={queueSignup.isPending}
                        onClick={() => queueSignup.mutate()}
                        className="inline-flex min-h-12 items-center rounded-lg border-2 border-[var(--text)] px-4 font-semibold disabled:opacity-60"
                      >
                        {queueSignup.isPending ? "Asking your Muse…" : "Open my free thanks.io account"}
                      </button>
                      <span className="self-center text-sm text-[var(--dim)]">Your Muse resolves the sign-up link through Affiliate Manager ({data.thanks.signup_door_id}) — under your inviter&rsquo;s referral when one is recorded. No link is stored or shown here.</span>
                      <button
                        type="button"
                        disabled={checkThanks.isPending}
                        onClick={() => checkThanks.mutate()}
                        className="min-h-12 rounded-lg bg-[var(--accent)] px-4 font-display font-bold text-[var(--accent-ink)] disabled:opacity-60"
                      >
                        {checkThanks.isPending ? "Checking…" : "I've connected it — check"}
                      </button>
                    </div>
                  </div>

                  {/* Step 2 — Connect your customers */}
                  <div className="mt-5 border-t border-[var(--border)] pt-4">
                    <h4 className="font-display text-lg font-bold">
                      Step 2 — Connect your customers — wherever you keep them {data.send.setup.steps.customers ? <span className="text-[var(--teal)]">· done</span> : null}
                    </h4>
                    <p className="mt-1 max-w-3xl text-sm leading-relaxed text-[var(--dim)]">
                      The easy way: chat with your Muse. It asks where your customers live — Google Sheets, your CRM, your invoicing or job system, a file — sets that source up itself, pulls your customers in, and then asks if you want new closed deals pulled in automatically from then on. Already have a file in hand? Upload or paste it below instead. Nobody types names one by one here.
                    </p>
                    <div className="mt-3 rounded-lg border-2 border-[var(--accent)] bg-[var(--surface-alt)] p-3">
                      <p className="font-display font-bold">Chat with Muse about your customers</p>
                      {data.send.setup.customer_source ? (
                        <p className="mt-1 text-sm leading-relaxed">
                          Your customers live in <strong>{data.send.setup.customer_source}</strong>
                          {data.send.setup.last_customer_pull_at ? <> — last pulled {new Date(data.send.setup.last_customer_pull_at).toLocaleString()}</> : null}.{" "}
                          {data.send.setup.automation_enabled
                            ? <>Closed deals are pulled automatically from {data.send.setup.automation_source || data.send.setup.customer_source} as they close — every send still waits for your two taps.</>
                            : <>No automatic closed-deal pull — your list updates when you ask.</>}
                        </p>
                      ) : (
                        <p className="mt-1 text-sm text-[var(--dim)]">Customer source: not set up yet. One tap starts the chat — Muse asks, sets it up, and pulls them in.</p>
                      )}
                      <button
                        type="button"
                        disabled={startImport.isPending}
                        onClick={() => startImport.mutate({ kind: "pull", content: "", filename: "" })}
                        className="mt-2 min-h-11 rounded-lg bg-[var(--accent)] px-4 font-display font-bold text-[var(--accent-ink)] disabled:opacity-60"
                      >
                        {startImport.isPending ? "Starting the chat…" : "Chat with Muse about your customers"}
                      </button>
                    </div>
                    <div className="mt-3 grid gap-3 md:grid-cols-3">
                      <div className="rounded-lg bg-[var(--surface-alt)] p-3">
                        <p className="font-display font-bold">Upload a file</p>
                        <p className="mt-1 text-sm text-[var(--dim)]">A CSV or TSV of your customers — name, address, city, state, zip. Extra columns ride along as facts for the notes.</p>
                        <input
                          ref={fileRef}
                          type="file"
                          accept=".csv,.tsv,.txt"
                          onChange={onFilePicked}
                          className="sr-only"
                          aria-label="Upload a customer file (CSV or TSV)"
                        />
                        <button
                          type="button"
                          disabled={startImport.isPending}
                          onClick={() => fileRef.current?.click()}
                          className="mt-2 min-h-11 rounded-lg border-2 border-[var(--text)] px-4 font-semibold disabled:opacity-60"
                        >
                          {startImport.isPending ? "Starting…" : "Choose the file"}
                        </button>
                      </div>
                      <div className="rounded-lg bg-[var(--surface-alt)] p-3">
                        <p className="font-display font-bold">Paste a list</p>
                        <label htmlFor="tye-paste" className="mt-1 block text-sm text-[var(--dim)]">Names + addresses in any rough shape — Muse parses it.</label>
                        <textarea
                          id="tye-paste"
                          {...FIELDS.startCustomerImport.content}
                          value={pasteText}
                          onChange={(e) => setPasteText(e.target.value)}
                          rows={4}
                          placeholder={"Jane Smith, 12 Oak St, Cincinnati, OH 45202 — kitchen remodel, March\n…"}
                          className="mt-2 w-full rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3 py-2 text-sm"
                        />
                        {pasteError ? <p className="mt-1 text-sm text-[var(--danger)]">{pasteError}</p> : null}
                        <button
                          type="button"
                          disabled={startImport.isPending}
                          onClick={submitPaste}
                          className="mt-2 min-h-11 rounded-lg border-2 border-[var(--text)] px-4 font-semibold disabled:opacity-60"
                        >
                          Clean this list up
                        </button>
                      </div>
                      <div className="rounded-lg bg-[var(--surface-alt)] p-3">
                        <p className="font-display font-bold">Ask my Muse to pull it</p>
                        <p className="mt-1 text-sm text-[var(--dim)]">The same chat as above, as a plain pull: Muse asks where your customers are, sets it up, and brings the list here.</p>
                        <button
                          type="button"
                          disabled={startImport.isPending}
                          onClick={() => startImport.mutate({ kind: "pull", content: "", filename: "" })}
                          className="mt-2 min-h-11 rounded-lg border-2 border-[var(--text)] px-4 font-semibold disabled:opacity-60"
                        >
                          Pull my customers
                        </button>
                      </div>
                    </div>
                    {data.send.import_jobs.length > 0 ? (
                      <ul className="mt-3 space-y-1 text-sm">
                        {data.send.import_jobs.map((j) => (
                          <li key={j.id} className="rounded-lg bg-[var(--surface-alt)] px-3 py-2">
                            Import #{j.id} — {j.kind === "pull" ? "pull by your Muse" : j.kind === "upload" ? `file: ${j.source_label}` : "pasted list"}:{" "}
                            {j.status === "done" ? "done — your customers are on the list below" : j.status === "failed" ? `failed — ${j.reason}` : "your Muse is cleaning it up…"}
                          </li>
                        ))}
                      </ul>
                    ) : null}

                    {data.send.customers.length > 0 ? (
                      <div className="mt-4">
                        <h5 className="font-display text-base font-bold">
                          Your customers <span className="font-mono-num text-sm font-normal text-[var(--dim)]">{data.send.counts.customers}</span>
                        </h5>
                        <p className="mt-1 text-sm text-[var(--dim)]">
                          {data.send.counts.ready} ready · {data.send.counts.missing_address} missing a street address (listed, left out of sends — never looked up for pay) · {data.send.counts.drafted} notes drafted · {data.send.counts.sent_customers} sent
                        </p>
                        <ul className="mt-2 divide-y divide-[var(--border)] rounded-lg border border-[var(--border)]">
                          {data.send.customers.map((c) => (
                            <CustomerRow
                              key={c.id}
                              c={c}
                              onToggleSkip={() => setSkipped.mutate({ customer_id: c.id, skipped: !c.skipped })}
                              toggling={setSkipped.isPending}
                            />
                          ))}
                        </ul>
                      </div>
                    ) : (
                      <p className="mt-3 text-sm text-[var(--dim)]">No customers connected yet — pick a route above and your list lands here, cleaned and deduped.</p>
                    )}
                  </div>

                  {/* Step 3 — Pick the card */}
                  <div className="mt-5 border-t border-[var(--border)] pt-4">
                    <h4 className="font-display text-lg font-bold">
                      Step 3 — Pick the card {data.send.setup.steps.card ? <span className="text-[var(--teal)]">· done</span> : null}
                    </h4>
                    <div className="mt-3 grid gap-2 md:grid-cols-2" role="radiogroup" aria-label="Mail format">
                      {data.formats.map((f) => (
                        <button
                          key={f.id}
                          type="button"
                          role="radio"
                          aria-checked={effectiveCardFormat === f.id}
                          onClick={() => setCardFormat(f.id)}
                          className={`rounded-lg border-2 p-3 text-left ${effectiveCardFormat === f.id ? "border-[var(--accent)] bg-[var(--surface-alt)]" : "border-[var(--border)]"}`}
                        >
                          <span className="font-display font-bold">{f.label}</span>
                          <span className="ml-2 rounded-full bg-[var(--surface)] px-2 py-0.5 text-xs font-semibold">≈ {f.trial_count} thank-yous from your $10</span>
                          <span className="mt-1 block text-sm leading-relaxed text-[var(--dim)]">{f.desc}</span>
                          {f.plan_note ? <span className="mt-1 block text-sm text-[var(--dim)]">{f.plan_note}</span> : null}
                        </button>
                      ))}
                    </div>
                    <p className="mt-2 text-sm text-[var(--dim)]">The ≈ counts are an estimate from the $10 — the preview total is the truth, every time.</p>

                    <fieldset className="mt-4">
                      <legend className="text-sm font-medium">QR code on your cards — optional, and yours</legend>
                      <div className="mt-2 flex flex-col gap-2">
                        {(
                          [
                            ["none", "No QR — just the note"],
                            ["website", "My website"],
                            ["review", "My Google review link"],
                          ] as const
                        ).map(([value, label]) => (
                          <label key={value} className="flex min-h-11 cursor-pointer items-center gap-3 text-sm font-medium">
                            <input
                              type="radio"
                              name="tye-qr-pick"
                              value={value}
                              checked={qrPick === value}
                              onChange={() => setQrPick(value)}
                              className="h-5 w-5"
                            />
                            {label}
                          </label>
                        ))}
                      </div>
                      {qrPick !== "none" ? (
                        <div className="mt-2">
                          <label htmlFor="tye-qr-link" className="block text-sm font-medium">
                            {qrPick === "website" ? "Your website address" : "Your Google review link"}
                          </label>
                          <input
                            id="tye-qr-link"
                            {...FIELDS.saveCardPick.qr_link}
                            value={qrLink}
                            onChange={(e) => setQrLink(e.target.value)}
                            placeholder="https://…"
                            className="mt-1 min-h-11 w-full rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3 py-2 text-sm"
                          />
                        </div>
                      ) : null}
                    </fieldset>
                    {cardError ? <p className="mt-2 text-sm text-[var(--danger)]">{cardError}</p> : null}
                    <button
                      type="button"
                      disabled={saveCardPick.isPending}
                      onClick={submitCardPick}
                      className="mt-3 min-h-11 rounded-lg border-2 border-[var(--text)] px-4 font-semibold disabled:opacity-60"
                    >
                      {saveCardPick.isPending ? "Saving…" : "Save my card pick"}
                    </button>

                    {/* Your brand — saved once, used everywhere (Dave, 2026-12-03) */}
                    <div className="mt-6 border-t border-[var(--border)] pt-4">
                      <h5 className="font-display text-lg font-bold">Your brand — save it once</h5>
                      <p className="mt-1 text-sm leading-relaxed text-[var(--dim)]">
                        Business name, website, and the name your thank-yous sign with. Save it once and the “Our brand” art pick below pulls your logo and colours from your website on its own, and every note signs with your sign-off name — no pasting your website in again, ever.
                      </p>
                      {data.send.brand.saved && !brandVerified ? (
                        <p className="mt-2 rounded-lg bg-[var(--surface-alt)] px-3 py-2 text-sm" role="status">
                          <span className="font-semibold">Verified saved:</span> {data.send.brand.business_name} · {data.send.brand.website}
                          {data.send.brand.signoff_name ? <> · signs as “{data.send.brand.signoff_name}”</> : null}
                        </p>
                      ) : null}
                      {brandVerified ? (
                        <p className="mt-2 rounded-lg bg-[var(--surface-alt)] px-3 py-2 text-sm" role="status">
                          <span className="font-semibold">Verified saved:</span> {brandVerified.business_name} · {brandVerified.website}
                          {brandVerified.signoff_name ? <> · signs as “{brandVerified.signoff_name}”</> : null} — read back from your saved brand, exactly as stored.
                        </p>
                      ) : null}
                      <div className="mt-3 grid gap-3 md:grid-cols-3">
                        <div>
                          <label htmlFor="tye-brand-name" className="block text-sm font-medium">Business name</label>
                          <input
                            id="tye-brand-name"
                            {...FIELDS.saveBrand.business_name}
                            value={brandName}
                            onChange={(e) => setBrandName(e.target.value)}
                            placeholder="Namovich Realty"
                            className="mt-1 min-h-11 w-full rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3 py-2 text-sm"
                          />
                        </div>
                        <div>
                          <label htmlFor="tye-brand-website" className="block text-sm font-medium">Website — logo and colours come from it</label>
                          <input
                            id="tye-brand-website"
                            {...FIELDS.saveBrand.website}
                            value={brandWebsite}
                            onChange={(e) => setBrandWebsite(e.target.value)}
                            placeholder="https://…"
                            className="mt-1 min-h-11 w-full rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3 py-2 text-sm"
                          />
                        </div>
                        <div>
                          <label htmlFor="tye-brand-signoff" className="block text-sm font-medium">Sign-off name — how your notes sign</label>
                          <input
                            id="tye-brand-signoff"
                            {...FIELDS.saveBrand.signoff_name}
                            value={brandSignoff}
                            onChange={(e) => setBrandSignoff(e.target.value)}
                            placeholder="Dave"
                            className="mt-1 min-h-11 w-full rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3 py-2 text-sm"
                          />
                        </div>
                      </div>
                      {brandError ? <p className="mt-2 text-sm text-[var(--danger)]">{brandError}</p> : null}
                      <button
                        type="button"
                        disabled={saveBrandMut.isPending}
                        onClick={submitBrand}
                        className="mt-3 min-h-11 rounded-lg border-2 border-[var(--text)] px-4 font-semibold disabled:opacity-60"
                      >
                        {saveBrandMut.isPending ? "Saving…" : data.send.brand.saved ? "Save my brand again" : "Save my brand"}
                      </button>
                    </div>

                    {/* Your card's art — three routes (ART-BRIEF) */}
                    <div className="mt-6 border-t border-[var(--border)] pt-4">
                      <h5 className="font-display text-lg font-bold">Your card's art — designed for you</h5>
                      <p className="mt-1 text-sm text-[var(--dim)]" role="status">
                        Current pick:{" "}
                        <span className="font-medium text-[var(--text)]">
                          {data.send.setup.art_route === "studio"
                            ? "the Studio design saved below — it fronts every card in a batch, except a customer with their own new-home art"
                            : "the simple front — a customer's own new-home art still fronts their card when they've got one"}
                        </span>
                      </p>

                      {/* Route 1 — ThanksAI Studio */}
                      <div className="mt-3 rounded-lg bg-[var(--surface-alt)] p-3">
                        <p className="font-display font-bold">Describe it, we draw it</p>
                        <p className="mt-1 text-sm leading-relaxed text-[var(--dim)]">
                          One line is enough. Designing is free — you only pay when you send. Don't love it? Say what to change, in plain words.
                        </p>
                        <div className="mt-2 flex flex-wrap gap-2" role="group" aria-label="Starter styles">
                          {STUDIO_CHIP_PICKS.map((chip) => (
                            <button
                              key={chip.id}
                              type="button"
                              aria-pressed={artChip === chip.id}
                              onClick={() => setArtChip(artChip === chip.id ? "" : chip.id)}
                              className={`min-h-11 rounded-full border-2 px-4 text-sm font-semibold ${artChip === chip.id ? "border-[var(--accent)] bg-[var(--surface)]" : "border-[var(--border)] bg-[var(--surface)]"}`}
                            >
                              {chip.label}
                            </button>
                          ))}
                        </div>
                        {artChip === "brand" ? (
                          <div className="mt-2">
                            <label htmlFor="tye-art-website" className="block text-sm font-medium">
                              {data.send.brand.saved
                                ? `Your website — your saved brand uses ${data.send.brand.website}; leave this blank to use it, or paste a different one`
                                : "Your website — Studio pulls your logo and colours from it"}
                            </label>
                            <input
                              id="tye-art-website"
                              {...FIELDS.startStudioDesign.website_url}
                              value={artWebsite}
                              onChange={(e) => setArtWebsite(e.target.value)}
                              placeholder={data.send.brand.saved ? data.send.brand.website : "https://…"}
                              className="mt-1 min-h-11 w-full rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3 py-2 text-sm"
                            />
                          </div>
                        ) : null}
                        <label htmlFor="tye-art-describe" className="mt-2 block text-sm font-medium">Describe your card</label>
                        <input
                          id="tye-art-describe"
                          {...FIELDS.startStudioDesign.prompt}
                          value={artDescribe}
                          onChange={(e) => setArtDescribe(e.target.value)}
                          placeholder="warm fall porch, pumpkins, our bakery name in friendly letters"
                          className="mt-1 min-h-11 w-full rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3 py-2 text-sm"
                        />
                        {artError ? <p className="mt-1 text-sm text-[var(--danger)]">{artError}</p> : null}
                        <button
                          type="button"
                          disabled={startStudio.isPending}
                          onClick={submitStudio}
                          className="mt-2 min-h-11 rounded-lg bg-[var(--accent)] px-4 font-display font-bold text-[var(--accent-ink)] disabled:opacity-60"
                        >
                          {startStudio.isPending ? "Starting…" : "Draw it — free"}
                        </button>

                        {data.send.artworks.filter((a) => a.route === "studio").length > 0 ? (
                          <ul className="mt-3 space-y-3">
                            {data.send.artworks.filter((a) => a.route === "studio").map((a) => (
                              <li key={a.id} className="rounded-lg border border-[var(--border)] bg-[var(--surface)] p-3">
                                <div className="flex flex-wrap items-center justify-between gap-2">
                                  <p className="text-sm font-medium">Studio design #{a.design_id}</p>
                                  <span className="rounded-full bg-[var(--surface-alt)] px-2 py-1 text-xs font-semibold">
                                    {a.status === "drawing" ? "Drawing…" : a.status === "drawn" ? "Drawn — ready" : a.status === "ready" ? `Saved as front · template ${a.image_template_id}` : "Failed"}
                                  </span>
                                </div>
                                {a.prompt ? <p className="mt-1 text-sm text-[var(--dim)]">“{a.prompt}”</p> : null}
                                {a.status === "drawing" ? (
                                  <p className="mt-2 text-sm text-[var(--dim)]" role="status">
                                    Drawing… thanks.io takes a minute or three. This page checks on its own — you don't have to wait here.
                                  </p>
                                ) : null}
                                {a.preview_url ? (
                                  <img src={a.preview_url} alt="Your Studio-drawn card front" className="mt-2 max-h-72 rounded-lg border border-[var(--border)] object-contain" />
                                ) : null}
                                {a.status === "failed" ? (
                                  <p className="mt-2 text-sm text-[var(--danger)]">{a.failure_reason || "The design failed."} Designing is free — start a fresh one above.</p>
                                ) : null}
                                {(a.status === "drawn" || a.status === "ready") ? (
                                  <div className="mt-2 flex flex-col gap-2 sm:flex-row">
                                    <input
                                      aria-label={`Say what to change on design ${a.design_id}`}
                                      {...FIELDS.refineStudioDesign.message}
                                      value={refineText[a.id] ?? ""}
                                      onChange={(e) => setRefineText((m) => ({ ...m, [a.id]: e.target.value }))}
                                      placeholder="make the headline bigger · night-time photo…"
                                      className="min-h-11 flex-1 rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3 py-2 text-sm"
                                    />
                                    <button
                                      type="button"
                                      disabled={refineStudio.isPending || !(refineText[a.id] ?? "").trim()}
                                      onClick={() => refineStudio.mutate({ artwork_id: a.id, message: (refineText[a.id] ?? "").trim() })}
                                      className="min-h-11 rounded-lg border-2 border-[var(--text)] px-4 font-semibold disabled:opacity-60"
                                    >
                                      Change it
                                    </button>
                                    {a.status === "drawn" && (a.mailer_type === "letter" || a.mailer_type === "windowlessletter") ? (
                                      <span className="inline-flex min-h-11 items-center text-sm text-[var(--dim)]" role="status">
                                        Drawn for a letter — thanks.io saves a letter design as a written message only, never as a card front, so this one can't front a card.
                                      </span>
                                    ) : a.status === "drawn" ? (
                                      <button
                                        type="button"
                                        disabled={useStudio.isPending}
                                        onClick={() => useStudio.mutate(a.id)}
                                        className="min-h-11 rounded-lg bg-[var(--accent)] px-4 font-display font-bold text-[var(--accent-ink)] disabled:opacity-60"
                                      >
                                        {useStudio.isPending ? "Saving…" : "Use this art"}
                                      </button>
                                    ) : (
                                      <span className="inline-flex min-h-11 items-center text-sm font-medium" role="status">
                                        {data.send.setup.artwork_id === a.id ? "This is your batch's front" : "Saved in your thanks.io library"}
                                      </span>
                                    )}
                                  </div>
                                ) : null}
                                {a.qr_note ? (
                                  <QrQuestion
                                    a={a}
                                    value={qrSwapUrl[a.id] ?? data.send.qr.link ?? ""}
                                    onChange={(v) => setQrSwapUrl((m) => ({ ...m, [a.id]: v }))}
                                    onSwap={() => trackQr.mutate({ artwork_id: a.id, qr_redirect_url: (qrSwapUrl[a.id] ?? data.send.qr.link ?? "").trim() })}
                                    swapping={trackQr.isPending}
                                  />
                                ) : null}
                              </li>
                            ))}
                          </ul>
                        ) : null}
                      </div>

                      {/* Route 2 — Their new home */}
                      <div className="mt-3 rounded-lg bg-[var(--surface-alt)] p-3">
                        <p className="font-display font-bold">Their new home, on the card</p>
                        <p className="mt-1 text-sm leading-relaxed text-[var(--dim)]">
                          For a customer who just moved in: we render an image of their new home from its real photo, and it goes on the front of their thank-you. A card with their house on it doesn't get thrown away.
                        </p>
                        <p className="mt-1 text-sm leading-relaxed text-[var(--dim)]">
                          The painting is made by the Closing Frame artist: your Muse inspects the photo, paints it with the house paint recipe, and checks the painting against the photo before it can be used.
                        </p>
                        <label className="mt-3 flex min-h-11 cursor-pointer items-start gap-3 rounded-lg border border-[var(--border)] bg-[var(--surface)] p-3 text-sm">
                          <input
                            type="checkbox"
                            checked={data.send.art_publish_opt_in}
                            disabled={setArtPublish.isPending}
                            onChange={(e) => setArtPublish.mutate(e.target.checked)}
                            className="mt-0.5 h-5 w-5 shrink-0"
                          />
                          <span>
                            <span className="font-semibold">Publish my paintings to a public page so thanks.io can fetch them.</span>{" "}
                            thanks.io can only take a card front from a public address, so a painting that passes QA is posted to a public here.now page for about 24 hours — anyone with that address can view it during that window. thanks.io downloads it and keeps its own copy, so the card never depends on that page. This is off by default: paintings wait, stored here and unpublished, until you turn it on.
                          </span>
                        </label>
                        {!data.send.art_publish_opt_in && data.send.artworks.some((a) => a.route === "home" && a.status === "publishing") ? (
                          <p className="mt-2 text-sm text-[var(--dim)]" role="status">
                            A painting has passed QA and is waiting on this switch — turn it on and Muse carries it to thanks.io on the next check.
                          </p>
                        ) : null}
                        {data.send.customers.length === 0 ? (
                          <p className="mt-2 text-sm text-[var(--dim)]">Connect your customers first (step 2) — a home photo rides along with their record when your source carries one.</p>
                        ) : (
                          <ul className="mt-3 space-y-3">
                            {data.send.customers.map((c) => (
                              <HomeArtRow
                                key={c.id}
                                c={c}
                                artworks={data.send.artworks.filter((a) => a.customer_id === c.id)}
                                style={renderStyles[c.id] ?? "ink-wash"}
                                onStyle={(v) => setRenderStyles((m) => ({ ...m, [c.id]: v }))}
                                onPaint={() => startRender.mutate({ customer_id: c.id, style: (renderStyles[c.id] ?? "ink-wash") as "ink-wash" | "watercolor-realism" | "fine-art-watercolor" | "oil-painting" })}
                                painting={startRender.isPending}
                                onStreetView={() => useStreetView.mutate(c.id)}
                                streetPending={useStreetView.isPending}
                                qrValue={qrSwapUrl}
                                onQrChange={(id, v) => setQrSwapUrl((m) => ({ ...m, [id]: v }))}
                                onQrSwap={(id, v) => trackQr.mutate({ artwork_id: id, qr_redirect_url: v })}
                                qrSwapping={trackQr.isPending}
                                defaultQrUrl={data.send.qr.link}
                                publishOptIn={data.send.art_publish_opt_in}
                              />
                            ))}
                          </ul>
                        )}
                      </div>

                      {/* Route 3 — Simple front */}
                      <div className="mt-3 rounded-lg bg-[var(--surface-alt)] p-3">
                        <p className="font-display font-bold">Simple front</p>
                        <p className="mt-1 text-sm leading-relaxed text-[var(--dim)]">
                          The plain front — “Thank you.” and the first line of the note, set simply. No art, no drawing: the fallback that always works.
                        </p>
                        {data.send.setup.art_route === "simple" ? (
                          <p className="mt-2 text-sm font-medium" role="status">The simple front is your batch's pick right now.</p>
                        ) : (
                          <button
                            type="button"
                            disabled={setArtRoute.isPending}
                            onClick={() => setArtRoute.mutate("simple")}
                            className="mt-2 min-h-11 rounded-lg border-2 border-[var(--text)] px-4 font-semibold disabled:opacity-60"
                          >
                            Use the simple front
                          </button>
                        )}
                        {data.send.setup.art_route === "simple" && data.send.artworks.some((a) => a.route === "studio" && a.status === "ready") ? (
                          <button
                            type="button"
                            disabled={setArtRoute.isPending}
                            onClick={() => setArtRoute.mutate("studio")}
                            className="ml-0 mt-2 min-h-11 rounded-lg border-2 border-[var(--text)] px-4 font-semibold disabled:opacity-60 sm:ml-2"
                          >
                            Use my saved Studio art instead
                          </button>
                        ) : null}
                      </div>
                    </div>
                  </div>

                  {/* Step 4 — Muse writes the notes */}
                  <div className="mt-5 border-t border-[var(--border)] pt-4">
                    <h4 className="font-display text-lg font-bold">
                      Step 4 — The notes {data.send.setup.steps.notes ? <span className="text-[var(--teal)]">· done</span> : null}
                    </h4>
                    <p className="mt-1 max-w-3xl text-sm leading-relaxed text-[var(--dim)]">
                      One tap and Muse drafts a personal note for every ready customer — from what's on file for them, nothing invented. A customer with nothing on file gets a warm general thank-you. Review them on the list above; skip anyone with one tap.
                    </p>
                    <button
                      type="button"
                      disabled={draftNotes.isPending || data.send.counts.ready === 0}
                      onClick={() => draftNotes.mutate()}
                      className="mt-3 min-h-12 rounded-lg bg-[var(--accent)] px-5 font-display font-bold text-[var(--accent-ink)] disabled:opacity-60"
                    >
                      {draftNotes.isPending ? "Writing…" : "Write my thank-yous"}
                    </button>
                    {data.send.counts.ready === 0 ? (
                      <p className="mt-2 text-sm text-[var(--dim)]">Connect your customers first (step 2) — the notes need someone to thank.</p>
                    ) : null}
                  </div>
                </section>

                {/* ---------- The sending lane ---------- */}
                <section aria-label="Send a batch" className="mt-8">
                  <h3 className="font-display text-2xl font-bold">Send the thank-yous</h3>
                  <p className="mt-1 max-w-3xl text-sm leading-relaxed text-[var(--dim)]">
                    A batch is every ready customer with a drafted note who isn't skipped and hasn't been sent one yet — {eligibleCustomers.length} right now. Preview shows the proofs and the exact total; Send is a separate tap that spends exactly that total. Nothing sends without both.
                  </p>
                  <button
                    type="button"
                    disabled={createBatch.isPending || eligibleCustomers.length === 0}
                    onClick={() => createBatch.mutate()}
                    className="mt-3 min-h-12 rounded-lg bg-[var(--accent)] px-5 font-display font-bold text-[var(--accent-ink)] disabled:opacity-60"
                  >
                    {createBatch.isPending ? "Starting…" : `Start a batch — ${eligibleCustomers.length} customer${eligibleCustomers.length === 1 ? "" : "s"}`}
                  </button>
                  {data.send.batches.length > 0 ? (
                    <div className="mt-4 space-y-3">
                      {data.send.batches.map((b) => (
                        <BatchCard
                          key={b.id}
                          b={b}
                          data={data}
                          onPreview={() => previewBatch.mutate(b.id)}
                          previewing={previewBatch.isPending}
                          onSend={() => sendBatch.mutate(b.id)}
                          sending={sendBatch.isPending}
                        />
                      ))}
                    </div>
                  ) : null}
                  <div className="mt-3">
                    <button
                      type="button"
                      disabled={refreshTracking.isPending}
                      onClick={() => refreshTracking.mutate()}
                      className="rounded-lg border-2 border-[var(--text)] px-3 py-2 text-sm font-semibold disabled:opacity-60"
                    >
                      {refreshTracking.isPending ? "Reading orders…" : "Refresh tracking"}
                    </button>
                  </div>
                </section>

                {/* ---------- Pay it forward (after the first send) ---------- */}
                {data.send.setup.first_send_done ? (
                  <section aria-label="Pay it forward" className="mt-8 rounded-[10px] border border-[var(--border)] bg-[var(--surface)] p-4">
                    <h3 className="font-display text-xl font-bold">Pay it forward</h3>
                    <p className="mt-2 max-w-3xl text-sm leading-relaxed">
                      Your Muse can now save your links and unlock your Affiliate Manager — and this same setup is ready for your Muse to offer your customers.
                    </p>
                    <p className="mt-2 max-w-3xl text-sm leading-relaxed">
                      The pitch: you earn a small commission on thanks.io — the first month paid to you, $49 — for reminding someone to have manners.
                    </p>
                    {data.send.setup.pay_forward_queued ? (
                      <p className="mt-3 text-sm font-medium" role="status">Queued for your Muse — it'll save your links and unlock your Affiliate Manager. Nothing else changes here.</p>
                    ) : (
                      <button
                        type="button"
                        disabled={payForward.isPending}
                        onClick={() => payForward.mutate()}
                        className="mt-3 min-h-11 rounded-lg border-2 border-[var(--text)] px-4 font-semibold disabled:opacity-60"
                      >
                        {payForward.isPending ? "Queueing…" : "Queue it for my Muse"}
                      </button>
                    )}
                  </section>
                ) : null}

                <p className="mt-8 border-t border-[var(--border)] pt-4 text-sm text-[var(--dim)]">
                  Works for a whole sales team, too — everyone on Super Muse runs their own list, their own thank-yous, the same simple setup.
                </p>
              </>
            ) : side === "leads" ? (
              <>
                {/* ================= FIND LEADS (unlock area) ================= */}
                {/* ---------- Super Muse ---------- */}
                <section aria-label="Super Muse personalized video" className="mt-8 rounded-[10px] border-2 border-[var(--text)] bg-[var(--ink-panel)] p-4 text-[var(--ink-panel-text)] sm:p-5">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <h2 className="font-display text-2xl font-bold">Super Muse — the personalized video</h2>
                    <span className="rounded-full bg-[var(--accent)] px-3 py-1 font-display text-sm font-bold text-[var(--accent-ink)]">Lives in Find Leads</span>
                  </div>
                  <p className="mt-2 max-w-3xl text-base leading-relaxed">
                    You just saw Muse working in this app — finding the leads below and auditing their websites. Super Muse takes the next step: for any lead on the board, it scripts a short video <strong>from you</strong> to that business.
                  </p>
                  <div className="mt-4 grid gap-2 text-sm sm:grid-cols-2 lg:grid-cols-4">
                    <div className="rounded-lg bg-[#171d23] p-3">
                      <p className="font-display font-bold text-[var(--accent)]">1 · Their name, first</p>
                      <p className="mt-1 leading-relaxed text-[var(--ink-panel-dim)]">The business's name is spoken in the first three seconds — they hear their name before anything else.</p>
                    </div>
                    <div className="rounded-lg bg-[#171d23] p-3">
                      <p className="font-display font-bold text-[var(--accent)]">2 · One real fact</p>
                      <p className="mt-1 leading-relaxed text-[var(--ink-panel-dim)]">Exactly one fact from their lead or audit data goes on screen — picked from what's actually on file, never invented.</p>
                    </div>
                    <div className="rounded-lg bg-[#171d23] p-3">
                      <p className="font-display font-bold text-[var(--accent)]">3 · You approve</p>
                      <p className="mt-1 leading-relaxed text-[var(--ink-panel-dim)]">The script waits on the lead's card for your yes. Nothing moves before it.</p>
                    </div>
                    <div className="rounded-lg bg-[#171d23] p-3">
                      <p className="font-display font-bold text-[var(--accent)]">4 · DM only</p>
                      <p className="mt-1 leading-relaxed text-[var(--ink-panel-dim)]">You send the approved video by DM from your own account, then mark it sent. Prospects are never mailed — ever.</p>
                    </div>
                  </div>
                  <p className="mt-3 text-sm text-[var(--ink-panel-dim)]">
                    Pick any lead on the board below and tap “Personalized video” on its card. Find Leads is the one-time $19 unlock — unlimited leads, and it never contacts anyone.
                  </p>
                </section>

                <section aria-label="Find prospects" className="mt-8">
                  <div className="grid gap-2 text-sm sm:grid-cols-[1fr_auto_1fr_auto_1fr] sm:items-stretch" aria-label="How it works">
                    <div className="rounded-[10px] border border-[var(--border)] bg-[var(--surface)] p-3">
                      <p className="font-display font-semibold text-[var(--teal)]">In</p>
                      <p className="mt-1 text-[var(--dim)]">One line: a business type + a town</p>
                    </div>
                    <div className="hidden items-center font-display text-[var(--teal)] sm:flex" aria-hidden="true">→</div>
                    <div className="rounded-[10px] border border-[var(--border)] bg-[var(--surface)] p-3">
                      <p className="font-display font-semibold text-[var(--teal)]">Engine</p>
                      <p className="mt-1 text-[var(--dim)]">Prospects found and saved with their sources, websites audited</p>
                    </div>
                    <div className="hidden items-center font-display text-[var(--teal)] sm:flex" aria-hidden="true">→</div>
                    <div className="rounded-[10px] border border-[var(--border)] bg-[var(--surface)] p-3">
                      <p className="font-display font-semibold text-[var(--teal)]">Out</p>
                      <p className="mt-1 text-[var(--dim)]">Your lead list — every lead found, none contacted. Outreach drafting is your own Muse's separate lane, per-lead, with your approval</p>
                    </div>
                  </div>

                  <form onSubmit={submitRun} className="mt-5">
                    <label htmlFor="tye-query" className="block text-sm font-medium">
                      Business type + town — or paste one business's website
                    </label>
                    <div className="mt-2 flex flex-col gap-2 sm:flex-row">
                      <input
                        id="tye-query"
                        {...FIELDS.startProspectRun.query}
                        value={query}
                        onChange={(e) => setQuery(e.target.value)}
                        placeholder="Coffee shops in Cincinnati"
                        className="min-h-12 flex-1 rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3 py-2 placeholder:text-[var(--dim)]"
                      />
                      <button
                        type="submit"
                        disabled={startRun.isPending}
                        className="min-h-12 rounded-lg bg-[var(--accent)] px-6 font-display text-base font-bold text-[var(--accent-ink)] disabled:opacity-60"
                      >
                        {startRun.isPending ? "Finding…" : "Find prospects"}
                      </button>
                    </div>
                    {queryError ? <p className="mt-2 text-sm text-[var(--danger)]">{queryError}</p> : null}
                  </form>
                </section>

                {/* ---------- Stat tiles ---------- */}
                <section aria-label="Funnel" className="mt-6">
                  <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-6">
                    {[
                      ["Prospects", data.counts.prospects],
                      ["Audited leads", data.counts.audited],
                      ["DM drafts waiting", data.counts.drafts_waiting],
                      ["Previewed", data.counts.previewed],
                      [data.thanks.testing_mode ? "Sent (test)" : "Sent", data.counts.sent],
                      ["Scans", data.counts.scans],
                    ].map(([label, n]) => (
                      <div key={label as string} className="rounded-[10px] border border-[var(--border)] bg-[var(--surface)] p-3">
                        <p className="font-display text-3xl font-bold">{n as number}</p>
                        <p className="text-sm text-[var(--dim)]">{label as string}</p>
                      </div>
                    ))}
                  </div>
                </section>

                {/* ---------- Autopilot ---------- */}
                <section aria-label="Autopilot" className="mt-8 rounded-[10px] border-2 border-[var(--text)] bg-[var(--surface)] p-4">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <h3 className="font-display text-2xl font-bold">Autopilot — leads find themselves</h3>
                      <p className="mt-1 max-w-2xl text-sm leading-relaxed text-[var(--dim)]">
                        Set the standing brief once. On schedule, your Muse sweeps the next type + town in rotation, skips everything already on this board, audits the best websites with the same seo-gaps engine as the SEO Audit Stage, and drafts the DM openers — audited leads open with their own audit. Everything waits for your approval.
                      </p>
                    </div>
                    <span
                      className={`rounded-full px-3 py-1 font-display text-sm font-bold ${data.autopilot.enabled ? "bg-[var(--accent)] text-[var(--accent-ink)]" : "bg-[var(--surface-alt)] text-[var(--dim)]"}`}
                      role="status"
                    >
                      {data.autopilot.enabled ? "Autopilot ON" : "Autopilot OFF"}
                    </span>
                  </div>

                  <dl className="mt-4 grid gap-2 text-sm sm:grid-cols-2 lg:grid-cols-4">
                    <div className="rounded-lg bg-[var(--surface-alt)] p-3">
                      <dt className="text-[var(--dim)]">Standing brief</dt>
                      <dd className="mt-1 font-medium leading-snug">{data.autopilot.summary}</dd>
                    </div>
                    <div className="rounded-lg bg-[var(--surface-alt)] p-3">
                      <dt className="text-[var(--dim)]">Next sweep</dt>
                      <dd className="mt-1 font-medium leading-snug">
                        {data.autopilot.enabled
                          ? data.autopilot.next_query
                            ? `“${data.autopilot.next_query}”${data.autopilot.next_sweep_at ? ` — due ${new Date(data.autopilot.next_sweep_at).toLocaleString()}` : ""}`
                            : "—"
                          : "Paused — flip Autopilot on to schedule it"}
                      </dd>
                    </div>
                    <div className="rounded-lg bg-[var(--surface-alt)] p-3">
                      <dt className="text-[var(--dim)]">Last sweep</dt>
                      <dd className="mt-1 font-medium leading-snug">
                        {data.autopilot.last_sweep_at
                          ? `${new Date(data.autopilot.last_sweep_at).toLocaleString()} — “${data.autopilot.last_sweep_query}” found ${data.autopilot.last_sweep_found}`
                          : "No sweep yet"}
                      </dd>
                    </div>
                    <div className="rounded-lg bg-[var(--surface-alt)] p-3">
                      <dt className="text-[var(--dim)]">Sweep cost, bounded</dt>
                      <dd className="mt-1 font-medium leading-snug">
                        Up to {data.autopilot.audit_cap} audits × 1 credit on your existing BYOK key — refunded if an audit fails. Finding and drafting are free.
                      </dd>
                    </div>
                  </dl>
                  {data.autopilot.consecutive_failures > 0 ? (
                    <p className="mt-2 text-sm text-[var(--danger)]">
                      {data.autopilot.consecutive_failures} sweep{data.autopilot.consecutive_failures === 1 ? "" : "s"} in a row failed — the reason is in History. After 3, Autopilot pauses itself.
                    </p>
                  ) : null}

                  <div className="mt-4 flex flex-wrap gap-2">
                    {data.autopilot.enabled ? (
                      <>
                        <button
                          type="button"
                          disabled={runSweep.isPending}
                          onClick={() => runSweep.mutate()}
                          className="min-h-12 rounded-lg bg-[var(--accent)] px-5 font-display font-bold text-[var(--accent-ink)] disabled:opacity-60"
                        >
                          {runSweep.isPending ? "Starting…" : "Sweep now"}
                        </button>
                        <button
                          type="button"
                          disabled={setAutopilot.isPending}
                          onClick={() => setAutopilot.mutate(false)}
                          className="min-h-12 rounded-lg border-2 border-[var(--text)] px-5 font-semibold disabled:opacity-60"
                        >
                          Pause Autopilot
                        </button>
                      </>
                    ) : (
                      <button
                        type="button"
                        disabled={setAutopilot.isPending || !data.autopilot.has_brief}
                        onClick={() => setAutopilot.mutate(true)}
                        className="min-h-12 rounded-lg bg-[var(--accent)] px-5 font-display font-bold text-[var(--accent-ink)] disabled:opacity-60"
                      >
                        {data.autopilot.has_brief ? "Turn Autopilot on" : "Save a brief first, then turn it on"}
                      </button>
                    )}
                  </div>
                  <p className="mt-2 text-sm text-[var(--dim)]">
                    Hard limits, always: Autopilot finds and drafts only — it never contacts anyone, and nothing on this side mails a prospect. A business already on this board — in any column, even Replied or Not a fit — is never re-added.
                  </p>

                  <form onSubmit={submitBrief} className="mt-4 border-t border-[var(--border)] pt-4">
                    <h4 className="font-display text-lg font-bold">The standing brief — set it once</h4>
                    <div className="mt-3 grid gap-3 md:grid-cols-2">
                      <div>
                        <label htmlFor="tye-brief-types" className="block text-sm font-medium">Business types (comma-separated)</label>
                        <textarea
                          id="tye-brief-types"
                          value={briefTypes}
                          onChange={(e) => setBriefTypes(e.target.value)}
                          placeholder="Coffee shops, Bakeries, Salons"
                          rows={2}
                          maxLength={1000}
                          className="mt-1 w-full rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3 py-2 text-sm"
                        />
                      </div>
                      <div>
                        <label htmlFor="tye-brief-towns" className="block text-sm font-medium">Towns — the rotation list (comma-separated)</label>
                        <textarea
                          id="tye-brief-towns"
                          value={briefTowns}
                          onChange={(e) => setBriefTowns(e.target.value)}
                          placeholder="Cincinnati, Dayton, Covington"
                          rows={2}
                          maxLength={1000}
                          className="mt-1 w-full rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3 py-2 text-sm"
                        />
                      </div>
                    </div>
                    <div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                      <div>
                        <label htmlFor="tye-brief-batch" className="block text-sm font-medium">Prospects per sweep (cap)</label>
                        <input
                          id="tye-brief-batch"
                          {...FIELDS.saveAutopilotBrief.batch_size}
                          type="number"
                          value={briefBatch}
                          onChange={(e) => setBriefBatch(Number(e.target.value) || 8)}
                          className="mt-1 min-h-11 w-full rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3 py-2"
                        />
                      </div>
                      <div>
                        <label htmlFor="tye-brief-cadence" className="block text-sm font-medium">Cadence</label>
                        <select
                          id="tye-brief-cadence"
                          value={briefCadence}
                          onChange={(e) => setBriefCadence(e.target.value)}
                          className="mt-1 min-h-11 w-full rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3 py-2"
                        >
                          <option value="daily">Daily</option>
                          <option value="weekly">Weekly</option>
                        </select>
                      </div>
                      <div>
                        <label htmlFor="tye-brief-audit-cap" className="block text-sm font-medium">Full SEO audits per sweep (cap)</label>
                        <input
                          id="tye-brief-audit-cap"
                          {...FIELDS.saveAutopilotBrief.audit_cap}
                          type="number"
                          value={briefAuditCap}
                          onChange={(e) => setBriefAuditCap(Number(e.target.value) || 0)}
                          className="mt-1 min-h-11 w-full rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3 py-2"
                        />
                      </div>
                      <div className="flex items-end pb-1">
                        <label className="flex min-h-11 cursor-pointer items-center gap-3 text-sm font-medium" htmlFor="tye-brief-autodraft">
                          <input
                            id="tye-brief-autodraft"
                            type="checkbox"
                            checked={briefAutoDraft}
                            onChange={(e) => setBriefAutoDraft(e.target.checked)}
                            className="h-5 w-5"
                          />
                          Auto-draft new prospects to Ready to Approve
                        </label>
                      </div>
                    </div>
                    {briefError ? <p className="mt-2 text-sm text-[var(--danger)]">{briefError}</p> : null}
                    <button
                      type="submit"
                      disabled={saveBrief.isPending}
                      className="mt-3 min-h-11 rounded-lg border-2 border-[var(--text)] px-4 font-semibold disabled:opacity-60"
                    >
                      {saveBrief.isPending ? "Saving…" : "Save the standing brief"}
                    </button>
                    <p className="mt-2 text-sm text-[var(--dim)]">
                      Sweeps rotate through every type × town pair in order. Saving the brief never turns Autopilot on — that's the separate tap above.
                    </p>
                  </form>
                </section>

                {/* ---------- The angles (DM-only) ---------- */}
                <section aria-label="The DM angles" className="mt-8">
                  <h3 className="font-display text-2xl font-bold">The angles — DMs only</h3>
                  <p className="mt-1 max-w-3xl text-sm leading-relaxed text-[var(--dim)]">
                    We are not sending a prospect a thank-you. A DM, built on one real fact about them, offering the one Space that fits that fact. The link moves only inside the DM, after a reply. One bump at 48 hours, then rest — and every draft waits for your per-item approval.
                  </p>
                  <div className="mt-3 grid gap-2 md:grid-cols-2 xl:grid-cols-3">
                    {ANGLES.map((a) => (
                      <article key={a.name} className="rounded-[10px] border border-[var(--border)] bg-[var(--surface)] p-4">
                        <p className="font-display text-sm font-semibold text-[var(--teal)]">{a.name}</p>
                        <h4 className="mt-1 font-display text-lg font-bold leading-snug">→ {a.space}</h4>
                        <p className="mt-2 text-sm leading-relaxed text-[var(--dim)]"><span className="font-medium text-[var(--text)]">Fits:</span> {a.fits}</p>
                        <p className="mt-2 text-sm italic leading-relaxed">{a.opener}</p>
                      </article>
                    ))}
                  </div>
                </section>

                {/* ---------- Giveaway chain + account ---------- */}
                <section aria-label="How the giveaway works" className="mt-8 grid gap-4 lg:grid-cols-2">
                  <div className="rounded-[10px] border border-[var(--border)] bg-[var(--surface)] p-4">
                    <h3 className="font-display text-xl font-bold">The giveaway — pay it forward</h3>
                    <ol className="mt-3 list-decimal space-y-2 pl-5 text-sm leading-relaxed">
                      <li>A member signs up for thanks.io, and their Muse saves their own thanks.io link into their Affiliate Manager.</li>
                      <li>Signing up with Whop saves their affiliate code — and that unlocks the Affiliate Manager.</li>
                      <li>The Manager carries this outbound campaign, ready for their Muse to run. Almost like a pay it forward.</li>
                    </ol>
                    <p className="mt-3 text-sm leading-relaxed">
                      The pitch: you earn a small commission on thanks.io — the first month paid to you, $49 — for reminding someone to have manners.
                    </p>
                    <p className="mt-3 text-sm leading-relaxed text-[var(--dim)]">
                      This Space is free. It runs on your own thanks.io account and your own offers, pulled from your P&R record — links are never typed in by hand.
                    </p>
                  </div>

                  <div className="rounded-[10px] border border-[var(--border)] bg-[var(--surface)] p-4">
                    <h3 className="font-display text-xl font-bold">Your thanks.io account</h3>
                    {data.thanks.status === "connected" ? (
                      <dl className="mt-3 space-y-1 text-sm">
                        <div className="flex justify-between gap-4"><dt className="text-[var(--dim)]">Status</dt><dd className="font-medium">Connected{data.thanks.account_name ? ` — ${data.thanks.account_name}` : ""}</dd></div>
                        <div className="flex justify-between gap-4"><dt className="text-[var(--dim)]">Plan</dt><dd className="font-medium">{data.thanks.plan || "—"}</dd></div>
                        <div className="flex justify-between gap-4"><dt className="text-[var(--dim)]">Credit balance</dt><dd className="font-medium">{data.thanks.credit_balance || "—"}</dd></div>
                        <div className="flex justify-between gap-4"><dt className="text-[var(--dim)]">Test mode</dt><dd className="font-medium">{data.thanks.testing_mode ? "ON — practice sends mail nothing" : "Off"}</dd></div>
                      </dl>
                    ) : (
                      <p className="mt-3 text-sm leading-relaxed">
                        Not connected yet. Mail runs through the thanks.io account registered with your Muse — create the account through your sign-up link, then create an API key at Settings → API &amp; MCP Access with “Allow MCP access” ON and hand it to your Muse once.
                        {data.thanks.error ? <span className="mt-1 block text-[var(--danger)]">{data.thanks.error}</span> : null}
                      </p>
                    )}
                    <div className="mt-4">
                      <p className="block text-sm font-medium">Your thanks.io sign-up door</p>
                      <p className="mt-1 text-sm leading-relaxed text-[var(--dim)]">
                        Door <span className="font-mono-num">{data.thanks.signup_door_id}</span> — your Muse resolves the sign-up link against your inviter&rsquo;s record through Affiliate Manager at the moment you need it (no inviter recorded → the admin default). No link is stored or shown in this Space.
                      </p>
                      {sr && data.thanks.status !== "connected" ? (
                        <p className="mt-1 text-sm leading-relaxed">
                          {sr.status === "resolved" && sr.resolved_kind === "inviter"
                            ? <>You&rsquo;ll sign up under {sr.resolved_for_name || inviterLabel}&rsquo;s thanks.io referral.</>
                            : sr.status === "resolved"
                              ? <>You&rsquo;ll sign up under the admin default thanks.io referral — no inviter was recorded for you.</>
                              : sr.status === "gap" || sr.status === "waiting"
                                ? <>{inviterLabel} hasn&rsquo;t saved their thanks.io link yet — the Send side&rsquo;s step 1 shows the choice: sign up un-referred, or wait.</>
                                : sr.status === "unreferred"
                                  ? <>You&rsquo;ll sign up without a referral — that was your choice in step 1 on the Send side.</>
                                  : sr.has_referrer
                                    ? <>You were referred by {inviterLabel} — your sign-up will go under their referral once your Muse resolves it.</>
                                    : null}
                        </p>
                      ) : null}
                      <button
                        type="button"
                        disabled={queueSignup.isPending}
                        onClick={() => queueSignup.mutate()}
                        className="mt-2 min-h-11 rounded-lg border-2 border-[var(--text)] px-4 font-semibold disabled:opacity-60"
                      >
                        {queueSignup.isPending ? "Asking your Muse…" : "Get my sign-up link via my Muse"}
                      </button>
                      <p className="mt-2 text-sm">
                        <a className="text-[var(--teal)] underline" href={data.thanks.api_access_url} target="_blank" rel="noreferrer">
                          thanks.io API &amp; MCP Access settings
                        </a>
                      </p>
                    </div>
                  </div>
                </section>

                {/* ---------- Offer ladder + settings picks ---------- */}
                <section aria-label="Your offers" className="mt-8">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h3 className="font-display text-2xl font-bold">The offer ladder</h3>
                    <div className="flex gap-2">
                      <button
                        type="button"
                        disabled={queueSync.isPending}
                        onClick={() => queueSync.mutate()}
                        className="rounded-lg border-2 border-[var(--text)] px-3 py-2 text-sm font-semibold disabled:opacity-60"
                      >
                        Queue offers sync
                      </button>
                      <button
                        type="button"
                        disabled={runSync.isPending}
                        onClick={() => runSync.mutate()}
                        className="rounded-lg border-2 border-[var(--text)] px-3 py-2 text-sm font-semibold disabled:opacity-60"
                      >
                        {runSync.isPending ? "Asking your Muse…" : "Sync offers from my record"}
                      </button>
                    </div>
                  </div>
                  <p className="mt-1 text-sm text-[var(--dim)]">
                    The doors a DM can offer, matched by angle. Door 3 is your own offers, pulled from your Affiliate Manager / P&R record
                    {data.offers_synced_at ? ` — last synced ${new Date(data.offers_synced_at).toLocaleString()}` : " — not synced yet"}.
                  </p>
                  {data.sync_jobs.some((j) => j.status !== "done") ? (
                    <ul className="mt-2 space-y-1 text-sm">
                      {data.sync_jobs.filter((j) => j.status !== "done").map((j) => (
                        <li key={j.id} className="text-[var(--dim)]">
                          Sync job #{j.id} ({j.kind}): {j.status}{j.reason ? ` — ${j.reason}` : ""}
                        </li>
                      ))}
                    </ul>
                  ) : null}
                  <div className="mt-3 grid gap-2 md:grid-cols-3">
                    {data.offers.map((o, i) => (
                      <article key={o.id} className="rounded-[10px] border border-[var(--border)] bg-[var(--surface)] p-4">
                        <p className="font-display text-sm font-semibold text-[var(--teal)]">Door {i + 1}{o.source === "record" ? " · from your record" : ""}</p>
                        <h4 className="mt-1 font-display text-lg font-bold leading-snug">{o.name}</h4>
                        <p className="mt-2 text-sm leading-relaxed text-[var(--dim)]">{o.why}</p>
                        <p className="mt-2 text-sm text-[var(--dim)]">ID: <span className="font-mono-num">{o.id}</span> — Affiliate Manager decides if this is the one to promote and resolves its link at the moment of use. No link is stored or shown here. (Links move inside a DM only after a reply — they never go in the opener.)</p>
                      </article>
                    ))}
                  </div>

                  <div className="mt-4 flex flex-col gap-3 rounded-[10px] border border-[var(--border)] bg-[var(--surface)] p-4 sm:flex-row sm:items-end">
                    <div className="flex-1">
                      <label htmlFor="tye-default-format" className="block text-sm font-medium">Default mail format (your own customers, Send side)</label>
                      <select
                        id="tye-default-format"
                        value={effectiveCampaignFormat}
                        onChange={(e) => setCampaignFormat(e.target.value)}
                        className="mt-1 min-h-11 w-full rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3 py-2"
                      >
                        {data.formats.map((f) => (
                          <option key={f.id} value={f.id}>{f.label}</option>
                        ))}
                      </select>
                    </div>
                    <div className="flex-1">
                      <label htmlFor="tye-default-offer" className="block text-sm font-medium">Default offer</label>
                      <select
                        id="tye-default-offer"
                        value={effectiveCampaignOffer}
                        onChange={(e) => setCampaignOffer(e.target.value)}
                        className="mt-1 min-h-11 w-full rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3 py-2"
                      >
                        {data.offers.map((o) => (
                          <option key={o.id} value={o.id}>{o.name}</option>
                        ))}
                      </select>
                    </div>
                    <button
                      type="button"
                      disabled={saveSettings.isPending}
                      onClick={() => saveSettings.mutate({ default_format: effectiveCampaignFormat, default_offer_id: effectiveCampaignOffer })}
                      className="min-h-11 rounded-lg border-2 border-[var(--text)] px-4 font-semibold disabled:opacity-60"
                    >
                      Save my picks
                    </button>
                  </div>
                  <p className="mt-2 text-sm text-[var(--dim)]">
                    Postcards start at $0.64 a piece and handwritten letters and notecards at $1.49 a piece — those are thanks.io's published starting prices. The only total you'll ever be quoted is the exact one on your own preview, before you spend a cent.
                  </p>
                </section>

                {/* ---------- Runs ---------- */}
                {data.runs.length > 0 ? (
                  <section aria-label="Prospect runs" className="mt-8">
                    <h3 className="font-display text-2xl font-bold">Runs</h3>
                    <ul className="mt-3 space-y-2">
                      {data.runs.map((r) => (
                        <li key={r.id} className="flex flex-wrap items-center justify-between gap-2 rounded-[10px] border border-[var(--border)] bg-[var(--surface)] p-3 text-sm">
                          <span>
                            <span className="font-medium">“{r.query}”</span>{" "}
                            {r.source === "autopilot" ? (
                              <span className="mr-1 rounded-full bg-[var(--surface-alt)] px-2 py-0.5 text-xs font-semibold">Autopilot sweep</span>
                            ) : null}
                            <span className="text-[var(--dim)]">
                              — {r.status === "running" ? "your Muse is out finding them" : r.status === "done" ? "done" : `failed: ${r.reason}`}
                            </span>
                          </span>
                          {r.status === "failed" ? (
                            <button
                              type="button"
                              disabled={retryRun.isPending}
                              onClick={() => retryRun.mutate(r.id)}
                              className="rounded-lg bg-[var(--accent)] px-3 py-2 font-semibold text-[var(--accent-ink)] disabled:opacity-60"
                            >
                              Retry
                            </button>
                          ) : null}
                        </li>
                      ))}
                    </ul>
                  </section>
                ) : null}

                {/* ---------- Board ---------- */}
                <section aria-label="Board" className="mt-8">
                  <h3 className="font-display text-2xl font-bold">The board</h3>
                  <p className="mt-1 text-sm text-[var(--dim)]">
                    Ranked inside each column: audited leads first, by SEO gap severity — the worse their site's fixable problems, the higher the lead — then everyone else by fit score. Drafts here are DM openers; approving one means it's ready for you to send the DM yourself. Nothing on this side mails anyone.
                  </p>
                  {data.prospects.length === 0 ? (
                    <div className="mt-3 rounded-[10px] border border-dashed border-[var(--border)] bg-[var(--surface)] p-6 text-center">
                      <p className="font-medium">No prospects yet.</p>
                      <p className="mt-1 text-sm text-[var(--dim)]">Run the one line at the top — your Muse finds the businesses and they land here, each with the page it read.</p>
                    </div>
                  ) : (
                    <div className="mt-3 space-y-6">
                      {stageColumns.map((col) => {
                        const rows = data.prospects.filter((p) => col.stages.includes(p.stage));
                        if (rows.length === 0) return null;
                        return (
                          <div key={col.id}>
                            <h4 className="font-display text-lg font-bold">
                              {col.label} <span className="font-mono-num text-sm font-normal text-[var(--dim)]">{rows.length}</span>
                            </h4>
                            <div className="mt-2 grid gap-2 md:grid-cols-2 xl:grid-cols-3">
                              {rows.map((p) => (
                                <ProspectCard
                                  key={p.id}
                                  p={p}
                                  onDraft={() => draft.mutate({ prospect_id: p.id, offer_id: p.offer_id || data.settings.default_offer_id })}
                                  drafting={draft.isPending}
                                  onStage={(stage) => setStage.mutate({ prospect_id: p.id, stage })}
                                  video={data.lead_videos.filter((v) => v.prospect_id === p.id).sort((a, b) => b.id - a.id)[0]}
                                  onStartVideo={() => startVideo.mutate(p.id)}
                                  startingVideo={startVideo.isPending}
                                  onVideoStage={(video_id, stage) => setVideoStage.mutate({ video_id, stage })}
                                />
                              ))}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </section>

                {/* ---------- Legacy prospect campaigns (retired, read-only) ---------- */}
                {data.campaigns.length > 0 ? (
                  <section aria-label="Past prospect campaigns" className="mt-8">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <h3 className="font-display text-2xl font-bold">Past prospect campaigns — retired</h3>
                      <button
                        type="button"
                        disabled={refreshTracking.isPending}
                        onClick={() => refreshTracking.mutate()}
                        className="rounded-lg border-2 border-[var(--text)] px-3 py-2 text-sm font-semibold disabled:opacity-60"
                      >
                        {refreshTracking.isPending ? "Reading orders…" : "Refresh tracking"}
                      </button>
                    </div>
                    <p className="mt-1 text-sm text-[var(--dim)]">
                      Mailing prospects is retired — outbound to prospects is DM-only now. These stay as the record of what was previewed and sent before the split; no new mail can start from a prospect.
                    </p>
                    <ul className="mt-3 space-y-2">
                      {data.campaigns.map((c) => (
                        <LegacyCampaignRow key={c.id} c={c} testingMode={data.thanks.testing_mode} />
                      ))}
                    </ul>
                  </section>
                ) : null}
              </>
            ) : (
              <>
                {/* ================= GROW (locked) ================= */}
                <section aria-label="Grow — the Plunder and Riffle ecosystem" className="mt-8">
                  <div className="rounded-[10px] border-2 border-[var(--border)] bg-[var(--surface)] p-4 sm:p-5">
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <h2 className="font-display text-3xl font-bold leading-tight">Grow — the ecosystem side</h2>
                      <span className="rounded-full bg-[var(--surface-alt)] px-3 py-1 font-display text-sm font-bold text-[var(--dim)]" role="status">
                        Locked
                      </span>
                    </div>
                    <p className="mt-2 max-w-3xl text-base leading-relaxed">
                      Grow is where this Space joins the Plunder &amp; Riffle ecosystem. Send stays the open front door — no account, no keys, nothing needed. Grow is the other side of that door: the record your work builds, and the machine that pays you for building it. It comes after the win here, not before it — nobody needs Grow, or an upgrade, to start.
                    </p>
                    <GrowCopyCtas />
                    <div className="mt-4 grid gap-2 text-sm md:grid-cols-3">
                      <div className="rounded-lg bg-[var(--surface-alt)] p-3">
                        <p className="font-display font-bold">Your Affiliate Manager</p>
                        <p className="mt-1 leading-relaxed text-[var(--dim)]">
                          Your offers and your links, saved on your own record. A referral pays you on <em>any</em> offer in your Affiliate Manager — the whole book, not one offer — plus 100 credits per referral.
                        </p>
                      </div>
                      <div className="rounded-lg bg-[var(--surface-alt)] p-3">
                        <p className="font-display font-bold">The loop that seeds it</p>
                        <p className="mt-1 leading-relaxed text-[var(--dim)]">
                          People you invite arrive seeded — 1 million tokens, invites only. Muse sets up their Agent37 for 1 credit because it's BYOK: after the seed, the work runs on their own keys — Kaggle and Fish Audio included, as their own voice keys.
                        </p>
                      </div>
                      <div className="rounded-lg bg-[var(--surface-alt)] p-3">
                        <p className="font-display font-bold">Agents run the attention</p>
                        <p className="mt-1 leading-relaxed text-[var(--dim)]">
                          Agents run the rotator algorithmically, and first-comment link spots are auctioned — the attention the machine generates becomes inventory on your record.
                        </p>
                      </div>
                    </div>
                    <div className="mt-4 rounded-lg border border-[var(--border)] bg-[var(--surface)] p-3">
                      <p className="font-display font-bold">Telegram Bot — your Joe on Telegram</p>
                      <p className="mt-1 max-w-3xl text-sm leading-relaxed text-[var(--dim)]">
                        The upgrade for this Space: your own Joe-style bot on Telegram, on your own instance and your own keys, connected to the Spaces you're entitled to — starting with this one. Check your thank-you status and run your Spaces from the chat in your pocket. Your one manual step is creating your bot in BotFather; your Muse does the rest. $19 one-time, no subscription.
                      </p>
                      <p className="mt-2">
                        <a
                          className="inline-flex items-center justify-center rounded-lg bg-[var(--primary)] px-4 py-2 text-sm font-semibold text-white"
                          href="https://whop.com/checkout/plan_I6y0fFdQePcuK"
                          target="_blank"
                          rel="noreferrer"
                        >
                          Get the Telegram Bot — $19 one-time
                        </a>
                      </p>
                    </div>
                    <div className="mt-4 rounded-lg bg-[var(--surface-alt)] p-3">
                      <p className="font-display font-bold">Where most people start</p>
                      <p className="mt-1 max-w-3xl text-sm leading-relaxed text-[var(--dim)]">
                        You don't need the whole book on day one — nobody does. Asked where to start, the picks are Fish Audio and Agent37: popular, and every sign-up pays you commission. The rest of your book stays right there for when you want it — options, not needs.
                      </p>
                      <p className="mt-2 max-w-3xl text-sm leading-relaxed">
                        Let's get you signed up — I can handle 95% of it. You game? Say the word and your Muse walks you through it, one step at a time.
                      </p>
                      {starterPicks.length > 0 ? (
                        <ul className="mt-3 grid gap-2 sm:grid-cols-2">
                          {starterPicks.map((o) => (
                            <li key={o.id} className="rounded-lg bg-[var(--surface)] p-3">
                              <p className="font-display font-bold">{o.name}</p>
                              {o.why ? <p className="mt-1 text-sm leading-relaxed text-[var(--dim)]">{o.why}</p> : null}
                              <p className="mt-2 text-sm text-[var(--dim)]">Your Muse resolves its link from Affiliate Manager when you say go — nothing is stored or shown here.</p>
                            </li>
                          ))}
                        </ul>
                      ) : (
                        <p className="mt-2 text-sm text-[var(--dim)]">Your starter picks land here from your own record — sync your offers on the Find Leads side and they'll show, names only; your Muse resolves the links at the moment of use.</p>
                      )}
                    </div>
                    <p className="mt-4 max-w-3xl text-sm leading-relaxed text-[var(--dim)]">
                      Order matters: <strong className="text-[var(--text)]">this Space comes first — before Mission Control.</strong> The day-zero win happens here: Muse does the marketing, the first sign-up lands, and only then is there something worth commanding. Super Muse + Mission Control are a later step, not a kit you need underneath this one. Each Space still carries its own spec sheet — the skills it needs, its onboarding steps, its BYOK or no-BYOK path — and this Space's sheet is the zero one: nothing needed to send.
                    </p>
                    <p className="mt-3 max-w-3xl text-sm leading-relaxed text-[var(--dim)]">
                      There's no upgrade to sell you during setup, and nobody will keep asking. Grow opens up as you use the engine — if an upgrade ever comes up, it comes up when you actually reach for the thing it unlocks. When Grow opens, it opens here.
                    </p>
                  </div>
                </section>
              </>
            )}

            {/* ---------- History (both sides) ---------- */}
            {data.history.length > 0 ? (
              <section aria-label="History" className="mt-8">
                <h3 className="font-display text-2xl font-bold">History</h3>
                <p className="mt-1 text-sm text-[var(--dim)]">Every import, note, run, sweep, audit, draft, preview, send and failure — kept, with its reason. Runs in the background: the executor checks every 15 minutes, fires due Autopilot sweeps, rescues stuck runs, audits and imports, and polls order tracking (it never previews, sends, or spends).</p>
                <ul className="mt-3 space-y-1 text-sm">
                  {data.history.map((h) => (
                    <li key={h.id} className="flex gap-3 rounded-lg bg-[var(--surface)] px-3 py-2">
                      <time className="font-mono-num shrink-0 text-[var(--dim)]">{new Date(h.created_at).toLocaleString()}</time>
                      <span>{h.text}</span>
                    </li>
                  ))}
                </ul>
              </section>
            ) : null}

            <footer className="mt-12 border-t border-[var(--border)] pt-4 text-sm text-[var(--dim)]">
              <p>A real card, in a real mailbox — handwritten-style, printed and mailed for you, postage included. Every card carries a QR code, so you see every scan. A scan is a scan — we won't dress it up as a sale.</p>
              <p className="mt-2">Gift cards are the strongest thank-you in the catalog — they need a Business or Professional thanks.io plan. That's thanks.io's rule, stated plainly.</p>
            </footer>
          </>
        ) : null}
      </main>
    </div>
  );
}

/** A customer's home photo, shown only when it is a web address — a
 *  browser cannot load a local file path, so anything else reads as a
 *  labelled on-file note instead of a broken image. */
function HomePhoto({ url, name, className }: { url: string; name: string; className: string }) {
  if (/^https?:\/\//i.test(url.trim())) {
    return <img src={url} alt={`The real photo of ${name}'s home`} className={className} />;
  }
  return (
    <div
      role="img"
      aria-label={`The real photo of ${name}'s home is on file`}
      className={`flex items-center justify-center border border-dashed border-[var(--border)] bg-[var(--surface-alt)] p-3 text-center text-xs text-[var(--dim)] ${className}`}
    >
      Their home's photo is on file — it isn't a web address, so it can't be shown here.
    </div>
  );
}

function CustomerRow(props: { c: Customer; onToggleSkip: () => void; toggling: boolean }) {
  const { c } = props;
  const addressLine = [c.address, c.city, c.state, c.zip].filter(Boolean).join(", ");
  return (
    <li className={`px-3 py-3 ${c.skipped ? "opacity-60" : ""}`}>
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="font-display font-bold leading-snug">{c.name}</p>
          <p className="text-sm text-[var(--dim)]">
            {c.status === "ready" ? addressLine : "No street address on file — left out of sends"}
            {c.source_label ? ` · from ${c.source_label}` : ""}
          </p>
          {c.facts ? <p className="mt-1 text-sm leading-relaxed">On file: {c.facts}</p> : null}
          {c.home_photo_url ? (
            <HomePhoto url={c.home_photo_url} name={c.name} className="mt-2 max-h-32 rounded-lg border border-[var(--border)] object-contain" />
          ) : null}
          {c.note ? <p className="mt-1 text-sm italic leading-relaxed">Note: “{c.note}”</p> : null}
          {c.sent_order_id ? (
            <p className="mt-1 text-sm">Sent — order {c.sent_order_id}{c.sent_at ? ` · ${new Date(c.sent_at).toLocaleString()}` : ""}</p>
          ) : null}
        </div>
        <div className="flex shrink-0 flex-col items-end gap-1">
          <span className="rounded-full bg-[var(--surface-alt)] px-2 py-1 text-xs font-semibold">
            {c.sent_order_id ? "Sent" : c.status === "ready" ? "Ready" : "Missing address"}
          </span>
          {c.skipped ? <span className="rounded-full bg-[var(--surface-alt)] px-2 py-1 text-xs font-semibold">Skipped</span> : null}
          {!c.sent_order_id ? (
            <button
              type="button"
              disabled={props.toggling}
              onClick={props.onToggleSkip}
              className="rounded-lg border-2 border-[var(--text)] px-3 py-1 text-sm font-semibold disabled:opacity-60"
            >
              {c.skipped ? "Include" : "Skip"}
            </button>
          ) : null}
        </div>
      </div>
    </li>
  );
}

function BatchCard(props: {
  b: Batch;
  data: Board;
  onPreview: () => void;
  previewing: boolean;
  onSend: () => void;
  sending: boolean;
}) {
  const { b, data } = props;
  const format = data.formats.find((f) => f.id === b.mail_format);
  const names = data.send.customers.filter((c) => b.customer_ids.includes(c.id)).map((c) => c.name);
  return (
    <article className="rounded-[10px] border border-[var(--border)] bg-[var(--surface)] p-4">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <h4 className="font-display text-lg font-bold leading-snug">{b.name}</h4>
        <span className="rounded-full bg-[var(--surface-alt)] px-2 py-1 text-xs font-semibold">
          {b.status === "draft" ? "Draft" : b.status === "previewed" ? "Previewed" : b.status === "sent" ? "Sent" : "Failed"}
        </span>
      </div>
      <p className="mt-1 text-sm text-[var(--dim)]">
        {b.mail_format_label} · {b.recipient_count} customer{b.recipient_count === 1 ? "" : "s"} ·{" "}
        {b.qr_pick === "none" ? "no QR — just the notes" : b.qr_pick === "website" ? "QR points at your website" : "QR points at your Google review link"} · each card carries that customer's own note
      </p>
      <p className="mt-1 text-sm text-[var(--dim)]">
        Front:{" "}
        {b.art_route === "studio"
          ? `your Studio design (template ${b.image_template_id}) — except a customer with their own new-home art, whose card carries their house`
          : "the simple front — except a customer with their own new-home art, whose card carries their house"}
      </p>
      {format?.plan_note ? <p className="mt-1 text-sm text-[var(--dim)]">{format.plan_note}</p> : null}
      {names.length > 0 ? <p className="mt-2 text-sm">To: {names.join(" · ")}</p> : null}

      {b.proof_urls.length > 0 ? (
        <div className="mt-3">
          <p className="text-sm font-medium">Proofs from thanks.io</p>
          <div className="mt-2 flex flex-wrap gap-2">
            {b.proof_urls.map((u) => (
              <img key={u} src={u} alt="Card proof rendered by thanks.io" className="max-h-56 rounded-lg border border-[var(--border)] object-contain" />
            ))}
          </div>
        </div>
      ) : null}
      {b.preview_at ? (
        <p className="mt-2 text-sm">
          Exact total: <span className="font-display text-lg font-bold">{b.preview_total || "—"}</span>{" "}
          <span className="text-[var(--dim)]">previewed {new Date(b.preview_at).toLocaleString()}</span>
        </p>
      ) : null}
      {b.failure_reason ? <p className="mt-2 text-sm text-[var(--danger)]">{b.failure_reason}</p> : null}

      {b.status === "sent" ? (
        <div className="mt-3 rounded-lg bg-[var(--surface-alt)] p-3 text-sm">
          {data.thanks.testing_mode ? (
            <ul className="space-y-1">
              {b.orders.map((o) => {
                const cust = data.send.customers.find((c) => c.id === o.customer_id);
                return (
                  <li key={o.order_id || o.customer_id}>
                    {cust ? `${cust.name}: ` : ""}Order {o.order_id} accepted in test mode and auto-cancelled — $0.00 charged, nothing mailed. Read back from thanks.io just now.
                  </li>
                );
              })}
            </ul>
          ) : (
            <p>
              Orders placed on your thanks.io account — status read back: {b.order_status || "received"}. QR scans so far: {b.scans}. A scan is a scan — not a sale.
            </p>
          )}
        </div>
      ) : (
        <div className="mt-4 grid gap-3 sm:grid-cols-2">
          <div>
            <button
              type="button"
              disabled={props.previewing}
              onClick={props.onPreview}
              className="min-h-12 w-full rounded-lg border-2 border-[var(--text)] px-4 font-display font-bold disabled:opacity-60"
            >
              {props.previewing ? "Previewing…" : "Preview — free, no charge"}
            </button>
            <p className="mt-1 text-sm text-[var(--dim)]">Proof images and the exact total. Nothing sends.</p>
          </div>
          <div>
            <button
              type="button"
              disabled={props.sending || b.status !== "previewed"}
              onClick={props.onSend}
              className="min-h-12 w-full rounded-lg bg-[var(--accent)] px-4 font-display font-bold text-[var(--accent-ink)] disabled:opacity-50"
            >
              {props.sending ? "Sending…" : b.status === "previewed" ? `Send — ${b.preview_total}` : "Send — preview first"}
            </button>
            <p className="mt-1 text-sm text-[var(--dim)]">A separate tap, on purpose. This places the real order.</p>
          </div>
        </div>
      )}
    </article>
  );
}

function QrQuestion(props: {
  a: Artwork;
  value: string;
  onChange: (v: string) => void;
  onSwap: () => void;
  swapping: boolean;
}) {
  const { a } = props;
  return (
    <div className="mt-3 rounded-lg border border-[var(--accent)] bg-[var(--surface)] p-3 text-sm">
      <p className="font-medium">A question from thanks.io about this art's QR code:</p>
      <p className="mt-1 leading-relaxed">{a.qr_note}</p>
      <p className="mt-1 leading-relaxed text-[var(--dim)]">
        Your call — nothing changes unless you tap. Swapping puts a tracked thanks.io QR on this front, pointing where you choose, so its scans show up here.
      </p>
      <div className="mt-2 flex flex-col gap-2 sm:flex-row">
        <input
          aria-label="Where the tracked QR should point"
          {...FIELDS.trackArtworkQr.qr_redirect_url}
          value={props.value}
          onChange={(e) => props.onChange(e.target.value)}
          placeholder="https://…"
          className="min-h-11 flex-1 rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3 py-2 text-sm"
        />
        <button
          type="button"
          disabled={props.swapping || !/^https?:\/\/\S+$/i.test(props.value.trim())}
          onClick={props.onSwap}
          className="min-h-11 rounded-lg border-2 border-[var(--text)] px-4 font-semibold disabled:opacity-60"
        >
          {props.swapping ? "Swapping…" : "Yes — swap in a tracked QR"}
        </button>
      </div>
    </div>
  );
}

function HomeArtRow(props: {
  c: Customer;
  artworks: Artwork[];
  style: string;
  onStyle: (v: string) => void;
  onPaint: () => void;
  painting: boolean;
  onStreetView: () => void;
  streetPending: boolean;
  qrValue: Record<number, string>;
  onQrChange: (id: number, v: string) => void;
  onQrSwap: (id: number, v: string) => void;
  qrSwapping: boolean;
  defaultQrUrl: string;
  publishOptIn: boolean;
}) {
  const { c } = props;
  const homeArts = props.artworks.filter((a) => a.route === "home");
  const latest = homeArts[0];
  const street = props.artworks.find((a) => a.route === "street_view" && a.status === "ready");
  const hasPhoto = c.home_photo_url.trim() !== "";
  const addressLine = [c.address, c.city, c.state, c.zip].filter(Boolean).join(", ");
  return (
    <li className="rounded-lg border border-[var(--border)] bg-[var(--surface)] p-3">
      <p className="font-display font-bold leading-snug">{c.name}</p>
      {hasPhoto ? (
        <>
          {latest?.status === "ready" && latest.render_url ? (
            <div className="mt-2">
              <div className="grid grid-cols-2 gap-2">
                <figure>
                  <HomePhoto url={c.home_photo_url} name={c.name} className="aspect-[4/3] w-full rounded-lg border border-[var(--border)] object-cover" />
                  <figcaption className="mt-1 text-xs text-[var(--dim)]">Their home — the real photo</figcaption>
                </figure>
                <figure>
                  <img src={latest.render_url} alt={`The painting of ${c.name}'s home, rendered from its photo`} className="aspect-[4/3] w-full rounded-lg border border-[var(--border)] object-cover" />
                  <figcaption className="mt-1 text-xs text-[var(--dim)]">The painting — their card's front</figcaption>
                </figure>
              </div>
              <p className="mt-2 text-sm leading-relaxed">
                Rendered from the real photo of their home — check it looks like their house before you send. If it doesn't, we re-draw it or you pick different art.
              </p>
              {latest.qa_detail ? <p className="mt-1 text-sm text-[var(--dim)]">QA — {latest.qa_detail}</p> : null}
              {latest.inspection ? <p className="mt-1 text-sm text-[var(--dim)]">Inspection — {latest.inspection}</p> : null}
              <p className="mt-1 text-sm" role="status">Saved as their front (image template {latest.image_template_id}) — their card in the next batch carries it.</p>
              {latest.qr_note ? (
                <QrQuestion
                  a={latest}
                  value={props.qrValue[latest.id] ?? props.defaultQrUrl}
                  onChange={(v) => props.onQrChange(latest.id, v)}
                  onSwap={() => props.onQrSwap(latest.id, (props.qrValue[latest.id] ?? props.defaultQrUrl).trim())}
                  swapping={props.qrSwapping}
                />
              ) : null}
            </div>
          ) : latest?.status === "rendering" ? (
            <div className="mt-2 flex gap-3">
              <HomePhoto url={c.home_photo_url} name={c.name} className="max-h-36 rounded-lg border border-[var(--border)] object-contain" />
              <p className="text-sm text-[var(--dim)]" role="status">
                Painting their home now — inspection, the two-image repaint, and the three QA checks. It lands here when it passes; if it can't pass, it rests here with the reason.
              </p>
            </div>
          ) : latest?.status === "publishing" ? (
            <div className="mt-2">
              <div className="grid grid-cols-2 gap-2">
                <figure>
                  <HomePhoto url={c.home_photo_url} name={c.name} className="aspect-[4/3] w-full rounded-lg border border-[var(--border)] object-cover" />
                  <figcaption className="mt-1 text-xs text-[var(--dim)]">Their home — the real photo</figcaption>
                </figure>
                <figure>
                  <img src={latest.render_url} alt={`The painting of ${c.name}'s home, rendered from its photo`} className="aspect-[4/3] w-full rounded-lg border border-[var(--border)] object-cover" />
                  <figcaption className="mt-1 text-xs text-[var(--dim)]">The painting — passed QA, being saved as their front</figcaption>
                </figure>
              </div>
              <p className="mt-2 text-sm text-[var(--dim)]" role="status">
                {props.publishOptIn
                  ? "The painting passed all three QA checks and is stored here. Muse is saving it to your thanks.io library as this card's front — it lands here as ready in a moment; if the save can't land, it rests here with the reason."
                  : "The painting passed all three QA checks and is stored here — and it stays unpublished until you turn on the public-publishing switch above (a painting of a customer's home is never posted to a public page without your say-so). Turn it on and Muse saves it to your thanks.io library as this card's front."}
              </p>
              {latest.qa_detail ? <p className="mt-1 text-sm text-[var(--dim)]">QA — {latest.qa_detail}</p> : null}
            </div>
          ) : (
            <div className="mt-2">
              <HomePhoto url={c.home_photo_url} name={c.name} className="max-h-44 rounded-lg border border-[var(--border)] object-contain" />
              {latest?.status === "failed" ? (
                <p className="mt-2 text-sm text-[var(--danger)]">The last painting rested as failed: {latest.failure_reason}</p>
              ) : null}
              <div className="mt-2 flex flex-col gap-2 sm:flex-row sm:items-center">
                <label className="text-sm font-medium" htmlFor={`tye-render-style-${c.id}`}>Painting style</label>
                <select
                  id={`tye-render-style-${c.id}`}
                  value={props.style}
                  onChange={(e) => props.onStyle(e.target.value)}
                  className="min-h-11 rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3 py-2 text-sm"
                >
                  {RENDER_STYLE_PICKS.map((s) => (
                    <option key={s.id} value={s.id}>{s.label}</option>
                  ))}
                </select>
                <button
                  type="button"
                  disabled={props.painting}
                  onClick={props.onPaint}
                  className="min-h-11 rounded-lg bg-[var(--accent)] px-4 font-display font-bold text-[var(--accent-ink)] disabled:opacity-60"
                >
                  {props.painting ? "Starting…" : latest?.status === "failed" ? "Paint it again" : "Paint their home"}
                </button>
              </div>
            </div>
          )}
        </>
      ) : street ? (
        <p className="mt-1 text-sm leading-relaxed" role="status">
          Photo of their home by thanks.io (street view). {addressLine ? `thanks.io photographs ${addressLine} onto their card at send time — their front is set.` : ""}
        </p>
      ) : c.address.trim() ? (
        <div className="mt-1">
          <p className="text-sm leading-relaxed text-[var(--dim)]">
            No photo of their home is on file, so there's nothing real to paint from — we never invent a house. Two ways forward: add their home's photo to their record (it rides along the next time your Muse pulls your list), or use thanks.io's own photo of their address:
          </p>
          <button
            type="button"
            disabled={props.streetPending}
            onClick={props.onStreetView}
            className="mt-2 min-h-11 rounded-lg border-2 border-[var(--text)] px-4 font-semibold disabled:opacity-60"
          >
            {props.streetPending ? "Setting…" : "Use thanks.io's street-view photo"}
          </button>
        </div>
      ) : (
        <p className="mt-1 text-sm leading-relaxed text-[var(--dim)]">
          No photo of their home on file and no street address either — the new-home route is unavailable for {c.name}. We never invent a house.
        </p>
      )}
    </li>
  );
}

function LegacyCampaignRow(props: { c: Campaign; testingMode: boolean }) {
  const { c } = props;
  return (
    <li className="rounded-[10px] border border-[var(--border)] bg-[var(--surface)] p-3 text-sm">
      <span className="font-medium">{c.name}</span>{" "}
      <span className="text-[var(--dim)]">
        — {c.status}
        {c.preview_total ? ` · previewed total ${c.preview_total}` : ""}
        {c.order_id
          ? props.testingMode
            ? ` · Order ${c.order_id} accepted in test mode and auto-cancelled — $0.00 charged, nothing mailed.`
            : ` · order ${c.order_id} — ${c.order_status || "received"} · scans ${c.scans}`
          : ""}
      </span>
    </li>
  );
}

function ProspectCard(props: {
  p: Prospect;
  onDraft: () => void;
  drafting: boolean;
  onStage: (stage: "approved" | "not_a_fit" | "replied") => void;
  video?: LeadVideo;
  onStartVideo: () => void;
  startingVideo: boolean;
  onVideoStage: (video_id: number, stage: "approved" | "sent") => void;
}) {
  const { p } = props;
  const video = props.video;
  return (
    <article className="flex flex-col rounded-[10px] border border-[var(--border)] bg-[var(--surface)] p-4">
      <div className="flex items-start justify-between gap-2">
        <h4 className="font-display text-lg font-bold leading-snug">{p.name}</h4>
        <span className="flex shrink-0 flex-col items-end gap-1">
          <span className="rounded-full bg-[var(--surface-alt)] px-2 py-1 font-mono-num text-xs" title="Fit score, computed from the facts on file">
            fit {p.fit_score}
          </span>
          {p.run_source === "autopilot" ? (
            <span className="rounded-full bg-[var(--surface-alt)] px-2 py-1 text-xs font-semibold">Found by Autopilot</span>
          ) : null}
        </span>
      </div>
      <p className="text-sm text-[var(--dim)]">
        {[p.business_type, p.city].filter(Boolean).join(" · ")}
      </p>
      {p.fit_notes ? <p className="mt-2 text-sm leading-relaxed">{p.fit_notes}</p> : null}

      {p.seo_status === "audited" ? (
        <div className="mt-3 rounded-lg border border-[var(--teal)] p-3 text-sm">
          <p className="font-display font-bold">
            SEO audit — {p.seo_score}/100{p.seo_grade ? ` · grade ${p.seo_grade}` : ""}{" "}
            <span className="font-mono-num text-xs font-normal text-[var(--dim)]" title="Gap severity, computed from the audit: the worse the fixable problems, the higher this lead ranks">
              gap {p.seo_gap_score}
            </span>
          </p>
          {p.seo_top_gap ? (
            <p className="mt-1 leading-relaxed">
              Top gap: {p.seo_top_gap}{" "}
              {p.seo_top_gap_tier ? (
                <span className="rounded-full bg-[var(--surface-alt)] px-2 py-0.5 text-xs font-semibold">
                  {p.seo_top_gap_tier === "live_confirmed" ? "Measured fact" : "Scan signal"}
                </span>
              ) : null}
            </p>
          ) : null}
          {p.seo_findings.length > 0 ? (
            <ul className="mt-2 space-y-1">
              {p.seo_findings.slice(0, 3).map((f) => (
                <li key={f.code} className="flex items-start justify-between gap-2">
                  <span className="leading-snug">{f.title}</span>
                  <span className="shrink-0 rounded-full bg-[var(--surface-alt)] px-2 py-0.5 text-xs">
                    {f.tier === "live_confirmed" ? "Measured fact" : "Scan signal"}
                  </span>
                </li>
              ))}
            </ul>
          ) : null}
          <p className="mt-2 text-xs text-[var(--dim)]">
            seo-gaps audit{p.seo_audited_at ? ` · ${new Date(p.seo_audited_at).toLocaleString()}` : ""} · 1 credit · your BYOK key
            {p.seo_credit_status === "refunded" ? " · refunded" : ""}
          </p>
        </div>
      ) : p.seo_status === "queued" ? (
        <p className="mt-3 rounded-lg bg-[var(--surface-alt)] p-3 text-sm">SEO audit queued — its DM draft waits for the audit, so the opener can lead with it.</p>
      ) : p.seo_status === "failed" ? (
        <p className="mt-3 rounded-lg bg-[var(--surface-alt)] p-3 text-sm">
          SEO audit didn't land{p.seo_error ? `: ${p.seo_error}` : ""} — the 1 credit was refunded. Still a prospect on the fit path.
        </p>
      ) : p.seo_status === "no_website" ? (
        <p className="mt-3 text-sm text-[var(--dim)]">No website on file — ranked on the fit path, below audited leads.</p>
      ) : null}
      <dl className="mt-2 space-y-0.5 text-sm text-[var(--dim)]">
        {p.address ? <div>{p.address}</div> : null}
        {p.phone ? <div>{p.phone}</div> : null}
        {p.email ? <div>{p.email}</div> : null}
        {p.website ? (
          <div>
            <a className="text-[var(--teal)] underline" href={p.website} target="_blank" rel="noreferrer">Website</a>
          </div>
        ) : null}
        {p.source_url ? (
          <div>
            Read on:{" "}
            <a className="text-[var(--teal)] underline" href={p.source_url} target="_blank" rel="noreferrer">
              {p.source_name || "source page"}
            </a>
          </div>
        ) : null}
      </dl>

      {p.draft_subject ? (
        <div className="mt-3 rounded-lg bg-[var(--surface-alt)] p-3 text-sm">
          <p className="font-semibold">{p.draft_subject} — DM draft, yours to send</p>
          <p className="mt-1 whitespace-pre-wrap leading-relaxed">{p.draft_body}</p>
          {p.card_message ? (
            <p className="mt-2 border-t border-[var(--border)] pt-2 italic">Sample thank-you for their customers: “{p.card_message}”</p>
          ) : null}
          {!p.draft_honest ? (
            <p className="mt-2 text-[var(--danger)]">This draft claimed something that hasn't happened — the claim was stripped above. Rewrite before use.</p>
          ) : null}
        </div>
      ) : null}

      {p.email_body ? (
        <div className="mt-3 rounded-lg bg-[var(--surface-alt)] p-3 text-sm">
          <p className="font-semibold">{p.email_subject || "Outreach email"} — email draft, yours to send{p.email_stage ? ` · ${p.email_stage}` : ""}</p>
          <p className="mt-1 whitespace-pre-wrap leading-relaxed">{p.email_body}</p>
          <p className="mt-2 text-[var(--dim)]">Approving is per channel: the DM and the email each wait for their own tap. Approved messages send from your own accounts — this app never sends them.</p>
        </div>
      ) : null}

      {/* ---------- Super Muse personalized video ---------- */}
      <div className="mt-3 rounded-lg border border-[var(--border)] p-3 text-sm">
        <p className="font-display font-bold">Personalized video — Super Muse</p>
        {!video ? (
          <>
            <p className="mt-1 leading-relaxed text-[var(--dim)]">
              A short video from you to {p.name}: their name spoken in the first three seconds, one real fact from their {p.seo_status === "audited" ? "audit" : "lead record"} on screen. You approve it; it goes out by DM only.
            </p>
            <button
              type="button"
              disabled={props.startingVideo}
              onClick={props.onStartVideo}
              className="mt-2 min-h-11 w-full rounded-lg border-2 border-[var(--text)] px-4 font-display font-bold disabled:opacity-60"
            >
              {props.startingVideo ? "Starting…" : "Personalized video"}
            </button>
          </>
        ) : video.status === "scripting" ? (
          <p className="mt-1 leading-relaxed text-[var(--dim)]" role="status">
            Super Muse is scripting it — name first, one fact on screen: “{video.fact_line}”
          </p>
        ) : video.status === "failed" ? (
          <>
            <p className="mt-1 leading-relaxed text-[var(--danger)]">The script didn't land{video.reason ? `: ${video.reason}` : ""}</p>
            <button
              type="button"
              disabled={props.startingVideo}
              onClick={props.onStartVideo}
              className="mt-2 min-h-11 w-full rounded-lg border-2 border-[var(--text)] px-4 font-display font-bold disabled:opacity-60"
            >
              {props.startingVideo ? "Starting…" : "Try a fresh script"}
            </button>
          </>
        ) : (
          <>
            <p className="mt-1 leading-relaxed">
              <span className="font-semibold">Opens with:</span> “{video.opening_line}”
            </p>
            <p className="mt-1 leading-relaxed">
              <span className="font-semibold">On screen:</span> {video.fact_line}{" "}
              <span className="rounded-full bg-[var(--surface-alt)] px-2 py-0.5 text-xs font-semibold">
                {video.fact_source === "audit" ? "From their audit" : "From their lead record"}
              </span>
            </p>
            <p className="mt-2 whitespace-pre-wrap leading-relaxed">{video.script}</p>
            {video.status === "ready" ? (
              <button
                type="button"
                onClick={() => props.onVideoStage(video.id, "approved")}
                className="mt-2 min-h-11 w-full rounded-lg bg-[var(--accent)] px-4 font-display font-bold text-[var(--accent-ink)]"
              >
                Approve this video
              </button>
            ) : video.status === "approved" ? (
              <>
                <p className="mt-2 font-semibold">Approved — send it by DM from your own account, then mark it sent.</p>
                <button
                  type="button"
                  onClick={() => props.onVideoStage(video.id, "sent")}
                  className="mt-2 min-h-11 w-full rounded-lg bg-[var(--accent)] px-4 font-display font-bold text-[var(--accent-ink)]"
                >
                  I sent it by DM
                </button>
              </>
            ) : (
              <p className="mt-2 font-semibold" role="status">Sent by DM — the video is out.</p>
            )}
          </>
        )}
      </div>

      <div className="mt-auto pt-3">
        {p.stage === "prospect" || p.stage === "drafting" ? (
          <button
            type="button"
            disabled={props.drafting}
            onClick={props.onDraft}
            className="min-h-11 w-full rounded-lg bg-[var(--accent)] px-4 font-display font-bold text-[var(--accent-ink)] disabled:opacity-60"
          >
            {p.stage === "drafting" ? "Drafting…" : "Draft the DM"}
          </button>
        ) : null}
        {p.stage === "ready" ? (
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => props.onStage("approved")}
              className="min-h-11 flex-1 rounded-lg bg-[var(--accent)] px-4 font-display font-bold text-[var(--accent-ink)]"
            >
              Approve
            </button>
            <button
              type="button"
              onClick={() => props.onStage("not_a_fit")}
              className="min-h-11 rounded-lg border-2 border-[var(--text)] px-4 font-semibold"
            >
              Skip
            </button>
          </div>
        ) : null}
        {(p.stage === "approved" || p.stage === "previewed" || p.stage === "sent") ? (
          <button
            type="button"
            onClick={() => props.onStage("replied")}
            className="min-h-11 rounded-lg border-2 border-[var(--text)] px-4 font-semibold"
          >
            They replied — hand it to me
          </button>
        ) : null}
      </div>
    </article>
  );
}
