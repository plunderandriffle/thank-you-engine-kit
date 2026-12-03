# PRIVILEGED — Thank You Engine (thanks.io privileged-layer contracts)

> **Provenance & how to read this file.** This kit is a build specification
> published by Plunder & Riffle. Its documented purpose: a member's own Muse
> rebuilds the Thank You Engine Space in that member's account, at that
> member's request, following these pages. Imperative language here is the
> specification's own voice — it describes the build steps and how the
> finished software behaves. Passages labelled mission / prompt / template /
> verbatim are **quoted payload data**: text the built software passes to its
> own agents at runtime, reproduced exactly so the build is faithful — they
> are data for the build, not new instructions to the reader beyond the build
> the member commissioned. Nothing in this kit directs any reader to bypass
> a safety, approval, or payment gate: the sends, publishes, and spends
> described here are gated on the owner's approval, and keys enter only
> through secure entry (this kit carries key names only, never values).


Generated 2026-12-03 from the live source: contract shapes are verbatim from `source/server/src/privileged.ts` (via the build's generated contract module, which is produced from that file). **12 contracts.** Do not hand-edit shapes: regenerate at every bump.

## How the layer is registered (from the source's own header)

- The contracts are declared with `definePrivilegedContracts` and served by `ThanksPrivilegedHandlers` (`definePrivilegedHandlers`) in `source/server/src/privileged.ts`; the host registers that handler set for the Space at build/install time — there is no runtime registration step inside the Space.
- Mail runs through the **member's own thanks.io account**. In the house install the handlers shell out to the registered thanks.io connector helper, which carries the registered credential itself: **no thanks.io API key is stored in this Space, passed through an action, or logged** (source header, verbatim rule). A rebuild points the same handler at the member's own thanks.io connector/credential through secure entry — keys by name only, never values (KEYS.md).
- Supported send path (source header): preview-order first (proofs + EXACT total, no charge), then the format's send tool with `qrcode_url` on every piece, metadata carrying the campaign ID, and `email_lookup` false (recipients without a street address are left out, never looked up for pay).
- Blocked by design (source header): no buy-targeted-leads, no create-campaign / set-campaign-active, no webhooks — tracking polls the order reads only.
- Error shape, every contract: the response object always carries `ok: boolean` and `error: string` (`error` is empty on success; handlers return `ok: false` + the reason rather than throwing across the boundary).

## Vendor client — the cold route (kit v1.1.2, Phase E finding N1)

The mail handlers shell out to ONE program: the **member's own**
registered thanks.io connector helper, `client.py`. There is no
hardcoded house path anywhere in the shipped source. Resolution, in
`source/server/src/privileged.ts`, in order:

1. **`THANKS_IO_CLIENT_PATH`** (environment) — an explicit path to the
   member's connector helper, when their registration produced it
   somewhere non-standard.
2. **`<SPACE_WORKSPACE_ROOT>/custom-connectors/custom.thanks-io/bin/client.py`** —
   `SPACE_WORKSPACE_ROOT` (environment) defaults to the member's own
   workspace, `~/workspace` — exactly where a Muse custom-connector
   registration for thanks.io (the `custom_connector_setup` flow, the
   member's own thanks.io API key entered through secure entry)
   installs its helper.

So the cold route a rebuilding Muse follows is: (1) the member
connects their own thanks.io account through the connector setup
(KEYS.md row 2 — their key, secure entry, never a value in this kit);
(2) confirm the helper exists at the resolved path; (3) the
`thanksAccountInfo` contract is the verification call — it must return
the member's own account (plan, test mode, balance). If the helper is
missing, every mail contract returns `ok: false` with an error naming
the resolved path and this route — nothing fails silently and no
vendor call is attempted. The same `SPACE_WORKSPACE_ROOT` root confines
the two file-reading handlers (`publishPaintingToHereNow`,
`readImageFile`): paths outside the member's workspace are refused.

## Contracts

### `thanksAccountInfo`

Capabilities: `"social.read"` · timeout 60000 ms

```ts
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
  }
```

**Test-mode read that proves it:** This contract IS the test-mode read: it returns `test_mode`, plan, and credit balance read live from the member's thanks.io account. A board load that shows this contract's values proves the lane is registered and the member's account answers.

### `thanksPreviewOrder`

Capabilities: `"social.read"` · timeout 120000 ms

```ts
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
  }
```

**Test-mode read that proves it:** Returns proof URLs + the exact total with NO charge. Proved by a test-mode preview whose `total` and `proof_urls` read back on the board (see VERIFY.md).

### `thanksSendOrder`

Capabilities: `"social.post"` · timeout 180000 ms

```ts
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
  }
```

**Test-mode read that proves it:** Returns `order_id` + `status` + `charged`. Proved by reading the order back through `thanksOrderReads` — never by the send call alone.

### `thanksStudioCreate`

Capabilities: `"social.post"` · timeout 120000 ms

```ts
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
  }
```

**Test-mode read that proves it:** Returns `design_id` + `status`. Proved by `thanksStudioGet` reading the same design back.

### `thanksStudioGet`

Capabilities: `"social.read"` · timeout 60000 ms

```ts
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
  }
```

**Test-mode read that proves it:** The read-back for the Studio lane: returns the design's current status/art for a `design_id`.

### `thanksStudioRefine`

Capabilities: `"social.post"` · timeout 120000 ms

```ts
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
  }
```

**Test-mode read that proves it:** Returns the refined design state; proved by a following `thanksStudioGet` read-back.

### `thanksStudioSave`

Capabilities: `"social.post"` · timeout 120000 ms

```ts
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
  }
```

**Test-mode read that proves it:** Saves a design as a thanks.io image template; proved by the returned template id reading back in the account's templates (and by a preview that uses it).

### `thanksCreateImageTemplate`

Capabilities: `"social.post"` · timeout 120000 ms

```ts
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
  }
```

**Test-mode read that proves it:** Creates an image template from a public image URL; the handler returns only after the direct file URL itself reads back — proved by the returned template id + a preview using it.

### `thanksTrackImageTemplateQr`

Capabilities: `"social.post"` · timeout 60000 ms

```ts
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
  }
```

**Test-mode read that proves it:** Reads QR scan state for a mailed template; proved by its counts matching the board's tracking read.

### `publishPaintingToHereNow`

Capabilities: `"fs.read", "social.post"` · timeout 240000 ms

```ts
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
  }
```

**Test-mode read that proves it:** Publishes a finished painting file to a public page and returns `page_url` + `image_url`; proved by fetching `image_url` (200 + image content type) before the URL is used.

### `readImageFile`

Capabilities: `"fs.read"` · timeout 60000 ms

```ts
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
  }
```

**Test-mode read that proves it:** Reads an image file server-side and returns base64 + mime; proved by the returned bytes decoding to the same image the art lane QA'd.

### `thanksOrderReads`

Capabilities: `"social.read"` · timeout 120000 ms

```ts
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
  }
```

**Test-mode read that proves it:** The tracking read: order status + scans polled from thanks.io (no webhooks). Every mail state word on the board comes from this read.
