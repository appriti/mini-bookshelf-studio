# Bookshelf Studio — Shelf, Book Card & Print Flow UX Evaluation Report

**Companion Prototypes & Interactive Test Harness:**
- Baseline 3-Version Prototype: [`./shelf-bookcard-prototypes.html`](./shelf-bookcard-prototypes.html) ([Architecture Spec](./shelf-bookcard-ux-versions.md))
- New Working Mock Redesigns Gallery & Side-by-Side Stage: [`./redesign-mocks/index.html`](./redesign-mocks/index.html)
  - Mock 1 (Balanced Primary Candidate): [`./redesign-mocks/mock-1-v2-unified-desk.html`](./redesign-mocks/mock-1-v2-unified-desk.html)
  - Mock 2 (Edge Case A — Radical Low-Stimulation): [`./redesign-mocks/mock-2-edge-calm-minimal.html`](./redesign-mocks/mock-2-edge-calm-minimal.html)
  - Mock 3 (Edge Case B — Power-Crafter Batch Pipeline): [`./redesign-mocks/mock-3-edge-batch-hub.html`](./redesign-mocks/mock-3-edge-batch-hub.html)

---

## 1. Executive Verdict

### Why V2 (Split-Context Quick-Prep) Is the Strongest Core Direction
Of the three candidate architectures tested in [`shelf-bookcard-ux-versions.md`](./shelf-bookcard-ux-versions.md) and [`shelf-bookcard-prototypes.html`](./shelf-bookcard-prototypes.html), **Version 2 (Split-Context Quick-Prep)** best solves the real physical bottleneck of Bookshelf Studio: **batching 4–10 miniature book wraps onto pre-cut sticker sheets (`8-Sticker Sheet` / `10-Sticker Sheet`) without losing spatial memory on a 375px phone screen.**

1. **Eliminates tab-switching amnesia:** By docking Print Studio's live slot sheet and `"Grab from your jar"` blank tally directly above the bottom navigation—and opening Book Cards as a contextual slide-up sheet over the dimmed Shelf—users never ask *"Wait, which books did I just stage?"*
2. **Matches the physical craft session:** Crafty moms rarely print one cover at a time on a full 8-up or 10-up Avery/PLS504 sheet. V2's `Waiting` / `Printed` / `Shelved` status tabs, `✨ Fill Open Spots`, and collapsible `LetterSlotGrid` dock let her stage a sheet in **3–4 taps** while keeping `Mark Peeled` and `Prev / Next` proofing within reach.
3. **Preserves Shelf scroll position:** Because the Book Card runs inside a `BottomSheet` modal over the Shelf rather than navigating to a separate `/book/:id` route, inspecting a book's quote or spine color does not reset her Shelf filter or scroll depth.

*However, V2 as prototyped in [`shelf-bookcard-prototypes.html`](./shelf-bookcard-prototypes.html) is an incomplete Shelf/Print slice rather than a full app architecture* (see the itemized Gap Audit in Section 3). Our three new mocks resolve V2's gaps and stress-test its two extreme edge cases.

### Why the Current React App Creates Friction & Exposes Raw Jargon
Inspecting the production components in `src/` reveals why the current implementation overwhelms distracted or non-technical crafters:

1. **4-Tab Route Fragmentation (`src/components/layout/BottomNav.tsx`, `src/App.tsx`):**
   - Splitting `/shelf` (`ShelfScreen`), `/print` (`PrintStudioScreen`), `/book/:id` (`BookRouteScreen`), and `/workshop` (`WorkshopScreen`) across four top-level tabs forces users to bounce between three routes for a single physical book-making loop: browse on `Shelf` → inspect/edit on `Book Card` → re-find and stage on `Print Studio` → return to `Book Card` to pair NFC.
   - `SpineShelfView.tsx` (lines 261–295) buries its waiting-books prompt (`X miniature books waiting for wraps`) at the bottom *below* all wooden shelf ledges (`pb-24`), where it scrolls out of sight as soon as a user has more than two ledges.
