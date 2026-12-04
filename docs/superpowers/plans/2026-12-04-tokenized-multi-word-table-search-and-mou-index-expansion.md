# Implementation Plan: Tokenized Multi-Word Table Search and MOU Index Expansion

- **Status:** APPROVED
- **Date:** 2026-12-04
- **Spec Reference:** `docs/superpowers/specs/2026-12-04-tokenized-multi-word-table-search-and-mou-index-expansion-design.md`
- **ADR Reference:** `docs/adr/0111-tokenized-multi-word-table-search-and-mou-index-expansion.md`

---

## 1. File Manifest & Responsibilities

| Phase | Target | File Path | Responsibility | Estimated LOC Delta |
| :---: | :--- | :--- | :--- | :--- |
| 1 | Shared Search Logic | `src/components/views/shared/searchUtils.ts` | Add pure `tokenizeSearchQuery` & `matchesSearchTokens` helpers | +28 LOC (141 → ~169) |
| 1 | Shared Search Tests | `src/components/views/shared/searchUtils.test.ts` | Unit tests for token splitting, `AND` matching, blank/null, and punctuation | +55 LOC (167 → ~222) |
| 2 | MOU Search Index | `src/components/views/MousView/mouSortingHelpers.ts` | Expand `MOU_SEARCH_KEYS` + export pure `extractMouSearchText` | +35 LOC (25 → ~60) |
| 2 | MOU Search Tests | `src/components/views/MousView/mouSortingHelpers.test.ts` | Unit tests for `"Bandung D"`, `"Yudi Bandung"`, `mouType`, filenames, null/ID safety | +65 LOC (26 → ~91) |
| 3 | Shared Table Shell | `src/components/views/shared/MarcomTableShell.tsx` | Switch `filteredData` from `includes(q)` to `matchesSearchTokens` | +2 / -2 LOC (694 → 694) |
| 3 | Placements Map Parity | `src/components/views/PlacementsView/PlacementsView.tsx` | Reuse `matchesSearchTokens` in `mapPlacements` | +2 / -2 LOC (230 → 230) |
| 3 | MOU View Wiring | `src/components/views/MousView/MousView.tsx` | Pass `getSearchableText={extractMouSearchText}` to `MarcomTableShell` | +2 / -1 LOC (362 → 363) |
| 3 | MOU Header Copy | `src/components/views/MousView/MousHeader.tsx` | Align search input placeholder with actual searchable fields | +1 / -1 LOC (262 → 262) |
| 4 | Session Docs | `docs/SESSION_STATE.md`, `CHANGELOG.md` | Record ADR-0111 completion & verification evidence | Status update |

---

## 2. Phased Implementation Roadmap

### Phase 1: Shared Tokenized Search Primitives (`searchUtils.ts` & `searchUtils.test.ts`)
- [ ] **Task 1.1 (Test-First):** Add failing unit tests in `src/components/views/shared/searchUtils.test.ts`:
  - `tokenizeSearchQuery`: handles empty, whitespace-only, `null`/`undefined`, mixed-case, and extra spaces (`"  Bandung   Dago  "` → `["bandung", "dago"]`).
  - `matchesSearchTokens`: empty/whitespace query returns `true`; single token matches case-insensitively; multiple tokens match out-of-order across separated segments; missing one token returns `false`; regex metacharacters (`"(test)"`, `"[BDG]*"`) evaluate literally without throwing.
- [ ] **Task 1.2:** Implement `tokenizeSearchQuery` and `matchesSearchTokens` in `src/components/views/shared/searchUtils.ts`.
- [ ] **Checkpoint 1 Verification:**
  ```bash
  npm test -- src/components/views/shared/searchUtils.test.ts
  ```
  *Expected:* All tests in `searchUtils.test.ts` pass (`fail 0`).

### Phase 2: MOU Search Index Expansion (`mouSortingHelpers.ts` & `mouSortingHelpers.test.ts`)
- [ ] **Task 2.1 (Test-First):** Add failing unit tests in `src/components/views/MousView/mouSortingHelpers.test.ts`:
  - Assert `MOU_SEARCH_KEYS` includes `"partnerName"`, `"outletName"`, `"mouType"`, `"status"`, `"picName"`, `"picPhone"`, `"notes"`, `"branch"`, `"outlet"`.
  - Test `extractMouSearchText` + `matchesSearchTokens` against realistic MOU records:
    - `"Bandung D"` and `"Bandung Dago"` match `branch: { id: "branch-bdg-01", code: "BR-BDG-01", name: "Bandung Dago Raya" }`.
    - `"Yudi Bandung"` and `"Bandung Yudi"` match across `partnerName` (`"Yudi Purnomo"`) + `outletName` (`"Dunia Seluler BEC Bandung"`).
    - `"exclusive premium"` matches `mouType: "EXCLUSIVE_PREMIUM"`.
    - `"bandung done"` matches `status: "DONE"` in Bandung.
    - `"kontrak-dunia.pdf"` matches UUID-prefixed `docPath` / `docPaths`.
    - Internal `id` / `branchId` / `outletId` and `https://...` URLs are excluded from indexed text; null `branch`/`outlet` never throw.
