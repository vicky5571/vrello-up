# Implementation Plan: Document Cards Skeleton Loader, Error State Recovery, and Empty-State Upload CTA Guard

- **Status:** APPROVED
- **Date:** 2026-12-04
- **Spec Reference:** `docs/superpowers/specs/2026-12-04-document-cards-skeleton-loader-and-error-state-design.md`
- **ADR Reference:** `docs/adr/0113-document-cards-skeleton-loader-error-state-and-upload-cta-guard.md`

---

## 1. File Manifest & Responsibilities

| Phase | Target | File Path | Responsibility | Estimated LOC |
| :---: | :--- | :--- | :--- | :--- |
| 1 | Card Skeleton & Error Tests | `src/components/views/DocumentsView/documentCardsView.test.ts` | TDD invariants for skeleton render order, error/retry branch, and `canUpload` CTA guard | ~65 LOC (New) |
| 1 | Cards View + Skeleton | `src/components/views/DocumentsView/DocumentCardsView.tsx` | Export `DocumentCardsSkeleton`, add `isLoading` / `error` / `onRetry` props and render order | ~285 LOC (225 → ~285, +60) |
| 2 | View Coordinator | `src/components/views/DocumentsView/DocumentsView.tsx` | Wire `isLoading`, `error`, `onRetry`, and `canUpload` guard into `<DocumentCardsView />` | ~455 LOC (452 → ~455, +3) |
| 3 | Session Docs | `docs/SESSION_STATE.md`, `CHANGELOG.md` | Record ADR-0113 completion & verification evidence | Status update |

---

## 2. Phased Implementation Roadmap

### Phase 1: `DocumentCardsSkeleton`, Error State & Invariant Tests (`DocumentCardsView.tsx` & `documentCardsView.test.ts`)
- [ ] **Task 1.1 (Test-First):** Create `src/components/views/DocumentsView/documentCardsView.test.ts` asserting:
  - `DocumentCardsView.tsx` exports `DocumentCardsSkeleton` using `animate-pulse` and the 1/2/3/4-column responsive grid.
  - `DocumentCardsView.tsx` evaluates `if (isLoading)` before `if (error)` before `if (documents.length === 0)`.
  - `DocumentCardsView.tsx` renders an error state with retry callback (`onRetry`) when `error` is set.
  - `DocumentsView.tsx` passes `isLoading={isLoading}`, `error={error}`, `onRetry={fetchDocuments}`, and gates `onAddNewDocument` on `canUpload`.
- [ ] **Task 1.2:** Update `src/components/views/DocumentsView/DocumentCardsView.tsx`:
  - Export `DocumentCardsSkeleton` (`count = 8`, `aria-hidden="true"`, `hidden sm:flex` for cards `idx >= 4`).
  - Extend `DocumentCardsViewProps` with `isLoading?: boolean`, `error?: string | null`, and `onRetry?: () => void`.
  - Render `<DocumentCardsSkeleton />` when `isLoading` is `true`, and error + `"Coba Lagi"` button when `!isLoading && error`, before checking `documents.length === 0`.
- [ ] **Checkpoint 1 Verification:**
  ```bash
  npm run build:check
  ```
  *Expected:* `0` TypeScript errors (Task 1.1 test assertions on `DocumentsView.tsx` pass after Phase 2).

### Phase 2: Coordinator Wiring (`DocumentsView.tsx`)
- [ ] **Task 2.1:** Update `src/components/views/DocumentsView/DocumentsView.tsx`:
  - Pass `isLoading={isLoading}`, `error={error}`, `onRetry={fetchDocuments}`, and `onAddNewDocument={canUpload ? () => setIsCreateModalOpen(true) : undefined}` to `<DocumentCardsView />`.
  - Leave `<MarcomTableShell />` (`viewMode === "table"`) completely untouched so its circular spinner remains intact.
- [ ] **Checkpoint 2 Verification:**
  ```bash
  npm test -- src/components/views/DocumentsView/documentCardsView.test.ts src/components/views/DocumentsView/documentDrawer.test.ts src/components/views/DocumentsView/documentsHeaderResponsiveness.test.ts
  ```
  *Expected:* All DocumentsView tests pass (`fail 0`).

### Phase 3: Non-Negotiable Verification Gates & Session Handoff
- [ ] **Task 3.1:** Run architectural drift check:
  ```bash
  npm run drift:check
  ```
  *Expected:* `✅ No drift detected. All invariants pass.`
- [ ] **Task 3.2:** Run TypeScript check:
  ```bash
  npm run build:check
  ```
  *Expected:* `0` errors.
- [ ] **Task 3.3:** Run full test suite:
  ```bash
  npm test
  ```
  *Expected:* `fail 0`.
- [ ] **Task 3.4:** Manual verification at `http://localhost:3000/?mode=marcom&view=documents`:
  - Slow 3G throttle: confirm KPI cards and Document cards below both render skeletons during load & refresh, then transition together.
  - Failed API fetch: confirm error + `"Coba Lagi"` retry works in Cards mode.
  - Table mode: confirm `MarcomTableShell` keeps its circular spinner.
- [ ] **Task 3.5:** Update `docs/SESSION_STATE.md` and `CHANGELOG.md`.

---

## 3. Sequencing Rules

```text
Phase 1 (DocumentCardsView.tsx + documentCardsView.test.ts)
   │
   ▼
Phase 2 (DocumentsView.tsx wiring)
   │
   ▼
Phase 3 (drift:check, build:check, npm test, manual QA, SESSION_STATE)
```

---

## 4. Risks & Mitigations

| Risk | Likelihood | Mitigation |
| :--- | :---: | :--- |
| Breaking `documentDrawer.test.ts` regex/source assertions on `DocumentCardsView` or `DocumentsView` | Low | Keep existing card click (`onSelectDocument`), `cursor-pointer`, `buildShareableDocumentUrl`, and `docId` code intact; verify in Checkpoint 2. |
| Visual mismatch between `KpiSummaryCardsSkeleton` and `DocumentCardsSkeleton` | Low | Match `animate-pulse`, slate placeholder shades (`bg-slate-200 dark:bg-slate-800` / `bg-slate-100 dark:bg-slate-800/60`), and exact card border/padding tokens. |

---

## 5. Git Commit Convention

```text
fix(documents): add skeleton loader, error state, and upload CTA guard to cards view

Add DocumentCardsSkeleton and error/retry handling to DocumentCardsView, wire
isLoading/error/canUpload props from DocumentsView, and keep MarcomTableShell's
existing circular spinner in table mode.

Spec: docs/superpowers/specs/2026-12-04-document-cards-skeleton-loader-and-error-state-design.md
Plan: docs/superpowers/plans/2026-12-04-document-cards-skeleton-loader-and-error-state.md
Refs: ADR-0113
```

