# Execution Handover: Kanban Category & Status Guide Modal, Multi-Popup Triggers & Legacy REVISION_NEEDED Normalization

- **Date:** 2026-12-05
- **ADR:** [ADR-0115](./adr/0115-kanban-status-guide-modal-and-legacy-revision-normalization.md)
- **Spec:** [2026-12-05-kanban-status-guide-modal-and-revision-normalization-design.md](./superpowers/specs/2026-12-05-kanban-status-guide-modal-and-revision-normalization-design.md)
- **Plan:** [2026-12-05-kanban-status-guide-modal-and-revision-normalization.md](./superpowers/plans/2026-12-05-kanban-status-guide-modal-and-revision-normalization.md)

---

## 1. File Map (Exact Paths & Responsibilities)

| File | Responsibility | Action |
|---|---|---|
| `src/lib/marcom/workItems.ts` | Normalize `"REVISION_NEEDED"` and derive SSOT `getProjectsStatusGuideData()` | **Modify** |
| `src/lib/marcom/workItems.test.ts` | Test legacy normalization & guide builder | **Modify** |
| `src/components/views/ProjectsView/useProjectsStatusGuideStore.ts` | Ephemeral store opening/closing centered modal with optional `focusType` | **Create** |
| `src/components/views/ProjectsView/ProjectsStatusGuideModal.tsx` | Centered responsive guide dialog (`Option 2`: matrix + sub-status mapping) | **Create** |
| `src/components/views/ProjectsView/projectsStatusGuide.test.ts` | Store unit tests + ADR-0115 source invariants | **Create** |
| `src/components/views/ProjectsView/ProjectsBoardView.tsx` | Render `?` button next to `Tampilkan Arsip` & mount modal | **Modify** |
| `src/components/views/ProjectsView/ProjectsBoardColumn.tsx` | Filter-mode overlay guide CTA + `+` menu footer button | **Modify** |
| `src/components/views/ProjectsView/ProjectsWorkItemCard.tsx` | Card `...` move menu footer button | **Modify** |
| `src/components/views/ProjectsView/useProjectsBoard.ts` | Sonner `toast.info` action `"Panduan"` on rejected drop | **Modify** |
| `src/components/views/ProjectsView/ProjectsListView.tsx` | Mount modal cleanly inside List View | **Modify** |
| `src/components/views/ProjectsView/ProjectsListHeader.tsx` | Render `?` button beside `RefreshCw` | **Modify** |
| `src/components/views/ProjectsView/ProjectsListRow.tsx` | Render `"Lihat pemetaan Kanban"` footer in status dropdown | **Modify** |
| `src/components/views/ProjectsView/useProjectsList.ts` | Normalize `REVISION_NEEDED` when `groupBy === "status"` | **Modify** |

---

## 2. Explicit "Do Not Touch" List & Critical Invariants

- **Do NOT touch `projectsBoardUnsupportedOverlay.test.ts` invariants on `ProjectsBoardColumn.tsx`:**
  - `ProjectsBoardColumn.tsx` test asserts `!colCode.includes("disabled:")` across the file — never introduce a property named `disabled:` inside `ProjectsBoardColumn.tsx`! Render the overlay button conditionally ONLY when `unsupportedInfo.mode === "filter"`.
  - Keep `useDroppable({ id: column })` active and overlay root `pointer-events-none`. Only the inner filter-mode button gets `pointer-events-auto`.
- **Do NOT touch `useWorkspaceStore.ts`, `HelpDocsModal.tsx`, `Sidebar.tsx`, `prisma/seed.ts`, or `src/types/index.ts`.**
- **Do NOT exceed `250 LOC`** in `ProjectsBoardView.tsx` (~226 LOC projected) or `ProjectsListView.tsx` (~121 LOC projected).
- **Do NOT skip closing dropdowns (`setIsMenuOpen(false)`, `setShowMoveMenu(false)`, `setIsStatusDropdownOpen(false)`) before invoking `openGuide(...)`.**

---

## 3. Execution Order

1. Edit `src/lib/marcom/workItems.ts` and `src/lib/marcom/workItems.test.ts`; run `node --test src/lib/marcom/workItems.test.ts`.
2. Create `useProjectsStatusGuideStore.ts`, `ProjectsStatusGuideModal.tsx`, and `projectsStatusGuide.test.ts`; run `node --test src/components/views/ProjectsView/projectsStatusGuide.test.ts`.
3. Wire Kanban triggers in `ProjectsBoardView.tsx`, `ProjectsBoardColumn.tsx`, `ProjectsWorkItemCard.tsx`, and `useProjectsBoard.ts`.
4. Wire List triggers & group normalization in `ProjectsListView.tsx`, `ProjectsListHeader.tsx`, `ProjectsListRow.tsx`, and `useProjectsList.ts`.
5. Run `npx eslint` on changed files, `npm run drift:check`, `npm test`, `npm run build:check`, and browser QA on `/?mode=tasks&view=board` and `/?mode=tasks&view=list`.

---

## 4. Step-by-Step Exact Changes

### Step 1: `src/lib/marcom/workItems.ts`
**Purpose:** Normalize `"REVISION_NEEDED"` → `"REVISION"` across Kanban column & sub-status helpers and export pure SSOT data builder `getProjectsStatusGuideData()`.

