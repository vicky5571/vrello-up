# ADR 0114: Kanban Board Unsupported Column Overlay and Type-Filter Affordance

- **Status:** APPROVED
- **Date:** 2026-12-04
- **Author:** Senior Software Engineer & Principal Systems Architect
- **References:** `src/lib/marcom/workItems.ts`, `src/components/views/ProjectsView/ProjectsBoardColumn.tsx`, `src/components/views/ProjectsView/useProjectsBoard.ts`

---

## 1. Context & Business Problem

Vrello Up's unified **Projects Kanban Board** (`src/components/views/ProjectsView/ProjectsBoardView.tsx`) consolidates three distinct Marcom work-item domains onto a shared 6-column board (`To Do`, `In Progress`, `In Review`, `Done`, `Blocked`, `Cancelled`, plus optional `Archived`):

| Work-Item Type | Supported Columns (`VALID_COLUMNS_BY_TYPE`) | Unsupported Columns |
| :--- | :--- | :--- |
| **Content** (`content`) | `To Do`, `In Progress`, `In Review`, `Done`, `Archived` | `Blocked`, `Cancelled` |
| **Event** (`event`) | `To Do`, `In Progress`, `Done`, `Cancelled` | `In Review`, `Blocked`, `Archived` |
| **Placement** (`placement`) | `To Do`, `In Progress`, `Done`, `Blocked` | `In Review`, `Cancelled`, `Archived` |

### Observed Drag-and-Drop & Filter UX Defects
1. **Misleading Valid-Drop Visual Affordance During Drag (`useProjectsBoard.ts:150-214`, `ProjectsBoardColumn.tsx:89-92`):**
   - When dragging a `Placement` card over `"In Review"`, `handleDragOver` sets `dropIndicator` inside `"In Review"` and `ProjectsBoardColumn` renders the blue valid-drop highlight (`ring-2 ring-blue-500/40 bg-blue-50/20`) as if the drop is valid.
   - Only *after* releasing the pointer does `moveToColumn` check `mapColumnToStatus("placement", "In Review") === null` and reject the move with a top-right toast (`"Transisi status tidak didukung untuk kolom \"In Review\""`).
2. **No Visual Cue When Filtering by Type (`ProjectsFilterBar.tsx:56-62`):**
   - Selecting `Placement` (or `Event`) in the type filter bar leaves unsupported columns (`In Review`, `Cancelled`) visually identical to active workflow columns, forcing users to guess or attempt invalid drags before discovering why columns stay empty.

---

## 2. Options Considered

### Option A: Drag-Time `pointer-events-none` Overlay Only
- Render a frosted overlay `<div>` with an unsupported-status message (`"Status Tidak Didukung"`) over incompatible columns **only while `activeItem !== null`**, keeping `useDroppable` active (`pointer-events-none` on overlay) and suppressing `dropIndicator` / blue `isOver` highlight.
- **Pros:** Leaves the board completely clean when browsing `All` work items; fixes drag-time visual affordance and prevents `closestCenter` spillover.
- **Cons:** Provides no proactive cue when a user filters down to a single work-item type (e.g., clicking the `Placement` pill in `ProjectsFilterBar`).

### Option B: Drag-Time + Active Type-Filter Overlay Layer (Chosen)
- Everything in Option A during active drag (`activeItem !== null`), **plus** when `projectsFilters.types.length > 0` at rest (`activeItem === null`), any column supported by **none** of the currently selected types (`!selectedTypes.some((t) => isColumnSupportedForType(t, column))`) also renders the frosted `pointer-events-none` overlay (`"Tidak tersedia untuk ${typeLabels}"`).
- Keep `useDroppable({ id: column })` active so `@dnd-kit`'s `pointerWithin` + `closestCenter` collision detection captures the pointer over the unsupported column and never spills accidental drops onto neighboring columns (`Done` or `In Progress`).
- **Pros:** Proactive at both rest (when type-filtered) and drag-time; zero `closestCenter` spillover bugs; handles multi-select `projectsFilters.types` cleanly (`selectedTypes.some(...)`); works across `Content`, `Event`, and `Placement` from `VALID_COLUMNS_BY_TYPE` SSOT.
- **Cons:** Couples `useProjectsBoard` / `ProjectsBoardColumn` to `projectsFilters.types` and adds visual dimming over filtered-out columns even when `0` items are being dragged.

### Option C: Disable `useDroppable` (`disabled: !isSupported`) Only
- Pass `disabled: !isSupported` to `@dnd-kit`'s `useDroppable` without keeping the column as a drop barrier.
- **Pros:** Smallest code diff.
- **Cons:** **Severe UX defect with `ProjectsBoardView.tsx:61-67`:** `collisionDetectionStrategy` falls back from `pointerWithin` to `closestCenter`. Disabling `In Review` causes dragging a `Placement` over `In Review` to snap the drop onto adjacent `In Progress` or `Done`, mutating status unintentionally.

---

## 3. Deep Trade-Off Matrix

