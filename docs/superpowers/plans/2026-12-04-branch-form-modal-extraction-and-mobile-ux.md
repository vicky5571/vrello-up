# Implementation Plan: Branch Form Modal Extraction, Mobile UX Standardization, and Master Data RBAC Alignment

- **Status:** APPROVED
- **Date:** 2026-12-04
- **Spec Reference:** `docs/superpowers/specs/2026-12-04-branch-form-modal-extraction-and-mobile-ux-design.md`
- **ADR Reference:** `docs/adr/0112-branch-form-modal-extraction-mobile-ux-and-master-data-rbac.md`

---

## 1. File Manifest & Responsibilities

| Phase | Target | File Path | Responsibility | Estimated LOC |
| :---: | :--- | :--- | :--- | :--- |
| 1 | Form Helpers | `src/components/views/BranchesView/branchFormHelpers.ts` | Region options builder, payload normalization, validation, `saveBranchApi` | ~115 LOC (New) |
| 1 | Helper & Invariant Tests | `src/components/views/BranchesView/branchFormHelpers.test.ts` | Unit tests for helpers + source invariants for modal & RBAC | ~130 LOC (New) |
| 2 | Extracted Modal | `src/components/views/BranchesView/BranchFormModal.tsx` | Responsive accessible modal with `CustomDropdown`, inline errors, `isSaving` guard | ~230 LOC (New) |
| 3 | View Coordinator | `src/components/views/BranchesView/BranchesView.tsx` | Fix `canAddBranch = canManage`, mount `<BranchFormModal />`, call `invalidateBranches()` | ~365 LOC (548 → ~365, -183 LOC) |
| 4 | Session Docs | `docs/SESSION_STATE.md`, `CHANGELOG.md` | Record ADR-0112 completion and verification results | Status update |

---

## 2. Phased Implementation Roadmap

### Phase 1: Pure Form Helpers & Unit Tests (`branchFormHelpers.ts` & `branchFormHelpers.test.ts`)
- [ ] **Task 1.1 (Test-First):** Create `src/components/views/BranchesView/branchFormHelpers.test.ts` with failing tests for:
  - `buildRegionDropdownOptions`: deduplicates/sorts, merges missing `currentRegion`, appends `CUSTOM_REGION_SENTINEL`.
  - `normalizeBranchPayload`: trims whitespace on all fields, uppercases `code`, defaults `status` to `"PENDING"`.
  - `validateBranchForm`: rejects empty or whitespace-only `code`, `name`, `region`, `city`; passes when trimmed values are present.
  - `BranchSaveError`: preserves HTTP `status` and server message for `409`/`403`/`400`.
- [ ] **Task 1.2:** Implement `src/components/views/BranchesView/branchFormHelpers.ts`.
- [ ] **Checkpoint 1 Verification:**
  ```bash
  npm test -- src/components/views/BranchesView/branchFormHelpers.test.ts
  ```
  *Expected:* Helper tests pass (`fail 0`).

### Phase 2: Extracted Accessible Responsive Modal (`BranchFormModal.tsx`)
- [ ] **Task 2.1:** Create `src/components/views/BranchesView/BranchFormModal.tsx`:
  - Outer dialog wrapper (`role="dialog"`, `aria-modal="true"`, `aria-labelledby="branch-form-modal-title"`, `max-h-[90dvh] overflow-y-auto`, backdrop click dismiss when `!isSaving`, `Escape` dismiss when `!isSaving`).
  - Stacked mobile grids (`grid-cols-1 sm:grid-cols-2`, `grid-cols-1 sm:grid-cols-3`, `grid-cols-1 sm:grid-cols-2`).
  - Live uppercase on `Branch Code` input, `type="tel"` + `inputMode="tel"` on `PIC Phone`, `text-base sm:text-xs` inputs, `htmlFor`/`id` bindings, and inline error rendering per required field.
  - `CustomDropdown` (`size="md"`, `className="w-full"`) for `Region` (with custom-region input reveal when `CUSTOM_REGION_SENTINEL` is selected) and `Status` (`align="right"`).
  - Double-submit guard (`if (isSaving) return;`) in both `handleSubmit` and `⌘/Ctrl+Enter` `onKeyDown`; map `BranchSaveError` with `status === 409` to `errors.code`.
  - Responsive footer: `hidden sm:inline` on `⌘+Enter` hint, `whitespace-nowrap` buttons.
- [ ] **Checkpoint 2 Verification:**
  ```bash
  npm run build:check
  ```
  *Expected:* `0` TypeScript errors.

