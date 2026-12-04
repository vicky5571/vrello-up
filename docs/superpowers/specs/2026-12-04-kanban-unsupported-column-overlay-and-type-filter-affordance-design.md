# Spec: Kanban Unsupported-Status Column Overlay & Type-Filter Affordance

- **Date:** 2026-12-04
- **Status:** Draft (Checkpoint 2 Scope Approved)
- **ADR:** [ADR-0114](../../adr/0114-kanban-unsupported-column-overlay-and-type-filter-affordance.md)
- **Associated Plan:** [2026-12-04-kanban-unsupported-column-overlay-and-type-filter-affordance.md](../plans/2026-12-04-kanban-unsupported-column-overlay-and-type-filter-affordance.md)

---

## 1. Executive Summary

On the Kanban Board (`/?mode=tasks&view=board`), each work item type (`content`, `event`, `placement`) supports a distinct subset of workflow status columns defined in `VALID_COLUMNS_BY_TYPE` (`src/lib/marcom/workItems.ts`):
- `content`: `["To Do", "In Progress", "In Review", "Done", "Archived"]`
- `event`: `["To Do", "In Progress", "Done", "Cancelled"]`
- `placement`: `["To Do", "In Progress", "Done", "Blocked"]`

Currently, unsupported columns still highlight with a positive blue drop ring (`isOver && "ring-2 ring-blue-500/40 ..."`) and blue insertion line (`DropLineIndicator`) during drag, only rejecting the drop after mouse release via `toast.info`. Similarly, filtering by a specific work item type in `ProjectsFilterBar` leaves unsupported columns visually indistinguishable from empty valid columns (`"Drop cards here"`).

This specification defines **Option B (Dual-Mode Unsupported Column Overlay)**:
1. **At rest with active type filter (`projectsFilters.types.length > 0`):** Any column supported by none of the selected types renders a non-interactive overlay `<div>` explaining why the column is unavailable for the selected type(s).
2. **During an active drag (`activeItem !== null`):** Drag context overrides any filter state. Any column not supported by `activeItem._type` suppresses `dropIndicator` and the blue `isOver` ring, and displays the unsupported-column overlay `<div>` (with elevated visual warning if the pointer is actively hovering over it).
3. **Collision-safe `useDroppable` preservation:** `useDroppable({ id: column })` remains mounted and enabled on all columns with `pointer-events-none` on the overlay `<div>` so `ProjectsBoardView`'s `pointerWithin` + `closestCenter` collision detector never spills rejected drops into adjacent valid columns.

---

## 2. UX Flow & Visual States

### 2.1 Column Support Matrix

| Column | `content` | `event` | `placement` |
|---|---|---|---|
| `To Do` | Supported | Supported | Supported |
| `In Progress` | Supported | Supported | Supported |
| `In Review` | Supported | Unsupported | Unsupported |
| `Done` | Supported | Supported | Supported |
| `Blocked` | Unsupported | Unsupported | Supported |
| `Cancelled` | Unsupported | Supported | Unsupported |
| `Archived` *(when `showArchived`)* | Supported | Unsupported | Unsupported |

### 2.2 Visual States by Mode

