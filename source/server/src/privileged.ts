// Host-side privileged handlers: the thanks.io mail lane.
//
// The mail itself is sent through the member's own thanks.io account,
// through the member's OWN registered custom.thanks-io connector. The
// connector helper (<workspace>/custom-connectors/custom.thanks-io/bin/
// client.py — resolved below, never a hardcoded house path) carries the
// registered credential itself; no API key is ever stored in this Space,
// passed through an action, or logged. This module only shells out to
// that helper with JSON argument files written to a temp dir, and
// flattens the tool replies for the action layer.
//
// Supported send path per the connector doc: preview-order first (proofs +
// EXACT total, no charge), then the format's send-* tool with qrcode_url
// on every piece, metadata carrying the campaign ID, and email_lookup
// false (recipients without a street address are left out, never looked
// up for pay). Blocked tools stay blocked: no buy-targeted-leads, no
// create-campaign / set-campaign-active, no webhooks — tracking polls the
// order reads only.

import { execFile } from "node:child_process";
import { existsSync } from "node:fs";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { homedir, tmpdir } from "node:os";
import { join, resolve } from "node:path";
import {
definePrivilegedContracts,
definePrivilegedHandlers,
z,
} from "@hatch/space-sdk";

// COLD ROUTE (kit v1.1.2 — Phase E finding N1): the vendor client is the
// MEMBER's own registered thanks.io connector helper, resolved from the
// member's own environment — never a hardcoded house path. Resolution
// order:
//   1. THANKS_IO_CLIENT_PATH — explicit path to the member's connector
//      helper (name only in KEYS.md; the value is the member's own).
//   2. <SPACE_WORKSPACE_ROOT>/custom-connectors/custom.thanks-io/bin/client.py
//      where SPACE_WORKSPACE_ROOT defaults to the member's workspace
//      (~/workspace) — the standard location a Muse connector
//      registration produces (see PRIVILEGED.md §"Vendor client — the
//      cold route"). The credential itself lives inside the member's
//      connector registration; this module never sees a key value.
const WORKSPACE_ROOT = process.env.SPACE_WORKSPACE_ROOT || join(homedir(), "workspace");
const CLIENT =
  process.env.THANKS_IO_CLIENT_PATH ||
  join(WORKSPACE_ROOT, "custom-connectors", "custom.thanks-io", "bin", "client.py");

// NOTE: contract request shapes are inlined in each contract below —
// the generated contract module cannot see module-level consts.
// Recipients carry optional absentee_* fields: the property the card
// is ABOUT (a buyer's NEW home) when it differs from where the card
// mails — ~STREET_VIEW~ / {{STREET_VIEW}} then photograph it. The
// front-source fields (image_template_id / front_image_url /
// front_html_override) are the art pick: when one is set it is passed
// INSTEAD of the simple front_html default; when none is set, behaviour
// is exactly the pre-art one.

