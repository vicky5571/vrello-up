"use client";

import React, { useEffect, useState, useMemo } from "react";
import { Store, X, MapPin, Navigation, ExternalLink, Loader2, Sparkles } from "lucide-react";
import { cn } from "@/lib/utils";
import { toast } from "sonner";
import { useMarcomDataStore } from "@/lib/marcom/marcomDataStore";
import { CustomDropdown } from "@/components/ui/CustomDropdown";
import { normalizeBrand } from "@/lib/marcom/brandUtils";
import type { OutletItem as MarcomOutlet, OutletType, Brand } from "@/types";
import {
  validateOutletForm,
  handleSaveOutletApi,
  getCurrentGpsLocation,
  parseCoordinateString,
  resetOutletFormForNextEntry,
  generateSuggestedOutletCode,
  OUTLET_TYPE_OPTIONS,
  OUTLET_BRAND_OPTIONS,
  buildBranchDropdownOptions,
} from "./outletFormHelpers";

export interface OutletFormModalProps {
  outlet?: Partial<MarcomOutlet> | null;
  isOpen?: boolean;
  initialOutlet?: Partial<MarcomOutlet> | null;
  onClose: () => void;
  branches: { id: string; name: string; code: string }[];
  onSuccess: () => void;
}

interface OutletFormModalContentProps {
  outlet: Partial<MarcomOutlet>;
  onClose: () => void;
  branches: { id: string; name: string; code: string }[];
  onSuccess: () => void;
}

// Sonner pauses its dismiss timer on hover/tap. On touch, tapping the toast can
// pin it forever and also covers the modal close button, so this toast ignores
// pointer events and is dismissed explicitly when the modal unmounts.
const GPS_TOAST_ID = "outlet-gps-detection";

