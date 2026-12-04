# Spec: Branch Form Modal Extraction, Mobile UX Standardization, and Master Data RBAC Alignment

- **Date:** 2026-12-04
- **Status:** Draft
- **ADR:** `docs/adr/0112-branch-form-modal-extraction-mobile-ux-and-master-data-rbac.md`
- **Target Plan:** `docs/superpowers/plans/2026-12-04-branch-form-modal-extraction-and-mobile-ux.md`

---

## 1. Executive Summary

This specification extracts the Add/Edit Branch modal out of `BranchesView.tsx` into a dedicated `BranchFormModal.tsx` paired with pure helper logic in `branchFormHelpers.ts`. It fixes four verified defects:
1. **RBAC Misalignment:** `BranchesView.tsx` currently sets `canAddBranch = canManage || role !== "viewer"`, exposing `"Tambah Branch"` to `supervisor`, `staff`, and `warehouse` even though `POST /api/marcom/branches` enforces `MANAGE_MASTER_DATA` (`admin`-only) and returns `403 Forbidden`.
2. **Mobile Layout Cramping & Clipping:** Unresponsive `grid-cols-3` and `grid-cols-2` layouts crush inputs (`Region`, `City`, `Status`), wrap `"Create Branch"` across two lines, display desktop-only `⌘+Enter` hints on touch devices, trigger iOS zoom via `text-xs`, and lack `max-h-[90dvh] overflow-y-auto`.
3. **Control & Validation Gaps:** Replaces native `<select>` Status with `CustomDropdown`, converts `Region` to `CustomDropdown` + custom region entry, enforces trimmed/uppercased codes, adds inline field errors and `isSaving` double-submit protection on `⌘+Enter`, and invalidates `marcomDataStore` branch cache after mutations.
4. **Strangler Pattern:** Removes ~180 LOC of inline modal state/markup from `BranchesView.tsx`.

---

## 2. UX Flow, Responsive Layout & State Transitions

### 2.1. Role-Gated Entry Flow
- **Admin (`can("MANAGE_MASTER_DATA") === true`):**
  - `BranchesHeader` renders `"Tambah Branch"` (`canAddBranch = canManage`).
  - Table action column renders Edit (`Edit2`) and bulk/single delete.
  - Clicking `"Tambah Branch"` opens `<BranchFormModal />` initialized with `{ code: "", name: "", region: "", city: "", status: "PENDING", picName: "", picPhone: "", address: "" }`.
  - Clicking `Edit2` opens `<BranchFormModal />` initialized with the selected `MarcomBranch`.
- **Non-Admin (`supervisor`, `warehouse`, `staff`, `viewer`):**
  - `"Tambah Branch"` and `Edit2` are hidden (`canAddBranch === false`, `canManage === false`); users retain read-only browsing and `BranchDetailDrawer`.

### 2.2. Responsive Dialog Layout & Controls
- **Dialog Shell:**
  - `role="dialog"`, `aria-modal="true"`, `aria-labelledby="branch-form-modal-title"`.
  - Container: `w-full max-w-md max-h-[90dvh] overflow-y-auto rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4 sm:p-6 shadow-2xl space-y-4`.
  - Dismiss: Clicking backdrop or `X` / `Cancel` or pressing `Escape` closes the modal **unless `isSaving === true`**.
- **Field Grid & Controls:**
  1. Row 1 (`grid grid-cols-1 sm:grid-cols-2 gap-3`):
     - `Branch Code *` (`id="branch-code"`, `required`, `uppercase`, `placeholder="e.g. BR-JKT-01"`, `text-base sm:text-xs py-2 sm:py-1.5`) — uppercased live on input (`e.target.value.toUpperCase()`) and trimmed on submit.
     - `Branch Name *` (`id="branch-name"`, `required`, `placeholder="e.g. Jakarta Pusat Hub"`, `text-base sm:text-xs py-2 sm:py-1.5`).
  2. Row 2 (`grid grid-cols-1 sm:grid-cols-3 gap-3 sm:gap-2.5`):
     - `Region *`: `CustomDropdown` populated via `buildRegionDropdownOptions(availableRegions, form.region)` with `searchable={true}`, `className="w-full"`. Choosing `CUSTOM_REGION_SENTINEL` reveals an inline text input (`id="branch-region-custom"`, `placeholder="e.g. Sumatera Utara"`) directly beneath.
     - `City *` (`id="branch-city"`, `required`, `placeholder="e.g. Jakarta"`, `text-base sm:text-xs py-2 sm:py-1.5`).
     - `Status`: `CustomDropdown` (`BRANCH_STATUS_OPTIONS`: `PENDING` → `"Pending"`, `ON_PROGRESS` → `"In Progress"`, `DONE` → `"Done"`, `className="w-full"`).
  3. Row 3 (`grid grid-cols-1 sm:grid-cols-2 gap-3`):
     - `PIC Name` (`id="branch-pic-name"`, `placeholder="e.g. Budi Santoso"`, `text-base sm:text-xs py-2 sm:py-1.5`).
     - `PIC Phone` (`id="branch-pic-phone"`, `type="tel"`, `inputMode="tel"`, `placeholder="e.g. +62 812 3456 7890"`, `text-base sm:text-xs py-2 sm:py-1.5`).
  4. Row 4:
     - `Address` (`id="branch-address"`, `<textarea rows={2}>`, `placeholder="e.g. Jl. Sudirman No. 12"`, `text-base sm:text-xs py-2 sm:py-1.5`).