export const ThanksPrivileged = definePrivilegedContracts({
  thanksAccountInfo: {
    request: z.object({}),
    response: z.object({
      ok: z.boolean(),
      account_name: z.string(),
      plan: z.string(),
      test_mode: z.boolean(),
      credit_balance: z.string(),
      orders_allowed: z.boolean(),
      error: z.string(),
    }),
    capabilities: ["social.read"],
    timeoutMs: 60000,
  },
  thanksPreviewOrder: {
    request: z.object({
      format_id: z.string().min(1).max(40),
      type: z.string().min(1).max(40),
      recipients: z.array(z.object({
        name: z.string().min(1).max(200),
        address: z.string().max(300).default(""),
        city: z.string().max(120).default(""),
        province: z.string().max(120).default(""),
        postal_code: z.string().max(40).default(""),
        country: z.string().max(8).default("US"),
        absentee_address: z.string().max(400).default(""),
        absentee_city: z.string().max(120).default(""),
        absentee_province: z.string().max(120).default(""),
        absentee_postal_code: z.string().max(40).default(""),
      })).min(1).max(100),
      message: z.string().min(1).max(2000),
      qrcode_url: z.string().max(2000).default(""),
      campaign_id: z.number().int().min(0),
      image_template_id: z.number().int().min(0).default(0),
      front_image_url: z.string().max(2000).default(""),
      front_html_override: z.string().max(20000).default(""),
    }),
    response: z.object({
      ok: z.boolean(),
      total: z.string(),
      proof_urls: z.array(z.string()),
      detail: z.string(),
      error: z.string(),
    }),
    capabilities: ["social.read"],
    timeoutMs: 120000,
  },
  thanksSendOrder: {
    request: z.object({
      format_id: z.string().min(1).max(40),
      type: z.string().min(1).max(40),
      recipients: z.array(z.object({
        name: z.string().min(1).max(200),
        address: z.string().max(300).default(""),
        city: z.string().max(120).default(""),
        province: z.string().max(120).default(""),
        postal_code: z.string().max(40).default(""),
        country: z.string().max(8).default("US"),
        absentee_address: z.string().max(400).default(""),
        absentee_city: z.string().max(120).default(""),
        absentee_province: z.string().max(120).default(""),
        absentee_postal_code: z.string().max(40).default(""),
      })).min(1).max(100),
      message: z.string().min(1).max(2000),
      qrcode_url: z.string().max(2000).default(""),
      campaign_id: z.number().int().min(0),
      image_template_id: z.number().int().min(0).default(0),
      front_image_url: z.string().max(2000).default(""),
      front_html_override: z.string().max(20000).default(""),
    }),
    response: z.object({
      ok: z.boolean(),
      order_id: z.string(),
      status: z.string(),
      charged: z.string(),
      detail: z.string(),
      error: z.string(),
    }),
    capabilities: ["social.post"],
    timeoutMs: 180000,
  },
  thanksStudioCreate: {
    request: z.object({
      prompt: z.string().min(1).max(2000),
      name: z.string().max(200).default(""),
      mailer_type: z.string().max(40).default(""),
      website_url: z.string().max(2000).default(""),
      use_account_branding: z.boolean().default(false),
    }),
    response: z.object({
      ok: z.boolean(),
      design_id: z.number(),
      status: z.string(),
      error: z.string(),
    }),
    capabilities: ["social.post"],
    timeoutMs: 120000,
  },
  thanksStudioGet: {
    request: z.object({ design_id: z.number().int().positive() }),
    response: z.object({
      ok: z.boolean(),
      status: z.string(),
      preview_url: z.string(),
      failure_reason: z.string(),
      error: z.string(),
    }),
    capabilities: ["social.read"],
    timeoutMs: 60000,
  },
  thanksStudioRefine: {
    request: z.object({
      design_id: z.number().int().positive(),
      message: z.string().min(1).max(1000),
    }),
    response: z.object({
      ok: z.boolean(),
      status: z.string(),
      error: z.string(),
    }),
    capabilities: ["social.post"],
    timeoutMs: 120000,
  },
  thanksStudioSave: {
    request: z.object({ design_id: z.number().int().positive() }),
    response: z.object({
      ok: z.boolean(),
      image_template_id: z.number(),
      message_template_id: z.number(),
      creative_id: z.number(),
      qr_note: z.string(),
      error: z.string(),
    }),
    capabilities: ["social.post"],
    timeoutMs: 120000,
  },
  thanksCreateImageTemplate: {
    request: z.object({
      name: z.string().min(1).max(200),
      type: z.string().min(1).max(40),
      image_url: z.string().max(2000).default(""),
      dynamic_image_url: z.string().max(4000).default(""),
    }),
    response: z.object({
      ok: z.boolean(),
      image_template_id: z.number(),
      qr_note: z.string(),
      error: z.string(),
    }),
    capabilities: ["social.post"],
    timeoutMs: 120000,
  },
  thanksTrackImageTemplateQr: {
    request: z.object({
      image_template_id: z.number().int().positive(),
      qr_redirect_url: z.string().max(2000).default(""),
      remove: z.boolean().default(false),
    }),
    response: z.object({
      ok: z.boolean(),
      error: z.string(),
    }),
    capabilities: ["social.post"],
    timeoutMs: 60000,
  },
  publishPaintingToHereNow: {
    // Route-2 last step (ART-HOSTING-FIX, Dave: "Just use a here.now
    // page"): publish ONE QA-passed painting file to an anonymous
    // here.now site (the house publisher flow from meme-loop-engine
    // bot/src/lib/herenow.ts — declare, PUT uploads, finalize) so
    // thanks.io can FETCH it when creating the image template. The
    // handler returns only after probing the DIRECT file URL itself:
    // it must answer 200 with an image content type, or the publish
    // counts as failed. The page expires in ~24h — safe by design,
    // because thanks.io downloads and stores the image at template
    // creation; nothing downstream reads this URL afterwards.
    request: z.object({
      path: z.string().min(1).max(1000),
      file_name: z.string().min(1).max(120),
    }),
    response: z.object({
      ok: z.boolean(),
      page_url: z.string(),
      image_url: z.string(),
      content_type: z.string(),
      error: z.string(),
    }),
    capabilities: ["fs.read", "social.post"],
    timeoutMs: 240000,
  },
  readImageFile: {
    // Reads ONE image file from the local workspace (the render
    // executor's output, or the paint recipe's style reference) so the
    // action layer can store it as an owned blob / verify it exists.
    // Paths are confined to ~/workspace; anything else is refused.
    request: z.object({ path: z.string().min(1).max(1000) }),
    response: z.object({
      ok: z.boolean(),
      data_base64: z.string(),
      mime: z.string(),
      error: z.string(),
    }),
    capabilities: ["fs.read"],
    timeoutMs: 60000,
  },
  thanksOrderReads: {
    request: z.object({
      order_ids: z.array(z.number().int().positive()).max(50).default([]),
    }),
    response: z.object({
      ok: z.boolean(),
      orders: z.array(
        z.object({
          id: z.number(),
          status: z.string(),
          scans: z.number(),
          detail: z.string(),
        }),
      ),
      error: z.string(),
    }),
    capabilities: ["social.read"],
    timeoutMs: 120000,
  },
});

