# Handover: Branch Form Modal Extraction, Mobile UX Standardization, and Master Data RBAC Alignment

- **Date:** 2026-12-04
- **Status:** Planning Complete — Ready for Implementation
- **ADR:** [ADR-0112](adr/0112-branch-form-modal-extraction-mobile-ux-and-master-data-rbac.md)
- **Spec:** [2026-12-04-branch-form-modal-extraction-and-mobile-ux-design.md](superpowers/specs/2026-12-04-branch-form-modal-extraction-and-mobile-ux-design.md)
- **Plan:** [2026-12-04-branch-form-modal-extraction-and-mobile-ux.md](superpowers/plans/2026-12-04-branch-form-modal-extraction-and-mobile-ux.md)

---

## 1. Exact File Paths & Purpose

| File Path | One-Line Purpose |
| :--- | :--- |
| `src/components/views/BranchesView/branchFormHelpers.ts` | New pure helper module for Region options, payload normalization, validation, and API save/error mapping. |
| `src/components/views/BranchesView/branchFormHelpers.test.ts` | New unit & source-invariant tests for `branchFormHelpers`, `BranchFormModal`, and `BranchesView` RBAC. |
| `src/components/views/BranchesView/BranchFormModal.tsx` | New extracted modal component with mobile-stacked grids, `CustomDropdown`, a11y, inline errors, and `isSaving` guard. |
| `src/components/views/BranchesView/BranchesView.tsx` | Align `canAddBranch = canManage`, remove inline modal & `handleSaveBranch`, mount `<BranchFormModal />`, call `invalidateBranches()`. |

---

## 2. Exact Code Changes

### 2.1 Create `src/components/views/BranchesView/branchFormHelpers.ts`

```ts
import type { BranchStatus, MarcomBranch } from "@/types";
import type { DropdownOption } from "@/components/ui/CustomDropdown";

export const CUSTOM_REGION_SENTINEL = "__CUSTOM_REGION__" as const;

export const BRANCH_STATUS_OPTIONS: DropdownOption<BranchStatus>[] = [
  { value: "PENDING", label: "Pending" },
  { value: "ON_PROGRESS", label: "In Progress" },
  { value: "DONE", label: "Done" },
];

export interface BranchFormInput {
  code?: string;
  name?: string;
  region?: string;
  city?: string;
  status?: BranchStatus;
  picName?: string;
  picPhone?: string;
  address?: string;
}

export interface NormalizedBranchPayload {
  code: string;
  name: string;
  region: string;
  city: string;
  status: BranchStatus;
  picName: string;
  picPhone: string;
  address: string;
}

export type BranchFieldErrorKey = "code" | "name" | "region" | "city";

export interface BranchFormValidationResult {
  isValid: boolean;
  errors: Partial<Record<BranchFieldErrorKey, string>>;
}

export class BranchSaveError extends Error {
  status: number;

  constructor(message: string, status: number) {
    super(message);
    this.name = "BranchSaveError";
    this.status = status;
  }
}

export function buildRegionDropdownOptions(
  availableRegions: string[],
  currentRegion?: string
): DropdownOption<string>[] {
  const unique = new Set<string>();
  for (const reg of availableRegions) {
    const trimmed = reg.trim();
    if (trimmed) unique.add(trimmed);
  }
  const current = (currentRegion || "").trim();
  if (current && current !== CUSTOM_REGION_SENTINEL) {
    unique.add(current);
  }

  const sorted = Array.from(unique).sort((a, b) => a.localeCompare(b));
  return [
    ...sorted.map((reg) => ({ value: reg, label: reg })),
    { value: CUSTOM_REGION_SENTINEL, label: "Region Baru (Ketik Manual)..." },
  ];
}

export function normalizeBranchPayload(
  input: BranchFormInput
): NormalizedBranchPayload {
  return {
    code: (input.code || "").trim().toUpperCase(),
    name: (input.name || "").trim(),
    region: (input.region || "").trim(),
    city: (input.city || "").trim(),
    status: input.status || "PENDING",
    picName: (input.picName || "").trim(),
    picPhone: (input.picPhone || "").trim(),
    address: (input.address || "").trim(),
  };
}

export function validateBranchForm(
  input: BranchFormInput
): BranchFormValidationResult {
  const normalized = normalizeBranchPayload(input);
  const errors: Partial<Record<BranchFieldErrorKey, string>> = {};

  if (!normalized.code) {
    errors.code = "Kode cabang wajib diisi";
  }
  if (!normalized.name) {
    errors.name = "Nama cabang wajib diisi";
  }
  if (!normalized.region || normalized.region === CUSTOM_REGION_SENTINEL) {
    errors.region = "Region wajib dipilih atau diisi";
  }
  if (!normalized.city) {
    errors.city = "Kota wajib diisi";
  }

  return {
    isValid: Object.keys(errors).length === 0,
    errors,
  };
}

export async function saveBranchApi(
  payload: NormalizedBranchPayload,
  branchId?: string
): Promise<MarcomBranch> {
  const isEdit = Boolean(branchId);
  const url = isEdit ? `/api/marcom/branches/${branchId}` : "/api/marcom/branches";
  const method = isEdit ? "PATCH" : "POST";

  const res = await fetch(url, {
    method,
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new BranchSaveError(
      data?.error || `Failed to save branch (${res.status})`,
      res.status
    );
  }

  return data as MarcomBranch;
}
```