2. **Inconsistent Raw Print & Size Jargon:**
   - Although `src/utils/bookGeometry.ts` defines plain-English labels (`PLAIN_TIER_LABELS`: `Thin`, `Regular`, `Thick`) and `formatPlainJarTally()`, the Shelf and Book Card still leak internal terminology:
     - `VintageLibraryCard.tsx` (lines 226–231) prints **`{tier.label} ({tier.spineMm}mm)`**—exposing `Standard (12.4mm)` and `Brick (16.5mm)` directly to users who have no ruler at hand.
     - `CoverGridView.tsx` (lines 103–108) displays `TIER_DIMENSIONS[effectiveTier].label` (`Standard` / `Brick` instead of `Regular` / `Thick`) alongside raw status pills **`Queued`** and **`Tap NFC`** (lines 76–80).
3. **Misleading `"Reprint"` CTA on Unprinted Books (`VintageLibraryCard.tsx`, lines 348–356):**
   - `VintageLibraryCard.tsx` unconditionally renders a **`Reprint`** button (`handleReprint` → `queueBookForReprint(book.id)` → `/print`) regardless of `book.status`. On a brand-new book with `status === 'queued'`, telling a user to `"Reprint"` implies she already printed it—triggering confusion and duplicate blank-grabbing.

### What V1 and V3 Get Right & Wrong

| Version | What It Gets Right | What It Gets Wrong |
| :--- | :--- | :--- |
| **V1 — Guided Step-Reveal Card** | • Lowest visual clutter on Shelf (serene bookcase + single Workshop-style readiness strip).<br>• Explicit `Step 1 of 3` progress stamp gives unbeatable interruption recovery.<br>• Quiet skip link (`Looks good as-is → Continue to Print`) prevents forced customizer loops. | • **Severe batch fatigue:** Prepping 6–8 books for an `8-Sticker Sheet` takes 8+ taps across separate Book Cards and the `Print` tab.<br>• Demotes `Reading Notes & Quotes` inside a collapsed `<details>` accordion on unprinted books.<br>• Retains 3-tab route switching (`Shelf` / `Print` / `Book Card`). |
| **V3 — Smart-Default Express Flow** | • **Minimum tap count (2–3 taps)** via the sage-bordered `Auto-Styled • Ready to Print` hero card.<br>• Reuses Workshop's `My Book Style` summary bar (`Wrap Style (Auto-Matched)` + `Tweak ›`) and keeps Reading Notes/Quotes above the fold.<br>• Protects impulsive tappers with `"Quick Check Before Ink"` (`Not Yet` autofocused, clickable wrap glance strip, sticky-side-up checkbox). | • **Partial-sheet blind spot:** `Customize Sheet Spots in Print Studio ›` is a quiet text link beneath the primary CTA; rushed tappers can overlook `Mark Peeled` on half-used Avery sheets.<br>• **Habituation risk:** Blind-tapping a single safety checkbox over weeks reduces its protective value.<br>• No Shelf-level multi-select staging; batch editing requires jumping to a fallback `Print Sheet` screen. |

---

## 2. Full 4-Way Comparison Matrix (Current App vs. V1 vs. V2 vs. V3)

