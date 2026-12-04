# Implementation Plan: Kanban Unsupported-Status Column Overlay & Type-Filter Affordance

- **Date:** 2026-12-04
- **Status:** Ready for Implementation (Checkpoint 3 Approved)
- **ADR:** [ADR-0114](../../adr/0114-kanban-unsupported-column-overlay-and-type-filter-affordance.md)
- **Spec:** [2026-12-04-kanban-unsupported-column-overlay-and-type-filter-affordance-design.md](../specs/2026-12-04-kanban-unsupported-column-overlay-and-type-filter-affordance-design.md)
- **Handover:** [handover-kanban-unsupported-column-overlay-and-type-filter-affordance.md](../../handover-kanban-unsupported-column-overlay-and-type-filter-affordance.md)

---

## 1. File Manifest & LOC Impact

| File Path | Role in Change | Current LOC | Estimated Delta | Projected LOC | Invariant Notes |
|---|---|---:|---:|---:|---|
| `src/lib/marcom/workItems.ts` | Add `UnsupportedColumnInfo`, `WORK_ITEM_TYPE_LABELS`, `getEffectiveColumnTypes`, `isColumnSupportedForTypes`, `getUnsupportedColumnInfo` | 141 | +55 | ~196 | Pure domain helper module; single source on `VALID_COLUMNS_BY_TYPE` |
| `src/lib/marcom/workItems.test.ts` | Unit tests covering all overlay & filter compatibility combinations | 206 | +75 | ~281 | Verified with `node --test` |
| `src/components/views/ProjectsView/useProjectsBoard.ts` | Expose `activeFilterTypes`, guard `handleDragOver`, add `handleDragCancel` | 448 | +22 | ~470 | Preserves `moveToColumn` guard & toast |
| `src/components/views/ProjectsView/ProjectsBoardColumn.tsx` | Accept `unsupportedInfo`, wrap body in `relative` container, render `pointer-events-none` overlay, suppress `isOver` blue ring & empty drop hint | 234 | +42 | ~276 | Keeps `useDroppable({ id: column })` active |
| `src/components/views/ProjectsView/ProjectsBoardView.tsx` | Destructure `activeFilterTypes` & `handleDragCancel`, wire `onDragCancel` + `getUnsupportedColumnInfo` | 199 | +10 | ~209 | Remains well below `<= 250 LOC` coordinator limit |

---

## 2. Engineering Phases & Dependencies

### Phase 1: Pure Compatibility Helpers & Unit Tests
**Depends on:** None (foundational module).

- [ ] **1.1** Export `UnsupportedColumnInfo` interface and `WORK_ITEM_TYPE_LABELS` map (`content` -> `"Content"`, `event` -> `"Event"`, `placement` -> `"Placement"`) in `src/lib/marcom/workItems.ts`.
- [ ] **1.2** Implement `getEffectiveColumnTypes(activeItemType, filterTypes)` so active drag type `[activeItemType]` overrides any filter state.
- [ ] **1.3** Implement `isColumnSupportedForTypes(column, types)` evaluating `types.length === 0 || types.some((t) => VALID_COLUMNS_BY_TYPE[t].includes(column))`.
- [ ] **1.4** Implement `getUnsupportedColumnInfo({ column, activeItemType, filterTypes, showArchived })` returning `null` when supported or deterministic metadata (`mode`, `reasonText`, `supportedColumnsHint`) when unsupported.
- [ ] **1.5** Add unit tests in `src/lib/marcom/workItems.test.ts` covering: `"All"` (`[]`), single-type (`content`, `event`, `placement`), multi-select union (`["event", "placement"]`, `["content", "placement"]`), drag-overrides-filter precedence, and `showArchived` (`false` vs `true`) hint omission/inclusion.

**Phase 1 Verification Gate:**
```bash
node --test src/lib/marcom/workItems.test.ts
```
Must report 0 failures before proceeding to Phase 2.

---

### Phase 2: Drag Guard, Filter Exposure & Cancel Handling in `useProjectsBoard.ts`
**Depends on:** Phase 1 (`isColumnSupportedForTypes` export).

- [ ] **2.1** Import `isColumnSupportedForTypes` from `@/lib/marcom/workItems` in `src/components/views/ProjectsView/useProjectsBoard.ts`.
- [ ] **2.2** In `handleDragOver`, guard both column-target (`PROJECTS_COLUMN_ORDER_WITH_ARCHIVED.includes(...)`) and card-target (`overId.includes(":")`) branches: if `!isColumnSupportedForTypes(targetColumn, [activeItemData._type])`, clear `dropIndicator` to `null` and return immediately.
- [ ] **2.3** Add `handleDragCancel = () => { setActiveItem(null); setDropIndicator(null); };` so `Escape` / interrupted drag cleanly exits drag-mode overlays.
- [ ] **2.4** Expose `activeFilterTypes: projectsFilters.types` and `handleDragCancel` in the hook return object.

