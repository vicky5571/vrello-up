# ADR 0112: Branch Form Modal Extraction, Mobile UX Standardization, and Master Data RBAC Alignment

- **Status:** APPROVED
- **Date:** 2026-12-04
- **Author:** Senior Software Engineer & Principal Systems Architect
- **References:** ADR-0037, ADR-0039, ADR-0041, ADR-0045, ADR-0046, ADR-0050, ADR-0069

---

## 1. Context & Business Problem

In Vrello Up, regional operational hubs (`Branch`) are **Global Master Data** (`docs/architecture-system-invariants.md` §3) that anchor Outlets, MOUs, Documents, Analytics, and User branch assignments (`assignedBranchIds`). While `BranchesHeader.tsx` was previously responsive-hardened (ADR-0069), the Add/Edit Branch modal remains embedded inline inside `src/components/views/BranchesView/BranchesView.tsx` (lines 398–545, driving the view to 548 LOC) and exhibits critical UX, data-quality, and RBAC defects:

### Observed Defects
1. **RBAC Mismatch & False Permission Trap (`BranchesView.tsx:49-50` vs `api/marcom/branches/route.ts:61`):**
   - `BranchesView.tsx` computes `const canAddBranch = canManage || role !== "viewer";`, exposing the `"Tambah Branch"` button to `supervisor`, `staff`, and `warehouse` roles.
   - However, `POST /api/marcom/branches` and `PATCH/DELETE /api/marcom/branches/[id]` strictly enforce `MANAGE_MASTER_DATA` (reserved exclusively for `admin` per ADR-0045, ADR-0046, ADR-0050, and `guards.ts`). Non-admin users can fill out the entire 8-field form only to fail with `403 Forbidden`.
2. **Severe Mobile Layout Cramping & Keyboard Clipping (`BranchesView.tsx:405, 430-541`):**
   - Fixed `grid-cols-3` (`Region *`, `City *`, `Status`) and `grid-cols-2` (`Branch Code *`/`Branch Name *`, `PIC Name`/`PIC Phone`) do not collapse on small screens, squeezing inputs to ~85px and truncating placeholders (`e.g. DKI Ja`, `e.g. Jakart`).
   - The footer renders `"Press ⌘+Enter to save"` on touch devices and wraps `"Create Branch"` across two lines.
   - The dialog container lacks `max-h-[90dvh] overflow-y-auto`, risking vertical clipping when stacked or when a mobile soft keyboard opens.
3. **Inconsistent Controls, Data Drift & Double-Submit Bugs:**
   - `Status` uses an unstyled native `<select>` instead of the project's canonical `CustomDropdown` (ADR-0037, ADR-0041, ADR-0093).
   - `Region` uses free text despite `BranchesHeader` filtering by discrete `availableRegions`, inviting casing/spelling drift (`"DKI Jakarta"` vs `"Jakarta"`).
   - `⌘+Enter` handler (`BranchesView.tsx:422-427`) bypasses `isSaving` guards, permitting duplicate `POST` requests (`409 Branch code already exists`); validation relies on truthiness (`!code || !name`) without `.trim()` or inline field errors; `PIC Phone` uses `type="text"` instead of `type="tel"`; inputs at `text-xs` trigger iOS Safari auto-zoom; labels lack `htmlFor`/`id` bindings and the overlay lacks `role="dialog" aria-modal="true"`.
4. **God-File Bloat (`BranchesView.tsx` at 548 LOC):**
   - Embedding modal state, validation, API mutation, and markup directly inside `BranchesView.tsx` violates the Strangler Pattern (whereas Outlets, MOUs, Events, Documents, and Inventory already isolate forms in `*FormModal.tsx`).

---

## 2. Options Considered

