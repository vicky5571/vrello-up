# Spec: Document Cards Skeleton Loader, Error State Recovery, and Empty-State Upload CTA Guard

- **Date:** 2026-12-04
- **Status:** Draft
- **ADR:** `docs/adr/0113-document-cards-skeleton-loader-error-state-and-upload-cta-guard.md`
- **Target Plan:** `docs/superpowers/plans/2026-12-04-document-cards-skeleton-loader-and-error-state.md`

---

## 1. Executive Summary

This specification resolves the visual loading mismatch in **Documents & Asset Library** (`DocumentsView.tsx` + `DocumentCardsView.tsx`) where the header KPI strip displays `KpiSummaryCardsSkeleton` (`animate-pulse`) during initial fetch and manual refresh, while the Cards stage directly below flashes the empty-library state (*"Tidak ada dokumen yang ditemukan"* + *"+ Upload Dokumen Pertama"*).

It introduces `DocumentCardsSkeleton` inside `DocumentCardsView.tsx`, adds error-state recovery with Retry in Cards mode, and gates the empty-state upload CTA on `canUpload` (`UPLOAD_DOCUMENT`), while leaving `MarcomTableShell`'s circular spinner intact in Table mode.

---

## 2. UX Flow & Render State Transitions

### 2.1. End-to-End UX Flow
1. User navigates to `/?mode=marcom&view=documents` (default `viewMode = "cards"`).
2. `DocumentsView` sets `isLoading = true` and requests `/api/marcom/documents` and branches.
3. Simultaneously:
   - `DocumentsHeader` passes `isLoading={true}` → `KpiSummaryCards` renders 3 `KpiSummaryCardsSkeleton` cards.
   - `DocumentCardsView` receives `isLoading={true}` → renders `DocumentCardsSkeleton` (8 placeholder cards in `grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4`, with cards 5–8 hidden on `< 640px` so mobile stays concise).
4. When `/api/marcom/documents` settles:
   - **Success with records:** Both KPI cards and Document cards transition together into live data.
   - **Success with 0 records (or 0 search/category matches):** Renders the empty-library card; `"+ Upload Dokumen Pertama"` appears **only if `canUpload === true`** (`onAddNewDocument` defined).
   - **Failure (`error` non-null):** Renders an error panel showing `error` and a `"Coba Lagi"` button wired to `onRetry` (`fetchDocuments`).
5. Switching to **Table** mode continues rendering `MarcomTableShell` with its existing circular spinner and table error/retry UI.

### 2.2. State Machine & Render Precedence (`DocumentCardsView`)

| State | Guard Condition (Checked in Strict Order) | Rendered Output | Available Transition |
| :--- | :--- | :--- | :--- |
| `LOADING` | `isLoading === true` | `<DocumentCardsSkeleton count={8} />` (`aria-hidden="true"`) | Fetch completes → `LOADED`, `EMPTY`, or `ERROR` |
| `ERROR` | `!isLoading && Boolean(error)` | Error panel + `"Coba Lagi"` button (if `onRetry` provided) | Click `"Coba Lagi"` → `LOADING` |
| `EMPTY` | `!isLoading && !error && documents.length === 0` | Empty state + `"+ Upload Dokumen Pertama"` (only if `onAddNewDocument` provided) | Click Upload (`canUpload`) or change filter/refresh |
| `LOADED` | `!isLoading && !error && documents.length > 0` | Responsive 1/2/3/4-column document card grid | Card click → `DocumentDrawer`; Refresh → `LOADING` |

---

## 3. SSOT & SQL / Prisma Schema Changes

- **SSOT (`src/types/index.ts`):** No changes required. `DocumentItem` / `MarcomDocument` are unchanged.
- **Prisma (`prisma/schema.prisma`):** No changes required. Zero database migrations.

---

## 4. Component Contracts & Visual Structure

### 4.1. `DocumentCardsSkeleton` (`src/components/views/DocumentsView/DocumentCardsView.tsx`)

```tsx
export function DocumentCardsSkeleton({ count = 8 }: { count?: number })
```

**Visual & Accessibility Contracts:**
1. Uses identical outer grid classes as the live card grid: `grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4`.
2. Root element sets `aria-hidden="true"` and `role="presentation"` (and wrapper may carry `aria-busy="true"` during loading) so screen readers don't read empty skeleton boxes.
3. Each skeleton card matches the real card container (`rounded-2xl bg-white dark:bg-[#18191B] border border-slate-200 dark:border-slate-800/80 p-4 shadow-2xs flex flex-col justify-between animate-pulse`) and includes proportional placeholder bars for:
   - Header row: file-type badge (`w-16 h-6 rounded-lg`) + size label (`w-12 h-3.5 rounded`).
   - Title bar (`w-4/5 h-4 rounded`) + category/size sub-row (`w-1/2 h-3 rounded`).
   - 2-line description block (`w-full h-3 rounded`, `w-3/4 h-3 rounded`).
   - Metadata section (`border-t pt-2.5 space-y-1.5`): 2–3 icon+text rows (`w-2/3 h-3 rounded`).
   - Footer action row (`border-t pt-3 flex justify-end gap-1`): 2–3 small square icon placeholders (`w-6 h-6 rounded-lg`).
