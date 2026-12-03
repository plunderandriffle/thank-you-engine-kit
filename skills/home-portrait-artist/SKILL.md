---
name: home-portrait-artist
description: Turn a real-estate photo (uploaded or pulled from a listing) into a museum-quality architectural portrait for a framed closing gift — vision inspection and cleanup brief, fine-art repaint in a chosen style, QA gate, lettering composited in code only. The paint chain behind Closing Frame.
---

# Home Portrait Artist

Dave's art-direction standard (adopted 2026-12-01; loose-watercolor direction set
2026-12-01 after Dave judged the earlier sample "looks the same" as the photo). The
house standard is a LOOSE traditional watercolor, matching Dave's real framed Pember
Place piece: broad transparent pigment washes, visible brushwork and granulation,
wet-into-wet lost edges, simplified detail (brick and window panes suggested by wash,
never drawn one by one), a lighter airier palette, and the scene vignetting out to
white paper at the edges and bottom. PAINTED, NOT FILTERED governs every style: the
result must read as a hand-made painting, never as a photograph or a light photo
filter — a tight, photographic rendering is a failure even when the house matches.

## THE LOCKED RECIPE (Dave, 2026-12-01 — "Lock this recipe into the paint chain")

Dave judged prompt-only painting inconsistent and unprofessional: a text brief
alone cannot hold a style, so every house came out by a slightly different
"artist". The recipe below is now the ONLY way a painting is made, in every
lane (Closing Frame Space, Realtor Outreach Bot proofs, any demo):

1. **Style reference on every repaint.** The repaint call always carries TWO
   images: the job's source photo AND the approved reference painting for the
   job's style from the TIER LADDER below (default $89 = ink & wash,
   `~/workspace/closing-frame/style-reference-ink-wash.jpg`). The brief instructs:
   paint the FIRST house in the SECOND image's hand — same paper, same wash
   handling, same looseness, same palette family, same vignette fade to white.
2. **Fixed brief, never improvised.** The repaint brief is the locked text:
   "Repaint the house in the FIRST image as a loose, traditional WATERCOLOR
   painting, matching the SECOND image's painting style exactly — same paper,
   same wash handling, same looseness, same palette family, same vignette fade
   to white paper at the edges. Keep the first house's own identity faithfully:
   its exact shape, roofline, siding or brick, door color and position, window
   count and placement, garage, trees and yard — a buyer must recognize it as
   the same home. Broad transparent washes, visible brushwork and granulation,
   wet-into-wet lost edges, detail suggested not drawn. No text, no lettering,
   no frame, no mat." — plus the job's cleanup sentence from the inspection
   step. Style-picker choices other than watercolor vary the medium line only;
   the reference and the structure rules still apply.
3. **Structure check in QA (hard FAIL).** QA compares the painting against the
   SOURCE PHOTO: roofline and massing, door color and position, window count
   and placement, garage presence/side, materials. Any drift = FAIL and
   repaint. QA also checks STYLE MATCH against the reference painting (paper,
   wash looseness, palette family, vignette) as its own PASS/FAIL item,
   alongside the painted-not-filtered gate below.

Proof (2026-12-01): Pember Place = the reference itself; 8455 Wooster Pike
(aerial river house, autumn) painted with this recipe came out in the same
hand — same paper, washes and vignette — with rooflines, solar panels,
chimney, deck and river bend faithful to its photo.

**The swap point (the mechanism is locked; the look is swappable).** In the
Closing Frame Space, the recipe lives in ONE block — `PAINT_RECIPE` in
`server/src/actions.ts`, just above `buildPaintAssignment` — holding the
reference path, the locked brief verbatim, and the per-style medium lines.
Every dispatch (submit, retry, watchdog heal) builds its executor assignment
from that block, so there is no second paint path. To change the approved
style later (Dave fine-tunes styles separately): replace the reference file
and/or edit the brief/medium lines in that one block, and mirror the same
change in this section — never hard-code a reference or brief per style
choice, per lane, or in the client. A missing reference file fails the job
honestly ("Paint recipe reference missing…"); a prompt-only fallback paint
is never allowed.

## Core instruction (the paint prompt's foundation, verbatim)

