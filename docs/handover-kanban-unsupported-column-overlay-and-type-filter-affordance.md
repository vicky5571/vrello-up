# Execution Handover: Kanban Unsupported-Status Column Overlay & Type-Filter Affordance

- **Date:** 2026-12-04
- **ADR:** [ADR-0114](./adr/0114-kanban-unsupported-column-overlay-and-type-filter-affordance.md)
- **Spec:** [2026-12-04-kanban-unsupported-column-overlay-and-type-filter-affordance-design.md](./superpowers/specs/2026-12-04-kanban-unsupported-column-overlay-and-type-filter-affordance-design.md)
- **Plan:** [2026-12-04-kanban-unsupported-column-overlay-and-type-filter-affordance.md](./superpowers/plans/2026-12-04-kanban-unsupported-column-overlay-and-type-filter-affordance.md)

---

## 1. File Map (Exact Paths & Responsibilities)

| File | Responsibility | Action |
|---|---|---|
| `src/lib/marcom/workItems.ts` | Central workflow column mapping & pure unsupported-column evaluation helpers | **Modify** |
| `src/lib/marcom/workItems.test.ts` | Unit tests for column mapping & new overlay/compatibility helpers | **Modify** |
| `src/components/views/ProjectsView/useProjectsBoard.ts` | Expose `activeFilterTypes`, clear `dropIndicator` on unsupported hover, add `handleDragCancel` | **Modify** |
| `src/components/views/ProjectsView/ProjectsBoardColumn.tsx` | Render non-blocking `<div>` overlay over body wrapper, suppress `isOver` blue ring & empty drop hint | **Modify** |
| `src/components/views/ProjectsView/ProjectsBoardView.tsx` | Pass `unsupportedInfo` per column & wire `onDragCancel` on `<DndContext>` | **Modify** |

---

## 2. Explicit "Do Not Touch" List

- **`useDroppable({ id: column })` enablement in `ProjectsBoardColumn.tsx`:** Do **NOT** pass `disabled: true` to `useDroppable`. `ProjectsBoardView` uses `pointerWithin` + `closestCenter`; disabling `useDroppable` causes pointers over unsupported columns to fall back to `closestCenter` and spill drops into neighboring valid columns (e.g., `Done`).
- **Overlay `pointer-events-none` class:** Do **NOT** omit `pointer-events-none` on the overlay `<div>`; keeping it ensures `@dnd-kit` pointer collision continues hitting the column `useDroppable`.
- **`moveToColumn` guard in `useProjectsBoard.ts`:** Do **NOT** remove `if (!newStatus) { toast.info(...); return; }` (lines 222–225). It serves as runtime & keyboard DnD defense-in-depth.
- **`collisionDetectionStrategy` in `ProjectsBoardView.tsx`:** Do **NOT** alter lines 63–69 (`pointerWithin` + `closestCenter`).
- **`ProjectsBoardColumn` `+` menu (lines 150–183) & `ProjectsBulkActionBar.tsx`:** Explicitly out of scope per Checkpoint 2 approval.
- **`src/types/index.ts`, SQL schema, API routes, `ProjectsFilterBar.tsx`, `ProjectsWorkItemCard.tsx`:** No changes required.

---

## 3. Execution Order

1. Edit `src/lib/marcom/workItems.ts` to add `UnsupportedColumnInfo`, `WORK_ITEM_TYPE_LABELS`, `getEffectiveColumnTypes`, `isColumnSupportedForTypes`, and `getUnsupportedColumnInfo`.
2. Append unit tests to `src/lib/marcom/workItems.test.ts` and run `node --test src/lib/marcom/workItems.test.ts`.
3. Edit `src/components/views/ProjectsView/useProjectsBoard.ts` (`handleDragOver` guard, `handleDragCancel`, and return values).
4. Edit `src/components/views/ProjectsView/ProjectsBoardColumn.tsx` (`unsupportedInfo` prop, `isOver` warning vs blue ring, `relative` body wrapper, `pointer-events-none` overlay `<div>`).
5. Edit `src/components/views/ProjectsView/ProjectsBoardView.tsx` (wire `activeFilterTypes`, `handleDragCancel`, and `getUnsupportedColumnInfo`).
6. Run `npm run drift:check`, `npm test`, `npm run build:check`, and verify interactively in Chrome on `/?mode=tasks&view=board`.