4. Cards beyond index `3` (`idx >= 4`) apply `hidden sm:flex` so mobile (`1`-column) renders 4 skeleton cards instead of 8 while desktop (`sm`/`lg`/`xl`) renders all 8.

### 4.2. `DocumentCardsViewProps` & `DocumentsView` Wiring

```tsx
export interface DocumentCardsViewProps {
  documents: MarcomDocument[];
  isLoading?: boolean;
  error?: string | null;
  onRetry?: () => void;
  onSelectDocument: (doc: MarcomDocument) => void;
  onEditDocument?: (doc: MarcomDocument) => void;
  onDeleteDocument: (id: string) => Promise<boolean>;
  onAddNewDocument?: () => void;
  canManage?: boolean;
}
```

**In `DocumentsView.tsx` (lines 395–402):**
- Pass `isLoading={isLoading}`, `error={error}`, `onRetry={fetchDocuments}`.
- Gate `onAddNewDocument` on `canUpload`: `onAddNewDocument={canUpload ? () => setIsCreateModalOpen(true) : undefined}`.

---

## 5. API Contracts & Failure / Recovery Modes

### 5.1. API Contracts
- **No REST API changes.** `GET /api/marcom/documents` and `DELETE /api/marcom/documents/[id]` remain untouched.

### 5.2. Failure & Recovery Modes

| Scenario | System Behavior | Recovery / Fallback |
| :--- | :--- | :--- |
| Initial fetch in flight (`isLoading === true`, `documents === []`) | Renders `<DocumentCardsSkeleton />` in Cards mode (matching `KpiSummaryCardsSkeleton` above) | Resolves directly into document cards or empty state with zero empty-state flash |
| Manual refresh (`onRefresh`) in Cards mode | `isLoading === true` renders `<DocumentCardsSkeleton />` in lockstep with KPI cards | Restores live cards once `fetchDocuments` completes |
| `GET /api/marcom/documents` fails (`error !== null`, `!isLoading`) | Renders rose-bordered error card with message and `"Coba Lagi"` button (`onRetry`) | User clicks `"Coba Lagi"` → re-invokes `fetchDocuments()` (`isLoading=true`) |
| `viewer` / `warehouse` has `0` documents or `0` filter matches | Renders empty state text **without** `"+ Upload Dokumen Pertama"` button | User adjusts search/category filter cleanly without hitting 403 upload modal |

---

## 6. Acceptance Criteria

- [ ] **AC-1 (No Empty-State Flash):** While `isLoading === true` in Cards mode, `DocumentCardsView` renders `DocumentCardsSkeleton` (`animate-pulse` 4-col grid) instead of `"Tidak ada dokumen yang ditemukan"`.
- [ ] **AC-2 (Visual Sync with KPI Header):** Skeleton cards align visually with `KpiSummaryCardsSkeleton` (`animate-pulse`, slate placeholders, dark mode support, 4 cards on mobile / 8 on desktop).
- [ ] **AC-3 (Error & Retry in Cards Mode):** When `error` is non-null and `!isLoading`, `DocumentCardsView` displays the error state and a working `"Coba Lagi"` button wired to `fetchDocuments`.
- [ ] **AC-4 (RBAC Guard on Empty-State CTA):** `DocumentsView` only passes `onAddNewDocument` when `canUpload` is `true`, hiding `"+ Upload Dokumen Pertama"` for `viewer` and `warehouse`.
- [ ] **AC-5 (Table Mode Preserved):** `MarcomTableShell` in `Table` mode continues using its existing circular spinner untouched.
- [ ] **AC-6 (Tests & Quality Gates):** `documentDrawer.test.ts`, new `documentCardsView.test.ts`, `npm run drift:check`, `npm run build:check`, and `npm test` all pass with 0 failures.

---

## 7. Non-Goals

- Replacing `MarcomTableShell`'s circular spinner in `Table` mode.
- Modifying `DocumentsHeader.tsx`, `KpiSummaryCards.tsx`, `DocumentDrawer.tsx`, or `DocumentCreateModal.tsx`.
- Adding skeletons to sibling views (`InventoryItemsGrid`, `EventCardsView`, `ContentPlannerView`).
- Changing `prisma/schema.prisma`, `src/types/index.ts`, or `/api/marcom/documents*`.

---

## 8. Verification Checklist

- [ ] `npm test -- src/components/views/DocumentsView/documentCardsView.test.ts src/components/views/DocumentsView/documentDrawer.test.ts src/components/views/DocumentsView/documentsHeaderResponsiveness.test.ts` passes (`fail 0`).
- [ ] `npm run drift:check` passes (`✅ No drift detected`).
- [ ] `npm run build:check` passes (`0` errors).
- [ ] `npm test` passes across the entire suite (`fail 0`).
- [ ] Manual browser check at `http://localhost:3000/?mode=marcom&view=documents` (with Network throttling to Slow 3G) confirms synchronized KPI + card skeletons during initial load & refresh, error+Retry on offline/failed fetch, and circular spinner preserved in Table mode.

