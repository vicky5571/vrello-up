# ADR 0111: Tokenized Multi-Word Table Search and MOU Index Expansion

- **Status:** APPROVED
- **Date:** 2026-12-04
- **Author:** Senior Software Engineer & Principal Systems Architect
- **References:** ADR-0030, ADR-0051, ADR-0085

---

## 1. Context & Business Problem

In Vrello Up's Marcom Hub, operational users (field staff, area supervisors, and administrators) use the **MOUs & Partnerships** view (`src/components/views/MousView/MousView.tsx`) to locate partnership contracts across branches, outlets, PICs, contract types, and agreement statuses.

### Observed Production / QA Defect
When searching in `MousView` (via `MousHeader` and `MarcomTableShell`):
1. Typing `"Bandung"` returns a matching MOU (`Partner: Yudi Purnomo`, `Outlet: Dunia Seluler BEC Bandung`, `Branch: Bandung Dago Raya`, `Type: EXCLUSIVE PREMIUM`, `Status: DONE`).
2. Typing `"Bandung D"` (e.g., narrowing toward `"Bandung Dago Raya"`, `"Bandung Dunia"`, or `"Bandung DONE"`) immediately collapses to **"No MOUs match 'Bandung D'."**

### Root Causes in the Codebase
Two defects interact to break multi-word and cross-column search:
1. **Single Contiguous Substring Matching (`MarcomTableShell.tsx:185-191`):**
   `MarcomTableShell` builds a space-joined lowercase string per row (`item.text`) and evaluates `item.text.includes(q)`. Any multi-word query where tokens span non-adjacent words or different columns (e.g., `"Yudi Bandung"`, `"Bandung Done"`, `"Dunia Bandung"`) fails because the full phrase is not present verbatim as one contiguous substring. By contrast, `outletsSearchFilter.ts` and `OutletSearchCombobox.tsx` already implement whitespace-tokenized `AND` matching (`tokens.every(...)`).
2. **Incomplete Field Indexing in `MOU_SEARCH_KEYS` (`mouSortingHelpers.ts:18-25`):**
   `MousView` passes `searchKeys={MOU_SEARCH_KEYS}` (`["partnerName", "outletName", "mouType", "picName", "picPhone", "notes"]`) to `MarcomTableShell`. Because `branch` (`branch.name`, `branch.code`), `outlet` (`outlet.code`, `outlet.name`), `status`, and document filenames (`docPath`/`docPaths`) are excluded, visible values such as `"Bandung Dago Raya"` in the **Branch** column or `"DONE"` in the **Status** column are never indexed. Furthermore, `mouType` values stored with underscores (e.g., `EXCLUSIVE_PREMIUM`) are rendered with spaces (`EXCLUSIVE PREMIUM` in `mouColumns.tsx:153`), preventing `"exclusive premium"` from matching unless underscores are normalized.

### Operational Cost
Field and legal operations users frequently recall partial fragments across columns (partner + branch, outlet + status, or multi-word branch names). When search silently returns zero rows for valid multi-word queries, users falsely assume an MOU is missing—leading to duplicate contract submissions, manual scrolling across pages, and broken workflow efficiency.

---

## 2. Options Considered

### Option A: MOU-Only Client Pre-Filter (`MousView.tsx` only)
- Bypass `MarcomTableShell` search by pre-filtering `filteredMous` inside `MousView.tsx` with custom token splitting and passing an empty search term to `MarcomTableShell`.
- **Pros:** Zero blast radius on other Marcom tables.
- **Cons:** Duplicates filtering logic outside `MarcomTableShell`, breaks `MarcomTableShell`'s built-in `"No MOUs match ..."` + `"Clear search"` empty state unless re-implemented, and leaves the other 6 `MarcomTableShell` consumers (`PlacementsView`, `OutletsView`, `BranchesView`, `DocumentsView`, `EventTableView`, `ContentPlannerView`) broken on multi-word queries.

### Option B: Shared Tokenized Matcher (`searchUtils.ts` + `MarcomTableShell.tsx`) + Enriched MOU Search Index (Chosen)
- Introduce a pure tokenized matching helper (`tokenizeSearchQuery` + `matchesSearchTokens`) in `src/components/views/shared/searchUtils.ts` that splits the query on whitespace (`/\s+/`) and requires every token to appear in the row's pre-indexed lowercase text (`AND` semantics).
- Update `MarcomTableShell.tsx` (and `PlacementsView.tsx` map filter) to call `matchesSearchTokens(item.text, globalFilter)` instead of `item.text.includes(q)`.
- Expand MOU searchable text via `extractMouSearchText` + expanded `MOU_SEARCH_KEYS` to index `partnerName`, `outletName`, `branch.name`, `branch.code`, `outlet.name`, `outlet.code`, normalized `mouType` (both raw `EXCLUSIVE_PREMIUM` and space-separated `exclusive premium`), `status`, `picName`, `picPhone`, `notes`, and cleaned document filenames (`extractCleanFilename`).
- **Pros:** Fixes multi-word search across `MousView` and all 6 sibling `MarcomTableShell` tables from one SSOT utility; zero duplication; zero API/schema risk; preserves `isIgnoredKey`/`isIgnoredValue` guards and `searchIndex` O(1)-traversal performance.
- **Cons:** All `MarcomTableShell` consumers treat spaces as `AND` token separators rather than exact contiguous phrases; `GET /api/marcom/mous?q=` (used only by direct API callers, not the UI store) remains single-substring until separately updated.

