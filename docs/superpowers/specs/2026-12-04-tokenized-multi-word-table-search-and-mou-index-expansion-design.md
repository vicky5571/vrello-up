# Spec: Tokenized Multi-Word Table Search and MOU Index Expansion

- **Date:** 2026-12-04
- **Status:** Draft
- **ADR:** `docs/adr/0111-tokenized-multi-word-table-search-and-mou-index-expansion.md`
- **Target Plan:** `docs/superpowers/plans/2026-12-04-tokenized-multi-word-table-search-and-mou-index-expansion.md`

---

## 1. Executive Summary

This specification fixes multi-word and cross-column table search failures in `MousView` (e.g., querying `"Bandung D"` failing to match an MOU in branch `"Bandung Dago Raya"`, or `"Yudi Bandung"` failing to match across `partnerName` + `outletName`) and unifies tokenized search behavior across all `MarcomTableShell`-backed tables (`MousView`, `PlacementsView`, `BranchesView`, `OutletsView`, `DocumentsView`, `EventTableView`, `ContentPlannerView`) and `PlacementsMapTab`.

### Root Causes Addressed
1. `MarcomTableShell.tsx` filters rows with `item.text.includes(q)`, requiring the entire search string to appear verbatim as a single contiguous substring.
2. `MOU_SEARCH_KEYS` in `mouSortingHelpers.ts` omits `branch`, `outlet`, `status`, and uploaded document filenames, and does not normalize `mouType` underscores (`EXCLUSIVE_PREMIUM` → `EXCLUSIVE PREMIUM`).

---

## 2. UX Flow & State Transitions

### 2.1. Search & Filter Flow (`MousView`)
1. User enters a query into `MousHeader` search input (`marcomFilters["mous"]` in Zustand store) or clicks a partner name in `mouColumns.tsx`.
2. `MousView` applies structural filters first (`selectedStatus`, `filterBranchId`, `selectedType`, `urgencyFilter`) to produce `filteredMous`.
3. `MarcomTableShell` builds `searchIndex` via `extractMouSearchText(row)` once per `filteredMous` update.
4. `MarcomTableShell` tokenizes `globalFilter` via `tokenizeSearchQuery(globalFilter)` and matches rows where **every** token is present anywhere in `item.text` (`AND` semantics).
5. On query change, `MarcomTableShell` resets `pagination.pageIndex` to `0`. If `filteredCount === 0` (and `data.length > 0`), it renders `"No MOUs match “<query>”."` with a `"Clear search"` button.

### 2.2. State & Transition Rules

| State | Trigger | Guard / Invariant | Resulting State |
| :--- | :--- | :--- | :--- |
| `UNFILTERED` (empty or whitespace query) | `tokenizeSearchQuery(q).length === 0` | Returns all rows from `data` (`filteredMous`) untouched | `filteredData === data` |
| `MATCHED` (`>= 1` rows match all tokens) | Non-empty tokens | Every token `t` satisfies `item.text.includes(t)` (case-insensitive) | `filteredData` preserves upstream TanStack sort order; `pageIndex` clamped to `[0, pageCount - 1]` |
| `NO_MATCH` (`0` rows match) | Non-empty tokens with no row matching all tokens | `data.length > 0` | Displays empty search state with `"Clear search"` action that resets `searchTerm` to `""` |

### 2.3. Header Copy Alignment (`MousHeader.tsx`)
Update search input placeholder at `MousHeader.tsx:133` from `"Cari partner, outlet, nomor MoU..."` to `"Cari partner, outlet, cabang, tipe, status, PIC..."` because `MarcomMou` has no `mouNumber` property.

---

## 3. SSOT Schema & SQL / Prisma Schema Changes

### 3.1. SSOT Types (`src/types/index.ts`)
- **No changes required.** `MarcomMou` (`src/types/index.ts:451-478`) already carries all needed fields (`partnerName`, `outletName`, `mouType`, `status`, `picName`, `picPhone`, `docPath`, `docPaths`, `notes`, `branch?: { id, code, name }`, `outlet?: { id, code, name }`).

### 3.2. SQL / Prisma Schema (`prisma/schema.prisma`)
- **No changes required.** Zero database migrations or column changes.

---

## 4. Pure Logic Function Signatures & Invariants

### 4.1. Shared Tokenized Search Helpers (`src/components/views/shared/searchUtils.ts`)

