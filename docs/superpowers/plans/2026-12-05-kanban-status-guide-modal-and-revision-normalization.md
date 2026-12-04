# Implementation Plan: Kanban Category & Status Guide Modal, Multi-Popup Triggers & Legacy REVISION_NEEDED Normalization

- **Date:** 2026-12-05
- **Status:** Ready for Implementation (Checkpoint 3 Approved)
- **ADR:** [ADR-0115](../../adr/0115-kanban-status-guide-modal-and-legacy-revision-normalization.md)
- **Spec:** [2026-12-05-kanban-status-guide-modal-and-revision-normalization-design.md](../specs/2026-12-05-kanban-status-guide-modal-and-revision-normalization-design.md)
- **Handover:** [handover-kanban-status-guide-modal-and-revision-normalization.md](../../handover-kanban-status-guide-modal-and-revision-normalization.md)

---

## 1. File Manifest & LOC Impact

| File Path | Role in Change | Current LOC | Projected LOC | Invariant Notes |
|---|---|---:|---:|---|
| `src/lib/marcom/workItems.ts` | Add `normalizeContentStatus`, update `getWorkItemColumn` & `getWorkItemSubStatus`, export sub-status configs & `getProjectsStatusGuideData` | 224 | ~290 | Single source of truth for workflow rules & modal copy |
| `src/lib/marcom/workItems.test.ts` | Test `REVISION_NEEDED` normalization & `getProjectsStatusGuideData` completeness | 296 | ~355 | Verified with `node --test` |
| `src/components/views/ProjectsView/useProjectsStatusGuideStore.ts` | Ephemeral Zustand store (`isOpen`, `focusType`, `openGuide`, `setFocusType`, `closeGuide`) | 0 (new) | ~24 | Non-persisted; keeps `useWorkspaceStore.ts` untouched |
| `src/components/views/ProjectsView/ProjectsStatusGuideModal.tsx` | Centered responsive dialog (`Option 2` matrix + DB sub-status mapping) | 0 (new) | ~235 | Extracted modal keeps `*View.tsx` coordinators ≤ 250 LOC |
| `src/components/views/ProjectsView/projectsStatusGuide.test.ts` | Unit + invariant tests for guide store & modal triggers | 0 (new) | ~75 | Verified with `node --test` |
| `src/components/views/ProjectsView/ProjectsBoardView.tsx` | Add `?` trigger next to `"Tampilkan Arsip"` & mount `<ProjectsStatusGuideModal />` | 213 | ~226 | Remains well under `≤ 250 LOC` coordinator cap |
| `src/components/views/ProjectsView/ProjectsBoardColumn.tsx` | Filter-mode overlay guide CTA + `+` menu footer trigger | 292 | ~315 | Preserves ADR-0114 invariants (`useDroppable`, no `disabled:`) |
| `src/components/views/ProjectsView/ProjectsWorkItemCard.tsx` | Card `...` menu `"Kenapa status terbatas?"` footer trigger | 380 | ~392 | Closes `showMoveMenu` before opening modal |
| `src/components/views/ProjectsView/useProjectsBoard.ts` | Add Sonner `"Panduan"` action button on rejected-drag `toast.info` | 474 | ~482 | Uses imperative `useProjectsStatusGuideStore.getState()` |
| `src/components/views/ProjectsView/ProjectsListView.tsx` | Mount `<ProjectsStatusGuideModal />` cleanly for List mode | 118 | ~121 | Remains well under `≤ 250 LOC` coordinator cap |
| `src/components/views/ProjectsView/ProjectsListHeader.tsx` | Add `?` button next to `RefreshCw` | 233 | ~245 | Triggers `openGuide(null)` |
| `src/components/views/ProjectsView/ProjectsListRow.tsx` | Add `"Lihat pemetaan Kanban"` footer in row status dropdown | 424 | ~436 | Closes status dropdown before calling `openGuide(item._type)` |
| `src/components/views/ProjectsView/useProjectsList.ts` | Normalize `REVISION_NEEDED` → `REVISION` inside `groupBy === "status"` | 404 | ~409 | Matches Kanban card placement & sub-status pill |