**Phase 2 Verification Gate:**
TypeScript check across hooks/types (or defer combined `npm run build:check` immediately after Phase 3). Verify `moveToColumn` fallback `toast.info` remains intact.

---

### Phase 3: Column Overlay UI, Board Wiring & Verification
**Depends on:** Phase 1 (`UnsupportedColumnInfo`, `getUnsupportedColumnInfo`) & Phase 2 (`activeFilterTypes`, `handleDragCancel`, guarded `handleDragOver`).

- [ ] **3.1** Update `ProjectsBoardColumnProps` in `src/components/views/ProjectsView/ProjectsBoardColumn.tsx` to accept `unsupportedInfo?: UnsupportedColumnInfo | null`.
- [ ] **3.2** Keep `useDroppable({ id: column })` permanently active on the root `<div ref={setNodeRef}>`; suppress the blue `isOver` highlight when `unsupportedInfo` is active and apply amber warning border feedback when `isOver && unsupportedInfo`.
- [ ] **3.3** Wrap `{/* Cards List */}` and empty-state block in `<div className={cn("relative flex-1 min-h-0 flex flex-col", unsupportedInfo && items.length === 0 && "min-h-[160px]")}>` so the overlay covers the column body without obscuring the column header or scrolling off-screen inside long columns.
- [ ] **3.4** Suppress `"Drop cards here"` when `unsupportedInfo` is non-null, and render the `absolute inset-0 z-20 pointer-events-none` overlay `<div>` displaying `Ban` icon, status header (`"Tidak Dapat Dipindah ke Sini"` vs `"Status Tidak Didukung"`), `unsupportedInfo.reasonText`, and `supportedColumnsHint` chips.
- [ ] **3.5** Wire `activeFilterTypes`, `handleDragCancel` (`onDragCancel={handleDragCancel}` on `<DndContext>`), and `getUnsupportedColumnInfo` inside `src/components/views/ProjectsView/ProjectsBoardView.tsx`.

---

## 3. Risks & Mitigations

| Risk | Likelihood | Mitigation |
|---|---|---|
| Disabling `useDroppable` accidentally leaks pointer events to adjacent columns (`Done`) via `closestCenter` | Medium (if implemented wrongly) | Hard invariant in Handover Do-Not-Touch list: keep `useDroppable({ id: column })` active and put `pointer-events-none` on overlay `<div>`. |
| Populated unsupported column (e.g., `In Review` holding `Content` cards) scrolls overlay out of viewport | High (if anchored inside `overflow-y-auto`) | Anchor overlay on non-scrolling wrapper `<div className="relative flex-1 min-h-0 flex flex-col">` outside `overflow-y-auto`. |
| `Escape` key during drag leaves `activeItem` set and freezes columns in drag-overlay mode | Medium | Add explicit `handleDragCancel` in `useProjectsBoard.ts` wired to `onDragCancel` on `<DndContext>`. |
| `ProjectsBoardView.tsx` exceeds 250 LOC coordinator ceiling | Low | All pure branching/copy formatting isolated in `src/lib/marcom/workItems.ts` (`ProjectsBoardView.tsx` stays ~209 LOC). |

---

## 4. Final Verification Gate Protocol

Run **all** gates sequentially after Phase 3 and confirm live interactive behavior before marking implementation complete:

1. **Automated Unit Tests & Architectural Drift Check:**
   ```bash
   node --test src/lib/marcom/workItems.test.ts
   npm run drift:check
   npm test
   npm run build:check
   ```
   Expected: `drift:check` outputs `✅ No drift detected`, `npm test` outputs `fail 0`, `build:check` succeeds cleanly.
2. **Browser Manual Verification (`http://localhost:3000/?mode=tasks&view=board`):**
   - `All` filter active: 0 overlays visible.
   - Select `Placement` filter pill: overlays immediately appear on `In Review` and `Cancelled` (`Archived` too if `"Tampilkan Arsip"` is active), without covering headers.
   - Select `Event` + `Placement` multi-select: `In Review` overlaid (`Event & Placement tidak memiliki status "In Review"`), while `Blocked` and `Cancelled` remain active.
   - Reset to `All`, drag a `Placement` card over `In Review`: `In Review` shows overlay without blue ring or blue insertion line; release inside `In Review` -> card remains in original column, `toast.info` fires, zero unintended move to `Done`.
   - Press `Escape` mid-drag -> overlays clear immediately back to rest state.