- **Footer:**
  - Desktop shortcut hint (`<span className="hidden sm:inline">Press <kbd>⌘+Enter</kbd> to save</span>`) hidden on mobile (`< 640px`).
  - Action group (`flex items-center justify-end gap-2 w-full sm:w-auto`): `Cancel` and `Create Branch` / `Update Branch` (`whitespace-nowrap`, `disabled={isSaving}`).

### 2.3. State Machine & Transitions

| State | Trigger | Guard / Condition | Next State |
| :--- | :--- | :--- | :--- |
| `CLOSED` | Click `"Tambah Branch"` or row `Edit2` | `canManage === true` | `EDITING` (dirty=`false`, errors=`{}`, isSaving=`false`) |
| `EDITING` | User edits input / dropdown | Always | `EDITING` (clears field error for modified field) |
| `EDITING` | Click `Cancel` / `X` / Backdrop / `Escape` | `!isSaving` | `CLOSED` |
| `EDITING` | Submit form or press `⌘/Ctrl+Enter` | `!isSaving` | Run `validateBranchForm`; if invalid → `VALIDATION_ERROR` (stays `EDITING` with inline errors); if valid → `SAVING` |
| `SAVING` | API returns HTTP `200`/`201` | — | Toast success, `onSaved()`, `invalidateBranches()`, `CLOSED` |
| `SAVING` | API returns HTTP `409`/`403`/`400`/`500` or network error | — | Toast error; if `409` duplicate code, set `errors.code`; return to `EDITING` (`isSaving=false`) preserving user input |

---

## 3. SSOT & SQL / Prisma Schema Changes

- **SSOT (`src/types/index.ts`):** No changes required. `MarcomBranch` and `BranchStatus` already cover all form fields.
- **Prisma (`prisma/schema.prisma`):** No changes required. Zero database migrations.

---

## 4. Pure Logic Function Signatures (`src/components/views/BranchesView/branchFormHelpers.ts`)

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

export interface BranchFormValidationResult {
  isValid: boolean;
  errors: Partial<Record<"code" | "name" | "region" | "city", string>>;
}

export function buildRegionDropdownOptions(
  availableRegions: string[],
  currentRegion?: string
): DropdownOption<string>[];

export function normalizeBranchPayload(input: BranchFormInput): NormalizedBranchPayload;

export function validateBranchForm(input: BranchFormInput): BranchFormValidationResult;