### Phase 3: Coordinator Wiring, RBAC Alignment & Invariant Tests (`BranchesView.tsx` & `branchFormHelpers.test.ts`)
- [ ] **Task 3.1:** Update `src/components/views/BranchesView/BranchesView.tsx`:
  - Remove unused `X` import, `isSaving` state, `handleSaveBranch`, and inline modal JSX (`lines 398-545`).
  - Remove unused `role` destructuring from `useMarcomPermissions()`.
  - Change `const canAddBranch = canManage || role !== "viewer";` to `const canAddBranch = canManage;`.
  - Import `useMarcomDataStore` and `BranchFormModal`; mount `<BranchFormModal />` and call `invalidateBranches()` on save and delete.
- [ ] **Task 3.2:** Add source-invariant assertions in `src/components/views/BranchesView/branchFormHelpers.test.ts` verifying:
  - `BranchesView.tsx` sets `const canAddBranch = canManage;` and does not regress to `role !== "viewer"`.
  - `BranchFormModal.tsx` uses `grid-cols-1 sm:grid-cols-3`, `max-h-[90dvh]`, `CustomDropdown`, `role="dialog"`, `hidden sm:inline`, `whitespace-nowrap`, and `isSaving` guard.
- [ ] **Checkpoint 3 Verification:**
  ```bash
  npm test -- src/components/views/BranchesView/branchFormHelpers.test.ts src/components/views/BranchesView/branchesHeaderResponsiveness.test.ts src/components/views/BranchesView/branchesHelpers.test.ts
  ```
  *Expected:* All BranchesView tests pass (`fail 0`).

### Phase 4: Verification Gates & Session Handoff
- [ ] **Task 4.1:** Run architectural drift check:
  ```bash
  npm run drift:check
  ```
  *Expected:* `✅ No drift detected. All invariants pass.`
- [ ] **Task 4.2:** Run TypeScript verification:
  ```bash
  npm run build:check
  ```
  *Expected:* `0` errors.
- [ ] **Task 4.3:** Run full test suite:
  ```bash
  npm test
  ```
  *Expected:* `fail 0`.
- [ ] **Task 4.4:** Manual verification at `http://localhost:3000/?mode=marcom&view=branches`:
  - Desktop (`1280×800`) and Mobile (`375×667`) as `admin@vrelloup.dev` (create, custom region, validation, duplicate code `409`, edit) and as `spv.hendra@vrelloup.dev` / `staff.dewi@vrelloup.dev` (verify `"Tambah Branch"` and `Edit2` are hidden).
- [ ] **Task 4.5:** Update `docs/SESSION_STATE.md` and `CHANGELOG.md`.

---

## 3. Sequencing Rules

```text
Phase 1 (branchFormHelpers.ts + unit tests)
   │
   ▼
Phase 2 (BranchFormModal.tsx)
   │
   ▼
Phase 3 (BranchesView.tsx wiring & RBAC + source invariant tests)
   │
   ▼
Phase 4 (drift:check, build:check, npm test, manual QA, SESSION_STATE)
```

---

## 4. Risks & Mitigations

| Risk | Likelihood | Mitigation |
| :--- | :---: | :--- |
| `CustomDropdown` popover clipped inside `overflow-y-auto` dialog | Medium | Use `size="md"`, `direction="auto"`, and `align="right"` on Status; verify popover opens cleanly above/below Row 2 on `375×667`. |
| Unintended regression in `BranchesHeader.tsx` tests | Low | Keep `BranchesHeader.tsx` completely unmodified; verify `branchesHeaderResponsiveness.test.ts` in Checkpoint 3. |
| Stale branch list in `Outlets`/`MOUs`/`Documents` after creating a branch | Medium | Call `useMarcomDataStore.getState().invalidateBranches()` in both `onSaved` and `deleteOne`. |

---

## 5. Git Commit Convention

```text
fix(branches): extract BranchFormModal, polish mobile UX, and align admin RBAC

Extract Add/Edit Branch modal out of BranchesView into BranchFormModal with
pure helpers in branchFormHelpers, fix mobile grid cramping and footer wrapping,
replace native Region/Status inputs with CustomDropdown, and gate creation on
MANAGE_MASTER_DATA.

Spec: docs/superpowers/specs/2026-12-04-branch-form-modal-extraction-and-mobile-ux-design.md
Plan: docs/superpowers/plans/2026-12-04-branch-form-modal-extraction-and-mobile-ux.md
Refs: ADR-0112
```


---