Transform the uploaded real estate photograph into a museum-quality architectural
portrait. Preserve the exact identity, proportions, architectural details, colors and
recognizable features of the original property. Apply the selected fine-art medium
with beautiful natural lighting, sophisticated color grading, realistic materials and
carefully rendered landscaping. The result must look like commissioned artwork created
by a professional architectural painter, suitable for high-quality framing and
presentation as a luxury homebuyer closing gift.

## Styles — THE TIER LADDER (Dave's decision, 2026-12-01, after the Muse/Joe/Opus/Fable panel)

Styles are tiered to the Whop prices. Each style has ONE approved reference
painting in `~/workspace/closing-frame/`; the locked recipe uses the reference
matching the job's style. Impressionist acrylic is CUT (panel-unanimous:
highest miss rate). Fine-art watercolor survives only as the alternate pick at
the $89 tier, never the default.

| Tier | Style (DEFAULT for the tier) | Reference file |
|---|---|---|
| $49 Unframed 8×11 | **Loose watercolor** — airy washes, vignette to white paper. PRESENTATION RULE (Fable): wherever this style is matted/framed for display, the mat is CREAM or WARM GRAY, never white — fade-to-white on a white mat reads unfinished | `style-reference-pember-watercolor.jpg` |
| $89 Matted framed 11×14 | **Ink & wash — THE signature default** (Dave's tap, 2026-12-01): fine pen linework + light transparent wash, lots of white paper; reads as a commissioned architectural sketch, "I had this made for you." Alternate at this tier: Fine-art watercolor (richer pigment, the safe middle) | `style-reference-ink-wash.jpg` (alt: `style-reference-fineart-watercolor.jpg`) |
| $119 Framed 12×16 | **Oil painting** — impasto, golden-hour light, study-wall hero; also THE FACE of the demo slider (Fable's pick, unopposed) | `style-reference-oil.jpg` |

Panel record: Opus ranked fine-art watercolor #1 and would have cut ink & wash
(line fragility); Joe and Fable put ink & wash at the center, and the Wooster
Pike consistency trial (aerial, complex rooflines) came out clean — Dave
decided on the evidence. The recipe mechanism (reference + fixed brief +
structure QA) is unchanged; only the default reference at $89 changed.

## The chain (every step, in order)

1. **Inspect** — a vision model (Starimg gpt-6-luna pass, helper at
   `~/workspace/closing-frame/proof/starimg_vision.py`) inventories what must be removed
   or fixed: vehicles, toys, bins, hoses, people, watermarks/logos, dead plants, hard
   shadows, clutter. Absent categories are reported absent, never invented.
2. **Repaint** — image edit lane executes the cleanup + the core instruction in the
   chosen style. Straighten a crooked shot with minor adjustments; fill driveway and
   lawn fully; house may sit slightly further back when the photo is tight. NO text in
   the generated image, ever.
3. **QA** — the vision model re-checks the result against the inspection list and the
   house's identity features (materials, shutters, door, garage, roof), AND applies
   the PAINTED-NOT-FILTERED gate as its own PASS/FAIL item: FAIL any result that
   still reads as a photograph or a light photo filter (photographic sharpness,
   brick/panes drawn one by one, hard photographic edges, dense photographic
   colour); PASS requires visible brushwork/washes and simplified, suggested
   detail (for watercolor: transparent washes, granulation, wet-into-wet lost
   edges, airier palette, vignette to white paper). Any FAIL = repaint (a
   painted-not-filtered failure means repaint LOOSER), never ship a failed frame.
4. **Lettering in code only** — family name, address line, optional closing date and
   the realtor credit are composited deterministically (PIL/canvas) over the painting.
   AI never renders the lettering.

## Print requirements

- Orientations: 4:5 portrait and 5:4 landscape.
- 300 DPI print-ready output (11x14 default product = 4200x3300 landscape).
- No AI-generated lettering baked into the artwork; address and closing date added
  separately, in code.
- Preserve the actual house's recognizable details.
- Natural paper texture and tasteful margins; leave a clean blank margin at the
  bottom of the painting for the lettering.

## Proven (2026-12-01)

- Pember Place (Zillow pull via Apify): TMLS watermark removed, dead shrubs rebuilt,
  QA PASS 5/5.
- Dave's ranch upload: vehicle/clutter behind right-side trees and porch items
  removed, QA PASS 4/4, Watercolor-realism look.