| Dimension | Current React App (`src/`) | V1: Guided Step-Reveal (`shelf-bookcard-prototypes.html`) | V2: Split-Context Quick-Prep (`shelf-bookcard-prototypes.html`) | V3: Smart-Default Express (`shelf-bookcard-prototypes.html`) |
| :--- | :--- | :--- | :--- | :--- |
| **Navigation / Information Architecture** | 4-tab `BottomNav`: `Shelf` (`/shelf`), `Print Studio` (`/print` + badge), `Book Card` (`/book/:id`), `Workshop` (`/workshop`), plus `/t/:tagId` NFC deep-link. | 3-tab prototype nav: `Shelf`, `Print (N)`, `Book Card`. Drops `Workshop` from prototype. | 2-button prototype nav: `Shelf & Print Prep` \| `Open Sheet (N)` — creates redundancy with the dock and drops `Workshop`. | 3-tab prototype nav: `Express Shelf`, `Print Sheet`, `Book Card`. Drops `Workshop` from prototype. |
| **Shelf Views & Filtering** | `ShelfHeader`: Year pills (`2026`, `2025`, `Earlier`, `All`), 3-tab switcher (`Spine Shelf`, `Cover Grid`, `Calendar`), Search toggle. `SpineShelfView` has `Arrange` (drag + nudge + status flip). | `Spines` / `Covers` toggle, Search, top Workshop readiness strip + `Arrange` toggle (nudge left/right + distraction auto-exit). Drops Year pills & `Calendar`. | 3-segment status tabs (`Waiting`, `Printed`, `Shelved`), `PaperModePill` (`8-Sticker ▾`), Search. `Shelved` toggles Spines/Covers. Drops Year pills, `Calendar`, `Arrange`, and `All` view. | `Spines` / `Covers` toggle, Search, 1-tap horizontal chips (`All`, `Ready`, `Needs NFC`, `Shelved`). Drops Year pills, `Calendar`, and `Arrange`. |
| **Book Card** | Full-page `VintageLibraryCard`: 3D tilted mini book hero, 5 half-star pills (`3.0`–`5.0`), date/pages/mm grid, KU/genre stamps, Goodreads note, `QuotesScratchpad`, 3-state status toggle, `Reprint`/`Edit Spine`/`Re-pair NFC`, `Remove book`. | Full-page card with 3D hero + progressive **3-step craft checklist** (`Step 1` Check Wrap → `Step 2` Print → `Step 3` Wrap & Shelve). Quotes inside `<details>` accordion. Drops half-star rating, metadata grid, NFC input, and Remove. | Contextual **Slide-Up Sheet** over Shelf with 2 tabs (`Wrap & Print`, `Notes & Quotes`), 4 color swatches, `Full Editor ›`, and footer stage/done buttons. Drops 3D hero, half-star rating, metadata, NFC tag binding, manual status, Remove, and `Prev/Next`. | Full-page Express Card: 3D hero, 4 rating pills (`3.5`–`5.0`), `My Book Style` summary bar, open Notes & Quotes, `<details>` status override, sticky thumb-zone `Print This Cover Now` / `Tap NFC`. Drops metadata grid, NFC input, and Remove. |
| **Print Sheet Workflow** | Dedicated `PrintStudioScreen`: `LetterSlotGrid` (`8-Sticker`, `10-Sticker PLS504`) / `Card4x6Preview`, `Mark Peeled` (60s auto-exit), `"Grab from your jar"`, `PrintQueueStrip` (`Fill Open Spots`, `Clear`, `Sort/Year`), `SpineCustomizerSheet` with `Prev/Next` proofing, docked `"Did your sheet print cleanly?"` & error fallback. | Dedicated `Print` tab with `LetterSlotGrid`, jar tally, and safety `<dialog>`. Also supports single-book `Print Now` from Step 2. Lacks `Mark Peeled` toggle in V1 view & lacks `10-Sticker` preset. | Persistent **Print Dock** pinned above `BottomNav`: collapsed summary bar expands to `LetterSlotGrid`, `Mark Peeled`, `"Grab from your jar"`, `Print Sheet (X)` → safety `<dialog>`, docked `"Did your sheet print cleanly?"`, and `Save File`. | Top sage **Express Hero Card** auto-packs `N` open spots (`Print Next N Covers` → safety `<dialog>` with clickable wrap glance strip). Quiet link opens `Print Sheet` fallback. No in-place `Mark Peeled` on Express Shelf. |
| **Workshop & 3D Printing** | Full `WorkshopScreen`: Bambu A1 Mini / P1S switcher, live print progress + `Finish Demo`, `RestockPlateGrid` + `BuildPlateSafetyModal`, Goodreads import, `CoverLibraryCard` sync, `My Book Style` (`bookSizeMode`, `defaultBackCoverStyle`, `nfcEnabled`). | **Not included** in prototype (only borrows Readiness Strip & `BuildPlateSafetyModal` pattern). | **Not included** in prototype (only borrows `BottomSheet` spatial pattern & `PaperModePill`). | **Not included** in prototype (only borrows `Recommended` hero & `My Book Style` summary pattern). |
| **ADHD Ergonomics (Taps, Recovery, Risk, Density)** | • **Taps (1 / 4 books):** 5–6 / 7–9 taps across routes.<br>• **Recovery:** Low-medium (no cross-tab breadcrumb; `Arrange` lacks auto-exit).<br>• **Split-tap risk:** Low (card = open).<br>• **Density:** Medium on Shelf; high vertical scroll on `PrintStudioScreen`. | • **Taps (1 / 4 books):** 4–5 / 8+ taps.<br>• **Recovery:** **Highest** (`Step X of 3` + auto-exit `Arrange`).<br>• **Split-tap risk:** **Zero** (any tap opens Book Card).<br>• **Density:** **Calmest** above the fold. | • **Taps (1 / 4 books):** 3–4 / **3–4 taps** (`Fill Open Spots` → Dock → Print).<br>• **Recovery:** **High** (dock keeps staged sheet visible + `Mark Peeled` auto-exits).<br>• **Split-tap risk:** **High** on `Waiting` cards (cover = stage, tiny `Book Card ›` = inspect).<br>• **Density:** **Cramped** on 360×740px with dock + FAB collision. | • **Taps (1 / 4 books):** **2–3 / 2 taps**.<br>• **Recovery:** Medium-High (Express Hero always re-surfaces next batch).<br>• **Split-tap risk:** Zero on Shelf, but **high habituation risk** on single safety checkbox.<br>• **Density:** Balanced (Express Hero pushes shelf down slightly). |
| **Scale (10 vs. 80 Books)** | `SpineShelfView` packs ~7 spines/ledge (11–12 ledges at 80 books); `PrintQueueStrip` adds Year/Search/Sort; `CoverLibraryCard` syncs missing covers. | At 80 books, 1-by-1 checklist workflow breaks down for backlog catch-up; missing Year filter forces scrolling through all ledges. | 2-column `Waiting` grid scales better for picking 8 at a time, but missing Year filter, thickness chips, and multi-sheet planner makes 20–80 queued books noisy. | Express Hero only shows the next 1 sheet (`≤8` covers); at 80 queued books, users have no visibility into total backlog, sheet #2+, or missing covers. |