| State | Trigger Condition | Overlay Rendered? | `isOver` Ring & `DropLineIndicator` | Empty State Prompt (`"Drop cards here"`) | Overlay Visual Emphasis |
|---|---|---|---|---|---|
| **S0: Idle / Filter = `All`** | `activeItem === null` and `selectedTypes.length === 0` | No | N/A | Shown if `items.length === 0` | None |
| **S1: Idle / Filtered (Column Supported)** | `activeItem === null` and `selectedTypes.some(t => VALID_COLUMNS_BY_TYPE[t].includes(column))` | No | N/A | Shown if `items.length === 0` | None |
| **S2: Idle / Filtered (Column Unsupported)** | `activeItem === null`, `selectedTypes.length > 0`, and no selected type supports `column` | **Yes** | N/A | Visually covered by overlay (hidden behind frosted surface or suppressed when overlaid) | Neutral muted slate frosted backdrop (`bg-slate-100/80 dark:bg-[#0f121b]/85 backdrop-blur-[2px]`), dashed border, subtle `Ban` icon, Indonesian message & supported-status chips |
| **S3: Dragging (Column Supported for `activeItem._type`)** | `activeItem !== null` and `VALID_COLUMNS_BY_TYPE[activeItem._type].includes(column)` | No | Allowed (`blue` ring + `DropLineIndicator`) | Shown if `items.length === 0` | None (drag-supported column behaves normally even if previously filtered state had restricted other types) |
| **S4: Dragging Over Board (Column Unsupported, Not Hovered)** | `activeItem !== null`, `!VALID_COLUMNS_BY_TYPE[activeItem._type].includes(column)`, `!isOver` | **Yes** | Suppressed (`false`) | Visually covered by overlay | Muted frosted layer (`pointer-events-none`) clearly fading out the column interior and communicating unsupported status |
| **S5: Dragging Hovering Unsupported Column** | `activeItem !== null`, `!VALID_COLUMNS_BY_TYPE[activeItem._type].includes(column)`, `isOver === true` | **Yes** | Blue ring & `DropLineIndicator` **suppressed**; subtle amber/rose border ring (`ring-2 ring-amber-500/40 dark:ring-amber-400/35`) | Visually covered by overlay | Elevated contrast (`cursor-not-allowed` affordance via overlay emphasis text `"Tidak Dapat Dipindah ke Sini"`) while keeping `pointer-events-none` on overlay so `useDroppable` absorbs the release |

### 2.3 Copy Contract (Deterministic Indonesian UI Labels)

Type display labels map strictly to match `ProjectsFilterBar` pills:
- `content` → `"Content"`
- `event` → `"Event"`
- `placement` → `"Placement"`

Overlay text Rules:
1. **Header badge inside overlay:**
   - Hovering while dragging (`isOver && dragActive`): `"Tidak Dapat Dipindah ke Sini"`
   - Otherwise (drag non-hovered or filter at rest): `"Status Tidak Didukung"`
2. **Primary explanation sentence:**
   - Single active type (`[t]`): `` `${TYPE_LABEL[t]} tidak memiliki status "${column}"` `` (e.g., `Placement tidak memiliki status "In Review"`).
   - Multi-select filter (`[t1, t2]`, e.g. `Event & Placement` on `In Review`): `` `${joinedLabels} tidak memiliki status "${column}"` `` (joined cleanly, e.g., `Event & Placement`).
3. **Supported statuses hint (shown cleanly inside overlay pill/list):**
   - Single active type: `` `Didukung: ${VALID_COLUMNS_BY_TYPE[t].filter((c) => showArchived || c !== "Archived").join(" · ")}` `` (e.g., for `Placement`: `Didukung: To Do · In Progress · Done · Blocked`). Note: omit `"Archived"` from the hint unless `Archived` visibility is relevant or keep canonical `VALID_COLUMNS_BY_TYPE[t]` excluding `"Archived"` unless `column === "Archived"` or `showArchived === true` — let us keep `VALID_COLUMNS_BY_TYPE[t].filter((c) => showArchived || c !== "Archived")` so users are not told `"Archived"` is a destination when `"Tampilkan Arsip"` is off! Wait — if a user toggles `"Tampilkan Arsip"` on, `"Archived"` appears cleanly in the hint too).
   - Multi-select filter: list compact per-type supported summary or `"Pilih tipe lain atau pindah ke kolom yang didukung"`.

---

## 3. State Machine & Transitions

### 3.1 Mode Resolution State Machine

```text
Inputs:
  - activeItem: MarcomWorkItem | null
  - selectedTypes: MarcomWorkItemType[]   (projectsFilters.types)
  - column: ProjectsColumn
  - isOver: boolean                       (from @dnd-kit/core useDroppable)

Effective Type Context Resolution:
  effectiveTypes = activeItem !== null ? [activeItem._type] : selectedTypes

Transition Guard:
  isColumnSupported =
    effectiveTypes.length === 0
      ? true
      : effectiveTypes.some((type) => VALID_COLUMNS_BY_TYPE[type].includes(column))

Overlay Active Condition:
  isUnsupportedOverlayVisible = !isColumnSupported
```

### 3.2 Drag-and-Drop Lifecycle & Guard Transitions