**1A. Add `normalizeContentStatus` above `getWorkItemColumn` and apply it (lines 27–40):**
Current:
```ts
export function getWorkItemColumn(item: MarcomWorkItem): ProjectsColumn {
  switch (item._type) {
    case "content":
      switch (item.status) {
        case "DRAFT":     return "To Do";
        case "IN_REVIEW": return "In Review";
        case "REVISION":  return "In Progress";
```
Replace with:
```ts
/** Maps legacy persisted `"REVISION_NEEDED"` strings to canonical `"REVISION"`. */
export function normalizeContentStatus(status: string): PostStatus | string {
  return status === "REVISION_NEEDED" ? "REVISION" : status;
}

export function getWorkItemColumn(item: MarcomWorkItem): ProjectsColumn {
  switch (item._type) {
    case "content":
      switch (normalizeContentStatus(item.status)) {
        case "DRAFT":     return "To Do";
        case "IN_REVIEW": return "In Review";
        case "REVISION":  return "In Progress";
```

**1B. Export sub-status maps & normalize in `getWorkItemSubStatus` (lines 86–120):**
Current:
```ts
const CONTENT_SUB_STATUS: Record<PostStatus, WorkItemSubStatus> = {
...
const EVENT_SUB_STATUS: Record<EventStatus, WorkItemSubStatus> = {
...
const PLACEMENT_SUB_STATUS: Record<PlacementStatus, WorkItemSubStatus> = {
...
export function getWorkItemSubStatus(item: MarcomWorkItem): WorkItemSubStatus {
  switch (item._type) {
    case "content":
      return CONTENT_SUB_STATUS[item.status] ?? { label: item.status, color: "#64748B" };
    case "event":
      return EVENT_SUB_STATUS[item.status] ?? { label: item.status, color: "#64748B" };
    case "placement":
      return PLACEMENT_SUB_STATUS[item.status] ?? { label: item.status, color: "#64748B" };
  }
}
```
Replace with:
```ts
export const CONTENT_SUB_STATUS: Record<PostStatus, WorkItemSubStatus> = {
  DRAFT:     { label: "Draft",             color: "#64748B" },
  IN_REVIEW: { label: "Menunggu Review",   color: "#F59E0B" },
  REVISION:  { label: "Perlu Revisi",      color: "#EF4444" },
  APPROVED:  { label: "Approved",          color: "#3B82F6" },
  SCHEDULED: { label: "Terjadwal",         color: "#8B5CF6" },
  PUBLISHED: { label: "Published",         color: "#10B981" },
  ARCHIVED:  { label: "Arsip",             color: "#94A3B8" },
};

export const EVENT_SUB_STATUS: Record<EventStatus, WorkItemSubStatus> = {
  UPCOMING:    { label: "Akan Datang",        color: "#3B82F6" },
  ON_PROGRESS: { label: "Sedang Berlangsung", color: "#F59E0B" },
  COMPLETED:   { label: "Selesai",            color: "#10B981" },
  CANCELLED:   { label: "Dibatalkan",         color: "#EF4444" },
};

export const PLACEMENT_SUB_STATUS: Record<PlacementStatus, WorkItemSubStatus> = {
  NOT_STARTED: { label: "Belum Dipasang",  color: "#64748B" },
  ON_PROGRESS: { label: "Sedang Dipasang", color: "#F59E0B" },
  DONE:        { label: "Terpasang",       color: "#10B981" },
  ISSUE:       { label: "Ada Kendala",     color: "#EF4444" },
};

export function getWorkItemSubStatus(item: MarcomWorkItem): WorkItemSubStatus {
  switch (item._type) {
    case "content": {
      const normalized = normalizeContentStatus(item.status) as PostStatus;
      return CONTENT_SUB_STATUS[normalized] ?? { label: item.status, color: "#64748B" };
    }
    case "event":
      return EVENT_SUB_STATUS[item.status] ?? { label: item.status, color: "#64748B" };
    case "placement":
      return PLACEMENT_SUB_STATUS[item.status] ?? { label: item.status, color: "#64748B" };
  }
}
```

**1C. Append `getProjectsStatusGuideData` at end of `src/lib/marcom/workItems.ts` (after line 224):**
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

const SUB_STATUS_REGISTRY: Record<
  MarcomWorkItemType,
  Record<string, WorkItemSubStatus>
> = {
  content: CONTENT_SUB_STATUS,
  event: EVENT_SUB_STATUS,
  placement: PLACEMENT_SUB_STATUS,
};

/**
 * Builds the in-app Status Guide payload directly from live SSOT mappings so
 * UI documentation stays synchronized with DnD rules and List View statuses.
 */
