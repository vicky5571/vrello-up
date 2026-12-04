# Spec: Kanban Category & Status Guide Modal, Multi-Popup Triggers & Legacy REVISION_NEEDED Normalization

- **Date:** 2026-12-05
- **Status:** Draft (Checkpoint 2 Scope Approved)
- **ADR:** [ADR-0115](../../adr/0115-kanban-status-guide-modal-and-legacy-revision-normalization.md)
- **Associated Plan:** [2026-12-05-kanban-status-guide-modal-and-revision-normalization.md](../plans/2026-12-05-kanban-status-guide-modal-and-revision-normalization.md)

---

## 1. Executive Summary

This specification defines three cohesive improvements built on top of **ADR-0114**:
1. **Centered Category & Status Guide Modal (`ProjectsStatusGuideModal`):** Displays **Option 2** (both the Category × Supported Kanban Columns compatibility matrix and the Two-Tier Column ↔ DB/Table Sub-Status mapping) dynamically built from `src/lib/marcom/workItems.ts`.
2. **Multi-Surface Triggers via Ephemeral Guide Store (`useProjectsStatusGuideStore`):** Opens cleanly from a `?` (`HelpCircle`) button directly next to **`Tampilkan Arsip`** in `ProjectsBoardView.tsx` AND from inline popup/overlay triggers (ADR-0114's unsupported-column overlay `<div>` in filter mode, column `+` quick-create dropdown, card `...` move menu, rejected-drag `toast.info` action, `ProjectsListHeader` `?` button, and `ProjectsListRow` raw-status dropdown footer).
3. **Legacy `REVISION_NEEDED` Normalization:** Maps `"REVISION_NEEDED"` → `"REVISION"` consistently inside `workItems.ts` (matching `ContentDrawer.tsx:220`) and `useProjectsList.ts` (`groupBy: "status"`), eliminating misplaced `"To Do"` fallback placement and raw gray labels on seeded legacy Content posts.

---

## 2. UX Flow & Visual Architecture

### 2.1 Trigger Surfaces & Initial Focus Resolution

| Trigger Location | Visible Text / Icon | Condition When Active | `focusType` Passed to `openGuide(focusType)` |
|---|---|---|---|
| **Kanban Header Toolbar** (`ProjectsBoardView.tsx`) | `?` (`HelpCircle`) button immediately beside `"Tampilkan Arsip"` | Always visible in Kanban Board header | `activeFilterTypes.length === 1 ? activeFilterTypes[0] : null` |
| **Unsupported-Column Overlay `<div>`** (`ProjectsBoardColumn.tsx`) | Compact button `"Lihat Panduan Status"` inside overlay | **Only** when `unsupportedInfo.mode === "filter"` (at rest, `pointer-events-auto`); hidden/non-interactive during active drag | `unsupportedInfo.activeTypes.length === 1 ? unsupportedInfo.activeTypes[0] : null` |
| **Column `+` Quick-Create Dropdown** (`ProjectsBoardColumn.tsx`) | Footer divider button `"Panduan Status Kategori"` | Inside open `+` create popover; clicking closes popover first | `activeFilterTypes.length === 1 ? activeFilterTypes[0] : null` (or `null` when inside column) |
| **Card `...` Move Menu** (`ProjectsWorkItemCard.tsx`) | Footer divider button `"Panduan status"` | Inside open card move-to-column menu; clicking closes menu first | `item._type` |
| **Rejected Drag Toast** (`useProjectsBoard.ts`) | Sonner action button `{ label: "Panduan", onClick: ... }` | Shown inside existing `toast.info("Transisi status tidak didukung...")` on rejected release | `item._type` |
| **List View Toolbar Header** (`ProjectsListHeader.tsx`) | `?` (`HelpCircle`) button immediately beside `RefreshCw` | Always visible in Projects List header | `null` |
| **List Row Status Dropdown** (`ProjectsListRow.tsx`) | Footer divider button `"Lihat pemetaan Kanban"` | Inside open row status dropdown; clicking closes dropdown first | `item._type` |

### 2.2 Centered Modal Layout & Option 2 Sections

- **Modal Frame (`ProjectsStatusGuideModal`):**
  - Backdrop: `fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-[2px] flex items-center justify-center p-3 sm:p-4`.
  - Panel: `role="dialog" aria-modal="true" aria-labelledby="projects-status-guide-title"`, max width `max-w-3xl w-full`, scrollable container `max-h-[90dvh] flex flex-col overflow-hidden rounded-2xl bg-white dark:bg-[#151823] border border-slate-200 dark:border-slate-800 shadow-2xl`.
  - Header (pinned): Icon badge + title `"Panduan Kategori & Status Work Item"` + concise subtitle `"Pemetaan kolom Kanban ke status detail pada tampilan List / Table"` + close button (`X`, `aria-label="Tutup panduan status"`).
  - Optional Category Focus Filter Pills (inside modal header/top bar): `Semua`, `Content`, `Event`, `Placement` initialized from `focusType` (default `"all"` when `null`), allowing users to inspect all 3 or isolate 1 category clearly.
- **Body Section A — Category × Supported Kanban Columns Matrix:**
  - Desktop (`hidden sm:block`): Clean bordered table showing rows `Content`, `Event`, `Placement` across all 7 canonical columns (`PROJECTS_COLUMN_ORDER_WITH_ARCHIVED`: `To Do`, `In Progress`, `In Review`, `Done`, `Blocked`, `Cancelled`, `Archived`), marking supported cells (`CheckCircle2` green pill + write target badge on hover/inline, e.g. `DRAFT`, `REVISION`, `IN_REVIEW`) vs unsupported cells (`—` muted/Ban indicator). Highlight row softly when matching selected category focus.
  - Mobile (`sm:hidden`): Vertical stacked card per visible category listing supported column pills and explicitly calling out unavailable columns cleanly without horizontal table clipping.
- **Body Section B — Two-Tier Column ↔ DB/Table Sub-Status Mapping Breakdown:**
  - Per category (`Content`, `Event`, `Placement`), renders compact structured cards explaining:
    1. **Exact List / Table Sub-Statuses (`CONTENT_SUB_STATUS`, `EVENT_SUB_STATUS`, `PLACEMENT_SUB_STATUS`):** Shows color dot + localized label (`Draft`, `Menunggu Review`, `Perlu Revisi`, `Approved`, `Terjadwal`, `Published`, `Arsip`, etc.) + raw DB enum code (`DRAFT`, `IN_REVIEW`, etc.) + which Kanban column holds it (`To Do`, `In Review`, etc.).
    2. **Lossy Drag Behavior Highlight (amber/blue callout note under Content):** Explicitly notes two critical mechanics:
       - Kolom **`In Review`** menampung **3 status List/Table** (`Menunggu Review`, `Approved`, `Terjadwal`), sedangkan memindahkan kartu ke `In Review` di Kanban selalu menetapkan status `IN_REVIEW`.
       - Memindahkan kartu **Content** ke kolom **`In Progress`** akan menetapkan status **`REVISION` (`Perlu Revisi`)**; untuk mengubah ke `Approved` atau `Terjadwal`, gunakan tampilan **List / Table** atau Content Drawer.
- **Footer (pinned):** Short hint on type filtering / List View status editing + `"Mengerti"` primary close button (`Esc` also closes).

---

## 3. State Machine & Transitions

### 3.1 Ephemeral Guide Modal State (`useProjectsStatusGuideStore`)

```text
State:
  - isOpen: boolean                  (default: false)
  - focusType: MarcomWorkItemType | null  (default: null)

Transitions:
  - openGuide(focusType = null)  -> sets { isOpen: true, focusType }
  - setFocusType(focusType)      -> sets { focusType } while modal stays open
  - closeGuide()                 -> sets { isOpen: false, focusType: null }
```

### 3.2 Overlay Interaction Guard State Machine (`ProjectsBoardColumn.tsx`)

```text
Inputs:
  - unsupportedInfo: UnsupportedColumnInfo | null  (mode: "filter" | "drag")
  - onOpenGuide: store openGuide

Guard Rules:
  - If unsupportedInfo === null:
      No overlay rendered.
  - If unsupportedInfo.mode === "drag":
      Overlay div uses `pointer-events-none`.
      Guide CTA button is NOT rendered (or hidden) -> zero drag interference.
  - If unsupportedInfo.mode === "filter":
      Overlay container keeps `pointer-events-none` overall so droppable shell stays intact,
      EXCEPT inner guide trigger button adds `pointer-events-auto` + `onClick={(e) => { e.stopPropagation(); openGuide(...); }}`.
```

### 3.3 Nested Popup Closing Discipline

Before calling `openGuide(...)` from any menu or dropdown (`+` quick-create menu in `ProjectsBoardColumn.tsx`, card `...` move menu in `ProjectsWorkItemCard.tsx`, status dropdown in `ProjectsListRow.tsx`):
1. Call local close setter (`setIsMenuOpen(false)`, `setShowMoveMenu(false)`, `setIsStatusDropdownOpen(false)`) synchronously.
2. Call `openGuide(type)`.
3. Effect: Background menu unmounts immediately cleanly; keyboard `Escape` closes the modal without reopening or leaving stale dropdown backdrops.

---

## 4. Data Contracts, SSOT & Schema Impact

- **SSOT Domain Types (`src/types/index.ts`):** **Zero changes.** Reuses `MarcomWorkItemType`, `MarcomWorkItem`, `ProjectsColumn`, `PostStatus`, `EventStatus`, `PlacementStatus`, and `WorkItemSubStatus`.
- **Database / Prisma Schema & `prisma/seed.ts`:** **Zero schema/migration changes.** Legacy `"REVISION_NEEDED"` values stored on existing rows are normalized defensively in frontend workflow helpers (no breaking change to API inputs or existing DB records).
- **Backend API Contracts:** **Zero changes.**
- **Persisted Store (`useWorkspaceStore.ts`):** **Zero changes.** UI modal state lives strictly in an ephemeral module-scoped Zustand store under `ProjectsView/`.

---

## 5. Pure Logic Signatures (`src/lib/marcom/workItems.ts`)

### 5.1 Legacy Status Normalization (`normalizeContentStatus`)
```ts
export function normalizeContentStatus(status: string): PostStatus | string
```
- **Contract:**
  - If `status === "REVISION_NEEDED"`, returns `"REVISION"` (aligned with `ContentDrawer.tsx:220`).
  - Otherwise returns `status` unchanged.
- **Integration inside `workItems.ts`:**
  - `getWorkItemColumn`: switches on `normalizeContentStatus(item.status)` for `item._type === "content"`, placing `"REVISION_NEEDED"` into `"In Progress"`.
  - `getWorkItemSubStatus`: indexes `CONTENT_SUB_STATUS[normalizeContentStatus(item.status) as PostStatus]`, displaying `{ label: "Perlu Revisi", color: "#EF4444" }` instead of raw `"REVISION_NEEDED"`.

### 5.2 Dynamic SSOT Guide Descriptor Builder
Export structured read-only data derived directly from `VALID_COLUMNS_BY_TYPE`, `PROJECTS_COLUMN_ORDER_WITH_ARCHIVED`, `CONTENT_SUB_STATUS`, `EVENT_SUB_STATUS`, `PLACEMENT_SUB_STATUS`, and `mapColumnToStatus`:

```ts
export interface GuideStatusDetail {
  rawStatus: string;
  label: string;
  color: string;
  column: ProjectsColumn;
  isDefaultWriteTarget: boolean;
}

export interface CategoryGuideSummary {
  type: MarcomWorkItemType;
  label: string;
  supportedColumns: ProjectsColumn[];
  columnWriteStatusMap: Partial<Record<ProjectsColumn, string>>;
  statuses: GuideStatusDetail[];
  workflowNote?: string;
}

export function getProjectsStatusGuideData(): CategoryGuideSummary[]
```
- **Contract:**
  - Iterates `(["content", "event", "placement"] as const)` cleanly.
  - Computes `supportedColumns` from `VALID_COLUMNS_BY_TYPE[type]` and `columnWriteStatusMap[col]` via `mapColumnToStatus(type, col)`.
  - Derives every `statuses` item directly from `(Object.keys(subStatusMap) as ...)` paired with `getWorkItemColumn({ _type: type, status: rawStatus } as MarcomWorkItem)`, setting `isDefaultWriteTarget = (mapColumnToStatus(type, column) === rawStatus)`.
  - For `"content"`, attaches `workflowNote` explicitly documenting that `In Review` groups `IN_REVIEW`, `APPROVED`, and `SCHEDULED`, and that dragging a Content card into `In Progress` sets `REVISION` (`Perlu Revisi`).

---

## 6. Store & Component Integration Contracts

### 6.1 Ephemeral Guide Store (`src/components/views/ProjectsView/useProjectsStatusGuideStore.ts`)
```ts
import { create } from "zustand";
import type { MarcomWorkItemType } from "@/types";

interface ProjectsStatusGuideState {
  isOpen: boolean;
  focusType: MarcomWorkItemType | null;
  openGuide: (focusType?: MarcomWorkItemType | null) => void;
  setFocusType: (focusType: MarcomWorkItemType | null) => void;
  closeGuide: () => void;
}
```
- Non-persisted (`zustand/middleware` persist must **not** be used).
- Export standalone store `useProjectsStatusGuideStore` so both React components (`openGuide = useProjectsStatusGuideStore((s) => s.openGuide)`) and imperative handlers/toasts (`useProjectsStatusGuideStore.getState().openGuide(item._type)`) trigger cleanly.

### 6.2 Centered Modal (`src/components/views/ProjectsView/ProjectsStatusGuideModal.tsx`)
- Subscribes to `isOpen`, `focusType`, `setFocusType`, `closeGuide` from `useProjectsStatusGuideStore`.
- Computes data via `useMemo(() => getProjectsStatusGuideData(), [])`.
- Attaches `keydown` listener for `Escape` -> `closeGuide()` while `isOpen === true`.
- Returns `null` when `!isOpen`.
- Renders accessible centered dialog (`role="dialog"`, `aria-modal="true"`, `aria-labelledby`), backdrop click-to-close, category focus tabs (`All`, `Content`, `Event`, `Placement`), Section A (`Category × Columns` matrix on desktop + stacked cards on mobile), Section B (Two-Tier DB/Table Sub-Status mapping + workflow note), and footer `"Mengerti"` button.

### 6.3 Board & Overlay Integration
- **`ProjectsBoardView.tsx`:**
  - Read `openGuide` from `useProjectsStatusGuideStore`.
  - Render `?` (`HelpCircle`) icon button immediately next to the `"Tampilkan Arsip"` toggle (`title="Panduan kategori & status Kanban"`, `aria-label="Panduan kategori & status Kanban"`), calling `openGuide(activeFilterTypes.length === 1 ? activeFilterTypes[0] : null)`.
  - Mount `<ProjectsStatusGuideModal />` alongside `<ProjectsCreateModalHost />`. Keep total LOC `<= 250 LOC` (projected ~226 LOC).
- **`ProjectsBoardColumn.tsx`:**
  - **Unsupported-column overlay (`mode === "filter"` only):** When `unsupportedInfo.mode === "filter"`, render `<button type="button" pointer-events-auto ... onClick={(e) => { e.stopPropagation(); openGuide(unsupportedInfo.activeTypes.length === 1 ? unsupportedInfo.activeTypes[0] : null); }}>Lihat Panduan Status</button>` below `supportedColumnsHint`. Keep hidden/omitted when `unsupportedInfo.mode === "drag"`.
  - **`+` Quick-Create menu footer:** After the `"Media Placement"` button inside `isMenuOpen`, render a compact top-bordered footer button (`"Panduan Kategori & Status"`) that calls `setIsMenuOpen(false); openGuide();`.
- **`ProjectsWorkItemCard.tsx`:**
  - Card `...` `"Move to column"` menu: add a bottom border-top button (`"Panduan status"`) inside `showMoveMenu` calling `e.stopPropagation(); setShowMoveMenu(false); useProjectsStatusGuideStore.getState().openGuide(item._type);`.
- **`useProjectsBoard.ts`:**
  - Inside `moveToColumn`, update existing rejected-drop `toast.info(...)` call to include Sonner action:
    ```ts
    toast.info(`Transisi status tidak didukung untuk kolom "${targetColumn}"`, {
      action: {
        label: "Panduan",
        onClick: () => useProjectsStatusGuideStore.getState().openGuide(item._type),
      },
    });
    ```

### 6.4 List / Table Integration
- **`ProjectsListView.tsx`:** Mount `<ProjectsStatusGuideModal />` at bottom alongside `<ProjectsCreateModalHost />` (118 -> ~121 LOC, `<= 250 LOC`).
- **`ProjectsListHeader.tsx`:** Add `?` (`HelpCircle`) icon button beside `RefreshCw` calling `openGuide(null)`.
- **`ProjectsListRow.tsx`:** Inside `isStatusDropdownOpen` dropdown footer (below `validStatuses.map`), add compact `"Lihat pemetaan Kanban"` button closing dropdown (`setIsStatusDropdownOpen(false)`) and calling `openGuide(item._type)`.
- **`useProjectsList.ts`:** Inside `groupedSections` `groupBy === "status"` branch (lines 132–135), normalize legacy status via `const normalizedStatus = item._type === "content" ? normalizeContentStatus(item.status) : item.status;` so `"REVISION_NEEDED"` merges cleanly into `"REVISION"`.

---

## 7. Failure & Recovery Modes

| Scenario / Failure Mode | Expected Behavior & Safeguard |
|---|---|
| **Dragging over an unsupported column overlay** | `unsupportedInfo.mode === "drag"`, so the overlay keeps strict `pointer-events-none` and hides the interactive `"Lihat Panduan Status"` button. Dragging/dropping onto the column remains safely bound to `useDroppable` with zero spillover into neighbors. |
| **Clicking guide button inside filter-mode overlay while cards are underneath** | Filter-mode button uses `pointer-events-auto` and `e.stopPropagation()` so clicking it opens the centered modal and never clicks through to cards or triggers column selection. |
| **Opening guide modal from dropdown popup (`+` create menu, `...` move menu, List status dropdown)** | Trigger click calls `e.stopPropagation()`, closes the originating dropdown synchronously first, then calls `openGuide(type)` so there are never stacked orphan dropdowns behind the backdrop. |
| **Opening guide from rejected-drag Sonner toast after user switches view or clears selection** | Calling `useProjectsStatusGuideStore.getState().openGuide(item._type)` works imperatively even if the card is off-screen; if the user has already switched to List View, List View mounts `<ProjectsStatusGuideModal />` cleanly too. *(Note: if the user switched outside Projects mode entirely to Calendar/Marcom Hub, no modal mounts unexpectedly over unrelated screens.)* |
| **Pressing `Escape` or clicking modal backdrop** | `Escape` keydown listener (registered only while `isOpen`) and backdrop `onClick` invoke `closeGuide()`. |
| **Narrow mobile viewport (`375px`)** | Category matrix switches to mobile stacked cards (`sm:hidden`) while the container enforces `max-h-[90dvh] overflow-y-auto`, preventing horizontal overflow or clipped footer controls. |
| **Legacy `"REVISION_NEEDED"` Content rows in DB** | `normalizeContentStatus("REVISION_NEEDED")` maps to `"REVISION"` on read across `getWorkItemColumn` (`In Progress`), `getWorkItemSubStatus` (`Perlu Revisi`), and `useProjectsList` `groupBy: "status"`, without breaking existing `"REVISION"` rows or requiring urgent DB backfill. |

---

## 8. Non-Goals

- Modifying `HelpDocsModal.tsx` or global persisted `useWorkspaceStore.ts`.
- Running destructive DB migrations / rewriting `prisma/seed.ts` for `"REVISION_NEEDED"`.
- Adding guide triggers to `ProjectsBulkActionBar.tsx` or standalone Marcom Hub modules (`ContentPlannerView`, `EventsView`, `PlacementsView`).
- Altering `VALID_COLUMNS_BY_TYPE` transition allowances or `useDroppable` configuration.

---

## 9. Acceptance Criteria & Verification Checklist

- [ ] **AC-1 (`?` Button Placement):** Kanban Board header renders a `?` (`HelpCircle`) icon button directly beside `"Tampilkan Arsip"` inside `ProjectsBoardView.tsx`, and clicking it opens `<ProjectsStatusGuideModal />`.
- [ ] **AC-2 (Option 2 Content & Dynamic SSOT):** Modal renders both (A) `Category × Supported Kanban Columns` compatibility matrix and (B) Two-Tier Column ↔ DB/Table Sub-Status mapping derived dynamically from `src/lib/marcom/workItems.ts` (including explicit callout that Content `In Review` groups `Menunggu Review`, `Approved`, `Terjadwal` and dragging to `In Progress` sets `REVISION`).
- [ ] **AC-3 (Contextual Category Focus):** Opening from `Placement` overlay, `Placement` card menu, rejected `Placement` toast, or `Placement` row dropdown pre-focuses `Placement`; switching modal category pills works freely.
- [ ] **AC-4 (Multi-Popup Triggers Safe with DnD & Popups):** Guide triggers work cleanly from unsupported-column overlay in filter mode (`mode === "filter"` only — hidden/inactive during drag), `+` menu footer, card `...` menu, rejected-drag toast action, `ProjectsListHeader` `?`, and `ProjectsListRow` status dropdown footer, closing enclosing dropdowns automatically.
- [ ] **AC-5 (Legacy `REVISION_NEEDED` Normalized):** Seeded/legacy Content rows with status `"REVISION_NEEDED"` appear under column `In Progress` with sub-status `"Perlu Revisi"` on Kanban and group cleanly under `"REVISION"` in List `groupBy: "status"`.
- [ ] **AC-6 (Invariants & Verification Gates):** `ProjectsBoardView.tsx` and `ProjectsListView.tsx` both remain `<= 250 LOC`; `npm run drift:check`, unit tests (`workItems.test.ts` + new modal/store tests), `npm run build:check`, and browser manual QA on `/?mode=tasks&view=board` and `/?mode=tasks&view=list` pass.
