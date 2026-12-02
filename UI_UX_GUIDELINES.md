# UI_UX_GUIDELINES.md — Phase 7: Product Experience & Design System

| Item | Value |
|---|---|
| Status | **Approved (2026-11-25)**: designs and user journey |
| Date | 2026-11-25 |
| Phase | 7 — UI/UX Design |
| Inputs | PRD (journey, roles) · ARCHITECTURE §5, §14 · API_DOCUMENTATION (states, errors) · stakeholder brief: premium enterprise product, a mix of analytics platform, presentation editor and AI productivity tool, not a generic dashboard |
| Mockups | **Design canvas:** https://claude.ai/artifact/6N7unbDXBwEXyMzKpxoQSr: 17 high-fidelity screens plus a design-system board and a states board. Links per screen below. All data is fictitious; slides use a neutral placeholder template until W&H's template is available. |

---

## 1. What we design against

| "Admin dashboard + chatbot" symptom | Why it feels cheap | Our answer |
|---|---|---|
| Left sidebar of nouns leading to CRUD tables | The user operates a database, not a customer meeting | Work is organised around the **opportunity**, with a visible **pipeline**: Sources → Data → Story → Deck → Delivery |
| KPI tiles about the software | Numbers about us, not the customer | Home shows **what needs you** and real slide thumbnails |
| Chat box bolted to the side, long AI paragraphs | AI feels separate and unaccountable | The **Assistant** lives in the editor's right panel and answers with **compact cards tied to the slide**. Changes appear **on the slide as tracked edits**. Refusals are pinned to the element they concern. |
| Generic blue buttons, shadows everywhere, emoji | Template look | Restrained, precise visual language: hairlines, one accent, typography doing the work |
| Spinners, "Processing…" | Waiting on a machine | **Named progress with real counts** and skeletons shaped like the content |
| Error toasts with codes | Blames the user | Plain language, located at the exact cell, slide or element, with the next step |

**Concept: "Precision instrument."** W&H sells precision (µm, m/min, changeover minutes). The product should feel like a well-made instrument: calm surfaces, exact readouts, controls where the hands expect them. **Signature:** provenance you can see. Every number has a teal source underline, a hover lineage card and **Trace mode** (`T`), which labels every value on a slide with its Excel cell.

---

## 2. Experience principles

| # | Principle | Rule of thumb |
|---|---|---|
| E1 | The deal is the workspace | Users open an opportunity, not a "files" page |
| E2 | The slide is the hero | In the editor the slide gets ≥ 60 % of the width |
| E3 | AI acts where you look | Requests are scoped to a selection; results are changes on the canvas |
| E4 | Nothing changes without consent | AI output is always a proposal; per-change accept/reject; undo after accept |
| E5 | Show the source, always | Every number is one hover from its cell; the whole slide is one key (`T`) away |
| E6 | Problems are located | Every warning names a cell, slide or element and offers a fix |
| E7 | Progress is narrated | Named stages with counts; the user can keep working |
| E8 | Keyboard-first, obvious for first-timers | Shortcuts for frequent actions, discoverable in `⌘K` |

---

## 3. Information architecture and navigation

```
Sign in (Microsoft Entra ID)
└─ App header: product mark · Home · Opportunities · Search/⌘K · notifications · profile
   ├─ Home ("My work")
   ├─ Opportunities (list)
   │   └─ Opportunity workspace  — pipeline bar: Sources → Data → Story → Deck → Delivery
   │       ├─ Sources ............ upload + processing
   │       ├─ Data Studio ........ sheet preview + findings  →  Data dictionary (AI analysis)
   │       ├─ Story .............. New presentation (storyline + comparison)  →  Generation progress
   │       ├─ Deck (Editor) ...... thumbnails · slide · right panel [Properties | Assistant | History] · Trace
   │       └─ Delivery ........... pre-flight · export · delivered versions
   ├─ Settings (profile, preferences, notifications, shortcuts, privacy)
   └─ Admin (role-gated, separate header tint): templates, storylines, glossary, users, usage
```