export function getProjectsStatusGuideData(): CategoryGuideSummary[] {
  return (["content", "event", "placement"] as const).map((type) => {
    const supportedColumns = VALID_COLUMNS_BY_TYPE[type];
    const columnWriteStatusMap: Partial<Record<ProjectsColumn, string>> = {};
    for (const col of supportedColumns) {
      const mapped = mapColumnToStatus(type, col);
      if (mapped) columnWriteStatusMap[col] = mapped;
    }

    const statusMap = SUB_STATUS_REGISTRY[type];
    const statuses: GuideStatusDetail[] = Object.entries(statusMap).map(
      ([rawStatus, meta]) => {
        const column = getWorkItemColumn({
          _type: type,
          status: rawStatus,
        } as MarcomWorkItem);
        return {
          rawStatus,
          label: meta.label,
          color: meta.color,
          column,
          isDefaultWriteTarget: columnWriteStatusMap[column] === rawStatus,
        };
      },
    );

    const workflowNote =
      type === "content"
        ? 'Kolom "In Review" menggabungkan 3 status List/Table (Menunggu Review, Approved, Terjadwal). Menggeser kartu Content ke "In Progress" menetapkan status REVISION (Perlu Revisi); untuk mengubah ke Approved atau Terjadwal, gunakan tampilan List / Table.'
        : undefined;

    return {
      type,
      label: WORK_ITEM_TYPE_LABELS[type],
      supportedColumns,
      columnWriteStatusMap,
      statuses,
      workflowNote,
    };
  });
}
```

---

### Step 2: `src/lib/marcom/workItems.test.ts`
**Purpose:** Test legacy `"REVISION_NEEDED"` normalization and `getProjectsStatusGuideData()`.

Update import at top of `src/lib/marcom/workItems.test.ts` to include `normalizeContentStatus` and `getProjectsStatusGuideData`, and append after line 296:
```ts
test("workItems: normalizeContentStatus maps legacy REVISION_NEEDED cleanly", () => {
  assert.equal(normalizeContentStatus("REVISION_NEEDED"), "REVISION");
  assert.equal(normalizeContentStatus("DRAFT"), "DRAFT");

  const legacyContent: MarcomWorkItem = {
    _type: "content",
    id: "post-legacy",
    title: "Legacy Post",
    platform: "instagram",
    format: "reel",
    status: "REVISION_NEEDED" as unknown as MarcomWorkItem["status"],
  };
  assert.equal(getWorkItemColumn(legacyContent), "In Progress");
  assert.deepEqual(getWorkItemSubStatus(legacyContent), {
    label: "Perlu Revisi",
    color: "#EF4444",
  });
});

test("workItems: getProjectsStatusGuideData mirrors VALID_COLUMNS_BY_TYPE and sub-statuses", () => {
  const guide = getProjectsStatusGuideData();
  assert.equal(guide.length, 3);

  const content = guide.find((g) => g.type === "content");
  assert.ok(content);
  assert.deepEqual(content.supportedColumns, VALID_COLUMNS_BY_TYPE.content);
  assert.equal(content.statuses.length, 7);
  assert.equal(content.columnWriteStatusMap["In Progress"], "REVISION");
  assert.equal(content.columnWriteStatusMap["In Review"], "IN_REVIEW");
  assert.ok(content.workflowNote?.includes("In Review"));

  const placement = guide.find((g) => g.type === "placement");
  assert.ok(placement);
  assert.deepEqual(placement.supportedColumns, VALID_COLUMNS_BY_TYPE.placement);
  assert.equal(placement.statuses.length, 4);
  assert.equal(placement.columnWriteStatusMap["Blocked"], "ISSUE");
});
```

---

### Step 3: Create `src/components/views/ProjectsView/useProjectsStatusGuideStore.ts`
**Purpose:** Non-persisted Projects-scoped Zustand store powering modal state across any inline popup/overlay/header trigger.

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

export const useProjectsStatusGuideStore = create<ProjectsStatusGuideState>((set) => ({
  isOpen: false,
  focusType: null,
  openGuide: (focusType = null) => set({ isOpen: true, focusType }),
  setFocusType: (focusType) => set({ focusType }),
  closeGuide: () => set({ isOpen: false, focusType: null }),
}));
```

---

### Step 4: Create `src/components/views/ProjectsView/ProjectsStatusGuideModal.tsx`
**Purpose:** Centered accessible dialog presenting Category × Kanban Column matrix (`Option 2`) and Two-Tier DB/Table sub-status breakdown derived from `workItems.ts`.