export async function saveBranchApi(
  payload: NormalizedBranchPayload,
  branchId?: string
): Promise<MarcomBranch>;
```

**Data Contracts & Invariants:**
1. `buildRegionDropdownOptions`: deduplicates and sorts `availableRegions`, includes non-empty `currentRegion` if absent from `availableRegions`, and appends `{ value: CUSTOM_REGION_SENTINEL, label: "Region Baru (Ketik Manual)..." }` last.
2. `normalizeBranchPayload`: trims every string field, converts `code` via `.trim().toUpperCase()`, and defaults `status` to `"PENDING"`.
3. `validateBranchForm`: checks trimmed non-empty strings for `code`, `name`, `region`, and `city` (rejects whitespace-only values).
4. `saveBranchApi`: uses `POST /api/marcom/branches` when `branchId` is falsy and `PATCH /api/marcom/branches/${branchId}` when editing; parses `{ error?: string }` JSON on non-OK HTTP responses and throws `Error` with a `status` property (`err instanceof BranchSaveError`) so `409` duplicate code maps directly to `errors.code`.

---

## 5. API Contracts & Failure / Recovery Modes

### 5.1. API Contracts (Unchanged)
- `POST /api/marcom/branches` — requires `MANAGE_MASTER_DATA` (`admin`); returns `201 Created` or `400` / `403` / `409 Branch code already exists`.
- `PATCH /api/marcom/branches/[id]` — requires `MANAGE_MASTER_DATA` (`admin`); returns `200 OK` or `400` / `403` / `404` / `409 Branch code already exists`.

### 5.2. Failure & Recovery Modes

| Failure Mode | System Behavior | Recovery Path |
| :--- | :--- | :--- |
| Whitespace or missing required fields (`code`, `name`, `region`, `city`) | `validateBranchForm` blocks API call and populates inline field errors (`errors.*`) | User corrects highlighted field(s); field error clears immediately on edit |
| Duplicate `Branch Code` (`HTTP 409`) | Server returns `409`; `BranchFormModal` shows toast AND sets `errors.code = "Kode cabang sudah digunakan"` | Modal remains open with form state intact so admin tweaks code and resubmits |
| Unauthorized caller (`HTTP 403`) | Button hidden for non-admins (`canAddBranch = canManage`); direct API calls still rejected with `403` | Toast surfaces error without mutating local list |
| Rapid `⌘+Enter` double-submit | `isSaving` guard at entry of `handleSubmit` & `onKeyDown` drops secondary triggers while request is in flight | Button displays `"Saving..."` and backdrop/close remain locked until response settles |
| Network failure / `500` | Caught in `try/catch/finally`; `isSaving` resets to `false`, error toast shown | User retries submit without losing entered data |

---

## 6. Acceptance Criteria

- [ ] **AC-1 (RBAC Alignment):** `canAddBranch` in `BranchesView.tsx` equals `canManage` (`can("MANAGE_MASTER_DATA")`), hiding `"Tambah Branch"` and `Edit2` for `supervisor`, `warehouse`, `staff`, and `viewer`.
- [ ] **AC-2 (Mobile Grid & Footer):** On `375px` viewport, all rows stack cleanly (`grid-cols-1 sm:grid-cols-2`, `grid-cols-1 sm:grid-cols-3`), `⌘+Enter` hint is hidden (`hidden sm:inline`), action buttons do not wrap (`whitespace-nowrap`), and dialog scrolls cleanly (`max-h-[90dvh] overflow-y-auto`).
- [ ] **AC-3 (Standardized Controls & A11y):** `Status` and `Region` use `CustomDropdown` (with manual custom-region reveal); `PIC Phone` uses `type="tel"` / `inputMode="tel"`; inputs use `text-base sm:text-xs`; labels have `htmlFor`/`id`; dialog uses `role="dialog"` + `aria-modal="true"`.
- [ ] **AC-4 (Validation & Double-Submit Guard):** Whitespace-only required fields trigger inline field errors; `Branch Code` normalizes to uppercase; `⌘+Enter` cannot fire concurrent saves while `isSaving` is `true`; `HTTP 409` highlights `errors.code`.
- [ ] **AC-5 (Cache Consistency & Modularity):** Modal JSX/state is extracted to `BranchFormModal.tsx` + `branchFormHelpers.ts`; create/update/delete calls `invalidateBranches()`; `BranchesHeader.tsx` passes `branchesHeaderResponsiveness.test.ts` unchanged.

---

## 7. Non-Goals

- Modifying `BranchesHeader.tsx` layout or props.
- Altering `prisma/schema.prisma`, `src/types/index.ts`, or `/api/marcom/branches*` routes.
- Adding a draft-branch approval queue for non-admins.
- Extracting TanStack column definitions from `BranchesView.tsx`.

---

## 8. Verification Checklist

- [ ] `npm test -- src/components/views/BranchesView/branchFormHelpers.test.ts` passes (`fail 0`).
- [ ] `npm test -- src/components/views/BranchesView/branchesHeaderResponsiveness.test.ts src/components/views/BranchesView/branchesHelpers.test.ts` passes (`fail 0`).
- [ ] `npm run drift:check` passes (`✅ No drift detected`).
- [ ] `npm run build:check` passes (`0` TypeScript errors).
- [ ] `npm test` passes across full suite (`fail 0`).
- [ ] Manual mobile (`375×667`) and desktop (`1280×800`) verification as `admin` and `supervisor`/`staff`.