/** Run one connector tool call with a JSON arguments file; parse the
 *  helper's `{content:[{type:"text",text:"<json>"}], isError}` envelope. */
async function callTool(
  name: string,
  args: Record<string, unknown>,
): Promise<{ ok: boolean; json: Record<string, unknown> | null; text: string; error: string }> {
  if (!existsSync(CLIENT)) {
    return {
      ok: false,
      json: null,
      text: "",
      error:
        `The member's thanks.io connector helper was not found at ${CLIENT}. ` +
        "It is produced by the member's own custom.thanks-io connector registration " +
        "(PRIVILEGED.md §\"Vendor client — the cold route\"); set THANKS_IO_CLIENT_PATH " +
        "if the member's helper lives elsewhere. No vendor call was made.",
    };
  }
  const dir = await mkdtemp(join(tmpdir(), "tye-thanks-"));
  try {
    const file = join(dir, "args.json");
    await writeFile(file, JSON.stringify(args));
    const { code, stdout, stderr } = await new Promise<{
      code: number;
      stdout: string;
      stderr: string;
    }>((resolve) => {
      execFile(
        "python3",
        [CLIENT, "call-tool", "--name", name, "--arguments-file", file],
        { timeout: 170000, maxBuffer: 16 * 1024 * 1024, env: { ...process.env } },
        (err, out, errOut) => {
          resolve({
            code: err ? (typeof (err as { code?: unknown }).code === "number" ? (err as { code: number }).code : 1) : 0,
            stdout: typeof out === "string" ? out : "",
            stderr: typeof errOut === "string" ? errOut : "",
          });
        },
      );
    });
    if (code !== 0) {
      // The helper exits 1 on a tool-level error but still prints the MCP
      // envelope on stdout — surface the provider's own words, not a bare
      // exit code.
      let providerText = "";
      try {
        const env = JSON.parse(stdout) as { content?: { type?: string; text?: string }[] };
        providerText = (env.content ?? [])
          .filter((c) => c.type === "text")
          .map((c) => String(c.text ?? ""))
          .join("\n")
          .trim();
      } catch {
        providerText = "";
      }
      return {
        ok: false,
        json: null,
        text: providerText,
        error: (providerText || stderr || `thanks.io helper exited ${code}.`).slice(0, 400),
      };
    }
    let envelope: { content?: { type?: string; text?: string }[]; isError?: boolean } = {};
    try {
      envelope = JSON.parse(stdout) as typeof envelope;
    } catch {
      return { ok: false, json: null, text: "", error: "thanks.io returned an unreadable reply." };
    }
    const text = (envelope.content ?? [])
      .filter((c) => c.type === "text")
      .map((c) => String(c.text ?? ""))
      .join("\n")
      .slice(0, 6000);
    let json: Record<string, unknown> | null = null;
    if (text) {
      try {
        json = JSON.parse(text) as Record<string, unknown>;
      } catch {
        json = null;
      }
    }
    if (envelope.isError) {
      return { ok: false, json, text, error: (text || "thanks.io's tool reported an error.").slice(0, 400) };
    }
    return { ok: true, json, text, error: "" };
  } finally {
    await rm(dir, { recursive: true, force: true }).catch(() => undefined);
  }
}

function pickStr(j: Record<string, unknown> | null, keys: string[]): string {
  if (!j) return "";
  for (const k of keys) {
    const v = j[k];
    if (typeof v === "string" && v) return v;
    if (typeof v === "number") return String(v);
  }
  return "";
}

function money(v: unknown): string {
  if (typeof v === "number") return `$${v.toFixed(2)}`;
  if (typeof v === "string" && v) return v.startsWith("$") ? v : `$${v}`;
  return "";
}