```ts
/**
 * Splits a raw search query into normalized lowercase whitespace-delimited tokens.
 * Returns [] for nullish, empty, or whitespace-only queries.
 */
export function tokenizeSearchQuery(query: string | null | undefined): string[];

/**
 * Evaluates whether pre-extracted searchable text satisfies ALL tokens of a query (AND semantics).
 * Performs literal case-insensitive substring matching (no regex compilation, safe for arbitrary punctuation).
 */
export function matchesSearchTokens(
  searchableText: string,
  queryOrTokens: string | string[] | null | undefined
): boolean;
```

**Data Contracts & Invariants:**
1. `tokenizeSearchQuery("  Bandung   Dago ")` → `["bandung", "dago"]`.
2. `tokenizeSearchQuery("   ")` → `[]`, `tokenizeSearchQuery(null)` → `[]`.
3. `matchesSearchTokens(text, [])` and `matchesSearchTokens(text, "   ")` MUST return `true`.
4. `matchesSearchTokens` normalizes `searchableText` with `.toLowerCase()` when evaluating string tokens, and checks `tokens.every((token) => normalizedText.includes(token))`.
5. No `RegExp` construction from user input — special characters such as `(`, `)`, `[`, `+`, `.`, `*` are matched literally and never throw `SyntaxError`.

### 4.2. MOU Search Indexing (`src/components/views/MousView/mouSortingHelpers.ts`)

```ts
export const MOU_SEARCH_KEYS: (keyof MarcomMou)[] = [
  "partnerName",
  "outletName",
  "mouType",
  "status",
  "picName",
  "picPhone",
  "notes",
  "branch",
  "outlet",
];

/**
 * Builds a single lowercase, space-separated search string for an MOU row,
 * covering visible operational columns and cleaned document filenames while excluding IDs/URLs.
 */
export function extractMouSearchText(mou: MarcomMou): string;
```

**Indexing Rules & Invariants for `extractMouSearchText(mou)`:**
1. Delegates core key extraction to `extractSearchableText(mou, { keys: MOU_SEARCH_KEYS })`, which automatically traverses `branch` (`name`, `code`) and `outlet` (`name`, `code`) while skipping `id`, `branchId`, `outletId`, timestamps, and URLs via `isIgnoredKey` / `isIgnoredValue`.
2. Normalizes `mouType` underscores (`EXCLUSIVE_PREMIUM`) by appending `mou.mouType.replaceAll("_", " ")` so both `"exclusive_premium"` and `"exclusive premium"` match.
3. Normalizes `status` underscores (if any) alongside raw `status`.
4. Collects document paths from `[mou.docPath, ...(mou.docPaths ?? [])]` (deduplicated) and extracts clean filenames using `extractCleanFilename` (`src/components/views/MousView/mouDocumentHelpers.ts`), stripping storage directories and UUID prefixes while avoiding full URL/path noise.
5. Joins non-empty parts with `" "` and returns `.toLowerCase()`.

---

## 5. Consumer Wiring & API Contracts

### 5.1. Consumer Wiring
1. **`src/components/views/shared/MarcomTableShell.tsx`:**
   - Import `tokenizeSearchQuery` and `matchesSearchTokens` from `./searchUtils`.
   - In `filteredData` `useMemo`:
     ```ts
     const filteredData = useMemo(() => {
       const tokens = tokenizeSearchQuery(globalFilter);
       if (tokens.length === 0) return data;
       return searchIndex
         .filter((item) => matchesSearchTokens(item.text, tokens))
         .map((item) => item.row);
     }, [searchIndex, globalFilter, data]);
     ```
   - `searchIndex` also stays current if `getSearchableText` identity changes, or continues honoring `getSearchableTextRef.current` with `data` and `searchKeysHash`.
2. **`src/components/views/PlacementsView/PlacementsView.tsx`:**
   - Replace `extractPlacementSearchText(p).includes(q)` in `mapPlacements` (`line 89`) with `matchesSearchTokens(extractPlacementSearchText(p), searchTerm)` so Map and Table views share identical multi-word filtering.
3. **`src/components/views/MousView/MousView.tsx`:**
   - Import `extractMouSearchText` from `./mouSortingHelpers`.
   - Pass `getSearchableText={extractMouSearchText}` alongside `searchKeys={MOU_SEARCH_KEYS}` on `<MarcomTableShell />`.
4. **`src/components/views/MousView/MousHeader.tsx`:**
   - Update input `placeholder` at line 133 to `"Cari partner, outlet, cabang, tipe, status, PIC..."`.

### 5.2. API Contracts
- **No REST API contract changes.** `GET /api/marcom/mous` (`src/app/api/marcom/mous/route.ts`), `POST`, `PUT`, and `DELETE` signatures remain unchanged.