---

## 4. Step-by-Step Exact Changes

### Step 1: `src/lib/marcom/workItems.ts`
**Purpose:** Add pure type-support helpers and overlay text formatter using `VALID_COLUMNS_BY_TYPE` and `PROJECTS_COLUMN_ORDER_WITH_ARCHIVED`.

**Current code at end of file (lines 121–141):**
```ts
export const VALID_COLUMNS_BY_TYPE: Record<MarcomWorkItemType, ProjectsColumn[]> = {
  content:   ["To Do", "In Progress", "In Review", "Done", "Archived"],
  event:     ["To Do", "In Progress", "Done", "Cancelled"],
  placement: ["To Do", "In Progress", "Done", "Blocked"],
};

export function getWorkItemTitle(item: MarcomWorkItem): string {
  if (item._type === "content") return item.title;
  if (item._type === "event") return item.name;
  return `${item.material?.name ?? "Placement"} @ ${item.outlet?.name ?? ""}`;
}

export function getWorkItemDate(item: MarcomWorkItem): string | null | undefined {
  if (item._type === "content") return item.publishDate;
  if (item._type === "event") return item.startDate ?? item.date;
  return item.date;
}

export function getWorkItemPic(item: MarcomWorkItem): string | undefined {
  return item.picName ?? undefined;
}
```

**Append after line 141 (`getWorkItemPic`):**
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

export function getEffectiveColumnTypes(
  activeItemType: MarcomWorkItemType | null,
  filterTypes: readonly MarcomWorkItemType[],
): MarcomWorkItemType[] {
  if (activeItemType !== null) {
    return [activeItemType];
  }
  return [...filterTypes];
}

export function isColumnSupportedForTypes(
  column: ProjectsColumn,
  types: readonly MarcomWorkItemType[],
): boolean {
  if (types.length === 0) return true;
  return types.some((type) => VALID_COLUMNS_BY_TYPE[type].includes(column));
}

export function getUnsupportedColumnInfo(params: {
  column: ProjectsColumn;
  activeItemType: MarcomWorkItemType | null;
  filterTypes: readonly MarcomWorkItemType[];
  showArchived?: boolean;
}): UnsupportedColumnInfo | null {
  const { column, activeItemType, filterTypes, showArchived = false } = params;
  const effectiveTypes = getEffectiveColumnTypes(activeItemType, filterTypes);
  if (isColumnSupportedForTypes(column, effectiveTypes)) {
    return null;
  }

  const labels = effectiveTypes.map((type) => WORK_ITEM_TYPE_LABELS[type]);
  const subject =
    labels.length <= 1
      ? labels[0] ?? ""
      : `${labels.slice(0, -1).join(", ")} & ${labels[labels.length - 1]}`;

  const allowedSet = new Set<ProjectsColumn>();
  for (const type of effectiveTypes) {
    for (const validCol of VALID_COLUMNS_BY_TYPE[type]) {
      if (showArchived || validCol !== "Archived") {
        allowedSet.add(validCol);
      }
    }
  }

  const orderedHint = PROJECTS_COLUMN_ORDER_WITH_ARCHIVED.filter((c) =>
    allowedSet.has(c),
  );

  return {
    column,
    mode: activeItemType !== null ? "drag" : "filter",
    activeTypes: effectiveTypes,
    reasonText: `${subject} tidak memiliki status "${column}"`,
    supportedColumnsHint: orderedHint,
  };
}
```

---

### Step 2: `src/lib/marcom/workItems.test.ts`
**Purpose:** Unit-test `getEffectiveColumnTypes`, `isColumnSupportedForTypes`, and `getUnsupportedColumnInfo`.

**Current imports (lines 3–13):**
```ts
import {
  getWorkItemColumn,
  mapColumnToStatus,
  getWorkItemSubStatus,
  getWorkItemTitle,
  getWorkItemDate,
  getWorkItemPic,
  PROJECTS_COLUMN_ORDER,
  PROJECTS_COLUMN_ORDER_WITH_ARCHIVED,
  VALID_COLUMNS_BY_TYPE,
} from "./workItems";
```

**Update imports to include:**
```ts
  getEffectiveColumnTypes,
  isColumnSupportedForTypes,
  getUnsupportedColumnInfo,