---

### 2.2 Create `src/components/views/BranchesView/branchFormHelpers.test.ts`

```ts
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import {
  BRANCH_STATUS_OPTIONS,
  CUSTOM_REGION_SENTINEL,
  BranchSaveError,
  buildRegionDropdownOptions,
  normalizeBranchPayload,
  validateBranchForm,
} from "./branchFormHelpers";

describe("branchFormHelpers", () => {
  it("exposes all valid BranchStatus options", () => {
    assert.deepEqual(
      BRANCH_STATUS_OPTIONS.map((o) => o.value),
      ["PENDING", "ON_PROGRESS", "DONE"]
    );
  });

  it("buildRegionDropdownOptions merges custom currentRegion, deduplicates, sorts, and appends sentinel", () => {
    const options = buildRegionDropdownOptions(
      ["West Java", "DKI Jakarta", "West Java "],
      "Sumatera Utara"
    );
    assert.deepEqual(
      options.map((o) => o.value),
      ["DKI Jakarta", "Sumatera Utara", "West Java", CUSTOM_REGION_SENTINEL]
    );
  });

  it("normalizeBranchPayload trims all strings, uppercases code, and defaults status", () => {
    const normalized = normalizeBranchPayload({
      code: "  br-jkt-01  ",
      name: "  Jakarta Pusat Hub ",
      region: " DKI Jakarta ",
      city: " Jakarta Pusat ",
      picName: " Budi ",
      picPhone: " 08123456 ",
      address: " Jl. Sudirman ",
    });
    assert.deepEqual(normalized, {
      code: "BR-JKT-01",
      name: "Jakarta Pusat Hub",
      region: "DKI Jakarta",
      city: "Jakarta Pusat",
      status: "PENDING",
      picName: "Budi",
      picPhone: "08123456",
      address: "Jl. Sudirman",
    });
  });

  it("validateBranchForm rejects whitespace-only required fields and sentinel region", () => {
    const res = validateBranchForm({
      code: "   ",
      name: "",
      region: CUSTOM_REGION_SENTINEL,
      city: "  ",
    });
    assert.equal(res.isValid, false);
    assert.ok(res.errors.code);
    assert.ok(res.errors.name);
    assert.ok(res.errors.region);
    assert.ok(res.errors.city);
  });

  it("validateBranchForm passes when required fields have non-whitespace values", () => {
    const res = validateBranchForm({
      code: "br-bdg-01",
      name: "Bandung Hub",
      region: "West Java",
      city: "Bandung",
    });
    assert.equal(res.isValid, true);
    assert.deepEqual(res.errors, {});
  });

  it("BranchSaveError carries HTTP status code", () => {
    const err = new BranchSaveError("Branch code already exists", 409);
    assert.equal(err.status, 409);
    assert.equal(err.message, "Branch code already exists");
  });
});

describe("BranchesView RBAC & BranchFormModal UX invariants", () => {
  const viewPath = path.resolve(
    process.cwd(),
    "src/components/views/BranchesView/BranchesView.tsx"
  );
  const modalPath = path.resolve(
    process.cwd(),
    "src/components/views/BranchesView/BranchFormModal.tsx"
  );

  it("gates canAddBranch strictly on MANAGE_MASTER_DATA (canManage) without role !== 'viewer'", () => {
    const viewCode = fs.readFileSync(viewPath, "utf-8");
    assert.ok(
      viewCode.includes("const canAddBranch = canManage;"),
      "BranchesView must gate canAddBranch strictly on canManage"
    );
    assert.equal(
      viewCode.includes('role !== "viewer"'),
      false,
      "BranchesView must not allow non-admin roles via role !== 'viewer'"
    );
  });

  it("enforces responsive mobile grids, CustomDropdown, a11y, and double-submit guards in BranchFormModal", () => {
    const modalCode = fs.readFileSync(modalPath, "utf-8");
    assert.ok(modalCode.includes("grid-cols-1 sm:grid-cols-2"));
    assert.ok(modalCode.includes("grid-cols-1 sm:grid-cols-3"));
    assert.ok(modalCode.includes("max-h-[90dvh]"));
    assert.ok(modalCode.includes("CustomDropdown"));
    assert.ok(modalCode.includes('role="dialog"'));
    assert.ok(modalCode.includes('aria-modal="true"'));
    assert.ok(modalCode.includes("hidden sm:inline"));
    assert.ok(modalCode.includes("whitespace-nowrap"));
    assert.ok(modalCode.includes('type="tel"'));
    assert.ok(modalCode.includes("if (isSaving) return;"));
  });
});
```