```tsx
"use client";

import { useEffect, useMemo } from "react";
import { X, HelpCircle, Check, Minus, Info } from "lucide-react";
import {
  PROJECTS_COLUMN_ORDER_WITH_ARCHIVED,
  getProjectsStatusGuideData,
  type CategoryGuideSummary,
} from "@/lib/marcom/workItems";
import { useProjectsStatusGuideStore } from "./useProjectsStatusGuideStore";
import { cn } from "@/lib/utils";

const TYPE_ACCENTS: Record<
  CategoryGuideSummary["type"],
  { pill: string; ring: string }
> = {
  content: {
    pill: "bg-pink-50 text-pink-700 border-pink-200/70 dark:bg-pink-950/40 dark:text-pink-300 dark:border-pink-800/60",
    ring: "ring-1 ring-pink-300 dark:ring-pink-700/70",
  },
  event: {
    pill: "bg-blue-50 text-blue-700 border-blue-200/70 dark:bg-blue-950/40 dark:text-blue-300 dark:border-blue-800/60",
    ring: "ring-1 ring-blue-300 dark:ring-blue-700/70",
  },
  placement: {
    pill: "bg-emerald-50 text-emerald-700 border-emerald-200/70 dark:bg-emerald-950/40 dark:text-emerald-300 dark:border-emerald-800/60",
    ring: "ring-1 ring-emerald-300 dark:ring-emerald-700/70",
  },
};

export function ProjectsStatusGuideModal() {
  const { isOpen, focusType, setFocusType, closeGuide } =
    useProjectsStatusGuideStore();

  const guideData = useMemo(() => getProjectsStatusGuideData(), []);

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") closeGuide();
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isOpen, closeGuide]);

  if (!isOpen) return null;

  const visibleCategories = focusType
    ? guideData.filter((c) => c.type === focusType)
    : guideData;

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-[2px] flex items-center justify-center p-3 sm:p-4"
      onClick={closeGuide}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="projects-status-guide-title"
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-3xl max-h-[90dvh] flex flex-col overflow-hidden rounded-2xl bg-white dark:bg-[#151823] border border-slate-200 dark:border-slate-800 shadow-2xl"
      >
        {/* Modal Header */}
        <div className="flex items-start justify-between gap-3 px-4 sm:px-5 py-3.5 border-b border-slate-200/80 dark:border-slate-800 shrink-0">
          <div className="flex items-start gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-xl bg-blue-50 dark:bg-blue-950/50 text-blue-600 dark:text-blue-400 flex items-center justify-center shrink-0 mt-0.5">
              <HelpCircle className="w-4 h-4" aria-hidden="true" />
            </div>
            <div className="min-w-0">
              <h2
                id="projects-status-guide-title"
                className="text-sm sm:text-base font-bold text-slate-900 dark:text-slate-100"
              >
                Panduan Kategori &amp; Status Kanban
              </h2>
              <p className="text-[11px] sm:text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Kolom Kanban yang didukung tiap kategori beserta pemetaan status detail di List / Table.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={closeGuide}
            aria-label="Tutup panduan status"
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Category Focus Filter Bar */}
        <div className="px-4 sm:px-5 py-2.5 border-b border-slate-100 dark:border-slate-800/80 bg-slate-50/70 dark:bg-slate-900/40 flex items-center gap-1.5 flex-wrap shrink-0 text-xs">
          <span className="text-[11px] font-medium text-slate-500 mr-1">Kategori:</span>
          <button
            type="button"
            onClick={() => setFocusType(null)}
            className={cn(
              "px-2.5 py-1 rounded-lg font-medium transition-colors cursor-pointer text-[11px]",
              focusType === null
                ? "bg-slate-900 text-white dark:bg-white dark:text-slate-900 font-semibold"
                : "bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-700 hover:bg-slate-100",
            )}
          >
            Semua
          </button>
          {guideData.map((cat) => (
            <button
              key={cat.type}
              type="button"
              onClick={() => setFocusType(cat.type)}
              className={cn(
                "px-2.5 py-1 rounded-lg font-medium transition-colors cursor-pointer text-[11px]",
                focusType === cat.type
                  ? "bg-blue-600 text-white font-semibold"
                  : "bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-700 hover:bg-slate-100",
              )}
            >
              {cat.label}
            </button>
          ))}
        </div>

        {/* Scrollable Body */}
        <div className="flex-1 overflow-y-auto px-4 sm:px-5 py-4 space-y-5">
          {/* Section A: Matrix */}
          <section aria-labelledby="guide-matrix-heading">
            <h3
              id="guide-matrix-heading"
              className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-2.5"
            >
              1. Kolom Kanban yang Didukung
            </h3>

            {/* Desktop Matrix */}
            <div className="hidden sm:block overflow-x-auto rounded-xl border border-slate-200 dark:border-slate-800">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-slate-50 dark:bg-slate-900/70 border-b border-slate-200 dark:border-slate-800">
                    <th className="px-3 py-2 font-semibold text-slate-700 dark:text-slate-300">
                      Kategori
                    </th>
                    {PROJECTS_COLUMN_ORDER_WITH_ARCHIVED.map((col) => (
                      <th
                        key={col}
                        className="px-2 py-2 text-center font-semibold text-slate-600 dark:text-slate-300 whitespace-nowrap text-[11px]"
                      >
                        {col}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70">
                  {visibleCategories.map((cat) => (
                    <tr
                      key={cat.type}
                      className={cn(
                        "bg-white dark:bg-[#151823]",
                        focusType === cat.type && "bg-blue-50/30 dark:bg-blue-950/15",
                      )}
                    >
                      <td className="px-3 py-2.5 font-semibold whitespace-nowrap">
                        <span
                          className={cn(
                            "inline-flex items-center px-2 py-0.5 rounded-md border text-[11px]",
                            TYPE_ACCENTS[cat.type].pill,
                          )}
                        >
                          {cat.label}
                        </span>
                      </td>
                      {PROJECTS_COLUMN_ORDER_WITH_ARCHIVED.map((col) => {
                        const supported = cat.supportedColumns.includes(col);
                        return (
                          <td key={col} className="px-2 py-2.5 text-center">
                            {supported ? (
                              <span
                                className="inline-flex items-center justify-center w-6 h-6 rounded-full bg-emerald-100 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300"
                                title={`Menulis status: ${cat.columnWriteStatusMap[col] ?? "-"}`}
                              >
                                <Check className="w-3.5 h-3.5" aria-hidden="true" />
                              </span>
                            ) : (
                              <span
                                className="inline-flex items-center justify-center w-6 h-6 rounded-full bg-slate-100 dark:bg-slate-800/70 text-slate-400"
                                title="Tidak didukung"
                              >
                                <Minus className="w-3 h-3" aria-hidden="true" />
                              </span>
                            )}
                          </td>
                        );
                      })}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* Mobile Stacked Cards */}
            <div className="sm:hidden space-y-2.5">
              {visibleCategories.map((cat) => (
                <div
                  key={cat.type}
                  className={cn(
                    "p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-900/40",
                    focusType === cat.type && TYPE_ACCENTS[cat.type].ring,
                  )}
                >
                  <span
                    className={cn(
                      "inline-flex px-2 py-0.5 rounded-md border text-[11px] font-bold mb-2",
                      TYPE_ACCENTS[cat.type].pill,
                    )}
                  >
                    {cat.label}
                  </span>
                  <div className="flex flex-wrap gap-1.5">
                    {cat.supportedColumns.map((col) => (
                      <span
                        key={col}
                        className="text-[11px] px-2 py-0.5 rounded-md bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 border border-emerald-200/70 dark:border-emerald-800/60 font-medium"
                      >
                        ✓ {col}
                      </span>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          </section>

          {/* Section B: Two-Tier Column <-> DB/Table Status Breakdown */}
          <section aria-labelledby="guide-mapping-heading" className="space-y-3">
            <h3
              id="guide-mapping-heading"
              className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400"
            >
              2. Pemetaan Status Detail (List / Table ↔ Kolom Kanban)
            </h3>

            {visibleCategories.map((cat) => (
              <div
                key={cat.type}
                className="rounded-xl border border-slate-200 dark:border-slate-800 p-3.5 space-y-2.5 bg-slate-50/40 dark:bg-slate-900/30"
              >
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <span
                    className={cn(
                      "inline-flex px-2 py-0.5 rounded-md border text-[11px] font-bold",
                      TYPE_ACCENTS[cat.type].pill,
                    )}
                  >
                    {cat.label} ({cat.statuses.length} status List/DB)
                  </span>
                </div>

                {cat.workflowNote && (
                  <div className="flex items-start gap-2 rounded-lg bg-amber-50/80 dark:bg-amber-950/30 border border-amber-200/80 dark:border-amber-800/60 px-2.5 py-2 text-[11px] text-amber-900 dark:text-amber-200">
                    <Info className="w-3.5 h-3.5 shrink-0 mt-0.5 text-amber-600 dark:text-amber-400" />
                    <span>{cat.workflowNote}</span>
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                  {cat.statuses.map((st) => (
                    <div
                      key={st.rawStatus}
                      className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg bg-white dark:bg-[#151823] border border-slate-200/70 dark:border-slate-800 text-[11px]"
                    >
                      <div className="flex items-center gap-1.5 min-w-0">
                        <span
                          className="w-2 h-2 rounded-full shrink-0"
                          style={{ backgroundColor: st.color }}
                        />
                        <span className="font-semibold text-slate-800 dark:text-slate-200 truncate">
                          {st.label}
                        </span>
                        <span className="font-mono text-[10px] text-slate-400 truncate">
                          ({st.rawStatus})
                        </span>
                      </div>
                      <span className="shrink-0 text-[10px] px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 font-medium">
                        → {st.column}
                        {st.isDefaultWriteTarget ? " *" : ""}
                      </span>
                    </div>
                  ))}
                </div>
                <p className="text-[10px] text-slate-400">
                  * Tanda bintang menandakan status DB default yang ditulis saat kartu dilepas (drag) ke kolom tersebut.
                </p>
              </div>
            ))}
          </section>
        </div>

        {/* Footer */}
        <div className="px-4 sm:px-5 py-3 border-t border-slate-200/80 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/40 flex items-center justify-between gap-3 shrink-0">
          <p className="text-[11px] text-slate-500 dark:text-slate-400 hidden sm:block">
            Tip: Gunakan tampilan <strong>List</strong> jika ingin mengubah ke status spesifik seperti <code>APPROVED</code> atau <code>SCHEDULED</code>.
          </p>
          <button
            type="button"
            onClick={closeGuide}
            className="ml-auto px-3.5 py-1.5 rounded-xl bg-slate-900 hover:bg-slate-800 dark:bg-white dark:hover:bg-slate-200 text-white dark:text-slate-900 text-xs font-semibold cursor-pointer"
          >
            Mengerti
          </button>
        </div>
      </div>
    </div>
  );
}
```

