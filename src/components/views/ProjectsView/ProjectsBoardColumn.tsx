"use client";

import { useState, memo } from "react";
import { useDroppable } from "@dnd-kit/core";
import {
  SortableContext,
  verticalListSortingStrategy,
} from "@dnd-kit/sortable";
import { Plus, Check, Sparkles, CalendarDays, MapPin, Ban, HelpCircle } from "lucide-react";
import type { MarcomWorkItem, ProjectsColumn, MarcomWorkItemType } from "@/types";
import type { UnsupportedColumnInfo } from "@/lib/marcom/workItems";
import { ProjectsWorkItemCard } from "./ProjectsWorkItemCard";
import { DropLineIndicator } from "./DropLineIndicator";
import { useProjectsStatusGuideStore } from "./useProjectsStatusGuideStore";
import { cn } from "@/lib/utils";

interface ProjectsBoardColumnProps {
  column: ProjectsColumn;
  items: MarcomWorkItem[];
  onSelect?: (item: MarcomWorkItem) => void;
  dropIndicator?: {
    itemKey: string | null;
    position: "before" | "after" | "bottom";
  } | null;
  selectedKeys?: Set<string>;
  onToggleSelect?: (key: string) => void;
  onToggleSelectAll?: (column: ProjectsColumn) => void;
  onMoveToColumn?: (item: MarcomWorkItem, column: ProjectsColumn) => void;
  onInitiateCreate?: (type: MarcomWorkItemType, column: ProjectsColumn) => void;
  density?: "compact" | "default" | "relaxed";
  className?: string;
  unsupportedInfo?: UnsupportedColumnInfo | null;
}

const COLUMN_COLORS: Record<ProjectsColumn, { dot: string; countBadge: string }> = {
  "To Do": {
    dot: "bg-slate-400",
    countBadge: "bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300",
  },
  "In Progress": {
    dot: "bg-amber-500",
    countBadge: "bg-amber-100 text-amber-700 dark:bg-amber-950 dark:text-amber-300",
  },
  "In Review": {
    dot: "bg-blue-500",
    countBadge: "bg-blue-100 text-blue-700 dark:bg-blue-950 dark:text-blue-300",
  },
  Done: {
    dot: "bg-emerald-500",
    countBadge: "bg-emerald-100 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300",
  },
  Blocked: {
    dot: "bg-rose-500",
    countBadge: "bg-rose-100 text-rose-700 dark:bg-rose-950 dark:text-rose-300",
  },
  Cancelled: {
    dot: "bg-slate-500",
    countBadge: "bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-400",
  },
  Archived: {
    dot: "bg-zinc-400",
    countBadge: "bg-zinc-100 text-zinc-600 dark:bg-zinc-800 dark:text-zinc-400",
  },
};

export const ProjectsBoardColumn = memo(function ProjectsBoardColumn({
  column,
  items,
  onSelect,
  dropIndicator,
  selectedKeys = new Set(),
  onToggleSelect,
  onToggleSelectAll,
  onMoveToColumn,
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

  const [isMenuOpen, setIsMenuOpen] = useState(false);
  const openGuide = useProjectsStatusGuideStore((s) => s.openGuide);
  const colors = COLUMN_COLORS[column] || COLUMN_COLORS["To Do"];
  const allInColumnSelected =
    items.length > 0 && items.every((i) => selectedKeys.has(`${i._type}:${i.id}`));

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
      {/* Column Header */}
      <div className="flex items-center justify-between px-1.5 py-1 mb-2">
        <div className="flex items-center gap-2">
          {/* Select All Checkbox for Column */}
          {items.length > 0 && onToggleSelectAll && (
            <button
              type="button"
              role="checkbox"
              aria-checked={allInColumnSelected}
              onClick={() => onToggleSelectAll(column)}
              className={cn(
                "w-3.5 h-3.5 rounded border transition-colors flex items-center justify-center cursor-pointer",
                allInColumnSelected
                  ? "bg-indigo-600 border-indigo-600 text-white"
                  : "border-slate-300 dark:border-slate-600 hover:border-slate-400 bg-white dark:bg-slate-800",
              )}
              title={allInColumnSelected ? "Deselect column" : "Select column"}
            >
              {allInColumnSelected && <Check className="w-2.5 h-2.5 stroke-[3]" />}
            </button>
          )}

          <span className={cn("w-2 h-2 rounded-full", colors.dot)} />
          <h3 className="text-xs font-bold text-slate-800 dark:text-slate-200">
            {column}
          </h3>
        </div>

        <div className="flex items-center gap-1.5">
          <span
            className={cn(
              "text-[10px] font-bold px-1.5 py-0.2 rounded-full font-mono",
              colors.countBadge,
            )}
          >
            {items.length}
          </span>

          {/* Quick Create Menu */}
          {onInitiateCreate && (
            <div className="relative">
              <button
                type="button"
                onClick={() => setIsMenuOpen(!isMenuOpen)}
                className="p-1 rounded-md text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-200/60 dark:hover:bg-slate-800 transition-colors cursor-pointer"
                title="Create new work item"
              >
                <Plus className="w-3.5 h-3.5" />
              </button>
              {isMenuOpen && (
                <>
                  <div
                    className="fixed inset-0 z-40"
                    onClick={() => setIsMenuOpen(false)}
                  />
                  <div className="absolute right-0 top-full mt-1 z-50 w-44 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-lg py-1 text-xs">
                    <button
                      type="button"
                      onClick={() => {
                        setIsMenuOpen(false);
                        onInitiateCreate("content", column);
                      }}
                      className="w-full flex items-center gap-2 px-3 py-1.5 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 text-left cursor-pointer"
                    >
                      <Sparkles className="w-3.5 h-3.5 text-blue-500" />
                      <span>Content Post</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setIsMenuOpen(false);
                        onInitiateCreate("event", column);
                      }}
                      className="w-full flex items-center gap-2 px-3 py-1.5 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 text-left cursor-pointer"
                    >
                      <CalendarDays className="w-3.5 h-3.5 text-emerald-500" />
                      <span>Field Event</span>
                    </button>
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
                      <HelpCircle className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Panduan Kategori &amp; Status</span>
                    </button>
                  </div>
                </>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Body Wrapper (anchors overlay above cards without covering column header) */}
      <div
        className={cn(
          "relative flex-1 min-h-0 flex flex-col",
          unsupportedInfo && "min-h-[160px]",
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

        {/* Non-blocking overlay keeps useDroppable active to prevent neighbor column spillover */}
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
              <Ban className="w-4 h-4" aria-hidden="true" />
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
            <p className="mt-1 text-[11px] leading-relaxed text-slate-700 dark:text-slate-300">
              {unsupportedInfo.reasonText}
            </p>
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
      </div>
    </div>
  );
});