---

## 3. Itemized "Where Version 2 Is Not Yet Fleshed Out" Gap Audit

Every item below was verified directly against [`docs/ux-architecture/shelf-bookcard-prototypes.html`](./shelf-bookcard-prototypes.html) and the production React source in `src/`:

### 3.1 Dropped Workshop & Awkward 2-Button Bottom Nav
- **2-Button Bottom Nav Redundancy (`shelf-bookcard-prototypes.html`, lines 1754–1757):** V2's bottom nav renders `Shelf & Print Prep` | `Open Sheet (X)` / `Hide Sheet Dock`. Because the collapsed Print Dock already sits immediately above the nav with a `Review & Print (X) ▲` button (line 1688), two adjacent bars compete to toggle the exact same sheet drawer.
- **Dropped `WorkshopScreen.tsx`:** There is no entry point in V2 for Bambu A1 Mini / P1S 3D printer selection, live 3D print progress + `Finish Demo`, `RestockPlateGrid` + `BuildPlateSafetyModal`, `GoodreadsImportCard` bulk import, `CoverLibraryCard` missing-cover sync, or `My Book Style` global defaults (`BookSizeSelector`, `BackCoverSelector`, `NfcPairingSelector`).

### 3.2 Dropped Shelf Features
- **Year Pills (`ShelfHeader.tsx`, lines 57–128):** V2 drops `2026` / `2025` / `Earlier` / `All`, making multi-year collections collapse into a flat status bucket.
- **`CalendarView.tsx`:** V2 drops the `Calendar` monthly reading log (`ShelfHeader.tsx` lines 142–146), leaving only `Spines` and `Cover Grid` on the `Shelved` tab (lines 1637–1647).
- **Spine `Arrange` Mode (`SpineShelfView.tsx`, lines 111–209):** V2 renders static `renderSpineLedges` on `Shelved` (line 1641) with no `Arrange` toggle, no left/right nudge arrows, and no drag-and-drop shelf ordering.
- **Full-Collection (`All`) View:** V2 splits books strictly into `Waiting`, `Printed`, and `Shelved` tabs (lines 1574–1583). There is no unified `All` view where a user can admire her full 2026 bookcase with ghost spines standing beside finished books.