### Option A: Quick In-Place Tailwind & RBAC Patch (`BranchesView.tsx` only)
- Update CSS grid breakpoints (`grid-cols-1 sm:grid-cols-2` / `sm:grid-cols-3`), add `max-h-[90dvh] overflow-y-auto`, hide `⌘+Enter` on mobile, guard `isSaving` on shortcut, and set `canAddBranch = canManage` directly inside `BranchesView.tsx`.
- **Pros:** Minimal diff (~25 LOC); zero new files.
- **Cons:** Leaves modal markup, validation, and form submission inside a 548-LOC view file; retains native `<select>` and typo-prone free-text `Region`; lacks inline field errors or unit-testable pure validation helpers.

### Option B: Extract `BranchFormModal.tsx` + `branchFormHelpers.ts` + Full UX/RBAC Standardization (Chosen)
- Extract the dialog into `src/components/views/BranchesView/BranchFormModal.tsx` and pure validation/normalization/API-save helpers into `src/components/views/BranchesView/branchFormHelpers.ts` (mirroring `OutletFormModal.tsx` + `outletFormHelpers.ts`), reducing `BranchesView.tsx` LOC cleanly.
- **RBAC Alignment:** Gate `canAddBranch` strictly on `can("MANAGE_MASTER_DATA")` (`admin`-only, matching `POST /api/marcom/branches` and `PATCH/DELETE /api/marcom/branches/[id]`).
- **Mobile & Accessibility:** Stack grids on mobile (`grid-cols-1 sm:grid-cols-2` for Code/Name and PIC Name/Phone; `grid-cols-1 sm:grid-cols-3` for Region/City/Status), wrap modal in `max-h-[90dvh] overflow-y-auto`, use `text-base sm:text-xs` + taller touch targets to avoid iOS zoom, add `type="tel"` / `inputMode="tel"` on `PIC Phone`, add `htmlFor`/`id`, `role="dialog" aria-modal="true"`, `hidden sm:inline` on `⌘+Enter`, `whitespace-nowrap` action buttons, and backdrop dismiss (blocked while `isSaving`).
- **Controls, Validation & Cache Consistency:** Replace `<select>` Status with `CustomDropdown`; use `CustomDropdown` for `Region` seeded from `availableRegions` plus an explicit `"Other / Region Baru..."` reveal input for rare new regions; trim inputs, auto-uppercase `Branch Code` (`BR-JKT-01` style), render inline field errors (`errors` map) alongside server `409` feedback, guard `⌘+Enter` with `isSaving`, and call `invalidateBranches()` on save/delete so downstream views (`Outlets`, `MOUs`, `Documents`) stay synchronized.
- **Pros:** Solves every mobile, ergonomics, data-quality, accessibility, RBAC, and Strangler Pattern issue with zero database or REST API changes.
- **Cons:** Introduces two new modular files (`BranchFormModal.tsx`, `branchFormHelpers.ts`) and unit/invariant tests.

### Option C: Option B + Non-Admin Draft Branch Proposal Workflow
- Everything in Option B plus a new Prisma approval workflow allowing `supervisor`/`staff` to submit draft branches for Super Admin review (mirroring `SubmitDraftOutletModal`).
- **Pros:** Enables field staff/supervisors to propose new regional hubs inside the app.
- **Cons:** Over-engineered (YAGNI) — regional branches are rare Global Master Data hubs managed centrally by Super Admins; violates minimal complexity for zero proven operational demand.

---

## 3. Deep Trade-Off Matrix

| Evaluation Dimension | Option A (In-Place Patch) | Option B (Extracted Modal + Helpers — Chosen) | Option C (Draft Approval Queue) |
| :--- | :--- | :--- | :--- |
| **Business & Operational Continuity** | Fixes mobile layout & RBAC trap, leaves Region drift | **Full mobile ergonomics, clean Region data, accurate RBAC, trivial rollback** | Adds unnecessary approval queue overhead |
| **Engineering Cost & Complexity** | Lowest LOC; worsens `BranchesView.tsx` bloat | **Moderate LOC; cleanly decouples view from modal via Strangler Pattern** | High LOC (Prisma migration, APIs, queue UI) |
| **Data Integrity & Performance** | Weak validation; stale `marcomDataStore` branch cache | **Trimmed/uppercased codes, inline validation, `invalidateBranches()` sync** | Same as Option B plus multi-state sync risk |

