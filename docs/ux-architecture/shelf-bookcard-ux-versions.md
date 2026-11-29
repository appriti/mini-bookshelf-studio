# Bookshelf Studio — Shelf & Book Card UX Architecture (3 Test Versions)

**Interactive Companion Prototype:** [`./shelf-bookcard-prototypes.html`](./shelf-bookcard-prototypes.html) (open directly in Chrome/Edge to test all three versions side-by-side)

---

## Design System Anchor: Print Studio & Workshop Continuity

All three structures extend the design tokens (`src/styles/tokens.css`), plain-English vocabulary (`src/utils/bookGeometry.ts`), and neurodivergent-friendly patterns established in **Print Studio** (*Sheet-Anchored Print Desk*) and **Workshop** (*Cozy Craft Bench*):

- **Shared Visual Grammar:** Warm linen canvas (`#F6F2E9`), paper cards (`#FFFDF9`), terracotta primary CTAs (`#B85D3B` / `#F2E2DA`), sage readiness & completion cues (`#5E7261` / `#EDF3EE`), editorial serif headings (`Fraunces`), UI sans (`Plus Jakarta Sans`), mono catalog stamps (`IBM Plex Mono`), and 44–48px Android thumb-zone targets.
- **Proven Print Studio Patterns:** Plain-English sizing (`Thin` / `Regular` / `Thick`, never raw mm), sheet-capacity labels (`8-Sticker Sheet`, `10-Sticker Sheet`, `4×6 Card`), the **"Grab from your jar"** blank tally (`PrintStudioScreen.tsx`), session **"Checked ✓"** proofing pills, miniature color-matched **Spine + Cover** previews, the `pinnedTop` + `stickyFooter` `BottomSheet` editor (`SpineCustomizerSheet.tsx`), auto-expiring mode toggles (60s idle auto-exit from `LetterSlotGrid.tsx`), and the docked **"Did your sheet print cleanly?"** post-print confirmation card (`PrintStudioScreen.tsx`).
- **Proven Workshop Patterns:** Calm single-row readiness strip vs. terracotta live-activity hero (`WorkshopScreen.tsx`), sage-bordered **"Recommended for Your Books"** primary action card (`RestockPlateGrid.tsx`), single-line **"My Book Style"** summary bar (`Assorted Sizes · Favorite Quote · Tap-to-Open NFC` → `Customize ›`), and the tactile safety-check confirmation modal with autofocused `Cancel` (`BuildPlateSafetyModal.tsx`).
- **Current Friction Resolved Across All 3 Versions:** Replaces raw jargon on the Shelf & Book Card (`12.4mm`, `Brick`, `Queued`, `Tap NFC`, `"Reprint"` shown on unprinted books in `VintageLibraryCard.tsx`) with unified, forgetting-proof craft guidance.

### Target Audience & Core UX Rules
- **Primary Audience:** Busy, crafty moms (ages 40–45) with ADHD who skim text, tap impulsively, get distracted mid-flow, and have zero independent 3D-printer expertise.
- **Progressive Disclosure:** Hide advanced or secondary options behind clean, optional reveals while keeping the happy-path print flow effortless.
- **Interruption Recovery:** Make current progress, selected book state, and print readiness unmistakable at a glance.
- **Forgetting-Proof Guardrails:** Safe defaults, obvious back/undo paths, and clear "what happens next" previews before committing to a print action.

---

## Version 1 — Guided Step-Reveal Card (*Serene Shelf + Craft Checklist Book Card*)

> **Core Mental Model:** Keep the **Shelf** a calm, single-purpose trophy bookcase with zero multi-select stress. Turn each **Book Card** into a forgiving, step-by-step craft recipe that remembers exactly where she left off when interrupted.