### Option C: Option B + Backend `GET /api/marcom/mous?q=` Prisma `AND` Token Parity
- Everything in Option B, plus updating `src/app/api/marcom/mous/route.ts` to split `q` into Prisma `AND` clauses across MOU columns and `branch`/`outlet` relations (mirroring `outletsSearchFilter.ts`).
- **Pros:** 100% parity between client-side table filtering and direct `GET /api/marcom/mous?q=` queries.
- **Cons:** Expands blast radius into backend Prisma query construction and DB integration tests even though `marcomDataStore.fetchMous()` fetches `/api/marcom/mous` without `?q=` and filters in memory.

---

## 3. Deep Trade-Off Matrix

| Evaluation Dimension | Option A (MOU-Only Pre-Filter) | Option B (Shared Tokenized Matcher + MOU Index — Chosen) | Option C (Option B + Server `?q=` Parity) |
| :--- | :--- | :--- | :--- |
| **Business & Operational Continuity** | Fixes MOUs only; other views stay inconsistent | Fixes MOUs + all 6 sibling tables consistently; trivial rollback | Same UI continuity plus direct-API `?q=` parity |
| **Engineering Cost & Complexity** | Low LOC, high duplication/drift with `MarcomTableShell` | Minimal LOC, zero duplication, reuses existing `searchUtils.ts` SSOT | Medium LOC; adds Prisma relation query & DB integration test overhead |
| **Data Integrity & Performance** | Risk of stale empty-state/pagination mismatch | Preserves pre-computed `searchIndex` memoization; deterministic pure matching | Same client perf; adds multi-`OR` SQL joins when `?q=` is supplied |

---

## 4. Decision & Technical Architecture

We adopt **Option B: Shared Tokenized Matcher (`searchUtils.ts` + `MarcomTableShell.tsx`) + Enriched MOU Search Index**.

### 4.1. Shared Tokenized Search Helpers (`src/components/views/shared/searchUtils.ts`)
- Export `tokenizeSearchQuery(query: string): string[]` — trims whitespace, lowercases, and splits on `/\s+/`, returning `[]` for blank/whitespace-only input.
- Export `matchesSearchTokens(searchableText: string, queryOrTokens: string | string[]): boolean` — returns `true` when token list is empty; otherwise returns `tokens.every((token) => normalizedText.includes(token))`.

### 4.2. Shared Table & Map Consumer Wiring
- **`MarcomTableShell.tsx`:** Replace `item.text.includes(q)` with pre-tokenized `matchesSearchTokens(item.text, tokens)` so every Marcom table (`MousView`, `PlacementsView`, `BranchesView`, `OutletsView`, `DocumentsView`, `EventTableView`, `ContentPlannerView`) gains multi-word `AND` search without altering `searchIndex` caching.
- **`PlacementsView.tsx`:** Replace `extractPlacementSearchText(p).includes(q)` in `mapPlacements` with `matchesSearchTokens(extractPlacementSearchText(p), searchTerm)` so Table and Map search behave identically.

### 4.3. MOU Search Index Expansion (`src/components/views/MousView/`)
- Expand `MOU_SEARCH_KEYS` in `mouSortingHelpers.ts` to include `"branch"`, `"outlet"`, and `"status"` alongside `"partnerName"`, `"outletName"`, `"mouType"`, `"picName"`, `"picPhone"`, and `"notes"`.
- Add `extractMouSearchText(mou: MarcomMou): string` (reusing `extractSearchableText` + `extractCleanFilename` from `mouDocumentHelpers.ts`) and pass `getSearchableText={extractMouSearchText}` in `MousView.tsx` so:
  - Nested `branch.name`, `branch.code`, `outlet.name`, and `outlet.code` are indexed without exposing internal `id` fields.
  - `mouType` underscores (`EXCLUSIVE_PREMIUM`) are normalized so both `"exclusive_premium"` and `"exclusive premium"` match.
  - Uploaded document basenames (`docPath`, `docPaths`) are searchable without UUID prefixes or URL noise.
- Align `MousHeader.tsx` search input placeholder copy with actual searchable fields (replacing misleading `"nomor MoU"` since `MarcomMou` has no `mouNumber` schema field).

---

## 5. Consequences & Accepted Trade-offs

### Positive Consequences
- **Fixes `"Bandung D"` & Cross-Column Queries Immediately:** Queries like `"Bandung Dago"`, `"Yudi Bandung"`, `"Bandung Done"`, and `"Exclusive Premium"` resolve deterministically regardless of word order or column boundaries.
- **Zero Logic Duplication:** A single `matchesSearchTokens` primitive governs all 7 `MarcomTableShell` tables and `PlacementsMapTab`, aligning with `OutletSearchCombobox` and `outletsSearchFilter`.
- **Zero Schema or API Breaking Changes:** Requires no Prisma migrations, no SSOT type additions, and preserves `MousView` ≤ 250 LOC / coordinator budgets.

### Accepted Negative Consequences / Technical Debt
- **Client-Only Tokenization on MOUs:** `GET /api/marcom/mous?q=` continues using single-substring Prisma `contains` for direct API consumers until server-side `?q=` parity (Option C) is needed.
- **No Quoted Exact-Phrase or `OR` Operator Syntax:** Space-separated words always behave as `AND` tokens across all `MarcomTableShell` tables; quoted exact-phrase syntax (`"Bandung Dago"`) is deferred unless requested by users.
- **In-Memory Scale Assumption:** Relies on `marcomDataStore.fetchMous()` loading the full organization MOU list into memory, which is appropriate for current single-tenant dataset volume but would require server-side pagination/tokenization if MOUs scale into tens of thousands.

---

