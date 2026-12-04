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