---

### 2.3 Create `src/components/views/BranchesView/BranchFormModal.tsx`

```tsx
"use client";

import React, { useMemo, useState } from "react";
import { Building2, X } from "lucide-react";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import { CustomDropdown } from "@/components/ui/CustomDropdown";
import type { BranchStatus, MarcomBranch } from "@/types";
import {
  BRANCH_STATUS_OPTIONS,
  CUSTOM_REGION_SENTINEL,
  BranchSaveError,
  buildRegionDropdownOptions,
  normalizeBranchPayload,
  saveBranchApi,
  validateBranchForm,
  type BranchFieldErrorKey,
  type BranchFormInput,
} from "./branchFormHelpers";

export interface BranchFormModalProps {
  branch: Partial<MarcomBranch> | null;
  availableRegions: string[];
  onClose: () => void;
  onSaved: () => Promise<void> | void;
}

export function BranchFormModal({
  branch,
  availableRegions,
  onClose,
  onSaved,
}: BranchFormModalProps) {
  if (!branch) return null;
  return (
    <BranchFormModalContent
      key={branch.id || "new"}
      branch={branch}
      availableRegions={availableRegions}
      onClose={onClose}
      onSaved={onSaved}
    />
  );
}

function BranchFormModalContent({
  branch,
  availableRegions,
  onClose,
  onSaved,
}: BranchFormModalProps & { branch: Partial<MarcomBranch> }) {
  const [form, setForm] = useState<BranchFormInput>(() => ({
    code: branch.code || "",
    name: branch.name || "",
    region: branch.region || "",
    city: branch.city || "",
    status: branch.status || "PENDING",
    picName: branch.picName || "",
    picPhone: branch.picPhone || "",
    address: branch.address || "",
  }));
  const [isCustomRegionMode, setIsCustomRegionMode] = useState(false);
  const [errors, setErrors] = useState<Partial<Record<BranchFieldErrorKey, string>>>({});
  const [isSaving, setIsSaving] = useState(false);

  const regionOptions = useMemo(
    () => buildRegionDropdownOptions(availableRegions, branch.region),
    [availableRegions, branch.region]
  );

  const clearError = (field: BranchFieldErrorKey) => {
    setErrors((prev) => {
      if (!prev[field]) return prev;
      const next = { ...prev };
      delete next[field];
      return next;
    });
  };

  const handleClose = () => {
    if (isSaving) return;
    onClose();
  };

  const handleSubmit = async (e?: React.FormEvent | React.KeyboardEvent) => {
    e?.preventDefault();
    if (isSaving) return;

    const validation = validateBranchForm(form);
    if (!validation.isValid) {
      setErrors(validation.errors);
      return;
    }

    const payload = normalizeBranchPayload(form);
    setIsSaving(true);
    try {
      const isEdit = Boolean(branch.id);
      await saveBranchApi(payload, branch.id);
      toast.success(`Branch ${isEdit ? "updated" : "created"} successfully`);
      onClose();
      await onSaved();
    } catch (err) {
      if (err instanceof BranchSaveError && err.status === 409) {
        setErrors((prev) => ({ ...prev, code: "Kode cabang sudah digunakan" }));
      }
      toast.error(err instanceof Error ? err.message : "Failed to save branch");
    } finally {
      setIsSaving(false);
    }
  };

  const inputBaseClass =
    "w-full px-3 py-2 sm:py-1.5 text-base sm:text-xs rounded-xl bg-slate-50 dark:bg-slate-800 border text-slate-900 dark:text-slate-100 focus:outline-hidden focus:ring-2 focus:ring-cyan-500";

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="branch-form-modal-title"
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-xs animate-in fade-in duration-150"
      onClick={(e) => {
        if (e.target === e.currentTarget) handleClose();
      }}
      onKeyDown={(e) => {
        if (e.key === "Escape") handleClose();
      }}
    >
      <div className="w-full max-w-md max-h-[90dvh] overflow-y-auto rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4 sm:p-6 shadow-2xl space-y-4">
        <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3">
          <h2
            id="branch-form-modal-title"
            className="text-sm font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2"
          >
            <Building2 className="w-4 h-4 text-cyan-600" />
            {branch.id ? "Edit Branch" : "Add New Branch"}
          </h2>
          <button
            type="button"
            onClick={handleClose}
            disabled={isSaving}
            className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 cursor-pointer p-1.5 rounded-lg disabled:opacity-50"
            aria-label="Close modal"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form
          onSubmit={handleSubmit}
          onKeyDown={(e) => {
            if ((e.metaKey || e.ctrlKey) && e.key === "Enter") {
              e.preventDefault();
              handleSubmit(e);
            }
          }}
          className="space-y-3"
          noValidate
        >
          {/* Row 1: Code & Name */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label
                htmlFor="branch-code"
                className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1"
              >
                Branch Code *
              </label>
              <input
                id="branch-code"
                type="text"
                required
                placeholder="e.g. BR-JKT-01"
                value={form.code || ""}
                onChange={(e) => {
                  clearError("code");
                  setForm((prev) => ({ ...prev, code: e.target.value.toUpperCase() }));
                }}
                className={cn(
                  inputBaseClass,
                  errors.code
                    ? "border-rose-500 dark:border-rose-500"
                    : "border-slate-200 dark:border-slate-700"
                )}
              />
              {errors.code && (
                <p className="mt-1 text-[11px] text-rose-500">{errors.code}</p>
              )}
            </div>

            <div>
              <label
                htmlFor="branch-name"
                className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1"
              >
                Branch Name *
              </label>
              <input
                id="branch-name"
                type="text"
                required
                placeholder="e.g. Jakarta Pusat Hub"
                value={form.name || ""}
                onChange={(e) => {
                  clearError("name");
                  setForm((prev) => ({ ...prev, name: e.target.value }));
                }}
                className={cn(
                  inputBaseClass,
                  errors.name
                    ? "border-rose-500 dark:border-rose-500"
                    : "border-slate-200 dark:border-slate-700"
                )}
              />
              {errors.name && (
                <p className="mt-1 text-[11px] text-rose-500">{errors.name}</p>
              )}
            </div>
          </div>

          {/* Row 2: Region, City & Status */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 sm:gap-2.5">
            <div className="min-w-0">
              <label
                htmlFor="branch-region"
                className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1"
              >
                Region *
              </label>
              <CustomDropdown<string>
                id="branch-region"
                value={isCustomRegionMode ? CUSTOM_REGION_SENTINEL : (form.region || "")}
                onChange={(val) => {
                  clearError("region");
                  if (val === CUSTOM_REGION_SENTINEL) {
                    setIsCustomRegionMode(true);
                    setForm((prev) => ({ ...prev, region: "" }));
                  } else {
                    setIsCustomRegionMode(false);
                    setForm((prev) => ({ ...prev, region: val }));
                  }
                }}
                options={regionOptions}
                placeholder="Pilih region..."
                searchable
                searchPlaceholder="Cari region..."
                size="md"
                className="w-full"
              />
              {isCustomRegionMode && (
                <input
                  id="branch-region-custom"
                  type="text"
                  placeholder="e.g. Sumatera Utara"
                  value={form.region || ""}
                  onChange={(e) => {
                    clearError("region");
                    setForm((prev) => ({ ...prev, region: e.target.value }));
                  }}
                  className={cn(
                    inputBaseClass,
                    "mt-2",
                    errors.region
                      ? "border-rose-500 dark:border-rose-500"
                      : "border-slate-200 dark:border-slate-700"
                  )}
                />
              )}
              {errors.region && (
                <p className="mt-1 text-[11px] text-rose-500">{errors.region}</p>
              )}
            </div>

            <div className="min-w-0">
              <label
                htmlFor="branch-city"
                className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1"
              >
                City *
              </label>
              <input
                id="branch-city"
                type="text"
                required
                placeholder="e.g. Jakarta"
                value={form.city || ""}
                onChange={(e) => {
                  clearError("city");
                  setForm((prev) => ({ ...prev, city: e.target.value }));
                }}
                className={cn(
                  inputBaseClass,
                  errors.city
                    ? "border-rose-500 dark:border-rose-500"
                    : "border-slate-200 dark:border-slate-700"
                )}
              />
              {errors.city && (
                <p className="mt-1 text-[11px] text-rose-500">{errors.city}</p>
              )}
            </div>

            <div className="min-w-0">
              <label
                htmlFor="branch-status"
                className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1"
              >
                Status
              </label>
              <CustomDropdown<BranchStatus>
                id="branch-status"
                value={form.status || "PENDING"}
                onChange={(val) => setForm((prev) => ({ ...prev, status: val }))}
                options={BRANCH_STATUS_OPTIONS}
                searchable={false}
                align="right"
                size="md"
                className="w-full"
              />
            </div>
          </div>

          {/* Row 3: PIC Name & Phone */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label
                htmlFor="branch-pic-name"
                className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1"
              >
                PIC Name
              </label>
              <input
                id="branch-pic-name"
                type="text"
                placeholder="e.g. Budi Santoso"
                value={form.picName || ""}
                onChange={(e) => setForm((prev) => ({ ...prev, picName: e.target.value }))}
                className={cn(inputBaseClass, "border-slate-200 dark:border-slate-700")}
              />
            </div>

            <div>
              <label
                htmlFor="branch-pic-phone"
                className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1"
              >
                PIC Phone
              </label>
              <input
                id="branch-pic-phone"
                type="tel"
                inputMode="tel"
                placeholder="e.g. +62 812 3456 7890"
                value={form.picPhone || ""}
                onChange={(e) => setForm((prev) => ({ ...prev, picPhone: e.target.value }))}
                className={cn(inputBaseClass, "border-slate-200 dark:border-slate-700")}
              />
            </div>
          </div>

          {/* Row 4: Address */}
          <div>
            <label
              htmlFor="branch-address"
              className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1"
            >
              Address
            </label>
            <textarea
              id="branch-address"
              rows={2}
              placeholder="e.g. Jl. Sudirman No. 12"
              value={form.address || ""}
              onChange={(e) => setForm((prev) => ({ ...prev, address: e.target.value }))}
              className={cn(inputBaseClass, "border-slate-200 dark:border-slate-700")}
            />
          </div>

          {/* Footer */}
          <div className="flex justify-end sm:justify-between items-center pt-3 border-t border-slate-100 dark:border-slate-800 text-[11px] text-slate-400">
            <span className="hidden sm:inline">
              Press{" "}
              <kbd className="font-mono bg-slate-100 dark:bg-slate-800 px-1 py-0.5 rounded">
                ⌘+Enter
              </kbd>{" "}
              to save
            </span>
            <div className="flex items-center justify-end gap-2 w-full sm:w-auto">
              <button
                type="button"
                onClick={handleClose}
                disabled={isSaving}
                className="px-3.5 py-2 sm:py-1.5 text-xs rounded-xl font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer whitespace-nowrap disabled:opacity-50"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={isSaving}
                className="px-4 py-2 sm:py-1.5 text-xs rounded-xl font-bold text-white bg-cyan-600 hover:bg-cyan-700 transition-colors shadow-2xs cursor-pointer whitespace-nowrap disabled:opacity-50"
              >
                {isSaving ? "Saving..." : branch.id ? "Update Branch" : "Create Branch"}
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}
```

