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
