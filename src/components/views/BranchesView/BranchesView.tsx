"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { Building2, Edit2, Store, FileText, Eye } from "lucide-react";
import { useWorkspaceStore } from "@/lib/store/useWorkspaceStore";
import { useMarcomPermissions } from "@/lib/marcom/permissions";
import { useMarcomDataStore } from "@/lib/marcom/marcomDataStore";
import {
  MarcomTableShell,
  createMarcomColumnHelper,
} from "@/components/views/shared/MarcomTableShell";
import { BranchesHeader } from "./BranchesHeader";
import { BranchFormModal } from "./BranchFormModal";
import { cn } from "@/lib/utils";
import {
  calculateBranchKpis,
  getBranchProgressColor,
  getBranchStatusBadge,
} from "./branchesHelpers";

import type { BranchStatus, MarcomBranch } from "@/types";

export type { BranchStatus, MarcomBranch };

const columnHelper = createMarcomColumnHelper<MarcomBranch>();

export function BranchesView() {
  const { can } = useMarcomPermissions();
  const marcomFilters = useWorkspaceStore((s) => s.marcomFilters);
  const setMarcomFilter = useWorkspaceStore((s) => s.setMarcomFilter);
  const navigateToMarcom = useWorkspaceStore((s) => s.navigateToMarcom);
  const setSelectedBranchId = useWorkspaceStore((s) => s.setSelectedBranchId);
  const invalidateBranches = useMarcomDataStore((s) => s.invalidateBranches);

  const [branches, setBranches] = useState<MarcomBranch[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [selectedRegion, setSelectedRegion] = useState<string>("ALL");
  const [selectedStatus, setSelectedStatus] = useState<string>("ALL");
  const [availableRegions, setAvailableRegions] = useState<string[]>([
    "Banten",
    "Central Java",
    "DI Yogyakarta",
    "DKI Jakarta",
    "East Java",
    "West Java",
  ]);
  const [modalBranch, setModalBranch] = useState<Partial<MarcomBranch> | null>(null);

  const canManage = can("MANAGE_MASTER_DATA");
  const canAddBranch = canManage;

  const fetchBranches = useCallback(async (regionFilter = selectedRegion, statusFilter = selectedStatus) => {
    setIsLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams();
      if (regionFilter && regionFilter !== "ALL") {
        params.set("region", regionFilter);
      }
      if (statusFilter && statusFilter !== "ALL") {
        params.set("status", statusFilter);
      }
      const url = `/api/marcom/branches${params.toString() ? `?${params.toString()}` : ""}`;
      const res = await fetch(url);
      if (!res.ok) throw new Error(`Request failed (${res.status})`);
      const json = await res.json();
      const list = Array.isArray(json.data) ? json.data : [];
      setBranches(list);
      if (regionFilter === "ALL") {
        const found = Array.from(new Set(list.map((b: MarcomBranch) => b.region).filter(Boolean))) as string[];
        if (found.length > 0) {
          setAvailableRegions((prev) => Array.from(new Set([...prev, ...found])).sort());
        }
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to load branches");
    } finally {
      setIsLoading(false);
    }
  }, [selectedRegion, selectedStatus]);

  useEffect(() => {
    fetchBranches(selectedRegion, selectedStatus);
  }, [fetchBranches, selectedRegion, selectedStatus]);

  const handleRegionChange = (newRegion: string) => {
    setSelectedRegion(newRegion);
    fetchBranches(newRegion, selectedStatus);
  };

  const handleStatusChange = (newStatus: string) => {
    setSelectedStatus(newStatus);
    fetchBranches(selectedRegion, newStatus);
  };

  const kpiItems = useMemo(() => calculateBranchKpis(branches), [branches]);

  const statusCounts = useMemo(() => {
    const done = branches.filter((b) => b.status === "DONE").length;
    const progress = branches.filter((b) => b.status === "ON_PROGRESS").length;
    const pending = branches.filter((b) => b.status === "PENDING").length;
    return [
      { id: "ALL", label: "Semua Status", count: branches.length },
      { id: "DONE", label: "Done", count: done },
      { id: "ON_PROGRESS", label: "In Progress", count: progress },
      { id: "PENDING", label: "Pending", count: pending },
    ];
  }, [branches]);

  const handleResetFilters = () => {
    setSelectedRegion("ALL");
    setSelectedStatus("ALL");
    setMarcomFilter("branches", "");
    fetchBranches("ALL", "ALL");
  };

  const columns = useMemo(
    () =>
      columnHelper.columns([
        columnHelper.display({
          id: "select",
          header: ({ table }) => (
            <div className="flex items-center justify-center">
              <input
                type="checkbox"
                aria-label="Select all branches"
                checked={table.getIsAllRowsSelected()}
                ref={(el) => {
                  if (el) el.indeterminate = table.getIsSomeRowsSelected();
                }}
                onChange={table.getToggleAllRowsSelectedHandler()}
                className="table-row-select"
              />
            </div>
          ),
          cell: ({ row }) => (
            <div className="flex items-center justify-center" onClick={(e) => e.stopPropagation()}>
              <input
                type="checkbox"
                aria-label={`Select branch ${row.original.name}`}
                checked={row.getIsSelected()}
                disabled={!row.getCanSelect()}
                onChange={row.getToggleSelectedHandler()}
                className="table-row-select"
              />
            </div>
          ),
          size: 36,
          minSize: 36,
          maxSize: 36,
          enableSorting: false,
        }),
        columnHelper.accessor("code", {
          id: "code",
          header: "Code",
          size: 95,
          minSize: 80,
          cell: ({ row }) => (
            <span className="font-mono text-xs font-bold text-slate-800 dark:text-slate-200">
              {row.original.code}
            </span>
          ),
        }),
        columnHelper.accessor("name", {
          id: "name",
          header: "Branch Name",
          size: 200,
          minSize: 140,
          cell: ({ row }) => (
            <span className="group font-medium text-slate-900 dark:text-slate-100 flex items-center gap-1.5 truncate">
              <span className="truncate">{row.original.name}</span>
              <Eye className="w-3.5 h-3.5 opacity-0 group-hover:opacity-100 text-cyan-600 transition-opacity shrink-0" />
            </span>
          ),
        }),
        columnHelper.accessor("status", {
          id: "status",
          header: "Status",
          size: 110,
          minSize: 90,
          cell: ({ row }) => {
            const { label, badgeClass } = getBranchStatusBadge(row.original.status);
            return (
              <span className={cn("inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold", badgeClass)}>
                {label}
              </span>
            );
          },
        }),
        columnHelper.accessor("region", { id: "region", header: "Region", size: 120, minSize: 100 }),
        columnHelper.accessor("city", { id: "city", header: "City", size: 120, minSize: 90 }),
        columnHelper.accessor("outletCount", {
          id: "outletCount",
          header: "Outlets",
          size: 105,
          minSize: 85,
          cell: ({ row }) => {
            const count = row.original.outletCount ?? 0;
            return (
              <div className="flex items-center" onClick={(e) => e.stopPropagation()}>
                <button
                  type="button"
                  onClick={() => navigateToMarcom("outlets", row.original.name)}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md font-semibold text-xs text-orange-600 dark:text-orange-400 bg-orange-500/10 hover:bg-orange-500/20 transition-colors cursor-pointer"
                  title={`Jump to Outlets view filtered to ${row.original.name}`}
                >
                  <Store className="w-3 h-3" />
                  <span>{count}</span>
                </button>
              </div>
            );
          },
        }),
        columnHelper.accessor("mouCount", {
          id: "mouCount",
          header: "MOUs",
          size: 95,
          minSize: 75,
          cell: ({ row }) => {
            const count = row.original.mouCount ?? 0;
            return (
              <div className="flex items-center" onClick={(e) => e.stopPropagation()}>
                <button
                  type="button"
                  onClick={() => navigateToMarcom("mous", row.original.name)}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md font-semibold text-xs text-fuchsia-600 dark:text-fuchsia-400 bg-fuchsia-500/10 hover:bg-fuchsia-500/20 transition-colors cursor-pointer"
                  title={`Jump to MOUs view filtered to ${row.original.name}`}
                >
                  <FileText className="w-3 h-3" />
                  <span>{count}</span>
                </button>
              </div>
            );
          },
        }),
        columnHelper.accessor("progress", {
          id: "progress",
          header: "Progress",
          size: 130,
          minSize: 110,
          cell: ({ row }) => {
            const progress = row.original.progress;
            if (progress == null) return <span className="text-slate-400">—</span>;
            const pct = Math.round(Math.min(100, Math.max(0, progress)));
            const { barClass, textClass } = getBranchProgressColor(pct);
            return (
              <div className="flex items-center gap-2">
                <div
                  role="progressbar"
                  aria-valuenow={pct}
                  aria-valuemin={0}
                  aria-valuemax={100}
                  aria-label={`Progress ${pct}%`}
                  className="flex-1 h-1.5 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden"
                >
                  <div className={cn("h-full rounded-full transition-all", barClass)} style={{ width: `${pct}%` }} />
                </div>
                <span className={cn("text-[11px] font-semibold shrink-0", textClass)}>{pct}%</span>
              </div>
            );
          },
        }),
        columnHelper.display({
          id: "actions",
          header: () => null,
          size: 75,
          minSize: 65,
          maxSize: 85,
          enableSorting: false,
          cell: ({ row }) => (
            <div className="flex items-center justify-end gap-1.5" onClick={(e) => e.stopPropagation()}>
              <button
                type="button"
                onClick={() => setSelectedBranchId(row.original.id)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-cyan-600 hover:bg-cyan-50 dark:hover:bg-cyan-950/40 transition-colors cursor-pointer"
                title="Open Branch Details Drawer"
              >
                <Eye className="w-3.5 h-3.5" />
              </button>
              {canManage && (
                <button
                  type="button"
                  onClick={() => setModalBranch(row.original)}
                  className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
                  title="Edit Branch"
                >
                  <Edit2 className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          ),
        }),
      ]),
    [navigateToMarcom, setSelectedBranchId, canManage]
  );

  const deleteOne = useCallback(async (id: string) => {
    const res = await fetch(`/api/marcom/branches/${id}`, { method: "DELETE" });
    if (res.ok) {
      invalidateBranches();
    }
    return res.ok;
  }, [invalidateBranches]);

  return (
    <div className="flex flex-col h-full bg-[#FAFBFC] dark:bg-[#121316] overflow-y-auto">
      {/* Unified Inventory-Style Header */}
      <BranchesHeader
        totalBranches={branches.length}
        kpiItems={kpiItems}
        isLoading={isLoading}
        onRefresh={() => fetchBranches(selectedRegion, selectedStatus)}
        canAddBranch={canAddBranch}
        onAddBranch={() =>
          setModalBranch({
            code: "",
            name: "",
            region: "",
            city: "",
            status: "PENDING",
            picName: "",
            picPhone: "",
            address: "",
          })
        }
        selectedStatus={selectedStatus}
        onStatusChange={handleStatusChange}
        statusCounts={statusCounts}
        selectedRegion={selectedRegion}
        onRegionChange={handleRegionChange}
        availableRegions={availableRegions}
        onResetFilters={handleResetFilters}
        searchQuery={marcomFilters["branches"] || ""}
        onSearchChange={(q) => setMarcomFilter("branches", q)}
      />

      {/* Main Stage Content */}
      <div className="p-4 sm:p-6 flex-1 min-h-0 space-y-4">
        <MarcomTableShell
          data={branches}
          columns={columns}
          getRowId={(row) => row.id}
          initialSorting={[{ id: "code", desc: false }]}
          title="Branches"
          titleIcon={Building2}
          entityName="branch"
          entityPlural="branches"
          isLoading={isLoading}
          error={error}
          onRefresh={fetchBranches}
          onRowClick={(branch) => setSelectedBranchId(branch.id)}
          canDelete={canManage}
          deleteRequiresMessage="Delete requires admin role"
          onDeleteOne={deleteOne}
          hideHeader
          noPadding
          searchTerm={marcomFilters["branches"] || ""}
          onSearchChange={(q) => setMarcomFilter("branches", q)}
          emptyLabel="No branches found."
        />
      </div>

      <BranchFormModal
        branch={modalBranch}
        availableRegions={availableRegions}
        onClose={() => setModalBranch(null)}
        onSaved={async () => {
          invalidateBranches();
          await fetchBranches();
        }}
      />
    </div>
  );
}