---

### 2.4 Update `src/components/views/BranchesView/BranchesView.tsx`

#### A. Imports (Current Lines 3–20)
```tsx
import { useCallback, useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { Building2, Edit2, Store, FileText, X, Eye } from "lucide-react";
import { useWorkspaceStore } from "@/lib/store/useWorkspaceStore";
import { useMarcomPermissions } from "@/lib/marcom/permissions";
import {
  MarcomTableShell,
  createMarcomColumnHelper,
} from "@/components/views/shared/MarcomTableShell";
import { BranchesHeader } from "./BranchesHeader";
import { cn } from "@/lib/utils";
import {
  calculateBranchKpis,
  getBranchProgressColor,
  getBranchStatusBadge,
} from "./branchesHelpers";
```

#### Replacement Imports (remove `toast`, `X`; add `useMarcomDataStore` and `BranchFormModal`)
```tsx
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
```

#### B. Permissions & Modal State (Current Lines 26–32 & 46–51)
```tsx
export function BranchesView() {
  const { can, role } = useMarcomPermissions();
  const marcomFilters = useWorkspaceStore((s) => s.marcomFilters);
  const setMarcomFilter = useWorkspaceStore((s) => s.setMarcomFilter);
  const navigateToMarcom = useWorkspaceStore((s) => s.navigateToMarcom);
  const setSelectedBranchId = useWorkspaceStore((s) => s.setSelectedBranchId);
```
```tsx
  const [modalBranch, setModalBranch] = useState<Partial<MarcomBranch> | null>(null);
  const [isSaving, setIsSaving] = useState(false);

  const canManage = can("MANAGE_MASTER_DATA");
  const canAddBranch = canManage || role !== "viewer";
```