| Phase / Trigger | Current State | Guard Condition | Next State & Side Effects |
|---|---|---|---|
| `onDragStart(event)` | `activeItem === null` | `active.data.current?.item` exists | `activeItem` set to dragged `MarcomWorkItem`. All columns re-evaluate `isColumnSupported` using `[activeItem._type]`. Supported columns for `activeItem._type` remain interactive; unsupported columns immediately display the `S4` overlay. |
| `onDragOver(event)` over column `C` or item in column `C` | `activeItem !== null` | `!VALID_COLUMNS_BY_TYPE[activeItem._type].includes(C)` | Set `dropIndicator` to `null` (if non-null). Do **not** set `{ column: C, ... }`. Prevent positive blue border highlight in `ProjectsBoardColumn`. Transition hovered column overlay to `S5` emphasis via `useDroppable.isOver`. |
| `onDragOver(event)` over supported column `C` | `activeItem !== null` | `VALID_COLUMNS_BY_TYPE[activeItem._type].includes(C)` | Compute and set `dropIndicator` (`before` / `after` / `bottom`) normally. |
| `onDragEnd(event)` released over unsupported column `C` | `activeItem !== null` | `pointerWithin` returns `over.id === C` (or item inside `C`) and `mapColumnToStatus(activeItem._type, C) === null` | `activeItem` reset to `null`; `dropIndicator` reset to `null`. `moveToColumn` sees `newStatus === null`, calls `toast.info(\`Transisi status tidak didukung untuk kolom "${C}"\`)`, and exits without calling API or mutating store. Overlay returns smoothly to `S0` or `S1`/`S2` (depending on `projectsFilters.types`). |
| `onDragCancel()` | `activeItem !== null` | User presses `Escape` | `activeItem` reset to `null`; `dropIndicator` reset to `null`; columns revert smoothly to filter-mode state (`S0`/`S1`/`S2`). |
| Filter pill toggle (`ProjectsFilterBar`) | `activeItem === null` | `projectsFilters.types` updates | `effectiveTypes` updates reactively on next render; unsupported columns transition cleanly between `S0`/`S1` and `S2`. |

---

## 4. Data Contracts, SSOT & Schema Impact

- **SSOT Domain Types (`src/types/index.ts`):** **Zero changes.** All behavior derives directly from existing canonical `MarcomWorkItem`, `MarcomWorkItemType`, and `ProjectsColumn` definitions.
- **SQL / Database Schema:** **Zero changes.** No migrations, new columns, or status enum modifications.
- **Backend API Contracts:** **Zero changes.** No API endpoint contracts change; `moveToColumn` still performs the optimistic/API mutation only when `mapColumnToStatus(item._type, targetColumn)` returns a valid status string.
- **Store Schema (`useWorkspaceStore`):** **Zero changes.** Existing `projectsFilters.types` (`MarcomWorkItemType[]`) is read reactively as the source of truth for filter state.
- **Canonical Workflow Mapping (`src/lib/marcom/workItems.ts`):** `VALID_COLUMNS_BY_TYPE` remains the single authoritative source of truth for column compatibility.

---

## 5. Pure Logic Signatures (`src/lib/marcom/workItems.ts`)

Add pure, unit-testable functions alongside `VALID_COLUMNS_BY_TYPE` so compatibility rules stay centralized and `ProjectsBoardView.tsx` remains under the 250 LOC invariant:

```ts
export interface UnsupportedColumnInfo {
  column: ProjectsColumn;
  mode: "drag" | "filter";
  activeTypes: MarcomWorkItemType[];
  reasonText: string;
  supportedColumnsHint: ProjectsColumn[];
}

export const WORK_ITEM_TYPE_LABELS: Record<MarcomWorkItemType, string> = {
  content: "Content",
  event: "Event",
  placement: "Placement",
};
```

### 5.1 `getEffectiveColumnTypes`
```ts
export function getEffectiveColumnTypes(
  activeItemType: MarcomWorkItemType | null,
  filterTypes: readonly MarcomWorkItemType[],
): MarcomWorkItemType[]
```
- **Contract:**
  - When `activeItemType !== null`, returns `[activeItemType]` (drag context always takes precedence over `filterTypes`).
  - Otherwise, returns `[...filterTypes]` (when empty, represents `"All"`).