- [ ] **Task 2.2:** Update `MOU_SEARCH_KEYS` and implement `extractMouSearchText` in `src/components/views/MousView/mouSortingHelpers.ts` (reusing `extractSearchableText` from `../shared/searchUtils` and `extractCleanFilename` from `./mouDocumentHelpers`).
- [ ] **Checkpoint 2 Verification:**
  ```bash
  npm test -- src/components/views/MousView/mouSortingHelpers.test.ts
  ```
  *Expected:* All tests in `mouSortingHelpers.test.ts` pass (`fail 0`).

### Phase 3: Consumer Wiring (`MarcomTableShell.tsx`, `PlacementsView.tsx`, `MousView.tsx`, `MousHeader.tsx`)
- [ ] **Task 3.1:** In `src/components/views/shared/MarcomTableShell.tsx`:
  - Import `tokenizeSearchQuery` and `matchesSearchTokens` from `./searchUtils`.
  - Update `filteredData` `useMemo` to tokenize `globalFilter` once and match via `matchesSearchTokens(item.text, tokens)`.
- [ ] **Task 3.2:** In `src/components/views/PlacementsView/PlacementsView.tsx`:
  - Import `matchesSearchTokens` from `@/components/views/shared/searchUtils`.
  - Update `mapPlacements` `useMemo` to filter with `matchesSearchTokens(extractPlacementSearchText(p), searchTerm)`.
- [ ] **Task 3.3:** In `src/components/views/MousView/MousView.tsx`:
  - Import `extractMouSearchText` alongside `MOU_SEARCH_KEYS` from `./mouSortingHelpers`.
  - Pass `getSearchableText={extractMouSearchText}` to `<MarcomTableShell />`.
- [ ] **Task 3.4:** In `src/components/views/MousView/MousHeader.tsx`:
  - Update input placeholder at line 133 to `"Cari partner, outlet, cabang, tipe, status, PIC..."`.
- [ ] **Checkpoint 3 Verification:**
  ```bash
  npm test -- src/components/views/MousView/mouColumns.test.ts src/components/views/PlacementsView/placementsFilterLayout.test.ts src/components/views/EventsView/eventTableView.test.ts src/components/ui/customDropdownZIndex.test.ts
  ```
  *Expected:* All existing `MarcomTableShell` contract & layout tests pass (`fail 0`).

### Phase 4: Non-Negotiable Verification Gates & Handoff
- [ ] **Task 4.1:** Run architectural drift check:
  ```bash
  npm run drift:check
  ```
  *Expected:* `✅ No drift detected. All invariants pass.`
- [ ] **Task 4.2:** Run TypeScript verification:
  ```bash
  npm run build:check
  ```
  *Expected:* Exit code `0`, 0 errors.
- [ ] **Task 4.3:** Run full test suite:
  ```bash
  npm test
  ```
  *Expected:* Exit code `0`, `fail 0`.
- [ ] **Task 4.4:** Manual browser verification at `http://localhost:3000/?mode=marcom&view=mous`:
  - Verify `"Bandung"`, `"Bandung D"`, `"Bandung Dago"`, `"Yudi Bandung"`, `"Exclusive Premium"`, and `"Bandung Done"` return matching rows, and `"Clear search"` restores the list.
- [ ] **Task 4.5:** Update `docs/SESSION_STATE.md` and `CHANGELOG.md` before final commit.

---

## 3. Sequencing Rules

```text
Phase 1 (searchUtils.ts + tests) ──┐
                                   ├──▶ Phase 3 (MarcomTableShell, PlacementsView, MousView, MousHeader) ──▶ Phase 4 (Gates & Handoff)
Phase 2 (mouSortingHelpers + tests)┘
```

- **Strict dependency:** Phase 3 MUST NOT start until Phases 1 and 2 pass their targeted test gates.
- Phases 1 and 2 are independent of each other and can be executed sequentially or in parallel.

---

## 4. Risks & Mitigations

| Risk | Likelihood | Mitigation |
| :--- | :---: | :--- |
| `getSearchableText` inline wrapper breaks `MarcomTableShell` memoization assumptions | Low | Pass module-level `extractMouSearchText` reference directly in `MousView.tsx` rather than an inline closure. |
| `searchUtils.ts` import in `mouSortingHelpers.ts` breaks `node --test` path resolution | Low | Both files use relative imports or `@/` alias supported by `test/register-alias.mjs`; verify directly via targeted `npm test -- ...`. |
| Unintended regression in sibling `MarcomTableShell` layout/contract regex tests | Medium | Keep `MarcomTableShell.tsx` JSX/props intact; run all 4 `MarcomTableShell` contract test suites in Checkpoint 3. |

---

## 5. Git Commit Convention

```text
feat(mous): support tokenized multi-word search across table columns

Implement shared whitespace-tokenized AND matching in searchUtils and MarcomTableShell,
and expand MOU search indexing to cover branch, outlet, normalized mouType, status,
and clean document filenames.

Spec: docs/superpowers/specs/2026-12-04-tokenized-multi-word-table-search-and-mou-index-expansion-design.md
Plan: docs/superpowers/plans/2026-12-04-tokenized-multi-word-table-search-and-mou-index-expansion.md
Refs: ADR-0111
```


---