---

### Step 5: Create `src/components/views/ProjectsView/projectsStatusGuide.test.ts`
**Purpose:** Unit-test store state transitions (`openGuide`, `setFocusType`, `closeGuide`) and source invariants across overlay/menu triggers.

```ts
import { describe, it, beforeEach } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { useProjectsStatusGuideStore } from "./useProjectsStatusGuideStore";

describe("Projects status guide store & UI invariants (ADR-0115)", () => {
  beforeEach(() => {
    useProjectsStatusGuideStore.setState({ isOpen: false, focusType: null });
  });

  it("opens, switches focusType, and resets state on close", () => {
    assert.equal(useProjectsStatusGuideStore.getState().isOpen, false);

    useProjectsStatusGuideStore.getState().openGuide("placement");
    assert.equal(useProjectsStatusGuideStore.getState().isOpen, true);
    assert.equal(useProjectsStatusGuideStore.getState().focusType, "placement");

    useProjectsStatusGuideStore.getState().setFocusType("content");
    assert.equal(useProjectsStatusGuideStore.getState().focusType, "content");

    useProjectsStatusGuideStore.getState().closeGuide();
    assert.equal(useProjectsStatusGuideStore.getState().isOpen, false);
    assert.equal(useProjectsStatusGuideStore.getState().focusType, null);
  });

  it("enforces modal accessibility, filter-only overlay CTA, and <= 250 LOC coordinators", () => {
    const projectsDir = path.resolve(
      process.cwd(),
      "src/components/views/ProjectsView",
    );
    const modalCode = fs.readFileSync(path.join(projectsDir, "ProjectsStatusGuideModal.tsx"), "utf-8");
    const boardViewCode = fs.readFileSync(path.join(projectsDir, "ProjectsBoardView.tsx"), "utf-8");
    const listViewCode = fs.readFileSync(path.join(projectsDir, "ProjectsListView.tsx"), "utf-8");
    const colCode = fs.readFileSync(path.join(projectsDir, "ProjectsBoardColumn.tsx"), "utf-8");

    assert.ok(modalCode.includes('role="dialog"') && modalCode.includes('aria-modal="true"'));
    assert.ok(colCode.includes('unsupportedInfo.mode === "filter"'));
    assert.ok(!colCode.includes("disabled:"));
    assert.ok(boardViewCode.split("\n").length <= 250);
    assert.ok(listViewCode.split("\n").length <= 250);
  });
});
```

