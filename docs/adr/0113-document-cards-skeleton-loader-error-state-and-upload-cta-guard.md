# ADR 0113: Document Cards Skeleton Loader, Error State Recovery, and Empty-State Upload CTA Guard

- **Status:** APPROVED
- **Date:** 2026-12-04
- **Author:** Senior Software Engineer & Principal Systems Architect
- **References:** ADR-0024, ADR-0026, ADR-0090, ADR-0091, ADR-0092, ADR-0093

---

## 1. Context & Business Problem

In Vrello Up's **Documents & Asset Library** (`src/components/views/DocumentsView/DocumentsView.tsx`), users default to `viewMode === "cards"` (`DocumentCardsView.tsx`). On mount and on refresh, `DocumentsView` sets `isLoading = true` while fetching `/api/marcom/documents`.

### Observed UX & Functional Defects
1. **Premature Empty-State Flash During Fetch (`DocumentsView.tsx:394-402` vs `DocumentsHeader.tsx:251-255`):**
   - `DocumentsHeader` forwards `isLoading` to `<KpiSummaryCards />`, rendering 3 `animate-pulse` skeleton KPI cards (`KpiSummaryCardsSkeleton`) while data loads.
   - Immediately below, `<DocumentCardsView />` receives `documents={filteredDocuments}` with **no `isLoading` prop**. Because `documents` is `[]` during initial load, `DocumentCardsView.tsx:82` (`if (documents.length === 0)`) immediately renders *"Tidak ada dokumen yang ditemukan"* and *"+ Upload Dokumen Pertama"* even when the library actually contains documents.
2. **Swallowed Fetch Errors in Cards Mode (`DocumentsView.tsx:85-88, 395-402`):**
   - While `Table` mode (`MarcomTableShell`) displays `error` + a `Retry` button, `Cards` mode ignores `error` completely—misrepresenting failed network or API responses (`500`/`503`) as an empty repository.
3. **Unauthenticated/Unauthorized Empty-State Upload CTA (`DocumentsView.tsx:400`):**
   - `DocumentsView` passes `onAddNewDocument={() => setIsCreateModalOpen(true)}` unconditionally without checking `canUpload` (`can("UPLOAD_DOCUMENT")`), exposing *"+ Upload Dokumen Pertama"* to read-only roles (`viewer`, `warehouse`) when filters match 0 documents.

### Operational Cost
Users opening Legal & Docs on slower connections see conflicting UI signals (loading skeletons in the header KPI strip paired with a definitive "no documents found" callout below), prompting premature re-uploads or confusion over missing brand guidelines, SOPs, and legal contracts.

---

## 2. Options Considered

### Option A: `DocumentCardsSkeleton` + Error State & `canUpload` Guard in `DocumentCardsView` & `DocumentsView` (Chosen)
- Extend `DocumentCardsViewProps` with `isLoading?: boolean`, `error?: string | null`, and `onRetry?: () => void`.
- Render a dedicated `DocumentCardsSkeleton` (`grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4`, 8 `animate-pulse` cards mirroring the document card layout and `KpiSummaryCardsSkeleton` visual tokens) whenever `isLoading === true`.
- Render an error + Retry panel when `!isLoading && error`, before checking `documents.length === 0`.
- Pass `isLoading={isLoading}`, `error={error}`, `onRetry={fetchDocuments}`, and `onAddNewDocument={canUpload ? () => setIsCreateModalOpen(true) : undefined}` from `DocumentsView.tsx`.
- Keep `MarcomTableShell`'s existing circular spinner untouched in `Table` mode.
- **Pros:** Directly eliminates the jarring KPI-skeleton vs empty-state mismatch; matches `KpiSummaryCardsSkeleton` visual language; fixes error handling and `canUpload` RBAC parity in Cards mode; zero blast radius on sibling views.
- **Cons:** `Table` mode in `DocumentsView` continues showing `MarcomTableShell`'s existing circular spinner rather than skeleton rows.

### Option B: Option A + Skeleton Rows in `MarcomTableShell.tsx`
- Same `DocumentCardsSkeleton` in `DocumentCardsView`, plus replacing `MarcomTableShell.tsx:514-517` circular spinner with shimmer skeleton rows across all 7 `MarcomTableShell` views.
- **Pros:** Uniform skeleton loading in both `Cards` and `Table` modes across Marcom Hub.
- **Cons:** Touches shared `MarcomTableShell.tsx` (7 consumers), increasing regression surface when the user prefers retaining the existing circular spinner in `Table` mode.