---

## 6. Failure & Recovery Modes

| Scenario | Expected System Behavior | Recovery / Fallback |
| :--- | :--- | :--- |
| `mou.branch` or `mou.outlet` is `undefined` / `null` | `extractSearchableText` and `extractMouSearchText` skip nullish objects without throwing | Remaining MOU fields (`partnerName`, `outletName`, `mouType`, `status`, etc.) remain searchable |
| `docPath` is `""`, `"—"`, or remote `https://...` URL | `extractCleanFilename` returns `""` for empty/placeholder values or clean basename for valid paths; URLs in `extractSearchableText` are ignored by `isIgnoredValue` | No runtime error; zero URL noise polluted into search index |
| User types multiple spaces, tabs, or regex metacharacters (`(`, `[`, `*`, `.`) | `tokenizeSearchQuery` collapses whitespace via `/\s+/`; `matchesSearchTokens` uses literal `.includes()` | Never throws `RegExp` syntax errors; evaluates cleanly in O(tokens × text length) |
| Search matches zero rows while user is on page > 1 | `MarcomTableShell` resets `pageIndex` to `0` on search change and clamps `clampedPageIndex` | Renders empty-search state (`No MOUs match “...”`) with working `Clear search` button |

---

## 7. Acceptance Criteria

- [ ] **AC-1 (Multi-Word Same-Field):** Query `"Bandung D"` or `"Bandung Dago"` matches an MOU whose branch is `"Bandung Dago Raya"`.
- [ ] **AC-2 (Cross-Column Out-of-Order):** Query `"Yudi Bandung"`, `"Bandung Yudi"`, or `"Dago Dunia"` matches row `{ partnerName: "Yudi Purnomo", outletName: "Dunia Seluler BEC Bandung", branch: { name: "Bandung Dago Raya" } }`.
- [ ] **AC-3 (Type Underscore Normalization & Status):** Query `"exclusive premium"` matches `mouType: "EXCLUSIVE_PREMIUM"`, and `"bandung done"` matches `status: "DONE"` in Bandung.
- [ ] **AC-4 (Branch/Outlet Codes & Clean Filenames):** Query `"BR-BDG-01"` (branch code), `"OUT-"` (outlet code), or clean document filename matches without exposing internal database IDs (`id`, `branchId`, `outletId`) or HTTP/S3 URL prefixes.
- [ ] **AC-5 (Whitespace & Punctuation Safety):** Extra spaces (`"  bandung   dago  "`), empty strings, and regex metacharacters (`"(test)"`, `"[BDG]"`) execute without error; blank query returns all `filteredMous`.
- [ ] **AC-6 (Shared Table & Map Consistency):** All 7 `MarcomTableShell` tables and `PlacementsMapTab` support multi-word `AND` token search via `matchesSearchTokens`.
- [ ] **AC-7 (Coordinator LOC & Architecture Invariants):** `MousView.tsx`, `MarcomTableShell.tsx`, `searchUtils.ts`, and `mouSortingHelpers.ts` comply with `npm run drift:check`, `npm run build:check`, and `npm test` (0 failures).

---

## 8. Non-Goals

- Adding or changing fields in `prisma/schema.prisma` or `src/types/index.ts`.
- Implementing backend multi-token filtering in `GET /api/marcom/mous?q=` (deferred to future server-pagination work).
- Quoted exact-phrase syntax (`"Bandung Dago"`), `OR` / `-exclude` operators, or fuzzy/Levenshtein typo tolerance.
- Relevance-based row re-ranking that would override TanStack Table's column sort state.
- Refactoring Command Palette (`⌘K`) or `PipelineView`'s separate `filterPipelineRows`.

---

## 9. Verification Checklist

- [ ] `npm test -- src/components/views/shared/searchUtils.test.ts` passes (unit tests for `tokenizeSearchQuery` and `matchesSearchTokens`).
- [ ] `npm test -- src/components/views/MousView/mouSortingHelpers.test.ts` passes (unit tests for `MOU_SEARCH_KEYS` and `extractMouSearchText`).
- [ ] `npm run drift:check` exits `0` (`✅ No drift detected`).
- [ ] `npm run build:check` exits `0` (`tsc --noEmit`).
- [ ] `npm test` exits `0` across the entire suite (`fail 0`).
- [ ] Manual browser check on `/?mode=marcom&view=mous`: `"Bandung"`, `"Bandung D"`, `"Yudi Bandung"`, and `"Exclusive Premium"` return expected rows and `"Clear search"` resets cleanly.