---

### Step 6: `src/components/views/ProjectsView/ProjectsBoardView.tsx`
**Purpose:** Place `?` (`HelpCircle`) button right beside `"Tampilkan Arsip"` and mount `<ProjectsStatusGuideModal />`.

**6A. Imports (lines 12–28):**
Current:
```tsx
import { RefreshCw, Kanban } from "lucide-react";
```
Replace with:
```tsx
import { RefreshCw, Kanban, HelpCircle } from "lucide-react";
```
Add below `import { ProjectsCreateModalHost } from "./ProjectsCreateModalHost";`:
```tsx
import { ProjectsStatusGuideModal } from "./ProjectsStatusGuideModal";
import { useProjectsStatusGuideStore } from "./useProjectsStatusGuideStore";
```

**6B. Read `openGuide` inside `ProjectsBoardView` (after line 62):**
```tsx
  const openGuide = useProjectsStatusGuideStore((s) => s.openGuide);
```

**6C. Add `?` button right next to `Tampilkan Arsip` (lines 106–130):**
Current:
```tsx
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setShowArchived(!showArchived)}
            className={cn(
              "text-xs px-2.5 py-1 rounded-lg border transition-colors cursor-pointer",
              showArchived
                ? "bg-slate-200 dark:bg-slate-700 border-slate-300 dark:border-slate-600 text-slate-800 dark:text-slate-200 font-medium"
                : "bg-white dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200",
            )}
            title={showArchived ? "Hide archived items" : "Show archived items"}
          >
            {showArchived ? "Sembunyikan Arsip" : "Tampilkan Arsip"}
          </button>

          <button
            type="button"
            onClick={loadData}
```
Replace with:
```tsx
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setShowArchived(!showArchived)}
            className={cn(
              "text-xs px-2.5 py-1 rounded-lg border transition-colors cursor-pointer",
              showArchived
                ? "bg-slate-200 dark:bg-slate-700 border-slate-300 dark:border-slate-600 text-slate-800 dark:text-slate-200 font-medium"
                : "bg-white dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200",
            )}
            title={showArchived ? "Hide archived items" : "Show archived items"}
          >
            {showArchived ? "Sembunyikan Arsip" : "Tampilkan Arsip"}
          </button>

          <button
            type="button"
            onClick={() =>
              openGuide(activeFilterTypes.length === 1 ? activeFilterTypes[0] : null)
            }
            className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:text-blue-600 dark:hover:text-blue-400 cursor-pointer transition-colors"
            title="Panduan kategori & status Kanban"
            aria-label="Panduan kategori & status Kanban"
          >
            <HelpCircle className="w-3.5 h-3.5" />
          </button>

          <button
            type="button"
            onClick={loadData}
```

**6D. Mount `<ProjectsStatusGuideModal />` before closing `</div>` (after line 210):**
Current:
```tsx
      {/* Domain Create Modal Host */}
      <ProjectsCreateModalHost
        createRequest={createRequest}
        onClose={() => setCreateRequest(null)}
        onRefresh={loadData}
      />
    </div>
```
Replace with:
```tsx
      {/* Domain Create Modal Host */}
      <ProjectsCreateModalHost
        createRequest={createRequest}
        onClose={() => setCreateRequest(null)}
        onRefresh={loadData}
      />

      {/* Category & Status Guide Modal */}
      <ProjectsStatusGuideModal />
    </div>
```

---

### Step 7: `src/components/views/ProjectsView/ProjectsBoardColumn.tsx`
**Purpose:** Add filter-mode `"Lihat Panduan Status"` CTA inside unsupported-column overlay `<div>` and `"Panduan Kategori & Status"` footer inside `+` quick-create menu (keeping zero `disabled:` attributes).