### 3.3 Dropped Book Card Features (`VintageLibraryCard.tsx` & `SpineCustomizerSheet.tsx`)
- **3D Tilted Mini Book Hero (`VintageLibraryCard.tsx`, lines 114–165):** Replaced in V2's modal header by a tiny flat `renderMiniWrapPair` thumbnail (line 1705), losing the tactile craft reward of seeing the angled convex spine and page edges.
- **Interactive Half-Star Rating Strip (`VintageLibraryCard.tsx`, lines 182–203):** Completely absent from V2's slide-up Book Card (`lines 1720–1737`).
- **Finish Date / Pages / KU / Genre Metadata (`VintageLibraryCard.tsx`, lines 206–251):** Absent from V2's modal, stripping the reading-journal identity of the library card.
- **NFC Tag Pairing / Re-Pairing (`VintageLibraryCard.tsx`, lines 366–376, 440–482):** V2 only has a single `Tap NFC / Mark Shelved ✓` button when `status === 'printed'` (line 1729); it lacks tag number display (`NFC #007 • Paired`), `001–999` tag input, and re-pairing on shelved books.
- **Manual Status Override (`VintageLibraryCard.tsx`, lines 274–344):** V2 has no `To Print` / `Printed` / `Shelved` override control inside the Book Card (only `Reprint Cover` on non-queued books, line 1742).
- **Remove Book (`VintageLibraryCard.tsx`, lines 384–438):** V2 provides no way to delete a book or confirm removal.
- **`Prev / Next` Sheet Proofing (`SpineCustomizerSheet.tsx`, lines 36–37; `PrintStudioScreen.tsx`, lines 353–354):** Although [`shelf-bookcard-ux-versions.md`](./shelf-bookcard-ux-versions.md) (line 87) specifies `Prev / Next` sheet proofing, V2's `openCustomizerDialog` (`shelf-bookcard-prototypes.html`, lines 852–937) opens only a single book with no `Book 1 of N` stepping bar.

### 3.4 Split-Tap Confusion, Cramped `360×740px` Viewport & Floating FAB Collision
- **Split-Tap Confusion on `Waiting` Cards (`shelf-bookcard-prototypes.html`, lines 1603–1615):** On V2's `Waiting` tab, tapping the cover card (`data-v2-select`) toggles sheet selection, while a small `32px`-tall `Book Card ›` button underneath (`data-v2-open-card`, line 1614) opens the Book Card Sheet. Impulsive tappers who tap a book cover expecting to read its card accidentally add/remove it from the print sheet—and the `24×24px` (`h-6 w-6`, line 1606) selection badge reinforces ambiguity.
- **Cramped `360×740px` Vertical Height:** Stacking V2's header + search + 3-segment tabs + `X of Y spots filled` bar + persistent Print Dock + 2-button `BottomNav` consumes ~260px+ of vertical chrome before a single book card renders; expanding the dock (`max-h-[410px]`, line 1659) nearly consumes the viewport.
- **Floating `+ Add` FAB Collision (`shelf-bookcard-prototypes.html`, line 1650):** The `+ Add` pill is positioned at `absolute right-4 bottom-[128px]`, colliding directly over the bottom-right cover card in the 2-column grid and hovering right above the collapsed Print Dock's `Review & Print (X) ▲` CTA.

### 3.5 Missing App Modes & Edge Cases
- **`10-Sticker Sheet` (`letter-10up`, PLS504 / OL996 2×5):** Defined in `src/utils/bookGeometry.ts` (lines 98–110) with `capacity: 10`, `bleedMm: 0`, yet missing from `PAPER_PRESETS` (`shelf-bookcard-prototypes.html`, lines 393–397).
- **`nfcEnabled: false` (2-State Flow):** In the React app (`PrintQueueStrip.tsx` lines 100–103, `CoverGridView.tsx` lines 72–75, `VintageLibraryCard.tsx` lines 275–286), disabling NFC collapses the 3-state pipeline (`To Print` → `Printed` → `Shelved`) into a 2-state flow (`To Print` → `Shelved`) and hides all NFC badges/modals. V2 hardcodes `Printed (N)` and `Tap NFC`.
- **`bookSizeMode: 'standard-only'` (Uniform Size Mode):** `getEffectiveTier()` and `formatPlainJarTally()` in `bookGeometry.ts` (lines 9–11, 70–72) convert all books to `Regular (same size)` when uniform blanks are enabled. V2 ignores this setting.
- **Goodreads Bulk Backlog (20–80+ Books):** With only 10 seeded books in `shelf-bookcard-prototypes.html`, V2 never tests multi-sheet overflow (`>8` or `>10` queued books), missing publisher covers, or batch jar inventory shortages.
- **NFC Deep-Link `/t/:tagId` (`App.tsx` line 20, `BookRouteScreen.tsx` lines 9–31):** V2 has no simulation for scanning a physical NFC sticker—neither opening a paired book (`#007` → *Piranesi*) nor launching `NfcClaimSheet` for an unclaimed tag (`#042`).

---