- **Two levels only:** global (header) and opportunity (pipeline bar). No permanent left sidebar of entities.
- The **pipeline bar** shows each stage's status (✓ done · ● in progress · amber ● needs you · ○ not started) with a one-line detail, and lets users jump between stages.
- Breadcrumbs: *Opportunity / Deck / Stage*. Browser back works everywhere; every screen has a URL.

### 3.1 User journey (for approval)

```mermaid
flowchart LR
    A["Sign in"] --> B["Home: what needs me"]
    B --> C["Opportunities"]
    C --> D["New opportunity"]
    D --> E["Upload Excel<br/>(progress narrative)"]
    E --> F["Data Studio<br/>(resolve findings)"]
    F --> G["Data dictionary<br/>(review AI reading, confirm)"]
    G --> H["New presentation<br/>(storyline + compare)"]
    H --> I["Generation progress"]
    I --> J["Editor<br/>(edit · AI proposals · Trace · history)"]
    J --> K["Delivery<br/>(pre-flight, export, download)"]
    J -. "data changed" .-> F
    B -. "proposal ready" .-> J
    B -. "findings" .-> F
```

---

## 4. Screen specifications

Mockup links point to the design canvas (`#artboard-<name>`).

### 4.1 Login and authentication · [mockup](https://claude.ai/artifact/6N7unbDXBwEXyMzKpxoQSr#artboard-Login)
| Aspect | Specification |
|---|---|
| Layout | Split screen: left graphite brand panel (product statement plus a slide fragment with a source card that shows the product's promise); right sign-in column (max 380 px) |
| Components | Product mark, headline, one primary button "Continue with company account", info note about IT-managed access, help and privacy links |
| Interactions | One click starts single sign-on (Entra ID, OIDC + PKCE). Returning users with a valid session skip this screen. |
| Navigation | After sign-in → Home (or the deep link the user originally opened) |
| Responsive | < 1000 px: panels stack, brand panel shrinks to a header band; sign-in stays first in the reading order on phones |
| Hierarchy | 1 · Sign-in button · 2 · headline · 3 · access note |
| States | Not authorised ("Your account isn't set up…"), session expired, IdP unavailable (see States board) |

### 4.2 Main dashboard (Home · "My work") · [mockup](https://claude.ai/artifact/6N7unbDXBwEXyMzKpxoQSr#artboard-Home)
| Aspect | Specification |
|---|---|
| Layout | Global header; centred content (max 1200 px): greeting row with primary action; two columns: **Needs your attention** + **Recent decks** (left, 2fr); **Your opportunities** with pipeline bars (right, 1fr) |
| Components | Attention rows (icon by type: ✦ proposal, ⚠ findings, ↻ data changed), deck cards with **real title-slide thumbnails**, opportunity list with 5-segment pipeline bars |
| Interactions | Each attention row has one action that deep-links to the exact place (proposal, finding, stale slides). Deck card → editor. `⌘K` search. |
| Navigation | Header: Home · Opportunities; notifications; profile → Settings |
| Responsive | < 1100 px: right column moves below; deck grid auto-fills (min 200 px per card); attention rows wrap the action under the text |
| Hierarchy | 1 · Needs your attention · 2 · recent decks · 3 · opportunities. No usage KPIs for sales users. |
| States | Empty (first use, with "Try with demo data"), loading skeletons, nothing-needs-you ("You're all caught up") |

### 4.3 Presentation project listing (Opportunities) · [mockup](https://claude.ai/artifact/6N7unbDXBwEXyMzKpxoQSr#artboard-Projects)
| Aspect | Specification |
|---|---|
| Layout | Title + primary "New presentation"; filter row; full-width table |
| Components | Segmented filter (Mine / Shared with me), stage filter, "Needs attention" toggle, table columns: Opportunity (+ customer), Progress (pipeline bar + stage text), Presentations, Last activity, People, row menu |
| Interactions | Row click → opportunity at its current stage; row menu: rename, share, duplicate, delete (with confirmation). Rows needing attention are tinted amber and say why. |
| Navigation | From header "Opportunities"; to opportunity workspace |
| Responsive | Table scrolls horizontally inside its box below 900 px; on phones it becomes a stacked list (name, stage, last activity) |
| Hierarchy | 1 · opportunity name · 2 · stage/attention · 3 · metadata |
| States | Empty, loading (row skeletons), no results for filter ("No opportunities match. Clear filters") |

### 4.4 Create new presentation · [mockup](https://claude.ai/artifact/6N7unbDXBwEXyMzKpxoQSr#artboard-NewPresentation)
| Aspect | Specification |
|---|---|
| Layout | Focused full-screen flow with close (✕). Left step rail (Data ✓ · Storyline · Machines and metrics · Review); centre choices; right **live outline** of the slides that will be produced |
| Components | Storyline cards (radio) with thumbnail strips and slide count; machine chips (checkbox) with Baseline badge; metric checklist (confidential metrics shown disabled with reason); outline list; Back / **Generate presentation** |
| Interactions | Selecting changes the outline live (e.g. large comparisons split across slides). Generate → Generation progress. Esc/✕ asks to discard only if choices were changed. |
| Navigation | Entered from Opportunities, the pipeline (Story) or after confirming data |
| Responsive | < 1100 px: outline becomes a collapsible summary bar at the bottom; step rail becomes a top stepper |
| Hierarchy | 1 · storyline choice · 2 · what to compare · 3 · outline |
| States | No confirmed data yet → step 1 blocks with a link to Data Studio |

### 4.5 Excel upload (Sources) · [mockup](https://claude.ai/artifact/6N7unbDXBwEXyMzKpxoQSr#artboard-Upload)
| Aspect | Specification |
|---|---|
| Layout | Compact drop zone (large only when no files exist); file list with per-file status; right column "What happens to your file" |
| Components | Drop zone + file picker, file rows with **upload progress bar** (bytes, %, time left, Cancel), **processing narrative** (stored → security check → reading sheets with live counts → checking values → AI reads structure), inline error rows |
| Interactions | Drag & drop or choose; several files at once; cancel during upload; errors give the fix (e.g. remove password) and "Upload again" |
| Navigation | Done → "Review data" → Data Studio; the pipeline shows "Processing 1 of 3" |
| Responsive | Side column moves below; rows wrap actions |
| Hierarchy | 1 · current file progress · 2 · errors needing action · 3 · reassurance column |
| States | Uploading, processing, ready, failed (password-protected, corrupt, too large, wrong type, malware: quarantined) |

### 4.6 Excel data preview (Data Studio) · [mockup](https://claude.ai/artifact/6N7unbDXBwEXyMzKpxoQSr#artboard-DataStudio)
| Aspect | Specification |
|---|---|
| Layout | Sheet area (tabs + virtualised grid) with **findings gutter** marks in the row-number column; right **inspector** (≈ 360 px) for the selected finding |
| Components | Sheet tabs with finding counts; grid that mirrors Excel (letters, numbers, merged headers) but quieter; filter chips (Needs you / Acknowledged / Info); inspector with explanation, interpretation choices (radio), "Where it is used", primary decision button; "Also needs you" list |
| Interactions | Click a finding or a marked cell → inspector; `J`/`K` next/previous; `A` acknowledge; decisions update the pipeline count; hidden/confidential rows shown struck through with a lock |
| Navigation | Continue to Data dictionary (enabled when nothing blocks) |
| Responsive | < 1200 px: inspector becomes a right drawer; < 900 px: grid is read-only with a findings list first |
| Hierarchy | 1 · the cell with the problem · 2 · decision · 3 · remaining findings |
| States | Loading (grid skeleton), no findings ("Nothing needs you in this file"), sheet with no table detected (select a range manually) |

### 4.7 AI data analysis (Data dictionary) · [mockup](https://claude.ai/artifact/6N7unbDXBwEXyMzKpxoQSr#artboard-Analysis)
| Aspect | Specification |
|---|---|
| Layout | AI summary strip (what was read, what it did not do); Machines cards; Metrics table; right column with **questions from the AI** and "After you confirm" |
| Components | Confidence meter (3 bars + word), include checkbox, unit and "better when" selects, items to check first (amber, with reason and "Looks right"), locked confidential row, one-click answer buttons |
| Interactions | Items needing review are sorted first; `Enter` accept, `E` edit. **Confirm data · 24 values** is disabled until checks are done. |
| Navigation | Confirm → New presentation (or back to the deck if this is a data refresh) |
| Responsive | Questions column moves above the table on narrow screens (they block confirmation) |
| Hierarchy | 1 · items to check · 2 · questions · 3 · high-confidence items (collapsed) |
| States | AI unavailable → "Map manually" mode with empty selects; AI still reading → skeleton table with "Reading labels…" |

### 4.8 Presentation generation progress · [mockup](https://claude.ai/artifact/6N7unbDXBwEXyMzKpxoQSr#artboard-Generating)
| Aspect | Specification |
|---|---|
| Layout | Left: title, overall progress bar, **named stages** with counts; right: **slides appear as they are built** (ready / drafting shimmer / waiting) |
| Components | Stage list (done ✓, running ring, waiting), thumbnail grid, Cancel, "Continue in background" |
| Interactions | Leave anytime; a notification and the Home attention list announce completion. Clicking a ready slide opens the editor at that slide once all are done. |
| Navigation | Auto-opens the editor when complete (if the user is still here) |
| Responsive | Columns stack; thumbnails 2-up on tablets |
| Hierarchy | 1 · current stage · 2 · slides appearing · 3 · secondary actions |
| States | AI text skipped (AI unavailable: slides created with "Write text" placeholders), failed (nothing half-saved; retry) |

### 4.9 Presentation editor · mockups: [Properties](https://claude.ai/artifact/6N7unbDXBwEXyMzKpxoQSr#artboard-EditorProperties) · [AI proposal](https://claude.ai/artifact/6N7unbDXBwEXyMzKpxoQSr#artboard-Main) · [Trace](https://claude.ai/artifact/6N7unbDXBwEXyMzKpxoQSr#artboard-Trace)
| Aspect | Specification |
|---|---|
| Layout | Header (breadcrumb, version chip, Trace, Present, **Export**) · toolbar · **left thumbnails (136 px)** · **centre slide** (max 980 px, 16:9) · **right panel (340–420 px) with tabs Properties / Assistant / History** |
| Components | Toolbar: Undo/Redo · + Slide · Layout · Bold/Italic/Emphasis (template styles only) · Bullets · Chart type · Insert value · **✦ Regenerate slide text** · zoom. Slide canvas with selection outline and element label, numbers with source underline, flags (e.g. *Not like-for-like*). Properties panel per element type (chart: type, machines shown with source cells, data labels, emphasis; slide: layout, regenerate). |
| Interactions | Click to select; double-click text to edit; numbers are atomic (can't be typed over; "Change value?" explains the source/override path); drag thumbnails to reorder; right-click on a thumbnail: duplicate, delete, move. Regenerate creates a **proposal** (never overwrites). Every committed change creates a version (chip updates). |
| Navigation | Pipeline → Delivery; History tab; Trace (`T`); Present (full screen, `F5`) |
| Responsive | 1280–1439: panel 340 px. 1024–1279: thumbnails collapse to numbers + mini (72 px); right panel becomes an overlay drawer. < 1024: review mode (view, comment, accept/reject proposals, export), no detailed editing. |
| Hierarchy | 1 · slide · 2 · selected element's properties or the pending proposal · 3 · thumbnails · 4 · chrome |
| States | Loading slide (skeleton in the slide frame), proposal pending (banner + tracked changes), conflict ("someone else saved v8"), stale slides banner ("Source data changed · 3 slides") |

### 4.10 AI chat interface (Assistant panel) · [mockup](https://claude.ai/artifact/6N7unbDXBwEXyMzKpxoQSr#artboard-Assistant)
| Aspect | Specification |
|---|---|
| Layout | Right-panel tab in the editor. Thread (user instructions right-aligned, assistant answers as **cards**) · composer at the bottom with **scope chip** (current selection) |
| Components | Instruction bubble (text, time, scope); result cards: *Proposal · n changes* (status: pending / accepted as vX / discarded, link "View changes"), *Data not available* (amber), *Can't make that claim* (with suggested wording + "Use this wording"), *Working…* (pulsing dots + Stop); composer textarea, send, `⌘J`, suggestion chips |
| Interactions | `⌘J` focuses the composer with the current selection as scope; removing the chip widens scope to the deck. Results that change the deck open as **tracked changes on the slide** (see AI proposal mockup); refusals also pin a note to the relevant element. Only one pending proposal per deck. |
| Navigation | Cards link to the slide or element; "View changes" opens the proposal; history entries link back to the instruction |
| Responsive | Same drawer behaviour as the right panel; on tablets the composer docks to the bottom of the screen |
| Hierarchy | 1 · latest result card · 2 · composer · 3 · earlier thread |
| States | Working (with Stop), unavailable banner ("You can keep editing"), rate-limited ("You've reached today's AI limit; resets at 00:00") |

### 4.11 Slide thumbnails and navigation · (all editor mockups)
| Aspect | Specification |
|---|---|
| Layout | Left rail, 136 px; thumbnail (16:9) + number + short title; "+ Add slide" at the end |
| Components | Thumbnail with states: selected (2 px accent), has pending proposal (✦ badge), AI working (pulsing dots), stale (teal ↻ badge), has flags (amber dot) |
| Interactions | Click to go; `↑`/`↓` or `PgUp`/`PgDn`; drag to reorder (creates a version); context menu: duplicate, delete (confirm if mandatory → blocked with reason), move |
| Navigation | Slide count and position shown in toolbar on narrow screens |
| Responsive | 1024–1279: 72 px rail; < 1024: horizontal strip under the slide |
| Hierarchy | Selected slide highest contrast; badges only for states that need action |

### 4.12 Version history · [mockup](https://claude.ai/artifact/6N7unbDXBwEXyMzKpxoQSr#artboard-History)
| Aspect | Specification |
|---|---|
| Layout | History tab in the right panel: timeline grouped by day. Selecting an older version puts the centre into **read-only compare mode** with a dark banner. |
| Components | Timeline items (version, cause: AI instruction / manual / undo / restore / export, author, time, tags: Current, Exported, Viewing), compare header (vX with v-current, changed slides list), side-by-side slide diff with legend |
| Interactions | Click a version → compare; **Restore vX…** → confirmation dialog ("creates v8, nothing is deleted"); rename version; "Back to current" |
| Navigation | Exported versions link to Delivery; AI items link to their Assistant card |
| Responsive | Compare stacks vertically below 1100 px |
| Hierarchy | 1 · what differs · 2 · restore action · 3 · timeline |
| States | Version list loading, restoring (button busy), restore conflict (head changed: refresh) |

### 4.13 Export and download (Delivery) · [mockup](https://claude.ai/artifact/6N7unbDXBwEXyMzKpxoQSr#artboard-Delivery)
| Aspect | Specification |
|---|---|
| Layout | Left: **Pre-flight** checklist and delivered versions; right: **export result card** ("Ready for the customer") |
| Components | Checklist rows (✓ / needs you with link / info), acknowledgement with optional note, export button with busy state, result card (file name, slides, size, **numbers verified 30/30**, overrides, version, source, fingerprint), Download, Copy link to version |
| Interactions | Open items link to the exact slide/element; export runs render → verify → store with named progress; download via short-lived link (audited); name the version ("Sent to customer…") |
| Navigation | Back to editor; Home shows the export in recent activity |
| Responsive | Columns stack (result card first after export) |
| Hierarchy | 1 · can I send this? (checklist or certificate) · 2 · download · 3 · history |
| States | Checklist incomplete (export disabled with reason), exporting, verification failed (no file offered; which number differs and how to fix), success toast with Download |

### 4.14 User settings · [mockup](https://claude.ai/artifact/6N7unbDXBwEXyMzKpxoQSr#artboard-Settings)
| Aspect | Specification |
|---|---|
| Layout | Left section nav (Profile, Preferences, Notifications, Keyboard shortcuts, Data and privacy); right content panels |
| Components | Read-only profile from the company account; settings rows (label + explanation left, control right): number format, interface language, appearance (Light/Dark/System), density, default export options (switches), notification switches |
| Interactions | Auto-save with a quiet "Saved" confirmation; number-format change applies to new decks only (existing decks keep theirs, as stated) |
| Navigation | From the profile menu |
| Responsive | Section nav becomes a top tab row; rows stack control under label |
| Hierarchy | 1 · preferences that change output (number format) · 2 · appearance · 3 · notifications |

---

## 5. States, feedback and dialogs · [mockup board](https://claude.ai/artifact/6N7unbDXBwEXyMzKpxoQSr#artboard-States)

| State | Rules |
|---|---|
| **Loading** | No spinner for loads under 2 s. Skeletons shaped like the real content (deck cards, table rows, slide frame). Jobs over 2 s get named progress. |
| **Empty** | One sentence on what goes here, one primary action, optional demo-data path. Simple line illustration in brand neutrals (no stock art). |
| **Error** | Where (cell, slide, element) · what (one sentence) · next step (one action) · `errorId` under "Details". Errors sit where the problem is; toasts are not used for errors that need action. |
| **Upload progress** | Bytes and percentage while uploading; indeterminate shimmer with **live counts** while reading; teal "Ready · n findings" at the end; Cancel available until stored. |
| **AI processing** | Shown **on the affected element** (outline + "✦ Drafting" + pulsing dots) and in the Assistant card with **Stop**. The rest of the app stays usable. Never a full-screen block. |
| **Confirmation dialogs** | Title as a question naming the object; body states the consequence and what is not affected; primary button names the outcome ("Restore as v8"). Reversible actions don't need confirmation (undo instead). |
| **Destructive confirmation** | Red primary, disabled until the object's name is typed; states the retention period. |
| **Success** | In-place confirmation first (version chip, "Saved"). Toasts (bottom-left, 6 s, pause on hover, dismissible) only for background jobs and undoable actions, always with the follow-up action (Download, Undo). |
| **Conflict** | Amber banner; the user's change is kept as a draft; "Review differences". |
| **System banners** | AI unavailable (keep working), session ended (last change saved), not authorised (contact IT). |

---

## 6. AI interaction model

| Moment | Pattern | Never |
|---|---|---|
| Ask | Assistant composer or toolbar "✦ Regenerate", scoped to the selection; suggestion chips per selection | A blank "How can I help?" window |
| Working | Inline on the element + Assistant card with Stop | Full-screen spinner |
| Result | **Tracked changes on the slide** + change list with per-change Accept/Reject | Auto-apply; long prose |
| Accept | Creates a version; undo available | Silent edits |
| Missing data / not allowed | Card + note pinned to the element: reason + concrete alternative | Inventing, apologising at length |
| Explain a number | Lineage card (cell, qualifier, who confirmed) | Re-calculating in prose |

AI is marked by a small **✦** in the accent colour and the word *Proposal*. There are no gradients, glows or "magic" effects.

---

## 7. Design system · [board](https://claude.ai/artifact/6N7unbDXBwEXyMzKpxoQSr#artboard-DesignSystem)

### 7.1 Colour tokens
| Token | Light | Dark | Use |
|---|---|---|---|
| `--canvas` | `#F3F4F6` | `#0D1014` | App background |
| `--surface` | `#FFFFFF` | `#151A20` | Panels |
| `--surface-sunken` | `#ECEEF1` | `#0A0D10` | Wells, sheet background |
| `--rule` | `#E1E4E8` | `#232A32` | 1 px hairlines |
| `--ink` | `#0E1318` | `#E8ECF0` | Primary text, "Accept" buttons |
| `--ink-2` | `#4A5561` | `#A3AFBB` | Secondary text |
| `--ink-3` | `#5F6973` | `#8A96A2` | Captions (≥ 4.5:1 on surface and canvas) |
| `--accent` | `#2546D6` | `#7D93FF` | Primary action, selection, AI additions |
| `--accent-wash` | `#EEF1FD` | `#1A2240` | Selection fill, proposal background |
| `--trace` | `#0B7A6C` | `#3CC2AE` | **Only** provenance: source underline, Trace, "verified" |
| `--attention` | `#A35A00` | `#E9A649` | Needs the user |
| `--critical` | `#B3261E` | `#F2867D` | Blocked, removed text, destructive |
| Chart series | `#2546D6`, `#E07A1F`, baseline `#9AA5B1` | `#7D93FF`, `#F2A35B`, `#6F7B87` | In-app charts only; slides use the template palette |

### 7.2 Typography
| Role | Face / size / weight |
|---|---|
| Display | Geist 40 / 650 / −2 % tracking (Home greeting, Login headline) |
| Title | Geist 28 / 650 (page titles) |
| Heading | Geist 20 / 600 · Subheading 16 / 600 |
| Body | Geist 14 / 400 (reading text, ≤ 70 characters per line) |
| UI | Geist 13 / 400–500 (controls, tables) |
| Caption | Geist 12 · Label 11 uppercase +8 % tracking |
| Data | **Geist Mono** 12–14, `tabular-nums` (numbers, cell refs, versions, fingerprints) |
| Slides | W&H template fonts (NCC: licence for web/server use) |

### 7.3 Spacing, radius, elevation
- **Spacing:** 4 px grid; steps 4 · 8 · 12 · 16 · 24 · 32 · 48. Panels pad 16–24; page gutters ≥ 16 (mobile) / 24 (desktop).
- **Radius:** 2 (data chips) · 6 (controls) · 8 (panels) · 10 (choice cards) · 12 (dialogs) · full (status pills, avatars only).
- **Elevation:** hairlines first. Shadows only for floating layers: *slide* `0 1 2 /5% + 0 12 32 /7%` · *popover* `0 16 40 /16%` · *dialog* `0 24 60 /30%`.

### 7.4 Buttons
| Variant | Use | Spec |
|---|---|---|
| Primary (accent fill) | One per view: the main forward action | 34 px (M), 6 px radius, 600 weight |
| Secondary (white, hairline) | Alternatives, Cancel | same size |
| **Accept** (ink fill) | Taking an AI or data change | reserved meaning |
| Ghost (text) | Low-emphasis links in toolbars | — |
| AI action (accent wash, ✦) | Regenerate, Use this wording | — |
| Destructive (critical fill) | Delete, after typed confirmation | — |
| Sizes | S 28 · M 34 · L 40 (touch ≥ 44 on tablets) | — |
| States | Hover (border/fill shift), focus (2 px accent ring, 2 px offset), disabled (wash, reason nearby), busy (inline ring + verb: "Exporting") | — |

### 7.5 Inputs
Text field 34 px, hairline border, 6 px radius; focus = accent border + 3 px accent-wash ring; error = critical border + message below (what to do). Labels above fields, always visible (no placeholder-as-label). Selects match text fields. Checkbox/radio 16 px with accent. Switch 36×20. Segmented control for 2–4 exclusive options. Search field with `⌘K` hint.

### 7.6 Cards and panels
- **Panel:** surface, hairline, 8 px radius, no shadow, for grouping.
- **Choice card:** selected = 2 px accent border + 4 px accent-wash halo.
- **Result card** (Assistant, export certificate): one clear status line, then details, then actions.
- Card overuse is avoided: lists use rows with hairline dividers, not a card per item.

### 7.7 Tables
Header 11 px uppercase on `#FAFBFC`; rows 40 px (comfortable) / 32 px (compact); hairline row dividers; numbers right-aligned, mono, with units; missing = italic "n/a" in ink-3; row hover tint; attention rows tinted amber with the reason in the row; wide tables scroll inside their container.

### 7.8 Charts (in-app)
Bars/columns with data labels in mono; axis in ink-3; one baseline (current machine) always grey; **missing values = empty dashed slot labelled n/a, never a zero bar**; units in the title; no 3D, no gradients; legends only when there are more than 3 series. Charts on **slides** use the W&H template's chart style and palette.

### 7.9 Iconography and motion
- Icons: Lucide (ISC), 1.5 px stroke, 16/20 px. Custom: source tick, ✦ AI, lock, trace. No emoji.
- Motion: 120 ms (hover), 180 ms (panels), 240 ms (Trace, proposal overlay), ease-out, no bounce; skeleton shimmer 1.6 s; all motion disabled under `prefers-reduced-motion`.

### 7.10 Data display rules
Units always shown; qualifiers (`max.`, `avg`, `est.`) at the same weight as the unit; differences as "−35 min (−58 %)"; colour for direction only when the metric's better-direction is known; teal underline = linked to a source cell.

---

## 8. Keyboard shortcuts (editor and data views)

| Keys | Action |
|---|---|
| `⌘K` | Search / jump / commands |
| `⌘J` | Ask the assistant about the selection |
| `T` | Trace mode on/off |
| `⌘Z` / `⇧⌘Z` | Undo / redo (creates versions) |
| `↑` `↓` / `PgUp` `PgDn` | Previous / next slide |
| `J` / `K`, `A` | Next / previous finding, acknowledge (Data Studio) |
| `Enter` / `E` | Accept / edit AI mapping item (Data dictionary) |
| `F5` | Present |
| `Esc` | Close panel / exit Trace / cancel selection |

---

## 9. Responsive behaviour (summary)

| Width | Behaviour |
|---|---|
| ≥ 1440 | Full layouts as designed |
| 1280–1439 | Right panels 340 px; content max-widths keep line length |
| 1024–1279 | Editor: thumbnails 72 px, right panel as overlay drawer; Data Studio inspector as drawer |
| 768–1023 (tablet) | Review mode: browse, Trace, accept/reject proposals, export, settings. Uploads possible. Detailed slide editing disabled with an explanation. |
| < 768 (phone) | Home, notifications, read-only deck view, download. No editing. |

---

## 10. Microcopy
Plain, direct, "you". Sales vocabulary (*opportunity, machines, values, deck*), never internal terms (*entities, facts, artefacts*). Buttons state outcomes (*Confirm data · 24 values*, *Restore as v8*). The AI cites cells ("25 min, Machine Comparison!D8") and never says "I think" about numbers. German UI later (NCC): allow +35 % text length.

---

## 11. Accessibility
WCAG 2.1 AA: text contrast ≥ 4.5:1 in both themes; visible focus; full keyboard operation; real buttons, links and labelled inputs; ARIA for the slide canvas and progress (`role="progressbar"`, `aria-valuenow`); source underlines announced ("600 m/min, source Machine Comparison D5"); colour never the only signal (icons and words with every status).

---

## 12. Component inventory (built on shadcn/ui + Radix)
App header · pipeline bar · breadcrumb · command palette (`⌘K`) · attention row · deck card (thumbnail) · opportunity table · step rail · storyline choice card · drop zone · file row with progress/narrative · sheet grid with findings gutter · inspector · confidence meter · data dictionary table · question card · generation stage list · slide canvas (selection, source underline, flags, tracked-change overlay) · thumbnail rail · editor toolbar · properties panel controls · Assistant thread, result cards, composer with scope chip · lineage card · Trace view · version timeline and compare · pre-flight checklist · export certificate · settings rows · dialogs · toasts · banners · skeletons.

---

## 13. "Premium bar" checklist (every screen)
1. Could this belong to a generic admin template? If yes, redesign.
2. Is the customer's content (data or slide) the largest thing on screen?
3. Exactly one primary action?
4. Does every number show unit, qualifier and a path to its source?
5. Are AI results on the work, reviewable per change, reversible?
6. Are empty, loading, error and conflict states designed?
7. Are spacing, type and radius on the scale?
8. Is it fully keyboard-operable?
9. Does it pass contrast in both themes?
10. Is every word something a sales rep would say?

---

## 14. Known gaps and open questions
| # | Item |
|---|---|
| G-1 | Mockups are light theme only; dark tokens are specified (§7.1), screens not drawn |
| G-2 | Admin screens (templates, storylines, glossary, usage) are not drawn yet |
| G-3 | Mockups are static design boards, not a clickable prototype (the earlier clickable concept prototype remains available separately) |
| Q-1 | Should the app carry W&H branding, or a neutral product brand with W&H only on slides? |
| Q-2 | May W&H corporate fonts be used in the web app and on servers? |
| Q-3 | UI languages at launch (EN only, or EN + DE)? |
| Q-4 | Do reps present from the app (Present mode) or always from PowerPoint? |
| Q-5 | Device reality: laptops only, or tablets in customer meetings? |

## Change log
| Version | Date | Change |
|---|---|---|
| 0.1 | 2026-11-25 | First experience and visual direction; 5 screens |
| 0.2 | 2026-11-25 | Full Phase 7 brief: 14 screen specifications, user journey, editor with Properties/Assistant/History panel, states and dialogs, complete design system (buttons, inputs, cards, tables, charts), 12 additional mockups |