**7A. Imports (lines 9–14):**
Current:
```tsx
import { Plus, Check, Sparkles, CalendarDays, MapPin, Ban } from "lucide-react";
import type { MarcomWorkItem, ProjectsColumn, MarcomWorkItemType } from "@/types";
import type { UnsupportedColumnInfo } from "@/lib/marcom/workItems";
import { ProjectsWorkItemCard } from "./ProjectsWorkItemCard";
import { DropLineIndicator } from "./DropLineIndicator";
import { cn } from "@/lib/utils";
```
Replace with:
```tsx
import { Plus, Check, Sparkles, CalendarDays, MapPin, Ban, HelpCircle } from "lucide-react";
import type { MarcomWorkItem, ProjectsColumn, MarcomWorkItemType } from "@/types";
import type { UnsupportedColumnInfo } from "@/lib/marcom/workItems";
import { ProjectsWorkItemCard } from "./ProjectsWorkItemCard";
import { DropLineIndicator } from "./DropLineIndicator";
import { useProjectsStatusGuideStore } from "./useProjectsStatusGuideStore";
import { cn } from "@/lib/utils";
```

**7B. Read `openGuide` inside `ProjectsBoardColumn` (after line 85):**
```tsx
  const openGuide = useProjectsStatusGuideStore((s) => s.openGuide);
```

**7C. Add footer trigger inside `+` quick-create dropdown (lines 180–191):**
Current:
```tsx
                    <button
                      type="button"
                      onClick={() => {
                        setIsMenuOpen(false);
                        onInitiateCreate("placement", column);
                      }}
                      className="w-full flex items-center gap-2 px-3 py-1.5 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 text-left cursor-pointer"
                    >
                      <MapPin className="w-3.5 h-3.5 text-purple-500" />
                      <span>Media Placement</span>
                    </button>
                  </div>
```
Replace with:
```tsx
                    <button
                      type="button"
                      onClick={() => {
                        setIsMenuOpen(false);
                        onInitiateCreate("placement", column);
                      }}
                      className="w-full flex items-center gap-2 px-3 py-1.5 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 text-left cursor-pointer"
                    >
                      <MapPin className="w-3.5 h-3.5 text-purple-500" />
                      <span>Media Placement</span>
                    </button>
                    <div className="my-1 border-t border-slate-100 dark:border-slate-800" />
                    <button
                      type="button"
                      onClick={() => {
                        setIsMenuOpen(false);
                        openGuide(null);
                      }}
                      className="w-full flex items-center gap-2 px-3 py-1.5 hover:bg-slate-100 dark:hover:bg-slate-800 text-blue-600 dark:text-blue-400 font-medium text-left cursor-pointer"
                    >
                      <HelpCircle className="w-3.5 h-3.5" />
                      <span>Panduan Kategori &amp; Status</span>
                    </button>
                  </div>
```

**7D. Add filter-mode-only button inside unsupported-column overlay (lines 282–288):**
Current:
```tsx
            {unsupportedInfo.supportedColumnsHint.length > 0 && (
              <p className="mt-2.5 text-[10px] font-medium text-slate-600 dark:text-slate-300 bg-white/85 dark:bg-slate-900/80 border border-slate-200/70 dark:border-slate-700/60 rounded-lg px-2.5 py-1">
                Didukung: {unsupportedInfo.supportedColumnsHint.join(" · ")}
              </p>
            )}
          </div>
        )}
```
Replace with:
```tsx
            {unsupportedInfo.supportedColumnsHint.length > 0 && (
              <p className="mt-2.5 text-[10px] font-medium text-slate-600 dark:text-slate-300 bg-white/85 dark:bg-slate-900/80 border border-slate-200/70 dark:border-slate-700/60 rounded-lg px-2.5 py-1">
                Didukung: {unsupportedInfo.supportedColumnsHint.join(" · ")}
              </p>
            )}
            {unsupportedInfo.mode === "filter" && (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  openGuide(
                    unsupportedInfo.activeTypes.length === 1
                      ? unsupportedInfo.activeTypes[0]
                      : null,
                  );
                }}
                className="mt-2.5 pointer-events-auto inline-flex items-center gap-1 text-[10px] font-semibold text-blue-600 dark:text-blue-400 hover:underline bg-white/90 dark:bg-slate-900/90 border border-blue-200/70 dark:border-blue-800/60 rounded-lg px-2.5 py-1 cursor-pointer shadow-2xs"
              >
                <HelpCircle className="w-3 h-3" aria-hidden="true" />
                <span>Lihat Panduan Status</span>
              </button>
            )}
          </div>
        )}
```

---

### Step 8: `src/components/views/ProjectsView/ProjectsWorkItemCard.tsx`
**Purpose:** Add `"Kenapa status terbatas?"` footer button inside card `...` move menu.

Import `HelpCircle` from `"lucide-react"` and `useProjectsStatusGuideStore` from `"./useProjectsStatusGuideStore"`.

**Inside `showMoveMenu` dropdown (lines 248–268):**
Current end of `validColumns.map`:
```tsx
                  {validColumns.map((col) => (
                    <button
                      key={col}
                      type="button"
                      disabled={col === currentColumn}
                      onClick={() => {
                        setShowMoveMenu(false);
                        onMoveToColumn(item, col);
                      }}
                      className={cn(
                        "w-full text-left px-2.5 py-1.5 transition-colors cursor-pointer",
                        col === currentColumn
                          ? "text-slate-300 dark:text-slate-600 cursor-default"
                          : "text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800",
                      )}
                    >
                      {col}
                    </button>
                  ))}
                </div>
```
Add immediately after `validColumns.map(...)` inside that menu `<div>`:
```tsx
                  <div className="my-1 border-t border-slate-100 dark:border-slate-800" />
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      setShowMoveMenu(false);
                      useProjectsStatusGuideStore.getState().openGuide(item._type);
                    }}
                    className="w-full flex items-center gap-1.5 text-left px-2.5 py-1.5 text-[11px] font-medium text-blue-600 dark:text-blue-400 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                  >
                    <HelpCircle className="w-3 h-3 shrink-0" />
                    <span>Panduan status</span>
                  </button>
```