function OutletFormModalContent({
  outlet,
  onClose,
  branches,
  onSuccess,
}: OutletFormModalContentProps) {
  const { invalidateOutlets, invalidatePlacements, invalidateMous } = useMarcomDataStore();

  const [formOutlet, setFormOutlet] = useState<Partial<MarcomOutlet>>(() => ({
    ...outlet,
    brand: normalizeBrand(outlet.brand),
  }));
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [isSaving, setIsSaving] = useState(false);
  const [isLocatingInModal, setIsLocatingInModal] = useState(false);
  const [quickPasteCoord, setQuickPasteCoord] = useState("");
  const [suggestionSeed, setSuggestionSeed] = useState(0);

  useEffect(() => {
    return () => {
      toast.dismiss(GPS_TOAST_ID);
    };
  }, []);

  const branchOptions = useMemo(
    () => buildBranchDropdownOptions(branches, formOutlet.branchId, formOutlet.branch),
    [branches, formOutlet.branchId, formOutlet.branch]
  );

  const selectedBranch = branches.find((b) => b.id === formOutlet.branchId);
  const suggestedCode = useMemo(() => {
    if (!formOutlet.branchId || Boolean(formOutlet.code?.trim())) return "";
    return suggestionSeed >= 0 ? generateSuggestedOutletCode(selectedBranch?.code) : "";
  }, [formOutlet.branchId, formOutlet.code, selectedBranch?.code, suggestionSeed]);

  const handleQuickPasteCoord = (value: string) => {
    const parsed = parseCoordinateString(value);
    if (parsed) {
      setFormOutlet((prev) => ({
        ...prev,
        latitude: parsed.latitude,
        longitude: parsed.longitude,
      }));
      toast.success("Coordinates parsed from paste!");
      setQuickPasteCoord("");
      return;
    }
    setQuickPasteCoord(value);
  };

  const hasValidCoordinates =
    typeof formOutlet.latitude === "number" &&
    !Number.isNaN(formOutlet.latitude) &&
    typeof formOutlet.longitude === "number" &&
    !Number.isNaN(formOutlet.longitude);

  const handleGetLocationInModal = async () => {
    setIsLocatingInModal(true);
    try {
      const { latitude, longitude } = await getCurrentGpsLocation();
      setFormOutlet((prev) => ({ ...prev, latitude, longitude }));
      toast.success(`Koordinat GPS terdeteksi: ${latitude}, ${longitude}`, {
        id: GPS_TOAST_ID,
        style: { pointerEvents: "none" },
      });
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Gagal mendeteksi lokasi GPS", {
        id: GPS_TOAST_ID,
        style: { pointerEvents: "none" },
      });
    } finally {
      setIsLocatingInModal(false);
    }
  };

  const handleSaveOutlet = async (eOrAddAnother?: React.FormEvent | boolean) => {
    if (isSaving) return;
    const isAddAnother = typeof eOrAddAnother === "boolean" ? eOrAddAnother : false;
    if (eOrAddAnother && typeof eOrAddAnother === "object" && "preventDefault" in eOrAddAnother) {
      eOrAddAnother.preventDefault();
    }

    const validation = validateOutletForm(formOutlet);
    if (!validation.isValid) {
      setErrors(validation.errors);
      return;
    }

    setIsSaving(true);
    try {
      const isEdit = Boolean(formOutlet.id);
      await handleSaveOutletApi(formOutlet, isAddAnother ? false : isEdit);
      invalidateOutlets();
      invalidatePlacements();
      invalidateMous();
      onSuccess();

      if (isAddAnother) {
        toast.success("Outlet created. Ready for next outlet.");
        setFormOutlet((prev) => resetOutletFormForNextEntry(prev));
        setSuggestionSeed((prev) => prev + 1);
        setQuickPasteCoord("");
        setErrors({});
        if (typeof document !== "undefined") {
          setTimeout(() => {
            document.getElementById("outlet-code")?.focus();
          }, 50);
        }
      } else {
        toast.success(`Outlet ${isEdit ? "updated" : "created"} successfully`);
        onClose();
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to save outlet");
    } finally {
      setIsSaving(false);
    }
  };

  const handleClose = () => {
    if (isSaving) return;
    onClose();
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="outlet-form-modal-title"
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-xs"
    >
      <div className="w-full max-w-lg sm:max-w-xl rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 shadow-2xl space-y-4 max-h-[90dvh] overflow-y-auto overscroll-contain">
        <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3">
          <h2
            id="outlet-form-modal-title"
            className="text-sm font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2"
          >
            <Store className="w-4 h-4 text-orange-600" />
            {formOutlet.id ? "Edit Outlet" : "Add New Outlet"}
          </h2>
          <button
            type="button"
            onClick={handleClose}
            disabled={isSaving}
            aria-label="Close modal"
            className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 cursor-pointer p-1 rounded-lg disabled:opacity-50"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
        <form
          noValidate
          onSubmit={handleSaveOutlet}
          onKeyDown={(e) => {
            if ((e.metaKey || e.ctrlKey) && e.key === "Enter") {
              e.preventDefault();
              handleSaveOutlet(false);
            }
          }}
          className="space-y-4"
        >
          {/* Section 1: Identitas Outlet */}
          <div className="space-y-3">
            <h3 className="text-[10px] font-bold uppercase tracking-wider text-slate-400 dark:text-slate-500 pb-1 border-b border-slate-100 dark:border-slate-800">
              Identitas Outlet / Outlet Identity
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="min-w-0">
                <label
                  htmlFor="outlet-branch"
                  className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1"
                >
                  Parent Branch <span className="text-rose-500 ml-0.5">*</span>
                </label>
                <CustomDropdown<string>
                  id="outlet-branch"
                  value={formOutlet.branchId || ""}
                  onChange={(val) => {
                    setFormOutlet((prev) => ({ ...prev, branchId: val }));
                    if (errors.branchId) setErrors((prev) => ({ ...prev, branchId: "" }));
                  }}
                  options={branchOptions}
                  placeholder={branchOptions.length === 0 ? "Tidak ada cabang tersedia" : "Select Branch..."}
                  disabled={isSaving || branchOptions.length === 0}
                  searchable
                  searchPlaceholder="Cari cabang..."
                  size="md"
                  direction="auto"
                  align="left"
                  className={cn(
                    "w-full",
                    errors.branchId && "rounded-lg ring-2 ring-rose-500/60"
                  )}
                  menuClassName="w-full min-w-full max-w-none"
                />
                {errors.branchId && (
                  <p className="mt-1 text-[11px] text-rose-500">{errors.branchId}</p>
                )}
              </div>
              <div>
                <label
                  htmlFor="outlet-code"
                  className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1"
                >
                  Outlet Code <span className="text-rose-500 ml-0.5">*</span>
                </label>
                <input
                  id="outlet-code"
                  type="text"
                  placeholder="e.g. OUT-001"
                  value={formOutlet.code || ""}
                  onChange={(e) => {
                    setFormOutlet({ ...formOutlet, code: e.target.value });
                    if (errors.code) setErrors((prev) => ({ ...prev, code: "" }));
                  }}
                  className={cn(
                    "w-full px-3 py-1.5 text-xs rounded-xl bg-slate-50 dark:bg-slate-800 border text-slate-900 dark:text-slate-100 focus:outline-hidden focus:ring-2",
                    errors.code
                      ? "border-rose-500 focus:ring-rose-500/20"
                      : "border-slate-200 dark:border-slate-700 focus:ring-orange-500"
                  )}
                />
                {!formOutlet.code?.trim() && suggestedCode && (
                  <div className="mt-1 flex items-center gap-1 text-[11px] text-slate-500 dark:text-slate-400">
                    <span>Suggested:</span>
                    <button
                      type="button"
                      onClick={() => {
                        setFormOutlet((prev) => ({ ...prev, code: suggestedCode }));
                        if (errors.code) setErrors((prev) => ({ ...prev, code: "" }));
                      }}
                      className="font-mono text-orange-600 dark:text-orange-400 hover:underline cursor-pointer flex items-center gap-0.5"
                      title="Click to apply suggested code"
                    >
                      <span>{suggestedCode}</span>
                      <Sparkles className="w-2.5 h-2.5" />
                    </button>
                  </div>
                )}
                {errors.code && (
                  <p className="mt-1 text-[11px] text-rose-500">{errors.code}</p>
                )}
              </div>
            </div>
            <div>
              <label
                htmlFor="outlet-name"
                className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1"
              >
                Outlet Name <span className="text-rose-500 ml-0.5">*</span>
              </label>
              <input
                id="outlet-name"
                type="text"
                placeholder="e.g. Toko Berkah Mandiri"
                value={formOutlet.name || ""}
                onChange={(e) => {
                  setFormOutlet({ ...formOutlet, name: e.target.value });
                  if (errors.name) setErrors((prev) => ({ ...prev, name: "" }));
                }}
                className={cn(
                  "w-full px-3 py-1.5 text-xs rounded-xl bg-slate-50 dark:bg-slate-800 border text-slate-900 dark:text-slate-100 focus:outline-hidden focus:ring-2",
                  errors.name
                    ? "border-rose-500 focus:ring-rose-500/20"
                    : "border-slate-200 dark:border-slate-700 focus:ring-orange-500"
                )}
              />
              {errors.name && (
                <p className="mt-1 text-[11px] text-rose-500">{errors.name}</p>
              )}
            </div>
          </div>

          {/* Section 2: Klasifikasi & PIC */}
          <div className="space-y-3">
            <h3 className="text-[10px] font-bold uppercase tracking-wider text-slate-400 dark:text-slate-500 pb-1 border-b border-slate-100 dark:border-slate-800">
              Klasifikasi & PIC / Classification & Contact
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="min-w-0">
                <label
                  htmlFor="outlet-type"
                  className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1"
                >
                  Type <span className="text-rose-500 ml-0.5">*</span>
                </label>
                <CustomDropdown<OutletType | "">
                  id="outlet-type"
                  value={formOutlet.type || ""}
                  onChange={(val) => {
                    if (!val) return;
                    setFormOutlet((prev) => ({ ...prev, type: val }));
                    if (errors.type) setErrors((prev) => ({ ...prev, type: "" }));
                  }}
                  options={OUTLET_TYPE_OPTIONS}
                  placeholder="Select Type..."
                  disabled={isSaving}
                  searchable={false}
                  size="md"
                  direction="auto"
                  align="left"
                  className={cn(
                    "w-full",
                    errors.type && "rounded-lg ring-2 ring-rose-500/60"
                  )}
                  menuClassName="w-full min-w-full max-w-none"
                />
                {errors.type && (
                  <p className="mt-1 text-[11px] text-rose-500">{errors.type}</p>
                )}
              </div>
              <div className="min-w-0">
                <label
                  htmlFor="outlet-brand"
                  className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1"
                >
                  Brand
                </label>
                <CustomDropdown<Brand>
                  id="outlet-brand"
                  value={normalizeBrand(formOutlet.brand)}
                  onChange={(val) => {
                    setFormOutlet((prev) => ({ ...prev, brand: val }));
                  }}
                  options={OUTLET_BRAND_OPTIONS}
                  disabled={isSaving}
                  searchable={false}
                  size="md"
                  direction="auto"
                  align="right"
                  className="w-full"
                  menuClassName="w-full min-w-full max-w-none"
                />
              </div>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label
                  htmlFor="outlet-pic-name"
                  className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1"
                >
                  PIC Name
                </label>
                <input
                  id="outlet-pic-name"
                  type="text"
                  value={formOutlet.picName ?? ""}
                  onChange={(e) => setFormOutlet({ ...formOutlet, picName: e.target.value })}
                  placeholder="e.g. Budi"
                  className="w-full px-3 py-1.5 text-xs rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-slate-100 focus:outline-hidden focus:ring-2 focus:ring-orange-500"
                />
              </div>
              <div>
                <label
                  htmlFor="outlet-pic-phone"
                  className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1"
                >
                  PIC Phone
                </label>
                <input
                  id="outlet-pic-phone"
                  type="tel"
                  value={formOutlet.picPhone ?? ""}
                  onChange={(e) => setFormOutlet({ ...formOutlet, picPhone: e.target.value })}
                  placeholder="e.g. 08123456789"
                  className="w-full px-3 py-1.5 text-xs rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-slate-100 focus:outline-hidden focus:ring-2 focus:ring-orange-500"
                />
              </div>
            </div>
          </div>

          {/* Section 3: Lokasi & GPS */}
          <div className="space-y-3">
            <h3 className="text-[10px] font-bold uppercase tracking-wider text-slate-400 dark:text-slate-500 pb-1 border-b border-slate-100 dark:border-slate-800">
              Lokasi & GPS / Location & Coordinates
            </h3>
            <div>
              <label
                htmlFor="outlet-city"
                className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1"
              >
                City
              </label>
              <input
                id="outlet-city"
                type="text"
                value={formOutlet.city ?? ""}
                onChange={(e) => setFormOutlet({ ...formOutlet, city: e.target.value })}
                placeholder="e.g. Semarang"
                className="w-full px-3 py-1.5 text-xs rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-slate-100 focus:outline-hidden focus:ring-2 focus:ring-orange-500"
              />
            </div>
            <div>
              <label
                htmlFor="outlet-address"
                className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1"
              >
                Address
              </label>
              <textarea
                id="outlet-address"
                rows={2}
                value={formOutlet.address ?? ""}
                onChange={(e) => setFormOutlet({ ...formOutlet, address: e.target.value })}
                placeholder="Full physical street address..."
                className="w-full px-3 py-1.5 text-xs rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-slate-100 focus:outline-hidden focus:ring-2 focus:ring-orange-500"
              />
            </div>

            {/* GPS Coordinates Picker Block */}
            <div className="p-3 rounded-xl bg-slate-100 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700/80 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 font-semibold text-slate-800 dark:text-slate-200 whitespace-nowrap">
                  <MapPin className="w-3.5 h-3.5 text-orange-500" />
                  <span>GPS Coordinates</span>
                </div>
                <div className="flex items-center gap-2">
                  {hasValidCoordinates && (
                    <a
                      href={`https://www.google.com/maps?q=${formOutlet.latitude},${formOutlet.longitude}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="hidden sm:inline-flex items-center gap-1 text-[11px] font-semibold text-orange-600 hover:text-orange-700 dark:text-orange-400"
                    >
                      <span>View on Maps</span>
                      <ExternalLink className="w-3 h-3" />
                    </a>
                  )}
                  <button
                    type="button"
                    onClick={handleGetLocationInModal}
                    disabled={isLocatingInModal}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-semibold bg-orange-500/10 hover:bg-orange-500/20 text-orange-600 dark:text-orange-400 border border-orange-500/20 transition-colors cursor-pointer disabled:opacity-50"
                  >
                    <Navigation className={cn("w-3 h-3", isLocatingInModal && "animate-spin")} />
                    <span>{isLocatingInModal ? "Detecting..." : "Use Device Location"}</span>
                  </button>
                </div>
              </div>
              {hasValidCoordinates && (
                <a
                  href={`https://www.google.com/maps?q=${formOutlet.latitude},${formOutlet.longitude}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex sm:hidden items-center gap-1 w-fit text-[11px] font-semibold text-orange-600 hover:text-orange-700 dark:text-orange-400"
                >
                  <span>View on Maps</span>
                  <ExternalLink className="w-3 h-3" />
                </a>
              )}
              <div>
                <label htmlFor="outlet-quick-paste" className="sr-only">
                  Quick paste coordinates
                </label>
                <input
                  id="outlet-quick-paste"
                  type="text"
                  value={quickPasteCoord}
                  onChange={(e) => handleQuickPasteCoord(e.target.value)}
                  onPaste={(e) => {
                    const text = e.clipboardData.getData("text");
                    if (text && parseCoordinateString(text)) {
                      e.preventDefault();
                      handleQuickPasteCoord(text);
                    }
                  }}
                  placeholder='Quick paste: "-6.9932, 110.4203"'
                  className="w-full px-2.5 py-1 text-xs rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 focus:outline-hidden text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 font-mono text-[11px]"
                />
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label
                    htmlFor="outlet-latitude"
                    className="block text-[10px] text-slate-500 dark:text-slate-400 mb-0.5"
                  >
                    Latitude
                  </label>
                  <input
                    id="outlet-latitude"
                    type="number"
                    step="any"
                    value={formOutlet.latitude ?? ""}
                    onChange={(e) =>
                      setFormOutlet({
                        ...formOutlet,
                        latitude: e.target.value === "" ? null : Number(e.target.value),
                      })
                    }
                    placeholder="-6.9932"
                    className="w-full px-2.5 py-1 text-xs rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 focus:outline-hidden text-slate-900 dark:text-slate-100 font-mono"
                  />
                </div>
                <div>
                  <label
                    htmlFor="outlet-longitude"
                    className="block text-[10px] text-slate-500 dark:text-slate-400 mb-0.5"
                  >
                    Longitude
                  </label>
                  <input
                    id="outlet-longitude"
                    type="number"
                    step="any"
                    value={formOutlet.longitude ?? ""}
                    onChange={(e) =>
                      setFormOutlet({
                        ...formOutlet,
                        longitude: e.target.value === "" ? null : Number(e.target.value),
                      })
                    }
                    placeholder="110.4203"
                    className="w-full px-2.5 py-1 text-xs rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 focus:outline-hidden text-slate-900 dark:text-slate-100 font-mono"
                  />
                </div>
              </div>
              <p className="text-[10px] text-slate-500 dark:text-slate-400 flex items-center gap-1">
                <span>⚠️ Only use &quot;Use Device Location&quot; when physically at the outlet location.</span>
              </p>
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-3 border-t border-slate-100 dark:border-slate-800">
            <button
              type="button"
              onClick={handleClose}
              disabled={isSaving}
              className="px-3 py-1.5 text-xs rounded-xl font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer disabled:opacity-50"
            >
              Cancel
            </button>
            {!formOutlet.id && (
              <button
                type="button"
                onClick={() => handleSaveOutlet(true)}
                disabled={isSaving}
                className="px-3.5 py-1.5 text-xs rounded-xl font-semibold text-orange-600 dark:text-orange-400 bg-orange-50 dark:bg-orange-950/40 border border-orange-200 dark:border-orange-800 hover:bg-orange-100 dark:hover:bg-orange-900/40 transition-colors cursor-pointer disabled:opacity-50 inline-flex items-center gap-1.5"
              >
                {isSaving && <Loader2 className="w-3 h-3 animate-spin shrink-0" />}
                <span>Save & Add Another</span>
              </button>
            )}
            <button
              type="submit"
              disabled={isSaving}
              className="px-4 py-1.5 text-xs rounded-xl font-bold text-white bg-orange-600 hover:bg-orange-700 transition-colors shadow-2xs cursor-pointer disabled:opacity-50 inline-flex items-center gap-1.5"
            >
              {isSaving && <Loader2 className="w-3 h-3 animate-spin shrink-0" />}
              <span>{formOutlet.id ? "Update Outlet" : "Create Outlet"}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

export function OutletFormModal({
  outlet,
  isOpen,
  initialOutlet,
  onClose,
  branches,
  onSuccess,
}: OutletFormModalProps) {
  const targetOutlet =
    outlet !== undefined ? outlet : isOpen ? initialOutlet || {} : null;

  if (!targetOutlet) return null;

  return (
    <OutletFormModalContent
      key={targetOutlet.id || "new-outlet"}
      outlet={targetOutlet}
      onClose={onClose}
      branches={branches}
      onSuccess={onSuccess}
    />
  );
}