### 5.2 `isColumnSupportedForTypes`
```ts
export function isColumnSupportedForTypes(
  column: ProjectsColumn,
  types: readonly MarcomWorkItemType[],
): boolean
```
- **Contract:**
  - If `types.length === 0`, returns `true` (all columns active under `"All"` filter).
  - Otherwise returns `types.some((type) => VALID_COLUMNS_BY_TYPE[type].includes(column))`.

### 5.3 `getUnsupportedColumnInfo`
```ts
export function getUnsupportedColumnInfo(params: {
  column: ProjectsColumn;
  activeItemType: MarcomWorkItemType | null;
  filterTypes: readonly MarcomWorkItemType[];
  showArchived?: boolean;
}): UnsupportedColumnInfo | null
```
- **Contract:**
  1. Computes `effectiveTypes = getEffectiveColumnTypes(params.activeItemType, params.filterTypes)`.
  2. Calls `isColumnSupportedForTypes(params.column, effectiveTypes)`. If `true`, returns `null`.
  3. Resolves `mode = params.activeItemType !== null ? "drag" : "filter"`.
  4. Formats `reasonText`:
     - Maps `effectiveTypes` via `WORK_ITEM_TYPE_LABELS[type]`.
     - Single type: `` `${label} tidak memiliki status "${params.column}"` ``.
     - Multiple types (e.g. `Event & Placement`): `` `${labels.join(" & ")} tidak memiliki status "${params.column}"` `` (for 3 types, future-safe comma/`&` join, though 3 types currently cover every column).
  5. Resolves `supportedColumnsHint`:
     - If `effectiveTypes.length === 1`: returns `VALID_COLUMNS_BY_TYPE[effectiveTypes[0]]`, filtering out `"Archived"` unless `params.showArchived` is `true`.
     - If `effectiveTypes.length > 1`: returns deduplicated union of supported columns across `effectiveTypes` in `PROJECTS_COLUMN_ORDER` order (excluding `"Archived"` unless `params.showArchived` is `true`).

---

## 6. Component & Hook Integration Contracts

### 6.1 `src/components/views/ProjectsView/useProjectsBoard.ts`
1. **Return `activeFilterTypes`:** Expose `activeFilterTypes: projectsFilters.types` from the hook return object so `ProjectsBoardView.tsx` does not duplicate store selectors.
2. **Guard `dropIndicator` in `handleDragOver`:**
   - Resolve `targetColumn` for both column targets (`PROJECTS_COLUMN_ORDER_WITH_ARCHIVED.includes(overId as ProjectsColumn)`) and item targets (`overId.includes(":")` -> `getWorkItemColumn(overItem)`).
   - Before calling `setDropIndicator(...)`, check `isColumnSupportedForTypes(targetColumn, [activeItemData._type])`.
   - If unsupported, set `dropIndicator` to `null` (`setDropIndicator((prev) => (prev === null ? prev : null))`) and return early.
   - Effect: `ProjectsBoardColumn` will never receive a `DropLineIndicator` while hovering an unsupported column or edge-case card inside it.
3. **Preserve `moveToColumn` Guard & Add `handleDragCancel`:**
   - Keep `const newStatus = mapColumnToStatus(item._type, targetColumn); if (!newStatus) { toast.info(...); return; }` intact as defense-in-depth for both pointer drops and keyboard DnD (`KeyboardSensor`).
   - Add and return `handleDragCancel` (`setActiveItem(null); setDropIndicator(null);`) so pressing `Escape` never leaves columns stuck in drag-overlay state.

### 6.2 `src/components/views/ProjectsView/ProjectsBoardView.tsx`
1. Destructure `activeFilterTypes` and `handleDragCancel` from `useProjectsBoard()`.
2. Pass `onDragCancel={handleDragCancel}` to `<DndContext>`.
3. Keep `collisionDetectionStrategy` (`pointerWithin` + `closestCenter`) completely unchanged.
3. Inside the column `.map((column) => ...)`, compute:
   ```ts
   const unsupportedInfo = getUnsupportedColumnInfo({
     column,
     activeItemType: activeItem?._type ?? null,
     filterTypes: activeFilterTypes,
     showArchived,
   });
   ```
   Pass `unsupportedInfo={unsupportedInfo}` to `<ProjectsBoardColumn />`.