---

## 2. Dependency-Ordered Phases

### Phase 1: SSOT Guide Builder & Legacy `REVISION_NEEDED` Normalization
**Depends on:** None.

- [ ] **1.1** Add `normalizeContentStatus(status: string)` in `src/lib/marcom/workItems.ts` mapping `"REVISION_NEEDED"` → `"REVISION"`.
- [ ] **1.2** Use `normalizeContentStatus` inside `getWorkItemColumn` (so `"REVISION_NEEDED"` maps to `"In Progress"`) and `getWorkItemSubStatus` (so `"REVISION_NEEDED"` shows `{ label: "Perlu Revisi", color: "#EF4444" }`).
- [ ] **1.3** Export `CONTENT_SUB_STATUS`, `EVENT_SUB_STATUS`, `PLACEMENT_SUB_STATUS`, plus interfaces `GuideStatusDetail`, `CategoryGuideSummary`, and `getProjectsStatusGuideData()`.
- [ ] **1.4** Add unit tests in `src/lib/marcom/workItems.test.ts` verifying normalization + exact guide data consistency with `VALID_COLUMNS_BY_TYPE` and `mapColumnToStatus`.

**Phase 1 Verification Gate:** `node --test src/lib/marcom/workItems.test.ts` passes cleanly (0 failures).

---

### Phase 2: Ephemeral Store, Centered Modal & Component Tests
**Depends on:** Phase 1 (`getProjectsStatusGuideData`).

- [ ] **2.1** Create `src/components/views/ProjectsView/useProjectsStatusGuideStore.ts`.
- [ ] **2.2** Create `src/components/views/ProjectsView/ProjectsStatusGuideModal.tsx` with centered dialog (`role="dialog"`, `aria-modal="true"`), `Escape` & backdrop dismiss, category pills (`Semua`, `Content`, `Event`, `Placement`), desktop matrix + mobile cards (Section A), and two-tier Column ↔ DB/Table mapping + Content workflow callout (Section B).
- [ ] **2.3** Create `src/components/views/ProjectsView/projectsStatusGuide.test.ts` testing store state transitions (`openGuide`, `setFocusType`, `closeGuide`) and modal/coordinator source invariants.

**Phase 2 Verification Gate:** `node --test src/components/views/ProjectsView/projectsStatusGuide.test.ts` passes cleanly.

---

### Phase 3: Kanban Triggers & Rejected-Drag Action Wiring
**Depends on:** Phase 2 (`useProjectsStatusGuideStore`, `ProjectsStatusGuideModal`).

- [ ] **3.1** In `ProjectsBoardView.tsx`: import `HelpCircle`, `useProjectsStatusGuideStore`, and `ProjectsStatusGuideModal`; add `?` trigger button directly alongside `"Tampilkan Arsip"` passing `activeFilterTypes.length === 1 ? activeFilterTypes[0] : null`; mount `<ProjectsStatusGuideModal />`.
- [ ] **3.2** In `ProjectsBoardColumn.tsx`: import `HelpCircle` & `useProjectsStatusGuideStore`; render interactive `pointer-events-auto` `"Lihat Panduan Status"` button inside unsupported-column overlay **only** when `unsupportedInfo.mode === "filter"`; add `"Panduan Kategori & Status"` footer inside the `+` quick-create menu (closing `setIsMenuOpen(false)` first). **Verify no `disabled:` literal exists in the file** (`projectsBoardUnsupportedOverlay.test.ts` invariant).
- [ ] **3.3** In `ProjectsWorkItemCard.tsx`: import `useProjectsStatusGuideStore`; add `"Kenapa status terbatas?"` footer button inside `showMoveMenu` (closing `setShowMoveMenu(false)` first and opening modal focused on `item._type`).
- [ ] **3.4** In `useProjectsBoard.ts`: add Sonner action button `{ label: "Panduan", onClick: () => useProjectsStatusGuideStore.getState().openGuide(item._type) }` inside `moveToColumn`'s unsupported-column `toast.info(...)`.