### Option C: Generic Shared `<CardGridSkeleton />` Across Documents, Events & Inventory
- Build a parameterized generic grid skeleton component shared across `DocumentCardsView`, `EventCardsView`, and `InventoryItemsGrid`.
- **Pros:** Addresses missing skeletons in `InventoryItemsGrid` / `EventsView` simultaneously.
- **Cons:** Over-engineered (`YAGNI`) relative to the Documents defect; generic placeholders match domain card layouts less faithfully than `DocumentCardsSkeleton`.

---

## 3. Deep Trade-Off Matrix

| Evaluation Dimension | Option A (`DocumentCardsSkeleton` + Keep Table Spinner — Chosen) | Option B (Modify `MarcomTableShell`) | Option C (Generic Cross-Module Skeleton) |
| :--- | :--- | :--- | :--- |
| **Business & Operational Continuity** | **Synchronized KPI + card loading; graceful error Retry; clean rollback** | Affects all 7 tables if skeleton height mismatches | Changes unrelated views (`Events`, `Inventory`) |
| **Engineering Cost & Complexity** | **Minimal & localized (2 files + tests); zero shared-shell risk** | Medium; touches shared `MarcomTableShell` | Medium-high; speculative abstraction |
| **Data Integrity & Visual Fidelity** | **Tailored to Document card grid (`1/2/3/4` cols); enforces `canUpload` guard** | Good for tables, out of scope per user preference | Generic card proportions; weaker visual parity |

---

## 4. Decision & Technical Architecture

We adopt **Option A: `DocumentCardsSkeleton` + Error State & `canUpload` Guard in `DocumentCardsView` & `DocumentsView`**, keeping `MarcomTableShell`'s existing circular spinner in `Table` mode.

### 4.1. `DocumentCardsView.tsx` Render Precedence
`DocumentCardsView` evaluates states in strict order:
1. **`if (isLoading)`:** Render `DocumentCardsSkeleton` (`aria-hidden="true"`, matching the exact responsive grid `grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4`, with 8 cards styled with `rounded-2xl bg-white dark:bg-[#18191B] border border-slate-200 dark:border-slate-800/80 p-4 shadow-2xs animate-pulse` and placeholder bars mirroring file badge/size, title, category, description, metadata pills, and footer actions).
2. **`if (error)`:** Render a dedicated error card (`AlertTriangle` / message + `"Coba Lagi"` button invoking `onRetry`).
3. **`if (documents.length === 0)`:** Render the existing empty state (*"Tidak ada dokumen yang ditemukan"* + conditional `"+ Upload Dokumen Pertama"` CTA only when `onAddNewDocument` is provided).
4. **Otherwise:** Render the interactive document cards grid unchanged.

### 4.2. `DocumentsView.tsx` Wiring
- Pass `isLoading={isLoading}`, `error={error}`, `onRetry={fetchDocuments}`, and `onAddNewDocument={canUpload ? () => setIsCreateModalOpen(true) : undefined}` to `<DocumentCardsView />`.
- Leave `MarcomTableShell` (`viewMode === "table"`) completely unchanged so its circular spinner and table error/retry behavior remain intact.

---

## 5. Consequences & Accepted Trade-offs

### Positive Consequences
- **Cohesive Loading UX:** Both the header KPI strip (`KpiSummaryCardsSkeleton`) and the main Cards stage below display synchronized skeleton cards during initial mount and manual refresh.
- **No Premature Empty State or Silent Failure:** Users never see *"Tidak ada dokumen yang ditemukan"* while records are still loading or when `/api/marcom/documents` returns an error.
- **Accurate Role Gating:** Non-uploaders (`viewer`, `warehouse`) no longer see an actionable *"+ Upload Dokumen Pertama"* CTA in empty filtered results.

### Accepted Negative Consequences / Technical Debt
- **Mode-Specific Loading Style:** `Cards` mode uses card skeletons while `Table` mode retains `MarcomTableShell`'s circular spinner (explicitly accepted per user direction).
- **Sibling Grid Views Unchanged:** `InventoryItemsGrid` (`InventoryView`) still lacks its own skeleton prop and remains a separate future cleanup if needed.

---