4. Maintain coordinator LOC invariant (`ProjectsBoardView.tsx` currently 199 LOC -> remains `< 215 LOC`, well below the 250 LOC limit).

### 6.3 `src/components/views/ProjectsView/ProjectsBoardColumn.tsx`
1. Extend `ProjectsBoardColumnProps` with `unsupportedInfo?: UnsupportedColumnInfo | null`.
2. **Root Container (`<div ref={setNodeRef}>`):**
   - Add `relative` to base className so the overlay anchors cleanly to the visible column shell rather than scrolling out of view inside the inner `overflow-y-auto` list.
   - Keep `useDroppable({ id: column })` permanently active (`disabled` must **NOT** be set).
   - Conditional hover ring:
     - Positive blue highlight ONLY when `isOver && !unsupportedInfo`: `"ring-2 ring-blue-500/40 bg-blue-50/20 dark:bg-blue-950/20"`.
     - Warning/blocked border cue when `isOver && unsupportedInfo`: `"ring-2 ring-amber-500/45 bg-amber-50/20 dark:bg-amber-950/20"`.
3. **Column Header & Interactive Controls:**
   - Keep column header (`z-30 relative` or rendered above body overlay, OR positioned below header inside the body wrapper) accessible so column title, count badge, select-all checkbox (when applicable), and `+` menu remain cleanly anchored, **or** decide exact stacking:
     - **Design Choice:** Anchor the overlay over the **column body region** (`<div className="relative flex-1 min-h-0 flex flex-col">` wrapping the scrollable card list + empty state) rather than covering the column header!
     - **Why body-region anchoring is superior:** Keeps column status title (`"In Review"`) clearly legible above the overlay without duplicate title rendering, preserves the `+` quick-create and header checkboxes from accidental dark/blur obstruction, and ensures `"overlay layer on top of that status div section"` directly targets the drop-zone body area cleanly.
4. **Overlay `<div>` Anatomy (inside body wrapper when `unsupportedInfo` is non-null):**
   - Outer wrapper: `absolute inset-0 z-20 pointer-events-none flex flex-col items-center justify-center p-4 text-center rounded-xl transition-opacity duration-150`
   - Surface & border: `bg-slate-100/85 dark:bg-[#0f121b]/88 backdrop-blur-[2px] border border-dashed` (`border-amber-400/70 dark:border-amber-500/45` when `isOver && unsupportedInfo.mode === "drag"`, else `border-slate-300/80 dark:border-slate-700/80`).
   - Content elements:
     - Compact icon badge (`Ban` from `lucide-react`, muted slate or amber on active drag hover).
     - Primary badge title: `isOver && unsupportedInfo.mode === "drag" ? "Tidak Dapat Dipindah ke Sini" : "Status Tidak Didukung"`.
     - Explanation text (`unsupportedInfo.reasonText`).
     - Supported statuses pill row/text (`Didukung: ...` rendered from `unsupportedInfo.supportedColumnsHint`).
   - Empty state interaction & sizing: When `unsupportedInfo` is active and `items.length === 0`, apply `min-h-[160px]` to the body wrapper so the overlay has vertical breathing room, and suppress rendering `"Drop cards here"` underneath the overlay so users never see contradictory drop-prompt text ghosted behind a translucent backdrop.

---

## 7. Failure & Recovery Modes