**Phase 3 Verification Gate:** `node --test src/components/views/ProjectsView/projectsBoardUnsupportedOverlay.test.ts src/components/views/ProjectsView/projectsStatusGuide.test.ts` passes cleanly.

---

### Phase 4: List / Table Triggers, Normalization & Full Verification Gates
**Depends on:** Phases 1, 2, and 3.

- [ ] **4.1** In `ProjectsListView.tsx`: mount `<ProjectsStatusGuideModal />` cleanly alongside `<ProjectsCreateModalHost />` (`<= 250 LOC`).
- [ ] **4.2** In `ProjectsListHeader.tsx`: add `?` (`HelpCircle`) button beside `RefreshCw` calling `openGuide(null)`.
- [ ] **4.3** In `ProjectsListRow.tsx`: add `"Lihat pemetaan Kanban"` footer button inside `isStatusDropdownOpen` dropdown closing dropdown first and calling `openGuide(item._type)`.
- [ ] **4.4** In `useProjectsList.ts`: normalize `"REVISION_NEEDED"` via `normalizeContentStatus(item.status)` inside `groupBy === "status"`.

---

## 3. Risks & Mitigations

| Risk | Likelihood | Mitigation |
|---|---|---|
| Adding `disabled:` anywhere in `ProjectsBoardColumn.tsx` breaks ADR-0114 source invariant test | High if unnoticed | Explicitly barred in Handover; overlay CTA uses conditional rendering (`unsupportedInfo.mode === "filter"`) instead of a `disabled` prop. |
| Interactive CTA inside overlay `<div>` breaks pointer drag-and-drop | High if shown during drag | Button renders strictly under `unsupportedInfo.mode === "filter"`; during drag (`mode === "drag"`), overlay remains 100% `pointer-events-none`. |
| Nested dropdown stays open behind modal when guide opens | Medium | Every trigger synchronously calls its local close setter before invoking `openGuide(...)`. |
| Mobile horizontal table clipping inside centered modal | Medium | Modal renders responsive mobile stacked category cards (`sm:hidden`) + desktop comparison table (`hidden sm:block`) inside `max-h-[90dvh] overflow-y-auto`. |

---

## 4. Final Verification Gate Protocol

Run **all** gates after Phase 4 before claiming completion:
1. Targeted suites:
   ```bash
   node --test --import ./test/register-alias.mjs src/lib/marcom/workItems.test.ts src/components/views/ProjectsView/projectsStatusGuide.test.ts src/components/views/ProjectsView/projectsBoardUnsupportedOverlay.test.ts
   ```
2. Lint, Drift & Typecheck:
   ```bash
   npx eslint src/lib/marcom/workItems.ts src/components/views/ProjectsView/
   npm run drift:check
   npm run build:check
   ```
3. Full test suite:
   ```bash
   npm test
   ```
4. Live browser QA (`/?mode=tasks&view=board` & `/?mode=tasks&view=list` on desktop + mobile `375px`):
   - Click `?` beside `Tampilkan Arsip` -> centered modal opens showing Matrix + DB/Table mapping.
   - Filter `Placement` -> click `"Lihat Panduan Status"` inside `In Review` overlay -> opens pre-focused on `Placement`; dragging `Placement` hides CTA while keeping overlay `pointer-events-none`.
   - Open `+` menu footer, card `...` menu footer, rejected-drag toast action `"Panduan"`, List header `?`, and List row dropdown footer -> all open modal cleanly and close enclosing menus.
   - Verify legacy seeded `"REVISION_NEEDED"` Content post (`post-007`) now appears in `In Progress` with `Perlu Revisi` badge.