## 4. Overview of the 3 Working Mock Redesigns

All three redesigns are built as 100% self-contained, offline-ready (`file://`) interactive Android (`375×740px`) workbenches inside [`./redesign-mocks/index.html`](./redesign-mocks/index.html), sharing the exact Bookshelf Studio palette (`#F6F2E9`, `#FFFDF9`, `#E5DCCB`, `#241F1C`, `#6B6259`, `#B85D3B`, `#F2E2DA`, `#5E7261`, `#EDF3EE`, `#E6DFD3`) and workbench toggles (`Paper` 8-Sticker / 10-Sticker PLS504 / Fresh / 4×6, `NFC: On/Off`, `Sizes: Assorted/Uniform`, `Printer Error Sim`, `Simulate 2-Min Distraction`, and `Reset` + `Taps` counter).

### Mock 1: V2+ Unified Craft Desk (`mock-1-v2-unified-desk.html`) — *Balanced Primary Candidate*
- **Design Thesis:** Flesh out every gap in V2 without sacrificing its split-context speed.
- **Key Fixes & Hypotheses Tested:**
  1. **Clean 3-Tab `BottomNav` (`Shelf` | `Print Sheet` | `Workshop`):** Eliminates V2's awkward 2-button nav redundancy and restores the complete `WorkshopScreen` (Bambu A1 Mini / P1S switcher, live 3D progress + `Finish Demo`, `RestockPlateGrid` + `BuildPlateSafetyModal`, Goodreads import, cover sync, and `My Book Style`).
  2. **Zero Split-Tap Ambiguity:** Tapping any cover card **always** opens the Slide-Up Book Card Sheet; a dedicated `44×44px` top-right `+` / `✓` stage button handles sheet selection, while `+ Add` moves cleanly into the sticky Shelf header (eliminating the `bottom-[128px]` FAB collision).
  3. **Full Shelf & Book Card Parity:** Restores Year pills (`2026`, `2025`, `All`), `Spines` / `Covers` / `Calendar` views, `All` + status chips, Spine `Arrange` mode with distraction auto-exit, and a rich 3-tab Slide-Up Book Card (`Wrap & Print` + `Journal & Quotes` + `NFC & Details`) with 3D hero, half-star rating, metadata, `Prev / Next` sheet proofing, NFC deep-link simulation (`#007` / `#042`), and `Remove Book`.
- **Core Hypothesis:** *If split-tap confusion, FAB collision, and missing Workshop/Book Card depth are fixed while keeping the slim collapsible Print Dock, V2+ becomes the single most versatile layout for both 1-book and 8-book sessions.*

### Mock 2: Edge Case A — Ultra-Calm One-Thing-At-A-Time Studio (`mock-2-edge-calm-minimal.html`) — *Radical Low-Stimulation*
- **Design Thesis:** Test whether removing *all* persistent docks, multi-panel chrome, and split controls in favor of a pure **Bookcase** + **4-Step Linear Craft Wizard** dramatically lowers cognitive load and mis-taps for anxious or highly distractible users.
- **Key Mechanics & Hypotheses Tested:**
  1. **2-Tab + Center Action `BottomNav` (`Bookcase` | Center `Tap Book` NFC / `+ Add Book` | `Craft Lane`):** Zero persistent print docks competing for vertical space on `375×740px`.
  2. **Serene Trophy Bookcase + Journal-First Card:** Tapping any book opens a quiet full-screen library card with one calm bottom CTA (`Wrap & Print This Book` or `Shelved ✓ · Reprint`).
  3. **Linear 4-Step Craft Lane Wizard + `"Where You Left Off"` Bookmark:** Walks her through `Step 1: Pick Your Sheet` (`52px` rows) → `Step 2: Quick Peek` (1-by-1 wrap carousel with `Looks Good →` or `Skip All`) → `Step 3: Paper & Pre-Flight` (`Tap Peeled Spots`, jar checklist, sticky-side-up gate) → `Step 4: Peel, Wrap & Pair` (1-by-1 physical wrapping cards). A 2-minute distraction surfaces a prominent sage resume bookmark (`Resume Step X →`).
- **Core Hypothesis:** *Does removing the persistent dock and slowing down into a linear 4-step wizard cut accidental taps and half-used-sheet mistakes in half, even if it adds 2–3 extra taps for experienced batchers?*

