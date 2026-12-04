"use client";

import { useEffect, useMemo, useRef } from "react";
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

/** Centered modal presenting SSOT Kanban column compatibility and List/DB sub-status mapping. */
export function ProjectsStatusGuideModal() {
  const { isOpen, focusType, setFocusType, closeGuide } =
    useProjectsStatusGuideStore();

  const dialogRef = useRef<HTMLDivElement>(null);
  const guideData = useMemo(() => getProjectsStatusGuideData(), []);

  useEffect(() => {
    if (!isOpen) return;

    const previouslyFocused =
      typeof document !== "undefined"
        ? (document.activeElement as HTMLElement | null)
        : null;

    dialogRef.current?.focus();

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") closeGuide();
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => {
      window.removeEventListener("keydown", handleKeyDown);
      previouslyFocused?.focus?.();
    };
  }, [isOpen, closeGuide]);

  if (!isOpen) return null;

  const visibleCategories = focusType
    ? guideData.filter((c) => c.type === focusType)
    : guideData;

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-[2px] flex items-center justify-center p-3 sm:p-4 overscroll-contain"
      onClick={closeGuide}
    >
      <div
        ref={dialogRef}
        tabIndex={-1}
        role="dialog"
        aria-modal="true"
        aria-labelledby="projects-status-guide-title"
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-3xl max-h-[90dvh] flex flex-col overflow-hidden rounded-2xl bg-white dark:bg-[#151823] border border-slate-200 dark:border-slate-800 shadow-2xl focus:outline-hidden"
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
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>

        {/* Category Focus Filter Bar */}
        <div className="px-4 sm:px-5 py-2.5 border-b border-slate-100 dark:border-slate-800/80 bg-slate-50/70 dark:bg-slate-900/40 flex items-center gap-1.5 flex-wrap shrink-0 text-xs">
          <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400 mr-1">
            Kategori:
          </span>
          <button
            type="button"
            onClick={() => setFocusType(null)}
            className={cn(
              "px-2.5 py-1 rounded-lg font-medium transition-colors cursor-pointer text-[11px]",
              focusType === null
                ? "bg-slate-900 text-white dark:bg-white dark:text-slate-900 font-semibold"
                : "bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-700",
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
                  : "bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-700",
              )}
            >
              {cat.label}
            </button>
          ))}
        </div>

        {/* Scrollable Body */}
        <div className="flex-1 overflow-y-auto overscroll-contain px-4 sm:px-5 py-4 space-y-5">
          {/* Section A: Category × Supported Kanban Columns Matrix */}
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
                    <th
                      scope="col"
                      className="px-3 py-2 font-semibold text-slate-700 dark:text-slate-300"
                    >
                      Kategori
                    </th>
                    {PROJECTS_COLUMN_ORDER_WITH_ARCHIVED.map((col) => (
                      <th
                        key={col}
                        scope="col"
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
                      <th scope="row" className="px-3 py-2.5 font-semibold whitespace-nowrap">
                        <span
                          className={cn(
                            "inline-flex items-center px-2 py-0.5 rounded-md border text-[11px]",
                            TYPE_ACCENTS[cat.type].pill,
                          )}
                        >
                          {cat.label}
                        </span>
                      </th>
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
                                <span className="sr-only">
                                  Didukung ({cat.columnWriteStatusMap[col] ?? "-"})
                                </span>
                              </span>
                            ) : (
                              <span
                                className="inline-flex items-center justify-center w-6 h-6 rounded-full bg-slate-100 dark:bg-slate-800/70 text-slate-400"
                                title="Tidak didukung"
                              >
                                <Minus className="w-3 h-3" aria-hidden="true" />
                                <span className="sr-only">Tidak didukung</span>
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
                    <Info
                      className="w-3.5 h-3.5 shrink-0 mt-0.5 text-amber-600 dark:text-amber-400"
                      aria-hidden="true"
                    />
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
            Tip: Gunakan tampilan <strong>List</strong> jika ingin mengubah ke status spesifik seperti{" "}
            <code>APPROVED</code> atau <code>SCHEDULED</code>.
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