/** Collect proof/preview image URLs from a preview reply, any nesting. */
function collectUrls(node: unknown, out: string[], depth: number): void {
  if (depth > 4 || out.length >= 12) return;
  if (typeof node === "string") {
    if (/^https?:\/\/\S+\.(png|jpe?g|webp)(\?\S*)?$/i.test(node)) out.push(node);
    return;
  }
  if (Array.isArray(node)) {
    for (const v of node) collectUrls(v, out, depth + 1);
    return;
  }
  if (node && typeof node === "object") {
    for (const v of Object.values(node as Record<string, unknown>)) collectUrls(v, out, depth + 1);
  }
}

/** Recursively find the first numeric value stored under any of `keys`. */
function findNum(node: unknown, keys: string[], depth: number): number {
  if (depth > 5 || node === null || typeof node !== "object") return 0;
  if (!Array.isArray(node)) {
    const rec = node as Record<string, unknown>;
    for (const k of keys) {
      const v = rec[k];
      if (typeof v === "number" && v > 0) return v;
      if (typeof v === "string" && /^\d+$/.test(v)) return Number(v);
    }
  }
  const values = Array.isArray(node) ? node : Object.values(node as Record<string, unknown>);
  for (const v of values) {
    const found = findNum(v, keys, depth + 1);
    if (found > 0) return found;
  }
  return 0;
}

/** Recursively find the first string value stored under any of `keys`. */
function findStr(node: unknown, keys: string[], depth: number): string {
  if (depth > 5 || node === null || typeof node !== "object") return "";
  if (!Array.isArray(node)) {
    const rec = node as Record<string, unknown>;
    for (const k of keys) {
      const v = rec[k];
      if (typeof v === "string" && v) return v;
    }
  }
  const values = Array.isArray(node) ? node : Object.values(node as Record<string, unknown>);
  for (const v of values) {
    const found = findStr(v, keys, depth + 1);
    if (found) return found;
  }
  return "";
}

/** Flatten a request recipient for the wire: absentee_* fields ride
 *  along only when set (they name the property the card is about). */
function wireRecipient(r: {
  name: string; address: string; city: string; province: string; postal_code: string; country: string;
  absentee_address: string; absentee_city: string; absentee_province: string; absentee_postal_code: string;
}): Record<string, unknown> {
  const out: Record<string, unknown> = {
    name: r.name, address: r.address, city: r.city,
    province: r.province, postal_code: r.postal_code, country: r.country,
  };
  if (r.absentee_address) {
    out.absentee_address = r.absentee_address;
    if (r.absentee_city) out.absentee_city = r.absentee_city;
    if (r.absentee_province) out.absentee_province = r.absentee_province;
    if (r.absentee_postal_code) out.absentee_postal_code = r.absentee_postal_code;
  }
  return out;
}

/** Apply the front source to a preview/send payload. An art pick
 *  (template id, then image URL, then an HTML override) replaces the
 *  simple front_html default; with no pick, the default stands exactly
 *  as before (postcard/magnacard only). */
function applyFront(
  payload: Record<string, unknown>,
  args: { image_template_id: number; front_image_url: string; front_html_override: string; type: string },
  message: string,
): void {
  if (args.image_template_id > 0) {
    payload.image_template_id = args.image_template_id;
    return;
  }
  if (args.front_image_url) {
    payload.front_image_url = args.front_image_url;
    return;
  }
  if (args.front_html_override) {
    payload.front_html = args.front_html_override;
    return;
  }
  if (args.type === "postcard" || args.type === "magnacard") payload.front_html = frontHtml(message);
}

/** A simple printed front for postcard-format pieces (the connector's
 *  front_html option) so a send never lacks a front design. */
function frontHtml(message: string): string {
  const firstLine = message.split("\n")[0]?.slice(0, 90) ?? "Thank you";
  return `<div style="font-family: Georgia, serif; padding: 48px; color: #101418;"><h1 style="font-size: 42px;">Thank you.</h1><p style="font-size: 20px;">${firstLine.replace(/</g, "")}</p></div>`;
}

const POSTCARD_SIZE: Record<string, string> = {
  postcard_4x6: "4x6",
  postcard_6x9: "6x9",
  postcard_6x11: "6x11",
};

const SEND_TOOL: Record<string, string> = {
  postcard: "send-postcard",
  letter: "send-letter",
  windowlessletter: "send-windowlessletter",
  notecard: "send-notecard",
  magnacard: "send-magnacard",
  giftcard: "send-giftcard",
};