---

## 4. Decision & Technical Architecture

We adopt **Option B: Extract `BranchFormModal.tsx` + `branchFormHelpers.ts` + Full UX/RBAC Standardization**.

### 4.1. Pure Helpers (`src/components/views/BranchesView/branchFormHelpers.ts`)
- Export `CUSTOM_REGION_SENTINEL = "__CUSTOM_REGION__"` and `BRANCH_STATUS_OPTIONS`.
- Export `normalizeBranchPayload(input)`: trims all strings, uppercases `code`, defaults `status` to `"PENDING"`, resolves custom region value cleanly.
- Export `validateBranchForm(input)`: validates non-empty trimmed `code`, `name`, `region`, and `city` returning `{ isValid, errors }` with field-level messages.
- Export `saveBranchApi(payload, branchId?)`: executes `POST /api/marcom/branches` or `PATCH /api/marcom/branches/${id}` with structured error extraction (`409` duplicate code, `403` forbidden, `400` validation).

### 4.2. Extracted Modal (`src/components/views/BranchesView/BranchFormModal.tsx`)
- Renders an accessible dialog (`role="dialog" aria-modal="true"`) wrapped in `max-h-[90dvh] overflow-y-auto`.
- Stacks fields cleanly on mobile (`grid-cols-1 sm:grid-cols-2` and `grid-cols-1 sm:grid-cols-3`) with `text-base sm:text-xs` inputs, `htmlFor`/`id` label bindings, and `type="tel"` / `inputMode="tel"` on `PIC Phone`.
- Uses `CustomDropdown` for `Status` and `Region` (seeded from `availableRegions` + `"Region Baru (Ketik Manual)..."` sentinel option revealing a text input when chosen).
- Guards both `onSubmit` and `⌘+Enter` against duplicate submissions while `isSaving === true`, and supports `Escape` + backdrop dismissal when idle.

### 4.3. Coordinator Alignment (`src/components/views/BranchesView/BranchesView.tsx`)
- Replace `const canAddBranch = canManage || role !== "viewer";` with `const canAddBranch = canManage;` (matching `MANAGE_MASTER_DATA` on `POST /api/marcom/branches` and ADR-0045/0046).
- Remove inline modal JSX and `handleSaveBranch` from `BranchesView.tsx`, delegating to `<BranchFormModal />` and invoking `useMarcomDataStore.getState().invalidateBranches()` on create/update/delete.
- Keep `BranchesHeader.tsx` completely untouched to preserve all ADR-0069 layout invariants.

---

## 5. Consequences & Accepted Trade-offs

### Positive Consequences
- **Zero Permission Trap:** Non-admin roles no longer see an actionable `"Tambah Branch"` button that inevitably fails with HTTP 403.
- **Clean Mobile Ergonomics:** Eliminates cramped 3-column mobile inputs, truncated placeholders, wrapping CTA buttons, iOS zoom on focus, and soft-keyboard clipping.
- **Cleaner Master Data & Cache Sync:** Standardized `Region` options reduce filter fragmentation; trimmed/uppercased `Branch Code` prevents whitespace/casing duplicates; `invalidateBranches()` keeps downstream dropdowns fresh.
- **Maintainable Architecture:** Removes ~180 LOC of form state/markup from `BranchesView.tsx` into modular, unit-tested files.

### Accepted Negative Consequences / Technical Debt
- **Admin-Only Creation Friction:** Supervisors cannot self-create branches (consistent with historical Master Data governance in ADR-0046 and `supervisor-role` spec).
- **BranchesView LOC:** Even after removing ~180 LOC, `BranchesView.tsx` (~360 LOC) remains above the 250-LOC aspirational guideline due to its inline TanStack column definitions (acceptable for this task; column extraction can follow separately if needed).

---