#### Replacement Permissions & Modal State (remove `role` and `isSaving`; align `canAddBranch`)
```tsx
export function BranchesView() {
  const { can } = useMarcomPermissions();
  const marcomFilters = useWorkspaceStore((s) => s.marcomFilters);
  const setMarcomFilter = useWorkspaceStore((s) => s.setMarcomFilter);
  const navigateToMarcom = useWorkspaceStore((s) => s.navigateToMarcom);
  const setSelectedBranchId = useWorkspaceStore((s) => s.setSelectedBranchId);
  const invalidateBranches = useMarcomDataStore((s) => s.invalidateBranches);
```
```tsx
  const [modalBranch, setModalBranch] = useState<Partial<MarcomBranch> | null>(null);

  const canManage = can("MANAGE_MASTER_DATA");
  const canAddBranch = canManage;
```

#### C. Delete `handleSaveBranch` & Update `deleteOne` (Current Lines 297–339)
```tsx
  const handleSaveBranch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!modalBranch) return;
    const { id, code, name, region, city, status, picName, picPhone, address } = modalBranch;
    if (!code || !name || !region || !city) {
      toast.error("Code, name, region, and city are required");
      return;
    }
    setIsSaving(true);
    try {
      const isEdit = Boolean(id);
      const url = isEdit ? `/api/marcom/branches/${id}` : "/api/marcom/branches";
      const method = isEdit ? "PATCH" : "POST";
      const res = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          code, name, region, city,
          status: status || "PENDING",
          picName: picName || "",
          picPhone: picPhone || "",
          address: address || "",
        }),
      });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        throw new Error(data.error || `Failed to save branch (${res.status})`);
      }
      toast.success(`Branch ${isEdit ? "updated" : "created"} successfully`);
      setModalBranch(null);
      await fetchBranches();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to save branch");
    } finally {
      setIsSaving(false);
    }
  };

  const deleteOne = useCallback(async (id: string) => {
    const res = await fetch(`/api/marcom/branches/${id}`, { method: "DELETE" });
    return res.ok;
  }, []);
```

