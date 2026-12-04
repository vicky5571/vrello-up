# ADR-0115: Kanban Category & Status Guide Modal, Multi-Popup Trigger Store, and Legacy REVISION_NEEDED Normalization

- **Status:** Accepted
- **Date:** 2026-12-05
- **Supersedes / Relates to:** [ADR-0114](./0114-kanban-unsupported-column-overlay-and-type-filter-affordance.md)
- **References:** `src/lib/marcom/workItems.ts`, `src/components/views/ProjectsView/ProjectsBoardView.tsx`, `src/components/views/ProjectsView/ProjectsBoardColumn.tsx`, `src/components/views/ProjectsView/ProjectsListView.tsx`, `src/components/views/ProjectsView/ProjectsListRow.tsx`, `src/lib/store/useWorkspaceStore.ts`

---

## 1. Context & Business Problem

Following **ADR-0114** (unsupported-status overlay on Kanban columns), marketing operations users on Kanban Board (`/?mode=tasks&view=board`) and List View (`/?mode=tasks&view=list`) face two remaining sources of confusion:

1. **Lack of an On-Demand Two-Tier Status Reference:**
   - Projects unifies 3 distinct Marcom workflows (`ContentPost`, `FieldEvent`, `Placement`) into 6+1 Kanban columns (`To Do`, `In Progress`, `In Review`, `Done`, `Blocked`, `Cancelled`, plus `Archived`), while List / Table view exposes each item type's raw statuses directly (`7` for Content, `4` for Event, `4` for Placement).
   - Without an in-app reference, users repeatedly wonder why `Placement` cannot drop into `In Review` or `Cancelled`, why `Event` lacks `Blocked`, why Content cards in `In Review` show `Menunggu Review`, `Approved`, and `Terjadwal` sub-statuses together, or why dragging a Content card into `In Progress` sets `REVISION` (`Perlu Revisi`).
   - Users need a `?` help trigger beside **`Tampilkan Arsip`** in `ProjectsBoardView.tsx` **and** interactive guide links inside inline popup/overlay surfaces (such as ADR-0114's unsupported-column overlay `<div>`) that open a **centered modal dialog** without navigating away or hunting through global `HelpDocsModal`.
2. **Legacy `REVISION_NEEDED` Data Mismatch (`prisma/seed.ts:2648`):**
   - Seed record `post-007` carries the legacy status `"REVISION_NEEDED"`. While `ContentDrawer.tsx` normalizes `"REVISION_NEEDED"` → `"REVISION"`, `getWorkItemColumn` and `CONTENT_SUB_STATUS` in `src/lib/marcom/workItems.ts` only match `"REVISION"`, misplacing the card in `To Do` with a fallback raw gray `"REVISION_NEEDED"` pill instead of `In Progress` (`Perlu Revisi`).

---

## 2. Options Considered

### Option A: Local Coordinator Modal State + Callback Prop Drilling (`ProjectsBoardView`)
- **Mechanism:** Keep `isGuideOpen` boolean inside `ProjectsBoardView.tsx`, render the `?` button and modal there, and thread `onOpenGuide` callback props through `ProjectsBoardColumn`, card menus, and action bars.
- **Pros:**
  - Zero new Zustand store modules.
  - Explicit React data flow; easy to unit-test in isolation.
- **Cons & Risks:**
  - Heavy prop-drilling across unrelated UI layers (`ProjectsBoardColumn`, `ProjectsWorkItemCard`, `ProjectsBulkActionBar`, `useProjectsBoard` toasts).
  - Does not work cleanly from List / Table View (`ProjectsListView` / `ProjectsListRow` status dropdowns) without mounting a second copy of state + modal.

### Option B: Projects-Scoped Lightweight Guide Store + Single Shared Centered Modal + Dynamic SSOT Data *(Chosen)*
- **Mechanism:** Create a small non-persisted Zustand store inside `ProjectsView/` (`isOpen`, `focusType`, `openGuide(focusType?)`, `closeGuide()`) powering a single centered `<ProjectsStatusGuideModal />` mounted cleanly across Projects views (`ProjectsBoardView` and `ProjectsListView`). Guide tables & sub-status rows are generated dynamically from exported SSOT maps in `src/lib/marcom/workItems.ts`. Also normalize `"REVISION_NEEDED"` → `"REVISION"` in `workItems.ts`.
- **Pros:**
  - True **open-from-anywhere** capability across any popup, overlay `<div>`, dropdown footer, or Sonner toast action without prop-drilling.
  - Supports contextual deep-linking (`openGuide("placement")` highlights the `Placement` row/tab automatically when clicked from a `Placement` unsupported-column overlay).
  - Keeps persisted `useWorkspaceStore.ts` clean and `ProjectsBoardView.tsx` (213 LOC) safely under the `<= 250 LOC` coordinator limit.
  - Zero drift between UI guide and runtime DnD rules (`VALID_COLUMNS_BY_TYPE` and `getWorkItemSubStatus` drive both).
- **Cons & Risks:**
  - Adds one focused `~25 LOC` Zustand store module and requires careful modal mount lifecycle so Board and List never render duplicate active portals simultaneously (`ActiveViewStage` renders one view at a time).

### Option C: Extend Existing Global `HelpDocsModal`
- **Mechanism:** Add a `"Kanban Status"` tab to `src/components/modals/HelpDocsModal.tsx` and lift its `Sidebar.tsx`-owned `isHelpOpen` state into global store so Kanban buttons can open `HelpDocsModal` pre-selected on that tab.
- **Pros:**
  - Reuses existing `HelpDocsModal` chrome (`HelpCircle` icon and Framer Motion shell).
- **Cons & Risks:**
  - Mixes global shell documentation (keyboard shortcuts, Equipment Inventory, Automations) with contextual Marcom Task workflow rules.
  - Forces refactoring `Sidebar.tsx:208` local modal state into global store state.

---

## 3. Deep Trade-Off Matrix

| Dimension | Option A: Local Prop Drilling | Option B: Projects Guide Store + SSOT Modal | Option C: Extend Global `HelpDocsModal` |
|---|---|---|---|
| **Business & Operational Continuity** | Works on Board only; hard to add triggers in nested/List popups | **Instant trigger from `?`, overlay `<div>`, menus, toast, and List Table; context-aware category focus** | Diluted by unrelated global shortcuts/modules |
| **Engineering Cost & Complexity** | Prop-drilling tax on every intermediate component | **Clean decoupling (`~25 LOC` ephemeral store + dynamic SSOT builder); zero persisted store bloat** | Refactors `Sidebar.tsx` + `HelpDocsModal.tsx` |
| **Data Integrity & Coordinator Invariant** | SSOT works, `ProjectsBoardView.tsx` grows with callbacks | **Zero duplication via `workItems.ts` exports; `ProjectsBoardView.tsx` stays `<= 250 LOC`** | Risks stale manual docs if not bound to `workItems.ts` |

---

## 4. Decision & Technical Architecture

**Decision:** Adopt **Option B (Projects-Scoped Lightweight Guide Store + Single Shared Centered Modal + Dynamic SSOT Data + `REVISION_NEEDED` Normalization)**.

**Key Architectural Pillars:**
1. **Dynamic SSOT Guide Metadata (`src/lib/marcom/workItems.ts`):**
   - Export `CONTENT_SUB_STATUS`, `EVENT_SUB_STATUS`, `PLACEMENT_SUB_STATUS` (or a pure structured builder `getProjectsStatusGuideData()`) derived directly from `VALID_COLUMNS_BY_TYPE`, `PROJECTS_COLUMN_ORDER_WITH_ARCHIVED`, `mapColumnToStatus`, and `getWorkItemColumn`.
   - Include both:
     - **Category × Supported Kanban Columns** compatibility matrix (`Content`, `Event`, `Placement`).
     - **Two-Tier Column ↔ DB/Table Status Breakdown** (explicitly surfacing when multiple DB statuses share one Kanban column — e.g., `Content` `In Review` = `Menunggu Review`, `Approved`, `Terjadwal` — and which exact DB status a Kanban drag writes).
2. **Legacy `REVISION_NEEDED` Normalization (`src/lib/marcom/workItems.ts`):**
   - Normalize `"REVISION_NEEDED"` → `"REVISION"` consistently inside `normalizeContentStatus()` (or inside `getWorkItemColumn` & `getWorkItemSubStatus`) matching `ContentDrawer.tsx:220`, ensuring legacy seeded rows render under `In Progress` with `Perlu Revisi`.
3. **Ephemeral Guide Modal Store (`src/components/views/ProjectsView/useProjectsStatusGuideStore.ts`):**
   - Non-persisted Zustand store (`isOpen: boolean`, `focusType: MarcomWorkItemType | null`, `openGuide(focusType?: MarcomWorkItemType | null)`, `closeGuide()`).
   - Keeps `useWorkspaceStore.ts` untouched and eliminates prop-drilling across popups, menus, overlays, toasts, and List View triggers.
4. **Centered Accessible Modal (`ProjectsStatusGuideModal.tsx`) & Trigger Strategy:**
   - Render `<ProjectsStatusGuideModal />` cleanly in Projects views (`ProjectsBoardView.tsx` and `ProjectsListView.tsx`, mutually exclusive via `ActiveViewStage`).
   - Place the `?` (`HelpCircle`) trigger button directly alongside **`Tampilkan Arsip`** in `ProjectsBoardView.tsx` (`<= 250 LOC`).
   - Add conditional interactive trigger (`pointer-events-auto`) inside ADR-0114's unsupported-column overlay `<div>` in `ProjectsBoardColumn.tsx` **only** during `mode === "filter"` (never interactive during drag), plus additional confirmed popup/menu triggers defined in the Spec.

---

## 5. Consequences & Accepted Trade-offs

### Positive Consequences
- Users always have one-click clarity on why a column is locked/overlaid and how Kanban columns map to raw List/Table statuses.
- Zero risk of guide copy drifting out of sync with actual drag-and-drop transitions (`mapColumnToStatus` and `VALID_COLUMNS_BY_TYPE`).
- Fixes the visible `REVISION_NEEDED` misplacement bug on the live Kanban Board without requiring destructive DB migrations.

### Negative Consequences & Accepted Technical Debt
- **Overlay button restriction during active drag:** Inside `ProjectsBoardColumn.tsx`, clicking inside an unsupported-column overlay to open the guide is intentionally disabled during active drag (`pointer-events-none`) so `@dnd-kit/core` pointer collision detection never degrades; guide button interactivity inside the overlay applies exclusively at rest in type-filter mode.
- **Standalone Zustand hook vs. React Context:** Introduces one small ephemeral Zustand store under `ProjectsView/`; unit tests or callers rendering `ProjectsStatusGuideModal` rely on store reset between test cases if asserting store transitions.
- **Raw `groupBy: "status"` in `useProjectsList.ts`:** Even with `workItems.ts` normalizing `"REVISION_NEEDED"` visually and on Kanban columns, `useProjectsList` `groupBy: "status"` groups rows by raw `item.status` unless also normalized or fixed in seed/DB (to be locked explicitly in the Spec scope).


<!-- Sections 4 & 5 pending incremental edit -->