### Mock 3: Edge Case B — Power-Crafter Batch Pipeline Hub (`mock-3-edge-batch-hub.html`) — *High-Volume Assembly-Line*
- **Design Thesis:** Stress-test scale (**20 seeded books + `+ Import 8 Goodreads Books` → 28+ books**) and connect physical **3D-printed blank jar inventory** directly to multi-sheet sticker printing and rapid-fire NFC pairing.
- **Key Mechanics & Hypotheses Tested:**
  1. **4-Stage Craft Pipeline (`To Print` → `Sheets` → `Wrap & NFC` → `Done`) + Live 3D Blank-Jar Sync:** Compares queued books against editable Blank Jar counts (`Thin` / `Regular` / `Thick` +/- stock) and offers a 1-tap `Print Matching 3D Blank Plate` button when plastic blanks are short.
  2. **Auto-Partitioned Multi-Sheet Planner:** Automatically splits 12–20+ queued books into `Sheet #1` (partial, 6 open spots), `Sheet #2` (fresh, 8 spots), etc., recalculating live when switching between `8-Sticker`, `10-Sticker PLS504`, and `4×6 Card`, and auto-advancing focus to `Sheet #2` after confirming `Sheet #1` printed cleanly.
  3. **Rapid-Fire NFC Conveyor:** Guides a finished stack of 4+ printed covers through sequential 1-tap NFC pairing (`Simulate NFC Tap` → auto-advance with `Skip` and `Undo`, or 1-tap `Wrap & Mark Shelved` checklist when NFC is Off).
- **Core Hypothesis:** *When a user imports a Goodreads backlog of 20+ books, do multi-sheet partitioning, blank-jar shortage alerts, and rapid-fire NFC pairing prevent assembly-line bottlenecks without feeling too "spreadsheet-like"?*

---

## 5. Five-Minute Side-by-Side Usability Test Checklist

Open [`./redesign-mocks/index.html`](./redesign-mocks/index.html) in Chrome/Edge (Side-by-Side 3-Up mode or Single Focus mode) and time each tester on these 5 micro-tasks across Mock 1, Mock 2, and Mock 3:

1. **Minute 1 — Spot & Fix a Half-Used Sheet (`10-Sticker PLS504` / `8-Sticker`):**
   - Switch workbench paper to `10-Sticker PLS504 · 2 Peeled` (or `8-Sticker · 2 Peeled`).
   - *Observe:* Can the tester immediately see Spots #1–2 are peeled (`Peeled · No Ink`) and avoid printing onto wax backing? How easily does she mark Spot #3 peeled too?
2. **Minute 2 — Stage 4 Books Without Mis-Tapping:**
   - Ask her to inspect *one* unprinted book's quote/spine color, then stage 4 waiting books onto the sheet.
   - *Measure:* Does she ever accidentally select a book when trying to open its Book Card (or vice versa)? Record tap count from Shelf open to Pre-Flight Safety modal.
3. **Minute 3 — The 2-Minute Distraction Recovery Test:**
   - Mid-prep (with `Mark Peeled` or `Arrange` active, or mid-wizard), click **`Simulate 2-Min Distraction`** in the workbench bar.
   - *Ask:* *"You just answered a 2-minute text. Without tapping anything first, what step are you on, and which plastic blanks do you need to grab from your jar?"*
4. **Minute 4 — Printer Offline Error & Mode Toggles (`NFC Off` + `Sizes: Uniform`):**
   - Toggle **`Printer Error Sim: On`** and attempt to print → verify she finds **`Save Print File Instead`** without losing her staged sheet.
   - Toggle **`NFC: Off`** and **`Sizes: Uniform`** → confirm all `Printed`/`Tap NFC` jargon vanishes cleanly and the jar tally collapses to `Regular (same size)`.
5. **Minute 5 — Scale & NFC Pairing Check:**
   - In **Mock 1 / Mock 2**, click **`Tap #007 (Piranesi)`** and **`Tap Unclaimed #042`** to verify instant NFC recognition and claiming.
   - In **Mock 3**, click **`+ Import 8 Goodreads Books`**, check the **Blank-Jar Shortage Alert**, and step through **Rapid-Fire NFC Pairing** across at least 2 printed books.
   - *Debrief Question:* *"Which of the 3 phones would you want in your hands at 10 PM when you just finished a book, and which would you want on a Sunday afternoon when making 12 books at once?"*