```

**Append after line 206:**
```ts
test("workItems: column compatibility supports All, single-type, and union multi-select filters", () => {
  assert.equal(isColumnSupportedForTypes("In Review", []), true);
  assert.equal(isColumnSupportedForTypes("In Review", ["placement"]), false);
  assert.equal(isColumnSupportedForTypes("Blocked", ["placement"]), true);
  assert.equal(isColumnSupportedForTypes("In Review", ["event", "placement"]), false);
  assert.equal(isColumnSupportedForTypes("In Review", ["content", "placement"]), true);
  assert.equal(isColumnSupportedForTypes("Blocked", ["content", "placement"]), true);
});

test("workItems: drag context takes precedence over active filter types", () => {
  assert.deepEqual(getEffectiveColumnTypes("placement", ["content"]), ["placement"]);
  assert.deepEqual(getEffectiveColumnTypes(null, ["content", "event"]), [
    "content",
    "event",
  ]);
});

test("workItems: getUnsupportedColumnInfo returns localized metadata & archive-aware hints", () => {
  assert.equal(
    getUnsupportedColumnInfo({
      column: "In Review",
      activeItemType: null,
      filterTypes: [],
    }),
    null,
  );

  const placementDrag = getUnsupportedColumnInfo({
    column: "In Review",
    activeItemType: "placement",
    filterTypes: ["content"],
    showArchived: false,
  });
  assert.ok(placementDrag);
  assert.equal(placementDrag.mode, "drag");
  assert.equal(placementDrag.reasonText, 'Placement tidak memiliki status "In Review"');
  assert.deepEqual(placementDrag.supportedColumnsHint, [
    "To Do",
    "In Progress",
    "Done",
    "Blocked",
  ]);

  const multiFilter = getUnsupportedColumnInfo({
    column: "In Review",
    activeItemType: null,
    filterTypes: ["event", "placement"],
    showArchived: false,
  });
  assert.ok(multiFilter);
  assert.equal(multiFilter.mode, "filter");
  assert.equal(
    multiFilter.reasonText,
    'Event & Placement tidak memiliki status "In Review"',
  );

  const contentFilteredArchivedOff = getUnsupportedColumnInfo({
    column: "Blocked",
    activeItemType: null,
    filterTypes: ["content"],
    showArchived: false,
  });
  assert.ok(contentFilteredArchivedOff);
  assert.equal(contentFilteredArchivedOff.supportedColumnsHint.includes("Archived"), false);

  const contentFilteredArchivedOn = getUnsupportedColumnInfo({
    column: "Blocked",
    activeItemType: null,
    filterTypes: ["content"],
    showArchived: true,
  });
  assert.ok(contentFilteredArchivedOn);
  assert.equal(contentFilteredArchivedOn.supportedColumnsHint.includes("Archived"), true);
});
```

---

### Step 3: `src/components/views/ProjectsView/useProjectsBoard.ts`
**Purpose:** Guard `handleDragOver` against unsupported columns, handle drag cancel, and expose `activeFilterTypes`.

**3A. Update import from `@/lib/marcom/workItems` (lines 24–29):**
Current:
```ts
import {
  PROJECTS_COLUMN_ORDER_WITH_ARCHIVED,
  getWorkItemColumn,
  mapColumnToStatus,
  getWorkItemTitle,
} from "@/lib/marcom/workItems";
```
Replace with:
```ts
import {
  PROJECTS_COLUMN_ORDER_WITH_ARCHIVED,
  getWorkItemColumn,
  mapColumnToStatus,
  getWorkItemTitle,
  isColumnSupportedForTypes,
} from "@/lib/marcom/workItems";
```

**3B. Guard `handleDragOver` (lines 167–214):**
Current:
```ts
    if (PROJECTS_COLUMN_ORDER_WITH_ARCHIVED.includes(overId as ProjectsColumn)) {
      const targetColumn = overId as ProjectsColumn;
      setDropIndicator((prev) => {
        if (
          prev?.column === targetColumn &&
          prev?.itemKey === null &&
          prev?.position === "bottom"
        ) {
          return prev;
        }
        return { column: targetColumn, itemKey: null, position: "bottom" };
      });
      return;
    }

    if (overId.includes(":")) {
      const overItem = itemsMap.get(overId);
      if (overItem) {
        const targetColumn = getWorkItemColumn(overItem);
```
Replace with:
```ts
    if (PROJECTS_COLUMN_ORDER_WITH_ARCHIVED.includes(overId as ProjectsColumn)) {
      const targetColumn = overId as ProjectsColumn;
      if (!isColumnSupportedForTypes(targetColumn, [activeItemData._type])) {
        setDropIndicator((prev) => (prev === null ? prev : null));
        return;
      }
      setDropIndicator((prev) => {
        if (
          prev?.column === targetColumn &&
          prev?.itemKey === null &&
          prev?.position === "bottom"
        ) {
          return prev;
        }
        return { column: targetColumn, itemKey: null, position: "bottom" };
      });
      return;
    }

    if (overId.includes(":")) {
      const overItem = itemsMap.get(overId);
      if (overItem) {
        const targetColumn = getWorkItemColumn(overItem);
        if (!isColumnSupportedForTypes(targetColumn, [activeItemData._type])) {
          setDropIndicator((prev) => (prev === null ? prev : null));
          return;
        }
```

**3C. Add `handleDragCancel` after `handleDragEnd` (after line 321) and expose in return object (lines 424–446):**
Current end of `handleDragEnd` (lines 319–322):
```ts
    // Different column: status update
    await moveToColumn(activeItemData, targetColumn);
  };
```
Add immediately below line 321:
```ts
  const handleDragCancel = () => {
    setActiveItem(null);
    setDropIndicator(null);
  };
```

Current return lines (424–446):
```ts
  return {
    isLoading,
    allWorkItems,
    itemsByColumn,
    activeItem,
    dropIndicator,
    selectedKeys,
    announcement,
    showArchived,
    setShowArchived,
    density: viewPreferences.density as "compact" | "default" | "relaxed",
    sensors,
    loadData,
    handleDragStart,
    handleDragOver,
    handleDragEnd,
    moveToColumn,
```
Add `activeFilterTypes: projectsFilters.types,` and `handleDragCancel,`:
```ts
  return {
    isLoading,
    allWorkItems,
    itemsByColumn,
    activeItem,
    dropIndicator,
    activeFilterTypes: projectsFilters.types,
    selectedKeys,
    announcement,
    showArchived,
    setShowArchived,
    density: viewPreferences.density as "compact" | "default" | "relaxed",
    sensors,
    loadData,
    handleDragStart,
    handleDragOver,
    handleDragEnd,
    handleDragCancel,
    moveToColumn,
```

---

### Step 4: `src/components/views/ProjectsView/ProjectsBoardColumn.tsx`
**Purpose:** Add `unsupportedInfo` overlay `<div>` over the column body wrapper while preserving `useDroppable` and hiding positive drop cues.

**4A. Imports (lines 9–13):**
Current:
```tsx
import { Plus, Check, Sparkles, CalendarDays, MapPin } from "lucide-react";
import type { MarcomWorkItem, ProjectsColumn, MarcomWorkItemType } from "@/types";
import { ProjectsWorkItemCard } from "./ProjectsWorkItemCard";
import { DropLineIndicator } from "./DropLineIndicator";
import { cn } from "@/lib/utils";
```
Replace with:
```tsx
import { Plus, Check, Sparkles, CalendarDays, MapPin, Ban } from "lucide-react";
import type { MarcomWorkItem, ProjectsColumn, MarcomWorkItemType } from "@/types";
import type { UnsupportedColumnInfo } from "@/lib/marcom/workItems";
import { ProjectsWorkItemCard } from "./ProjectsWorkItemCard";
import { DropLineIndicator } from "./DropLineIndicator";
import { cn } from "@/lib/utils";
```

**4B. Props & destructuring (lines 25–30 and lines 72–78):**
Current:
```tsx
  density?: "compact" | "default" | "relaxed";
  className?: string;
}
```
Replace with:
```tsx
  density?: "compact" | "default" | "relaxed";
  className?: string;
  unsupportedInfo?: UnsupportedColumnInfo | null;
}
```

Current destructuring + `useDroppable`:
```tsx
  onInitiateCreate,
  density = "default",
  className,
}: ProjectsBoardColumnProps) {
  const { setNodeRef, isOver } = useDroppable({
    id: column,
  });
```
Replace with:
```tsx
  onInitiateCreate,
  density = "default",
  className,
  unsupportedInfo = null,
}: ProjectsBoardColumnProps) {
  const { setNodeRef, isOver } = useDroppable({
    id: column,
  });
  const isSupportedDropOver = isOver && !unsupportedInfo;
  const isUnsupportedDropOver = isOver && Boolean(unsupportedInfo);
```

**4C. Root drop container ring (lines 86–95):**
Current:
```tsx
  return (
    <div
      ref={setNodeRef}
      className={cn(
        "flex flex-col shrink-0 w-72 rounded-2xl bg-slate-50/60 dark:bg-[#151823]/70 border border-slate-200/70 dark:border-slate-800/80 p-2.5 transition-colors max-h-full",
        isOver && "ring-2 ring-blue-500/40 bg-blue-50/20 dark:bg-blue-950/20",
        className,
      )}
    >
```
Replace with:
```tsx
  return (
    <div
      ref={setNodeRef}
      className={cn(
        "flex flex-col shrink-0 w-72 rounded-2xl bg-slate-50/60 dark:bg-[#151823]/70 border border-slate-200/70 dark:border-slate-800/80 p-2.5 transition-colors max-h-full",
        isSupportedDropOver && "ring-2 ring-blue-500/40 bg-blue-50/20 dark:bg-blue-950/20",
        isUnsupportedDropOver && "ring-2 ring-amber-500/45 bg-amber-50/20 dark:bg-amber-950/20",
        className,
      )}
    >
```

**4D. Wrap body list in `relative` overlay anchor & render overlay `<div>` (lines 191–233):**
Current:
```tsx
      {/* Cards List */}
      <div className="flex-1 overflow-y-auto space-y-2 pr-0.5 scrollbar-thin">
        <SortableContext
          items={items.map((i) => `${i._type}:${i.id}`)}
          strategy={verticalListSortingStrategy}
        >
          {items.map((item) => {
            const key = `${item._type}:${item.id}`;
            const isIndicatorTarget = dropIndicator?.itemKey === key;

            return (
              <div key={key}>
                {isIndicatorTarget && dropIndicator.position === "before" && (
                  <DropLineIndicator position="before" />
                )}
                <ProjectsWorkItemCard
                  item={item}
                  onSelect={onSelect}
                  selected={selectedKeys.has(key)}
                  onToggleSelect={onToggleSelect}
                  onMoveToColumn={onMoveToColumn}
                  density={density}
                />
                {isIndicatorTarget && dropIndicator.position === "after" && (
                  <DropLineIndicator position="after" />
                )}
              </div>
            );
          })}
        </SortableContext>

        {dropIndicator?.position === "bottom" && (
          <DropLineIndicator position="bottom" />
        )}

        {items.length === 0 && (
          <div className="py-8 text-center text-[11px] text-slate-400 border border-dashed border-slate-200 dark:border-slate-800/60 rounded-xl">
            Drop cards here
          </div>
        )}
      </div>
    </div>
  );
});
```
Replace with:
```tsx
      {/* Body Wrapper (anchors overlay above cards without covering column header) */}
      <div
        className={cn(
          "relative flex-1 min-h-0 flex flex-col",
          unsupportedInfo && items.length === 0 && "min-h-[160px]",
        )}
      >
        {/* Cards List */}
        <div className="flex-1 overflow-y-auto space-y-2 pr-0.5 scrollbar-thin">
          <SortableContext
            items={items.map((i) => `${i._type}:${i.id}`)}
            strategy={verticalListSortingStrategy}
          >
            {items.map((item) => {
              const key = `${item._type}:${item.id}`;
              const isIndicatorTarget = dropIndicator?.itemKey === key;

              return (
                <div key={key}>
                  {isIndicatorTarget && dropIndicator.position === "before" && (
                    <DropLineIndicator position="before" />
                  )}
                  <ProjectsWorkItemCard
                    item={item}
                    onSelect={onSelect}
                    selected={selectedKeys.has(key)}
                    onToggleSelect={onToggleSelect}
                    onMoveToColumn={onMoveToColumn}
                    density={density}
                  />
                  {isIndicatorTarget && dropIndicator.position === "after" && (
                    <DropLineIndicator position="after" />
                  )}
                </div>
              );
            })}
          </SortableContext>

          {dropIndicator?.position === "bottom" && (
            <DropLineIndicator position="bottom" />
          )}

          {items.length === 0 && !unsupportedInfo && (
            <div className="py-8 text-center text-[11px] text-slate-400 border border-dashed border-slate-200 dark:border-slate-800/60 rounded-xl">
              Drop cards here
            </div>
          )}
        </div>

        {unsupportedInfo && (
          <div
            data-testid={`unsupported-column-overlay-${column}`}
            className={cn(
              "absolute inset-0 z-20 pointer-events-none flex flex-col items-center justify-center p-4 text-center rounded-xl border border-dashed backdrop-blur-[2px] transition-colors",
              isUnsupportedDropOver
                ? "bg-amber-50/90 dark:bg-amber-950/85 border-amber-400/80 dark:border-amber-500/60"
                : "bg-slate-100/85 dark:bg-[#0f121b]/88 border-slate-300/80 dark:border-slate-700/80",
            )}
          >
            <div
              className={cn(
                "w-9 h-9 rounded-full flex items-center justify-center mb-2",
                isUnsupportedDropOver
                  ? "bg-amber-100 text-amber-700 dark:bg-amber-900/60 dark:text-amber-300"
                  : "bg-slate-200/80 text-slate-500 dark:bg-slate-800/90 dark:text-slate-400",
              )}
            >
              <Ban className="w-4 h-4" />
            </div>
            <p
              className={cn(
                "text-xs font-semibold",
                isUnsupportedDropOver
                  ? "text-amber-800 dark:text-amber-200"
                  : "text-slate-700 dark:text-slate-200",
              )}
            >
              {isUnsupportedDropOver
                ? "Tidak Dapat Dipindah ke Sini"
                : "Status Tidak Didukung"}
            </p>
            <p className="mt-1 text-[11px] leading-relaxed text-slate-600 dark:text-slate-400">
              {unsupportedInfo.reasonText}
            </p>
            {unsupportedInfo.supportedColumnsHint.length > 0 && (
              <p className="mt-2.5 text-[10px] font-medium text-slate-500 dark:text-slate-400 bg-white/80 dark:bg-slate-900/70 border border-slate-200/70 dark:border-slate-700/60 rounded-lg px-2.5 py-1">
                Didukung: {unsupportedInfo.supportedColumnsHint.join(" · ")}
              </p>
            )}
          </div>
        )}
      </div>
    </div>
  );
});
```

---

### Step 5: `src/components/views/ProjectsView/ProjectsBoardView.tsx`
**Purpose:** Pass `unsupportedInfo` to each column and attach `onDragCancel` on `<DndContext>`.

**5A. Import `getUnsupportedColumnInfo` (lines 14–18):**
Current:
```tsx
import {
  PROJECTS_COLUMN_ORDER,
  PROJECTS_COLUMN_ORDER_WITH_ARCHIVED,
  mapColumnToStatus,
} from "@/lib/marcom/workItems";
```
Replace with:
```tsx
import {
  PROJECTS_COLUMN_ORDER,
  PROJECTS_COLUMN_ORDER_WITH_ARCHIVED,
  mapColumnToStatus,
  getUnsupportedColumnInfo,
} from "@/lib/marcom/workItems";
```

**5B. Destructure `activeFilterTypes` & `handleDragCancel` (lines 37–61):**
Current:
```tsx
  const {
    isLoading,
    allWorkItems,
    itemsByColumn,
    activeItem,
    dropIndicator,
    selectedKeys,
    announcement,
    showArchived,
    setShowArchived,
    density,
    sensors,
    loadData,
    handleDragStart,
    handleDragOver,
    handleDragEnd,
    moveToColumn,
```
Replace with:
```tsx
  const {
    isLoading,
    allWorkItems,
    itemsByColumn,
    activeItem,
    dropIndicator,
    activeFilterTypes,
    selectedKeys,
    announcement,
    showArchived,
    setShowArchived,
    density,
    sensors,
    loadData,
    handleDragStart,
    handleDragOver,
    handleDragEnd,
    handleDragCancel,
    moveToColumn,
```

**5C. Wire `onDragCancel` and `unsupportedInfo` (lines 131–162):**
Current:
```tsx
      <DndContext
        sensors={sensors}
        collisionDetection={collisionDetectionStrategy}
        onDragStart={handleDragStart}
        onDragOver={handleDragOver}
        onDragEnd={handleDragEnd}
      >
        <div className="flex-1 overflow-x-auto overflow-y-hidden pb-2">
          <div className="flex gap-3 h-full min-w-max">
            {(showArchived ? PROJECTS_COLUMN_ORDER_WITH_ARCHIVED : PROJECTS_COLUMN_ORDER).map((column) => (
              <ProjectsBoardColumn
                key={column}
                column={column}
                className={column === "Archived" ? "opacity-60" : undefined}
                items={itemsByColumn.get(column) || []}
                onSelect={handleSelect}
                dropIndicator={dropIndicator?.column === column ? dropIndicator : null}
                selectedKeys={selectedKeys}
                onToggleSelect={handleToggleSelect}
                onToggleSelectAll={handleToggleSelectAll}
                onMoveToColumn={moveToColumn}
                onInitiateCreate={(type, col) =>
                  setCreateRequest({
                    type,
                    status: mapColumnToStatus(type, col) || undefined,
                  })
                }
                density={density}
              />
            ))}
```
Replace with:
```tsx
      <DndContext
        sensors={sensors}
        collisionDetection={collisionDetectionStrategy}
        onDragStart={handleDragStart}
        onDragOver={handleDragOver}
        onDragEnd={handleDragEnd}
        onDragCancel={handleDragCancel}
      >
        <div className="flex-1 overflow-x-auto overflow-y-hidden pb-2">
          <div className="flex gap-3 h-full min-w-max">
            {(showArchived ? PROJECTS_COLUMN_ORDER_WITH_ARCHIVED : PROJECTS_COLUMN_ORDER).map((column) => {
              const unsupportedInfo = getUnsupportedColumnInfo({
                column,
                activeItemType: activeItem?._type ?? null,
                filterTypes: activeFilterTypes,
                showArchived,
              });

              return (
                <ProjectsBoardColumn
                  key={column}
                  column={column}
                  className={column === "Archived" ? "opacity-60" : undefined}
                  items={itemsByColumn.get(column) || []}
                  onSelect={handleSelect}
                  dropIndicator={dropIndicator?.column === column ? dropIndicator : null}
                  selectedKeys={selectedKeys}
                  onToggleSelect={handleToggleSelect}
                  onToggleSelectAll={handleToggleSelectAll}
                  onMoveToColumn={moveToColumn}
                  onInitiateCreate={(type, col) =>
                    setCreateRequest({
                      type,
                      status: mapColumnToStatus(type, col) || undefined,
                    })
                  }
                  density={density}
                  unsupportedInfo={unsupportedInfo}
                />
              );
            })}
```

---

## 5. Acceptance Criteria Checklist

- [ ] `node --test src/lib/marcom/workItems.test.ts` passes with 0 failures.
- [ ] `npm run drift:check` outputs `✅ No drift detected` (`ProjectsBoardView.tsx <= 250 LOC`).
- [ ] `npm test` completes with `fail 0`.
- [ ] `npm run build:check` compiles with 0 errors.
- [ ] Filter = `All` at rest shows zero overlays.
- [ ] Filter = `Placement` at rest overlays `In Review` and `Cancelled` (`Archived` too if `"Tampilkan Arsip"` is on).
- [ ] Filter = `Event` + `Placement` at rest keeps `Blocked` & `Cancelled` active while overlaying `In Review`.
- [ ] Dragging `Placement` under `All` overlays `In Review` and `Cancelled`; hovering `In Review` shows amber overlay warning with zero blue ring and zero `DropLineIndicator`.
- [ ] Dropping `Placement` onto overlaid `In Review` triggers `toast.info`, leaves item unchanged, and never drops into neighboring `Done`.
- [ ] Pressing `Escape` mid-drag clears drag overlays back to current filter state.