#### Replacement (delete `handleSaveBranch`; update `deleteOne`)
```tsx
  const deleteOne = useCallback(async (id: string) => {
    const res = await fetch(`/api/marcom/branches/${id}`, { method: "DELETE" });
    if (res.ok) {
      invalidateBranches();
    }
    return res.ok;
  }, [invalidateBranches]);
```

#### D. Replace Inline Modal JSX (Current Lines 398–546)
Delete the entire `{modalBranch && (<div className="fixed inset-0 ..."> ... </div>)}` block and replace with:
```tsx
      <BranchFormModal
        branch={modalBranch}
        availableRegions={availableRegions}
        onClose={() => setModalBranch(null)}
        onSaved={async () => {
          invalidateBranches();
          await fetchBranches();
        }}
      />
```

---

## 3. Do Not Touch List

| File / Area | Reason |
| :--- | :--- |
| `src/components/views/BranchesView/BranchesHeader.tsx` | ADR-0069 mobile layout & anti-shift invariants are verified by `branchesHeaderResponsiveness.test.ts` (including ≤250 LOC check). |
| `src/components/ui/CustomDropdown.tsx` | Existing dropdown primitive already satisfies searchable popover, Escape/outside-click, and dark/light theme contracts. |
| `src/app/api/marcom/branches/route.ts` & `[id]/route.ts` | Server already enforces `MANAGE_MASTER_DATA` (`403`) and duplicate code (`409`); no backend changes needed. |
| `src/lib/marcom/guards.ts` | RBAC matrix already reserves `MANAGE_MASTER_DATA` strictly for `admin` (ADR-0045/0046/0050). |
| `prisma/schema.prisma` & `src/types/index.ts` | `Branch` model and `MarcomBranch` type already match all form fields. |