export const ThanksPrivilegedHandlers = definePrivilegedHandlers(ThanksPrivileged, {
  async thanksAccountInfo() {
    const fail = (error: string) => ({
      ok: false, account_name: "", plan: "", test_mode: false,
      credit_balance: "", orders_allowed: false, error,
    });
    const call = await callTool("get-account-info", {});
    if (!call.ok) return fail(call.error);
    const j = call.json ?? {};
    const perms = (j.mcp_permissions as Record<string, unknown> | undefined) ?? {};
    return {
      ok: true,
      account_name: pickStr(j, ["name", "account_name", "email"]),
      plan: pickStr(j, ["plan", "plan_name"]),
      test_mode: j.test_mode === true || j.testing_mode === true,
      credit_balance: pickStr(j, ["credit_balance"]),
      orders_allowed: perms.orders_allowed === true,
      error: "",
    };
  },

  async thanksPreviewOrder(args) {
    const fail = (error: string) => ({ ok: false, total: "", proof_urls: [] as string[], detail: "", error });
    const payload: Record<string, unknown> = {
      type: args.type,
      recipients: args.recipients.map(wireRecipient),
      message: args.message,
      metadata: { campaign_id: args.campaign_id },
    };
    if (args.qrcode_url) payload.qrcode_url = args.qrcode_url;
    applyFront(payload, args, args.message);
    // Postcard size rides from the format pick — required when sending by
    // a saved template id (thanks.io's own save message: pass size "6x9").
    const size = POSTCARD_SIZE[args.format_id];
    if (size && args.type === "postcard") payload.size = size;
    const call = await callTool("preview-order", payload);
    if (!call.ok) return fail(call.error);
    const j = call.json ?? {};
    const est = (j.estimate as Record<string, unknown> | undefined) ?? {};
    const totalCents = est.total_cost_in_cents ?? j.total_in_cents ?? j.total_cost_in_cents ?? j.cost_in_cents;
    let total = money(est.total_cost ?? j.total ?? j.total_cost ?? j.cost ?? j.price ?? j.amount);
    if (!total && typeof totalCents === "number") total = `$${(totalCents / 100).toFixed(2)}`;
    const proofUrls: string[] = [];
    collectUrls(j, proofUrls, 0);
    return {
      ok: true,
      total,
      proof_urls: [...new Set(proofUrls)],
      detail: (call.text || "").slice(0, 900),
      error: "",
    };
  },

  async thanksSendOrder(args) {
    const fail = (error: string) => ({ ok: false, order_id: "", status: "", charged: "", detail: "", error });
    const tool = SEND_TOOL[args.type];
    if (!tool) return fail(`No send tool for mail type "${args.type}".`);
    const payload: Record<string, unknown> = {
      recipients: args.recipients.map(wireRecipient),
      message: args.message,
      email_lookup: false,
      metadata: { campaign_id: args.campaign_id },
    };
    if (args.qrcode_url) payload.qrcode_url = args.qrcode_url;
    applyFront(payload, args, args.message);
    const size = POSTCARD_SIZE[args.format_id];
    if (size && tool === "send-postcard") payload.size = size;
    const call = await callTool(tool, payload);
    if (!call.ok) return fail(call.error);
    const j = call.json ?? {};
    const orderId = pickStr(j, ["id", "order_id", "orderId"]);
    // Read the order back before reporting anything (connector rule: after
    // an uncertain send, read list-orders/get-order first).
    let status = pickStr(j, ["status"]);
    let charged = money(j.total_charged ?? j.charged ?? j.total_cost ?? j.cost);
    if (orderId) {
      const read = await callTool("get-order", { order_id: Number(orderId) || orderId });
      if (read.ok && read.json) {
        status = pickStr(read.json, ["status"]) || status;
        charged = money(read.json.total_charged ?? read.json.charged ?? read.json.total_cost ?? read.json.cost) || charged;
      }
    }
    return {
      ok: true,
      order_id: orderId,
      status,
      charged,
      detail: (call.text || "").slice(0, 900),
      error: "",
    };
  },

  async thanksStudioCreate(args) {
    const fail = (error: string) => ({ ok: false, design_id: 0, status: "", error });
    const payload: Record<string, unknown> = { prompt: args.prompt };
    if (args.name) payload.name = args.name;
    if (args.mailer_type) payload.mailer_type = args.mailer_type;
    if (args.website_url) payload.website_url = args.website_url;
    if (args.use_account_branding) payload.use_account_branding = true;
    const call = await callTool("create-studio-design", payload);
    if (!call.ok) return fail(call.error);
    const designId = findNum(call.json, ["design_id", "id"], 0);
    if (designId <= 0) return fail("thanks.io accepted the design request but returned no design id.");
    return {
      ok: true,
      design_id: designId,
      status: findStr(call.json, ["status"], 0) || "drawing",
      error: "",
    };
  },

  async thanksStudioGet(args) {
    const fail = (error: string) => ({ ok: false, status: "", preview_url: "", failure_reason: "", error });
    const call = await callTool("get-studio-design", { design_id: args.design_id });
    if (!call.ok) return fail(call.error);
    const urls: string[] = [];
    collectUrls(call.json, urls, 0);
    return {
      ok: true,
      status: findStr(call.json, ["status", "state"], 0),
      preview_url: findStr(call.json, ["preview_url", "preview_image_url", "image_url", "front_image_url", "thumbnail_url"], 0) || urls[0] || "",
      failure_reason: findStr(call.json, ["failure_reason", "error_message", "reason"], 0),
      error: "",
    };
  },

  async thanksStudioRefine(args) {
    const fail = (error: string) => ({ ok: false, status: "", error });
    const call = await callTool("refine-studio-design", { design_id: args.design_id, message: args.message });
    if (!call.ok) return fail(call.error);
    return { ok: true, status: findStr(call.json, ["status"], 0) || "drawing", error: "" };
  },

  async thanksStudioSave(args) {
    const fail = (error: string) => ({ ok: false, image_template_id: 0, message_template_id: 0, creative_id: 0, qr_note: "", error });
    const call = await callTool("save-studio-design-templates", { design_id: args.design_id });
    if (!call.ok) return fail(call.error);
    // Live-verified shape (design 4034): ids nest under named objects —
    // { creative: {id}, image_template: {id}, message_template: {id}|null }.
    const nestedId = (key: string): number => {
      const sub = (call.json as Record<string, unknown> | null)?.[key];
      if (sub && typeof sub === "object" && !Array.isArray(sub)) {
        const v = (sub as Record<string, unknown>).id;
        if (typeof v === "number" && v > 0) return v;
        if (typeof v === "string" && /^\d+$/.test(v)) return Number(v);
      }
      return 0;
    };
    const imageTemplateId =
      findNum(call.json, ["image_template_id", "imageTemplateId"], 0) || nestedId("image_template");
    return {
      ok: true,
      image_template_id: imageTemplateId,
      message_template_id:
        findNum(call.json, ["message_template_id", "messageTemplateId"], 0) || nestedId("message_template"),
      creative_id: findNum(call.json, ["creative_id", "creativeId"], 0) || nestedId("creative"),
      qr_note: findStr(call.json, ["next_step"], 0),
      error: imageTemplateId > 0 ? "" : "thanks.io saved the design but returned no image template id — letters save a message template only, so this format can't carry Studio art.",
    };
  },

  async thanksCreateImageTemplate(args) {
    const fail = (error: string) => ({ ok: false, image_template_id: 0, qr_note: "", error });
    const payload: Record<string, unknown> = { name: args.name, type: args.type };
    if (args.dynamic_image_url) payload.dynamic_image_url = args.dynamic_image_url;
    else if (args.image_url) payload.image_url = args.image_url;
    else return fail("create-image-template needs an image_url or a dynamic_image_url.");
    const call = await callTool("create-image-template", payload);
    if (!call.ok) return fail(call.error);
    const id = findNum(call.json, ["image_template_id", "id", "template_id"], 0);
    if (id <= 0) return fail("thanks.io stored the image but returned no template id.");
    // When an uploaded front prints a QR thanks.io won't track, the tool
    // says so (qr_code / next_step) — surface it verbatim as a question
    // for the member; nothing is swapped silently.
    const qrFlag = findStr(call.json, ["qr_code"], 0);
    const nextStep = findStr(call.json, ["next_step"], 0);
    return {
      ok: true,
      image_template_id: id,
      qr_note: nextStep || (qrFlag ? `thanks.io flagged this art's QR code (${qrFlag}) as untracked.` : ""),
      error: "",
    };
  },

  async thanksTrackImageTemplateQr(args) {
    const fail = (error: string) => ({ ok: false, error });
    const payload: Record<string, unknown> = { image_template_id: args.image_template_id };
    if (args.remove) payload.remove = true;
    else if (args.qr_redirect_url) payload.qr_redirect_url = args.qr_redirect_url;
    else return fail("Tracking a template QR needs the destination link (or remove).");
    const call = await callTool("track-image-template-qr", payload);
    if (!call.ok) return fail(call.error);
    return { ok: true, error: "" };
  },

  async publishPaintingToHereNow(args) {
    const fail = (error: string) => ({ ok: false, page_url: "", image_url: "", content_type: "", error });
    // Read + sniff the painting exactly like readImageFile: workspace-
    // confined, format from bytes, truncated JPEGs refused.
    const root = WORKSPACE_ROOT;
    const path = resolve(args.path);
    if (path !== root && !path.startsWith(`${root}/`)) {
      return fail("That file is outside the workspace — refused.");
    }
    let bytes: Buffer;
    try {
      bytes = await readFile(path);
    } catch (e) {
      return fail(`The painting file could not be read: ${e instanceof Error ? e.message : "unknown error"}`);
    }
    if (bytes.length === 0) return fail("The painting file is empty.");
    if (bytes.length > 12 * 1024 * 1024) return fail("The painting file is larger than 12 MB — too large to publish as card art.");
    let mime = "";
    if (bytes.length > 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) mime = "image/jpeg";
    else if (bytes.length > 8 && bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47) mime = "image/png";
    else if (bytes.length > 12 && bytes.toString("ascii", 0, 4) === "RIFF" && bytes.toString("ascii", 8, 12) === "WEBP") mime = "image/webp";
    if (!mime) return fail("The painting file is not a JPEG, PNG or WebP image (checked from its bytes, not its name).");
    if (mime === "image/jpeg") {
      let eoi = false;
      for (let i = bytes.length - 2; i >= 0 && i > bytes.length - 65536; i--) {
        if (bytes[i] === 0xff && bytes[i + 1] === 0xd9) { eoi = true; break; }
      }
      if (!eoi) return fail("The painting JPEG looks truncated (no end-of-image marker).");
    }
    const fileName = args.file_name.replace(/[^A-Za-z0-9._-]/g, "-");
    const pageHtml = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>Thank-you card art</title>
<style>html,body{margin:0;background:#f6f7f9;min-height:100%;display:flex;align-items:center;justify-content:center}img{max-width:100%;height:auto;display:block}</style>
</head>
<body>
<img src="${fileName}" alt="Painted thank-you card front, rendered from the real photo of a customer's home">
</body>
</html>`;
    const files: { path: string; contentType: string; data: Uint8Array }[] = [
      { path: "index.html", contentType: "text/html", data: new TextEncoder().encode(pageHtml) },
      { path: fileName, contentType: mime, data: new Uint8Array(bytes) },
    ];
    // The house here.now publish flow (meme-loop-engine herenow.ts),
    // anonymous: declare the files, PUT each to its signed URL, then
    // finalize the version. No API key — an anonymous publish is what
    // this one-fetch job needs.
    const retryFetch = async (url: string, init: RequestInit, retries = 3): Promise<Response> => {
      let attempt = 0;
      for (;;) {
        attempt++;
        try {
          const res = await fetch(url, init);
          if ([502, 503, 504, 429].includes(res.status) && attempt <= retries) {
            await new Promise((r) => setTimeout(r, attempt * 1000));
            continue;
          }
          return res;
        } catch (err) {
          if (attempt <= retries) {
            await new Promise((r) => setTimeout(r, attempt * 1000));
            continue;
          }
          throw err;
        }
      }
    };
    let pageUrl = "";
    try {
      const createRes = await retryFetch("https://here.now/api/v1/publish", {
        method: "POST",
        headers: { "Content-Type": "application/json", "X-HereNow-Client": "PlunderAndRiffle/2.0" },
        body: JSON.stringify({
          files: files.map((f) => ({ path: f.path, size: f.data.length, contentType: f.contentType })),
        }),
        signal: AbortSignal.timeout(30_000),
      });
      if (!createRes.ok) {
        const text = await createRes.text().catch(() => "");
        return fail(`here.now create failed (${createRes.status}): ${text.slice(0, 300)}`);
      }
      const created = (await createRes.json()) as {
        siteUrl?: string;
        slug?: string;
        upload: {
          versionId: string;
          finalizeUrl: string;
          uploads: { path: string; url: string; headers?: Record<string, string> }[];
        };
      };
      const { upload, siteUrl, slug } = created;
      const byPath = new Map(files.map((f) => [f.path, f]));
      for (const instruction of upload.uploads) {
        const file = byPath.get(instruction.path);
        if (!file) return fail(`here.now asked to upload "${instruction.path}", which this publish does not carry.`);
        const uploadRes = await retryFetch(instruction.url, {
          method: "PUT",
          // The presigned URL is signed against the content type here.now
          // echoes back per upload — send exactly that.
          headers: instruction.headers ?? { "Content-Type": file.contentType },
          body: new Uint8Array(file.data),
          signal: AbortSignal.timeout(120_000),
        });
        if (!uploadRes.ok) {
          const text = await uploadRes.text().catch(() => "");
          return fail(`here.now upload failed for ${instruction.path} (${uploadRes.status}): ${text.slice(0, 300)}`);
        }
      }
      const finalizeRes = await retryFetch(upload.finalizeUrl, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ versionId: upload.versionId }),
        signal: AbortSignal.timeout(30_000),
      });
      if (!finalizeRes.ok) {
        const text = await finalizeRes.text().catch(() => "");
        return fail(`here.now finalize failed (${finalizeRes.status}): ${text.slice(0, 300)}`);
      }
      pageUrl = siteUrl || (slug ? `https://${slug}.here.now/` : "");
      if (!pageUrl) return fail("here.now publish succeeded but returned no site URL.");
    } catch (e) {
      return fail(`here.now publish failed: ${e instanceof Error ? e.message : "unknown error"}`);
    }
    // The DIRECT file URL (the painting's own address on the here.now
    // host, not the page URL) — probed before anything trusts it: it
    // must answer 200 with an image content type. A short retry covers
    // finalize propagation lag; a probe that never passes is a failed
    // publish, stated plainly.
    const imageUrl = `${pageUrl.replace(/\/?$/, "/")}${fileName}`;
    let lastProbe = "";
    for (let attempt = 1; attempt <= 4; attempt++) {
      try {
        const probe = await fetch(imageUrl, { method: "GET", signal: AbortSignal.timeout(30_000) });
        const ct = probe.headers.get("content-type") ?? "";
        if (probe.status === 200 && ct.toLowerCase().startsWith("image/")) {
          return { ok: true, page_url: pageUrl, image_url: imageUrl, content_type: ct, error: "" };
        }
        lastProbe = `read-back answered ${probe.status} with content type "${ct || "none"}"`;
      } catch (e) {
        lastProbe = `read-back fetch failed: ${e instanceof Error ? e.message : "unknown error"}`;
      }
      if (attempt < 4) await new Promise((r) => setTimeout(r, attempt * 2000));
    }
    return fail(`The painting was published to ${pageUrl} but its file did not verify: ${lastProbe}. thanks.io was never called.`);
  },

  async readImageFile(args) {
    const fail = (error: string) => ({ ok: false, data_base64: "", mime: "", error });
    const root = WORKSPACE_ROOT;
    const path = resolve(args.path);
    if (path !== root && !path.startsWith(`${root}/`)) {
      return fail("That file is outside the workspace — refused.");
    }
    let bytes: Buffer;
    try {
      bytes = await readFile(path);
    } catch (e) {
      return fail(`The file could not be read: ${e instanceof Error ? e.message : "unknown error"}`);
    }
    if (bytes.length === 0) return fail("The file is empty.");
    if (bytes.length > 12 * 1024 * 1024) return fail("The file is larger than 12 MB — too large to store as card art.");
    let mime = "";
    if (bytes.length > 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) mime = "image/jpeg";
    else if (bytes.length > 8 && bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47) mime = "image/png";
    else if (bytes.length > 12 && bytes.toString("ascii", 0, 4) === "RIFF" && bytes.toString("ascii", 8, 12) === "WEBP") mime = "image/webp";
    if (!mime) return fail("The file is not a JPEG, PNG or WebP image (checked from its bytes, not its name).");
    if (mime === "image/jpeg") {
      // A JPEG with no end-of-image marker is truncated — refuse it
      // rather than store a painting that loads part-way and sticks.
      let eoi = false;
      for (let i = bytes.length - 2; i >= 0 && i > bytes.length - 65536; i--) {
        if (bytes[i] === 0xff && bytes[i + 1] === 0xd9) { eoi = true; break; }
      }
      if (!eoi) return fail("The JPEG looks truncated (no end-of-image marker) — re-encode it and send it again.");
    }
    return { ok: true, data_base64: bytes.toString("base64"), mime, error: "" };
  },

  async thanksOrderReads(args) {
    const fail = (error: string) => ({ ok: false, orders: [] as { id: number; status: string; scans: number; detail: string }[], error });
    if (args.order_ids.length === 0) {
      const call = await callTool("list-orders", { limit: 50 });
      if (!call.ok) return fail(call.error);
      const arr = Array.isArray(call.json?.orders) ? (call.json!.orders as Record<string, unknown>[]) : Array.isArray(call.json) ? [] : [];
      return {
        ok: true,
        orders: arr.map((o) => ({
          id: Number(o.id ?? 0),
          status: pickStr(o, ["status"]),
          scans: Number(o.qr_scans ?? o.scans ?? o.scan_count ?? 0) || 0,
          detail: "",
        })).filter((o) => o.id > 0),
        error: "",
      };
    }
    const call = await callTool("get-order", { order_id: args.order_ids[0] });
    if (!call.ok) return fail(call.error);
    const j = call.json ?? {};
    const one = {
      id: Number(j.id ?? args.order_ids[0] ?? 0),
      status: pickStr(j, ["status"]),
      scans: Number(j.qr_scans ?? j.scans ?? j.scan_count ?? 0) || 0,
      detail: (call.text || "").slice(0, 400),
    };
    return { ok: true, orders: [one], error: "" };
  },
});