---

### Step 9: `src/components/views/ProjectsView/useProjectsBoard.ts`
**Purpose:** Add Sonner toast action button `"Panduan"` when drag release targets an unsupported column.

Import `useProjectsStatusGuideStore` from `"./useProjectsStatusGuideStore"`.

**Inside `moveToColumn` (lines 238–244):**
Current:
```ts
      const newStatus = mapColumnToStatus(item._type, targetColumn);
      if (!newStatus) {
        toast.info(`Transisi status tidak didukung untuk kolom "${targetColumn}"`);
        setAnnouncement(`Transisi status tidak didukung untuk kolom ${targetColumn}`);
        return;
      }
```
Replace with:
```ts
      const newStatus = mapColumnToStatus(item._type, targetColumn);
      if (!newStatus) {
        toast.info(`Transisi status tidak didukung untuk kolom "${targetColumn}"`, {
          action: {
            label: "Panduan",
            onClick: () =>
              useProjectsStatusGuideStore.getState().openGuide(item._type),
          },
        });
        setAnnouncement(`Transisi status tidak didukung untuk kolom ${targetColumn}`);
        return;
      }
```

---

### Step 10: List / Table Integration (`ProjectsListView.tsx`, `ProjectsListHeader.tsx`, `ProjectsListRow.tsx`, `useProjectsList.ts`)

**10A. `src/components/views/ProjectsView/ProjectsListView.tsx`:**
Import `ProjectsStatusGuideModal` from `"./ProjectsStatusGuideModal"` and mount `<ProjectsStatusGuideModal />` cleanly right after `<ProjectsCreateModalHost ... />` (lines 111–116).

**10B. `src/components/views/ProjectsView/ProjectsListHeader.tsx`:**
Import `HelpCircle` from `"lucide-react"` and `useProjectsStatusGuideStore` from `"./useProjectsStatusGuideStore"`.
Add `?` button immediately before the `<button ... title="Refresh items">` block (line 168):
```tsx
        {/* Status Guide Trigger */}
        <button
          type="button"
          onClick={() => useProjectsStatusGuideStore.getState().openGuide(null)}
          className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:text-blue-600 dark:hover:text-blue-400 cursor-pointer transition-colors"
          title="Panduan kategori & status work item"
          aria-label="Panduan kategori & status work item"
        >
          <HelpCircle className="w-3.5 h-3.5" />
        </button>
```

**10C. `src/components/views/ProjectsView/ProjectsListRow.tsx`:**
Import `HelpCircle` from `"lucide-react"` and `useProjectsStatusGuideStore` from `"./useProjectsStatusGuideStore"`.
Inside `isStatusDropdownOpen` menu (lines 283–303), add footer link immediately below `validStatuses.map(...)`:
```tsx
              <div className="my-1 border-t border-slate-100 dark:border-slate-800" />
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  setIsStatusDropdownOpen(false);
                  useProjectsStatusGuideStore.getState().openGuide(item._type);
                }}
                className="w-full flex items-center gap-1.5 text-left px-3 py-1.5 text-[11px] font-medium text-blue-600 dark:text-blue-400 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
              >
                <HelpCircle className="w-3 h-3 shrink-0" />
                <span>Lihat pemetaan Kanban</span>
              </button>
```

**10D. `src/components/views/ProjectsView/useProjectsList.ts`:**
Import `normalizeContentStatus` from `"@/lib/marcom/workItems"`.
In `groupedSections` (lines 132–135):
Current:
```ts
      } else if (groupBy === "status") {
        key = item.status;
        label = item.status;
```
Replace with:
```ts
      } else if (groupBy === "status") {
        const normalized =
          item._type === "content" ? normalizeContentStatus(item.status) : item.status;
        key = normalized;
        label = normalized;
```

---

## 5. Acceptance Criteria Checklist

- [ ] `node --test --import ./test/register-alias.mjs src/lib/marcom/workItems.test.ts src/components/views/ProjectsView/projectsStatusGuide.test.ts src/components/views/ProjectsView/projectsBoardUnsupportedOverlay.test.ts` passes with 0 failures.
- [ ] `npx eslint src/lib/marcom/workItems.ts src/components/views/ProjectsView/` reports 0 errors.
- [ ] `npm run drift:check` reports `All 142 spec(s) have matching plan files` and `✅ No drift detected`.
- [ ] `npm test` and `npm run build:check` pass with 0 errors.
- [ ] `?` icon renders immediately beside `"Tampilkan Arsip"` on Kanban Board and beside Refresh on List View, opening the centered modal cleanly.
- [ ] Unsupported-column overlay shows `"Lihat Panduan Status"` ONLY in type-filter mode (hidden during drag so DnD collision stays untouched).
- [ ] Triggering guide from overlay, `+` create menu, card `...` menu, rejected-drag toast action, or List status dropdown opens the centered modal and closes enclosing menus cleanly.
- [ ] Seeded legacy `"REVISION_NEEDED"` Content post (`post-007`) renders under `In Progress` with `Perlu Revisi` badge on Kanban and groups into `REVISION` on List `Group: status`.