---

## 4. Numbered Execution Order

1. Create `src/components/views/BranchesView/branchFormHelpers.test.ts` (TDD helper tests first).
2. Create `src/components/views/BranchesView/branchFormHelpers.ts`; run `npm test -- src/components/views/BranchesView/branchFormHelpers.test.ts` (helper tests pass; source-invariant tests fail until Steps 3–4).
3. Create `src/components/views/BranchesView/BranchFormModal.tsx`.
4. Refactor `src/components/views/BranchesView/BranchesView.tsx` (imports, `canAddBranch = canManage`, `invalidateBranches`, remove `handleSaveBranch` & inline modal, mount `<BranchFormModal />`).
5. Run targeted tests:
   - `npm test -- src/components/views/BranchesView/branchFormHelpers.test.ts src/components/views/BranchesView/branchesHeaderResponsiveness.test.ts src/components/views/BranchesView/branchesHelpers.test.ts`
6. Run non-negotiable gates:
   - `npm run drift:check`
   - `npm run build:check`
   - `npm test`
7. Manually verify desktop (`1280×800`) and mobile (`375×667`) at `http://localhost:3000/?mode=marcom&view=branches` as `admin@vrelloup.dev` and `spv.hendra@vrelloup.dev`.
8. Update `docs/SESSION_STATE.md` and `CHANGELOG.md`, then commit using the plan's commit convention.

---

## 5. Acceptance Criteria Checklist

- [ ] `supervisor`, `warehouse`, `staff`, and `viewer` do NOT see `"Tambah Branch"` or `Edit2` actions.
- [ ] On `375×667` mobile, all fields stack cleanly (`grid-cols-1`), placeholders are readable, modal scrolls cleanly (`max-h-[90dvh]`), `"Press ⌘+Enter to save"` is hidden, and `"Create Branch"` never wraps onto two lines.
- [ ] `Region` and `Status` use `CustomDropdown` (with manual custom-region input option); `PIC Phone` uses `type="tel"`; inputs use `text-base sm:text-xs`; labels have `htmlFor`/`id`; dialog has `role="dialog" aria-modal="true"`.
- [ ] Whitespace-only required fields trigger inline field errors; `Branch Code` uppercases; `⌘+Enter` cannot double-submit while `isSaving`; `HTTP 409` sets `errors.code`.
- [ ] `npm run drift:check`, `npm run build:check`, and `npm test` all pass with 0 errors/failures.