| Scenario / Failure Mode | Expected Behavior & Safeguard |
|---|---|
| **User drags and drops onto an overlaid column anyway** | `useDroppable` remains enabled (`pointer-events-none` on overlay) so `pointerWithin` catches the drop target as that unsupported column (`C`). `handleDragEnd` invokes `moveToColumn(activeItem, C)`, where `mapColumnToStatus` returns `null`, shows `toast.info(\`Transisi status tidak didukung untuk kolom "${C}"\`)`, and returns without modifying state or calling any API. Adjacent columns (`Done`, `In Progress`) are never accidentally targeted. |
| **User hovers over an edge-case legacy item card inside an unsupported column** | `handleDragOver` resolves `targetColumn = getWorkItemColumn(overItem)`, sees `!isColumnSupportedForTypes(targetColumn, [activeItemData._type])`, clears `dropIndicator` to `null`, and exits before rendering any `DropLineIndicator` between cards. |
| **Keyboard DnD (`KeyboardSensor`) navigates onto an unsupported column** | Overlay `isOver` amber cue updates visually if targeted, no `DropLineIndicator` renders, and pressing Space/Enter to drop triggers `moveToColumn` guard + `toast.info` feedback cleanly (critical for screen-reader/keyboard accessibility). |
| **Rapid drag cancellation (`Escape`) or browser pointer interruption** | `handleDragCancel` / `handleDragEnd` resets `activeItem` and `dropIndicator` to `null`; columns immediately revert from drag-mode (`S3`/`S4`/`S5`) to current filter-mode state (`S0`/`S1`/`S2`). |
| **User toggles `ProjectsFilterBar` type pills multiple times (`Content` + `Placement`)** | Union evaluation (`selectedTypes.some(...)`) ensures columns supported by at least one selected type remain active (`In Review` stays open for `Content`, `Blocked` stays open for `Placement`, `Cancelled` shows the overlay naming both excluded types). Clicking `"All"` (`types = []`) immediately clears all overlays. |
| **User toggles `"Tampilkan Arsip"` (`showArchived`)** | `"Archived"` follows the exact same helper (`VALID_COLUMNS_BY_TYPE.content` includes `"Archived"`; `event` and `placement` do not). When `showArchived` is `false`, `"Archived"` is omitted from `supportedColumnsHint` so the overlay does not advertise an invisible column. |
| **Mobile / Narrow horizontal board scrolling** | Overlay is `absolute inset-0` inside the fixed-width (`w-72`) column body wrapper, not fixed to the viewport, so horizontal Kanban scrolling never misaligns overlays across columns. |

---

## 8. Non-Goals

- Filtering or disabling options inside `ProjectsBoardColumn`'s `+` quick-create menu (lines 150–183, currently handled safely via `mapColumnToStatus(type, col) || undefined` when initiating creation) — kept unchanged to preserve tight scope; can be addressed in a separate UX cleanup if requested.
- Filtering column choices inside `ProjectsBulkActionBar` dropdown — kept unchanged in this spec (`handleBulkMove` handles mixed/unsupported bulk targets separately).
- Collapsing/hiding columns when filtered or altering `VALID_COLUMNS_BY_TYPE` workflow definitions.
- Backend API, SQL schema, List View, or Calendar View changes.

---

## 9. Acceptance Criteria & Verification Checklist

- [ ] **AC-1 (`All` Filter at Rest):** With `All` filter active (`types = []`) and no active drag, zero columns show the unsupported overlay.
- [ ] **AC-2 (Single-Type Filter at Rest):** Selecting `Placement` immediately renders the overlay on `In Review`, `Cancelled` (and `Archived` if `showArchived` is on) with `"Placement tidak memiliki status ..."` and `"Didukung: To Do · In Progress · Done · Blocked"`; `To Do`, `In Progress`, `Done`, and `Blocked` remain unobstructed.
- [ ] **AC-3 (Multi-Select Filter at Rest):** Selecting `Event` + `Placement` keeps `To Do`, `In Progress`, `Done`, `Blocked`, and `Cancelled` unobstructed, and overlays `In Review` (and `Archived` if shown).
- [ ] **AC-4 (Drag Precedence Over Filter):** Even when filter is `All` (or `Content` + `Placement`), dragging a `Placement` card immediately shows overlays on `In Review`, `Cancelled` (and `Archived`), while keeping `To Do`, `In Progress`, `Done`, `Blocked` clear and active.
- [ ] **AC-5 (No Positive Drop Ring / Line on Unsupported Column):** Hovering a dragged `Placement` card over `In Review` suppresses both `DropLineIndicator` and the blue `isOver` ring, showing amber warning ring + `"Tidak Dapat Dipindah ke Sini"`.
- [ ] **AC-6 (No Neighbor Spillover):** Releasing a dragged `Placement` card inside `In Review` keeps the item in its original column (`In Progress` / `To Do`), triggers `toast.info`, and NEVER moves the item into neighboring `Done`.
- [ ] **AC-7 (`<= 250 LOC` & Architecture Invariants):** `ProjectsBoardView.tsx` remains under 250 LOC, `npm run drift:check` passes, `workItems.test.ts` covers all pure helpers, and `npm test && npm run build:check` pass when implemented.