### Print Studio & Workshop Continuity
- **Workshop Calm Status Strip on Shelf:** Replaces the buried bottom ghost banner in `SpineShelfView.tsx` with Workshop's top readiness strip—showing either a calm sage *"All books shelved ✓"* or a warm terracotta *"3 books waiting for covers • 6 spots open on your 8-Sticker Sheet"*.
- **Workshop Featured-Step Card on Book Card:** Reuses Workshop's sage-bordered hero card pattern (`RestockPlateGrid.tsx`) to highlight **only the single next physical step** for that book, while future steps stay collapsed inside `.studio-accordion` (`<details>`) containers (`tokens.css`).
- **Print Studio Proofing & Confirmation Mechanics:** Step 1 opens `SpineCustomizerSheet` (`FlatWrapPreview` + 4-swatch `Spine Color`) to earn the sage **"Checked ✓"** badge; Step 2 embeds the **"Grab from your jar"** blank cue and Print Studio's docked **"Did your sheet print cleanly?"** verification bar.
- **Workshop Safety Guardrail:** Direct single-book prints (e.g., 4×6 Card or Print Now) reuse `BuildPlateSafetyModal`'s tactile *"Yes, my paper is loaded sticky side up"* checkbox gate with `Cancel` autofocused.

### Shelf Architecture
- **Visual Structure:**
  - **Sticky Header (`ShelfHeader.tsx`):** Title (`My Shelf`), compact Year pills (`2026 · 2025 · All`), 3-tab view switcher (`Spines` / `Covers` / `Calendar`), and Print Studio's circular search-toggle button (shows a terracotta dot when a query is active).
  - **Top Readiness Strip (1 compact row):** Shows live count of unfinished books + open spots on the active sheet (`4 waiting for covers · 6 open spots`), plus a quiet `Arrange` toggle (with Print Studio's 60-second idle auto-exit so she never gets stuck in reorder mode after answering a text).
- **Card Density & Scannability:**
  - **Spine Shelf:** Uncluttered wooden ledges; **shelved** books are solid full-color spines, **waiting-to-print** books are soft dashed ghost spines with a terracotta dot, and **printed / waiting for NFC** books have a sage ring dot.
  - **Cover Grid:** Airy 2-column grid matching `PrintQueueStrip.tsx`. Each card shows cover art, 2-line serif title, author, plain size pill (`Regular`), and a single unmistakable plain-English status pill: **`Needs Wrap`** (terracotta), **`Ready to Pair`** (sage tint), or **`Shelved ✓`** (solid sage).
- **Sorting/Filtering Cues:** Collapsible drawer (hidden until Search/Filter icon is tapped) with `All` / `Needs Wrap` / `Ready to Pair` / `Shelved` chips and `Newest` / `5★ First` / `A–Z` sort.
- **Tap Behavior:** Tapping *any* book spine or cover always opens its **Book Card**. Tapping the top Readiness Strip jumps to Print Studio's sheet desk. The floating terracotta `+ Add Book` FAB opens `QuickAddSheet`.

### Book Card & End-to-End Print Flow
While `status !== 'shelved'`, the **3-Step Craft Checklist** sits directly beneath the 3D Mini Book Hero; once `status === 'shelved'`, the checklist collapses to a single celebratory sage pill (`Made & Shelved ✓ — Need a reprint?`) and promotes **Quotes, Rating & Reading Notes** to the top.

1. **Arrival & Orientation (Interruption Recovery):**
   - Top bar: `← Back to Shelf` + plain-English progress stamp (`Step 1 of 3 • Check Wrap`).
   - Hero: 3D angled miniature book preview (`BookCoverArt` + convex `SpineTitleText`) + title, author, and plain blank cue (`Regular blank`).
2. **Step 1 — Check Your Wrap *(Expanded first; collapses to green ✓ once inspected)*:**
   - Shows a compact `FlatWrapPreview` thumbnail and 1-line reassurance (*"Auto-matched spine color & back quote from your Book Style"*).
   - Primary button: **`Check or Edit Wrap`** → opens `SpineCustomizerSheet`. On `Save & Done`, stamps `Checked ✓` and smoothly reveals Step 2.
   - Impulsive skip affordance: quiet link **`Looks good as-is → Continue to Print`** marks the book checked and advances to Step 2.
3. **Step 2 — Print Sticker Cover *(Revealed once Step 1 is checked)*:**
   - **Physical Prep Line:** *"Grab from your jar: **1 Regular blank**"*
   - **What Happens Next Preview:** Shows the next paper spot (`Spot #3 of 8 on your 8-Sticker Sheet` or `4×6 Card`) with orientation cue (*"Feed top edge first · Sticky side up"*).
   - **Two Clear Paths:**
     - Primary CTA: **`Add to Sheet (X/6)`** → adds to Print Studio's sheet, with a direct **`Open Print Sheet →`** link.
     - Secondary CTA: **`Print Now`** → opens a centered safety dialog (*"Yes, my paper is loaded sticky side up"* checkbox → `Send to Printer`).
   - **Post-Print Verification:** Docked Print Studio sage card: *"Did your sheet print cleanly?"* → **`Yes, Mark Printed`** | **`Didn't Print`**.
4. **Step 3 — Wrap Blank & Shelve *(Revealed when `status === 'printed'`)*:**
   - Plain 2-line physical craft cue: *"Peel sticker, line up the spine crease, and wrap your Regular blank."*
   - Primary sage CTA: **`Tap NFC / Put on Shelf ✓`**.
5. **Secondary / Reading Journal Disclosure:**
   - Rating strip, Goodreads review, `QuotesScratchpad`, and `Remove book` sit inside clean `.studio-accordion` sections below the checklist.
6. **Error & Back-Out Handling:**
   - **Printer offline / error:** Docked terracotta alert preserving the checked state: *"Printer didn't complete this sheet"* with **`Save Print File Instead`** and **`Keep Sheet`**.
   - **Mid-flow exit / distraction:** Completed steps persist in `StudioContext` (`checkedBookIds`, `selectedPrintIds`, `book.status`).
   - **Undo:** Tapping any completed step header expands a *"Move back to Step 2"* link, and status jumps fire an undoable toast.

### Trade-Offs for Testing
- **Optimizes for:** Lowest visual overwhelm on the Shelf; crystal-clear mental model for beginners (wrap → print → peel → NFC); zero ambiguity when returning after an interruption.
- **Test Panel Probes:**
  - *Batch Fatigue:* When prepping 6–8 books for an `8-Sticker Sheet`, does opening each Book Card individually feel tedious compared to batch-picking on the Shelf?
  - *Skip Friction:* Do confident moms understand they can tap *"Looks good as-is →"* on Step 1, or do they feel forced to open `SpineCustomizerSheet` for every book?
  - *Journal Discovery:* When a book is still unprinted, do users still find `QuotesScratchpad` easily if they want to add a favorite quote *before* printing the back cover?

---

## Version 2 — Split-Context Quick-Prep (*Scannable Shelf + Persistent Print Studio Dock*)

> **Core Mental Model:** Eliminate tab-switching amnesia ("Wait, which books did I just pick?") by anchoring Print Studio's **live sheet dock** directly onto a scannable Shelf, while turning the **Book Card** into a contextual slide-up sheet so her place on the Shelf never disappears.

### Print Studio & Workshop Continuity
- **Print Studio Status Tabs & 2-Column Picker Pattern:** Imports `PrintQueueStrip.tsx`'s exact segmented status bar (`Waiting` / `Printed` / `Shelved`), `✨ Fill Open Spots` pill, `Clear` pill, and collapsible search/year/sort drawer directly into Shelf Prep context.
- **Print Studio Live Sheet & Action Bar Dock:** Docks a condensed version of `LetterSlotGrid.tsx` + `PrintActionBar.tsx` above `BottomNav`. Expanding the dock reveals the physical sheet grid, `PaperModePill`, `Mark Peeled` (with 60s/distraction auto-exit), **"Grab from your jar"** tally, and docked **"Did your sheet print cleanly?"** verification card.
- **Print Studio `Prev / Next` Sheet Proofing:** Tapping any staged cover thumbnail in the dock launches `SpineCustomizerSheet` without losing Shelf scroll position.
- **Workshop `BottomSheet` Discipline:** Keeps secondary views inside `BottomSheet` modals over the primary workspace so spatial memory stays intact.

### Shelf Architecture
- **Visual Structure (3 Horizontal Zones):**
  1. **Compact Sticky Header:** Title (`My Shelf`), clickable `PaperModePill` (`8-Sticker ▾`), and circular Search toggle.
  2. **Status & View Bar:** 3-segment status tabs (`Waiting (4)` | `Printed (2)` | `Shelved (4)`). On `Waiting`, reveals **`X of Y spots filled`** + **`✨ Fill Open Spots`** + **`Clear`**.
  3. **Scrollable Book Canvas + Persistent Contextual Print Dock (pinned above `BottomNav`):**
     - *Collapsed state:* Mini Spine + Cover chips, `X of Y spots • 8-Sticker`, `"Jar: 2 Regular"`, and terracotta pill **`Review & Print (X) ▲`**.
     - *Expanded state:* Full interactive `LetterSlotGrid` / `Card4x6Preview`, `Mark Peeled` toggle, `Print Sheet (X)` + `Save File`, and docked `"Did your sheet print cleanly?"` verification inside the dock.
- **Card Density & Tap Behavior:**
  - On `Waiting`: 2-column Cover Grid where tapping the **cover/checkbox** stages/unstages the book on the sheet, and tapping **`Book Card ›`** opens the slide-up Contextual Book Card Sheet.
  - On `Printed`: List of covers waiting for NFC with bulk `Mark All Shelved`.
  - On `Shelved`: Defaults to wooden Spine ledges (or toggleable Cover Grid).

### Book Card & End-to-End Print Flow
Runs in **Contextual Slide-Up Sheet Mode** (`BottomSheet` with `pinnedTop` + `stickyFooter`) over the dimmed Shelf:

1. **Select & Stage on Shelf:** Tap 2–4 covers (or `✨ Fill Open Spots`); mini thumbnails appear immediately in the bottom **Print Dock**.
2. **Inspect Individual Book Card (Without Losing Place):** Tap `Book Card ›` to open the slide-up sheet:
   - **Header:** Mini Spine+Cover pair + title/author + plain blank size.
   - **2 Tabs:** `Wrap & Print` (`FlatWrapPreview`, 4 instant spine color swatches, `Full Spine / Back / Front Editor ›`, and `Tap NFC / Mark Shelved` when printed) and `Notes & Quotes` (Goodreads note + interactive quote input).
   - **Footer:** `On Sheet ✓ (Remove)` / `+ Stage on Sheet` + `Done`.
3. **Batch Proof & Print from Dock:** Expand `Review & Print (X) ▲`, optionally run `Mark Peeled` for half-used sheets, and tap `Print Sheet (X)` → opens the safety check `<dialog>` → dispatches print.
4. **Post-Print Confirmation & Recovery:** Docked sage card (`Did your sheet print cleanly?` → `Yes, Mark Printed` | `Didn't Print`) or terracotta error recovery (`Save Print File Instead`) lives directly inside the dock.

### Trade-Offs for Testing
- **Optimizes for:** Zero context-loss between browsing and batching; fastest workflow for printing 4–10 covers at once on Avery/PLS504 sheets; keeps the Shelf feeling like an active craft desk.
- **Test Panel Probes:**
  - *Split-Tap Confusion:* On the `Waiting` tab, do impulsive tappers accidentally select a book for print when they meant to open its Book Card (or vice versa)?
  - *Vertical Viewport Real Estate:* On smaller Android screens (360×740px), does the combination of Sticky Header + Status Tabs + Persistent Print Dock + `BottomNav` feel cramped vertically?
  - *Tab Redundancy:* With Print Studio's dock living on the Shelf, does the separate `Print Studio` bottom-nav tab feel duplicative?

---

## Version 3 — Smart-Default Express Flow (*Auto-Prepped Express Lane + Pre-Flight Guardrail*)

> **Core Mental Model:** Designed for impulsive tappers who finish a Kindle book at 10 PM and want a miniature cover printed in 2–3 taps—relying on Workshop's **My Book Style** smart defaults so every book arrives pre-styled and ready to print, guarded by a single unmistakable pre-flight check before ink hits paper.

### Print Studio & Workshop Continuity
- **Workshop "Recommended for Your Books" Hero Card:** Mirrors `RestockPlateGrid.tsx`'s top featured card directly at the top of the Shelf: a sage-bordered **"Auto-Styled • Ready to Print"** card that auto-fills open slots using her active paper format and `My Book Style` defaults.
- **Workshop "My Book Style" Summary Pill:** Reuses `WorkshopScreen.tsx`'s compact summary bar inside every Book Card (`Regular blank · Favorite Quote · 8-Sticker` → `Tweak ›`), hiding secondary customization behind a single optional reveal.
- **Workshop `BuildPlateSafetyModal` Pre-Flight Gate:** Pairs every express print tap with a single-screen **"Quick Check Before Ink"** `<dialog>` (`Not Yet` autofocused, tactile *"Yes, my paper is loaded sticky side up"* checkbox, `"Grab from your jar"` tally).
- **Print Studio Docked Post-Print Check & Undo Toasts:** Uses the exact *"Did your sheet print cleanly?"* verification card and non-destructive error fallback (`Save Print File Instead`).

### Shelf Architecture
- **Visual Structure (Action-First Hierarchy):**
  1. **Minimal Header:** `My Shelf`, `Spines` / `Covers` toggle, and Search icon.
  2. **Smart-Default Express Hero Card *(Shown whenever ≥1 book is Waiting)*:**
     - Badge: **`Auto-Styled • Ready to Print`** + paper capacity (`8-Sticker (6 open)`).
     - Overlapping miniature **Spine + Cover** thumbnails + plain-English tally (`4 covers → 8-Sticker` · `Grab: 1 Regular • 2 Thin • 1 Thick`).
     - Full-width terracotta CTA: **`Print Next 4 Covers`** + quiet link: **`Customize Sheet Spots in Print Studio ›`**.
  3. **1-Tap Horizontal Filter Chips:** `All` · `Ready` · `Needs NFC` · `Shelved`.
  4. **Clean Visual Shelf Below:** Shelved books show zero badges; unprinted books show a single calm pill (`Ready` or `Wrap & Pair`).

### Book Card & End-to-End Print Flow
1. **Above-the-Fold Express Book Card:** 3D Mini Book hero, 1-tap half-star rating pills, and Workshop-style **`Wrap Style (Auto-Matched)`** summary bar (`Tweak ›` opens `SpineCustomizerSheet` only if desired).
2. **Reading Notes & Quotes:** Cleanly presented right below the Smart-Default bar so the Book Card feels like a cozy reading journal first.
3. **Sticky Thumb-Zone Express Bar:** 1-line *"What happens next"* caption (*"Prints on Spot #3 of 8-Sticker • Grab 1 Regular blank"*) + **`Print This Cover Now`** (or **`Tap NFC / Put on Shelf ✓`** if already printed).
4. **The Forgetting-Proof "Quick Check Before Ink" Pre-Flight `<dialog>`:**
   - Shows clickable Spine+Cover glance strip (tapping any tile tweaks its wrap), `"Grab from your jar"` tally, orientation cue (`↑ Feed top edge first · Sticky side up`), 48px tactile checkbox (`Yes, my paper is loaded sticky side up`), autofocused `Not Yet` safe cancel button, and terracotta `Send to Printer`.
5. **Dispatch, Confirmation & Escape Hatch:**
   - Immediately anchors Print Studio's docked sage card (`Did your sheet print cleanly?`) or terracotta error recovery (`Save Print File Instead`).
   - Manual status override (`Waiting` / `Printed` / `Shelved`) is safely tucked inside a `.studio-accordion` (`More Options`) so impulsive tappers can't flip status accidentally while scrolling.

### Trade-Offs for Testing
- **Optimizes for:** Absolute minimum cognitive load and fewest taps (2–3 taps from Shelf open to printing); prevents decision paralysis by trusting Workshop's `My Book Style` defaults; protects impulsive tappers with a single unmissable physical pre-flight check.
- **Test Panel Probes:**
  - *Trust in Auto-Defaults:* Do crafty moms trust the auto-matched spine color and back quote enough to hit `Print Next 4 Covers`, or do they feel anxious wasting expensive Avery sticker paper without inspecting each wrap first?
  - *Pre-Flight Habituation:* Does the single *"Yes, my sheet is loaded"* checkbox stay protective over weeks of use, or do impulsive users start blind-tapping it without checking peeled slots on partially used sheets?
  - *Partial-Sheet Blind Spot:* If she has a half-used Avery sheet with peeled slots, is `Customize Sheet Spots in Print Studio ›` prominent enough on the Express Hero to remind her to run `Mark Peeled` first?

---

## Side-by-Side Comparison Matrix

| Dimension | Version 1: Guided Step-Reveal | Version 2: Split-Context Quick-Prep | Version 3: Smart-Default Express |
| :--- | :--- | :--- | :--- |
| **Shelf Role** | Calm trophy bookcase + top readiness strip | Active scannable prep desk + persistent bottom Print Dock | Visual shelf + top auto-packed *"Next Sheet Ready"* hero |
| **Book Card Role** | Full-page progressive **3-step craft checklist** | Contextual **BottomSheet** over Shelf (never loses scroll) | Pre-styled **Express Card** + collapsed `My Book Style` summary |
| **Primary Print Studio Borrow** | `Checked ✓` proofing, jar tally, docked post-print check | Status tabs, `Fill Open Spots`, live `LetterSlotGrid` dock, `Prev/Next` | Orientation cue, jar tally, docked post-print check, error recovery |
| **Primary Workshop Borrow** | Calm status strip, featured next-step card, `.studio-accordion` | `BottomSheet`-first spatial continuity, `PaperModePill` | *"Recommended"* hero card, `My Book Style` summary bar, `BuildPlateSafetyModal` |
| **Taps: Shelf → Print (1 Book)** | 4–5 taps (Guided) | 3–4 taps (Contextual) | **2–3 taps** (Express + Pre-flight) |
| **Taps: Shelf → Print (4-Book Batch)** | 8+ taps (Book-by-book) | **3–4 taps** (`Fill Open Spots` → Dock → Print) | **2 taps** (Express Hero → Pre-flight) |
| **Interruption Recovery Strength** | **Highest** (explicit Step 1/2/3 state per book) | **High** (persistent dock shows staged books anywhere on Shelf) | **Medium-High** (Express Hero always re-surfaces next batch) |
| **Best User Archetype to Test With** | Anxious first-timer who wants step-by-step handholding | Weekend batch-crafter printing 6–10 books per Avery sheet | Busy weeknight mom printing 1–2 covers right after finishing a read |

### Recommended Usability Test Script Scenarios
1. **The Interruption Test:** Mid-way through prepping 3 books, simulate a 2-minute distraction (switch to Messages / lock Android phone), then ask: *"Where were you, and which plastic blanks do you need to grab?"*
2. **The Half-Used Sticker Sheet Test:** Hand testers a physical Avery sheet with 2 stickers already peeled off (`Spots 1–2` used) and observe which UI version prevents printing ink onto empty wax backing.
3. **The Impulsive Late-Night Add Test:** Have testers add a brand-new book via `+ Add Book` and immediately try to print it—measuring accidental mis-taps, undo confidence, and whether they notice *"Feed top edge first"*.