| Evaluation Dimension | Option A (Drag-Time Only) | Option B (Drag-Time + Type-Filter Rest Overlay — Chosen) | Option C (Disable `useDroppable`) |
| :--- | :--- | :--- | :--- |
| **Business & Operational Continuity** | Safe drag prevention; no idle cue when type-filtered | **Proactive at both filter-time and drag-time; zero spillover; easy rollback** | **Broken** — `closestCenter` can silently complete/move cards into adjacent columns |
| **Engineering Cost & Complexity** | Low LOC; pure helpers in `workItems.ts` | **Low-moderate LOC; single shared helper in `workItems.ts`** | Low LOC, requires rewriting `collisionDetection` |
| **Data Integrity & Visual Clarity** | Clean at rest; instant drag feedback | **Clean when `All`; explicit workflow boundary when filtered or dragging** | Misroutes status updates |

---

## 4. Decision & Technical Architecture

**Decision:** Adopt **Option B (Drag-Time & Type-Filter Overlay Layer)** while keeping `@dnd-kit/core`'s `useDroppable({ id: column })` enabled on every rendered column.

**Why Option B Wins:**
1. **Immediate Visual Affordance Before & During Drag:** Users get zero clutter in the default `"All"` board view, proactive workflow clarity when filtering by type(s) in `ProjectsFilterBar` (`projectsFilters.types`), and real-time drag-time boundary feedback when dragging a card whose `_type` does not support a target column.
2. **Collision Safety (`pointerWithin` + `closestCenter`):** Keeping `useDroppable` active on unsupported columns guarantees that `ProjectsBoardView`'s `collisionDetectionStrategy` catches the pointer inside the incompatible column and cleanly aborts (`moveToColumn` returns early without mutating state) instead of falling through to `closestCenter` and dropping cards into adjacent valid columns (e.g., `"Done"`).
3. **Invariant Compliance (`<= 250 LOC` & SSOT):** Pure compatibility evaluation (`isColumnSupportedForTypes`, `getUnsupportedColumnCopy`, or equivalent pure helper) lives in `src/lib/marcom/workItems.ts` alongside `VALID_COLUMNS_BY_TYPE`, keeping `ProjectsBoardView.tsx` (199 LOC) well below the 250 LOC coordinator threshold.

**Core Technical Design:**
1. **Dual-Mode Support Evaluation:**
   - **Drag context (`activeItem !== null`):** Support for `column` is evaluated exclusively against `[activeItem._type]`. Drag context takes precedence over any active filter so dragging an item of type X never inherits stale filter state.
   - **Rest/filter context (`activeItem === null`):** Support is evaluated against `projectsFilters.types` (`MarcomWorkItemType[]`). When empty (`"All"`), every column is supported. When non-empty (single or multi-select), a column is unsupported iff **none** of the selected types supports it (`!selectedTypes.some((t) => VALID_COLUMNS_BY_TYPE[t].includes(column))`).
2. **Drag State & Drop Indicator Guard (`useProjectsBoard.ts`):**
   - In `handleDragOver`, before updating `dropIndicator`, resolve `targetColumn` and verify `VALID_COLUMNS_BY_TYPE[activeItemData._type].includes(targetColumn)`. If unsupported, clear `dropIndicator` to `null` so no blue insertion line or positive drop zone cue renders inside the unsupported column.
   - `moveToColumn` remains the final runtime guard via `mapColumnToStatus(item._type, targetColumn)`.
3. **Non-Blocking Overlay `<div>` (`ProjectsBoardColumn.tsx`):**
   - Add `relative` positioning to the root `<div ref={setNodeRef}>` container so the overlay anchors to the visible column frame rather than scrolling inside the inner `overflow-y-auto` card list.
   - Suppress the positive blue focus ring (`isOver && ...`) when the column is unsupported in drag mode.
   - Render an overlay `<div className="... pointer-events-none ...">` above the column content (`z-20`) explaining that the selected/dragged work item type(s) do not support this status and listing supported statuses or item types. `pointer-events-none` ensures pointer collision stays bound to `useDroppable` while preventing accidental interaction with underlying empty-state drop prompts.

---

## 5. Consequences & Accepted Trade-offs

### Positive Consequences
- Eliminates silent/confusing dead drops and premature blue ring highlights across `"In Review"`, `"Blocked"`, and `"Cancelled"` when dragging incompatible types.
- Educates marketing operations users directly inside the workspace UI about per-type lifecycle rules (`ContentPost`, `FieldEvent`, `Placement`) without requiring external documentation.
- Preserves existing keyboard/pointer drag-and-drop architecture and rollback simplicity.

### Negative Consequences & Accepted Technical Debt
- **Overlay covers scrolled column area only visually:** If a column has a fixed scrollable viewport, an `inset-0` overlay anchored to the column root (`relative`) covers the whole visible column container rather than individual cards, which also visually obscures any legacy/edge-case cards inside that column while active (though at rest, incompatible filtered cards are already excluded by `applyProjectsFilters`, and during drag, seeing inside an incompatible target column is unnecessary).
- **Quick-create (`+`) & Bulk Action menus remain orthogonal unless explicitly scoped:** This ADR governs the Kanban column overlay and drag/filter affordance; `ProjectsBoardColumn`'s `+` menu and `ProjectsBulkActionBar` dropdown compatibility guards require explicit scope confirmation in the Specification phase.
- **No automated visual regression for drag-state screenshots in unit tests:** Automated verification relies on pure TypeScript logic tests in `workItems.test.ts` and hook/component behavior tests, plus manual browser verification of the overlay layer during live drag.

