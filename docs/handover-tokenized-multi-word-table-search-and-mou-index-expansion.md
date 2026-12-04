# Handover: Tokenized Multi-Word Table Search and MOU Index Expansion

- **Date:** 2026-12-04
- **Status:** Planning Complete — Ready for Implementation
- **ADR:** [ADR-0111](adr/0111-tokenized-multi-word-table-search-and-mou-index-expansion.md)
- **Spec:** [2026-12-04-tokenized-multi-word-table-search-and-mou-index-expansion-design.md](superpowers/specs/2026-12-04-tokenized-multi-word-table-search-and-mou-index-expansion-design.md)
- **Plan:** [2026-12-04-tokenized-multi-word-table-search-and-mou-index-expansion.md](superpowers/plans/2026-12-04-tokenized-multi-word-table-search-and-mou-index-expansion.md)

---

## 1. Exact File Paths & Purpose

| File Path | One-Line Purpose |
| :--- | :--- |
| `src/components/views/shared/searchUtils.ts` | Add `tokenizeSearchQuery` and `matchesSearchTokens` pure helpers for whitespace-split `AND` matching. |
| `src/components/views/shared/searchUtils.test.ts` | Unit tests covering tokenization, multi-word cross-segment matching, blank inputs, and special characters. |
| `src/components/views/MousView/mouSortingHelpers.ts` | Expand `MOU_SEARCH_KEYS` and export `extractMouSearchText` covering branch, outlet, type, status, PIC, notes, and clean filenames. |
| `src/components/views/MousView/mouSortingHelpers.test.ts` | Unit tests covering `"Bandung D"`, `"Yudi Bandung"`, `"exclusive premium"`, `"bandung done"`, filenames, and ID exclusion. |
| `src/components/views/shared/MarcomTableShell.tsx` | Replace `item.text.includes(q)` with `tokenizeSearchQuery` + `matchesSearchTokens`. |
| `src/components/views/PlacementsView/PlacementsView.tsx` | Replace `extractPlacementSearchText(p).includes(q)` in `mapPlacements` with `matchesSearchTokens`. |
| `src/components/views/MousView/MousView.tsx` | Pass `getSearchableText={extractMouSearchText}` to `<MarcomTableShell />`. |
| `src/components/views/MousView/MousHeader.tsx` | Update search placeholder copy to accurately describe searchable MOU fields. |

---

## 2. Exact Code Changes

### 2.1 `src/components/views/shared/searchUtils.ts`

#### Current Code (Lines 133–141)
```ts
      const nested = extractSearchableText(val, { maxDepth }, currentDepth + 1);
      if (nested) {
        tokens.push(nested);
      }
    }
  }

  return tokens.join(" ");
}
```

#### Add at End of File (After Line 141)
```ts
/**
 * Splits a raw search query into normalized lowercase whitespace-delimited tokens.
 * Returns [] for nullish, empty, or whitespace-only queries.
 */
export function tokenizeSearchQuery(query: string | null | undefined): string[] {
  if (typeof query !== "string") return [];
  const trimmed = query.trim().toLowerCase();
  if (!trimmed) return [];
  return trimmed.split(/\s+/).filter(Boolean);
}

/**
 * Evaluates whether pre-extracted searchable text satisfies ALL tokens of a query (AND semantics).
 * Uses literal case-insensitive substring matching (no RegExp construction).
 */
export function matchesSearchTokens(
  searchableText: string,
  queryOrTokens: string | string[] | null | undefined
): boolean {
  const tokens = Array.isArray(queryOrTokens)
    ? queryOrTokens
    : tokenizeSearchQuery(queryOrTokens);
  if (tokens.length === 0) return true;
  if (!searchableText) return false;
  const normalized = searchableText.toLowerCase();
  return tokens.every((token) => normalized.includes(token));
}
```

---

### 2.2 `src/components/views/shared/searchUtils.test.ts`

#### Current Code (Lines 1–6 & 155–167)
```ts
import { describe, it } from "node:test";
import assert from "node:assert/strict";

// @ts-expect-error Node's strip-types runner requires an explicit TypeScript extension.
import { extractSearchableText, isIgnoredKey, isIgnoredValue } from "./searchUtils.ts";
```
```ts
    it("supports string array shorthand for keys", () => {
      const outlet = {
        name: "Berkah Cell",
        code: "BC-01",
        city: "Jakarta",
      };

      const extracted = extractSearchableText(outlet, ["name", "city"]);
      assert.strictEqual(extracted, "Berkah Cell Jakarta");
      assert.strictEqual(extracted.includes("BC-01"), false);
    });
  });
});
```

#### Replacement Import (Lines 4–5)
```ts
// @ts-expect-error Node's strip-types runner requires an explicit TypeScript extension.
import {
  extractSearchableText,
  isIgnoredKey,
  isIgnoredValue,
  tokenizeSearchQuery,
  matchesSearchTokens,
} from "./searchUtils.ts";
```

#### Add Inside `describe("searchUtils", ...)` (Before Final `});`)
```ts
  describe("tokenizeSearchQuery", () => {
    it("normalizes whitespace and casing into lowercase tokens", () => {
      assert.deepStrictEqual(tokenizeSearchQuery("  Bandung   Dago "), ["bandung", "dago"]);
      assert.deepStrictEqual(tokenizeSearchQuery("Yudi\tBandung\nDone"), ["yudi", "bandung", "done"]);
    });

    it("returns empty array for empty, whitespace, or nullish queries", () => {
      assert.deepStrictEqual(tokenizeSearchQuery(""), []);
      assert.deepStrictEqual(tokenizeSearchQuery("   "), []);
      assert.deepStrictEqual(tokenizeSearchQuery(null), []);
      assert.deepStrictEqual(tokenizeSearchQuery(undefined), []);
    });
  });

  describe("matchesSearchTokens", () => {
    const sample = "yudi purnomo dunia seluler bec bandung bandung dago raya exclusive premium done";

    it("matches single and multi-word queries across non-adjacent words and order", () => {
      assert.strictEqual(matchesSearchTokens(sample, "Bandung"), true);
      assert.strictEqual(matchesSearchTokens(sample, "Bandung D"), true);
      assert.strictEqual(matchesSearchTokens(sample, "Yudi Bandung"), true);
      assert.strictEqual(matchesSearchTokens(sample, "Bandung Yudi"), true);
      assert.strictEqual(matchesSearchTokens(sample, "Dago Dunia Done"), true);
    });

    it("returns false when any token is missing or text is empty", () => {
      assert.strictEqual(matchesSearchTokens(sample, "Bandung Jakarta"), false);
      assert.strictEqual(matchesSearchTokens("", "bandung"), false);
    });

    it("returns true for empty/whitespace queries and handles regex metacharacters safely", () => {
      assert.strictEqual(matchesSearchTokens(sample, ""), true);
      assert.strictEqual(matchesSearchTokens(sample, "   "), true);
      assert.strictEqual(matchesSearchTokens("outlet [bdg-01] (main)", "[bdg-01] (main)"), true);
    });
  });
```

---

### 2.3 `src/components/views/MousView/mouSortingHelpers.ts`

#### Current Code (Lines 1–25)
```ts
import type { MouStatus, MarcomMou } from "@/types";

export const MOU_STATUS_ORDER: Record<MouStatus, number> = {
  DRAFT: 1,
  SUBMITTED: 2,
  REVISION: 3,
  APPROVED: 4,
  DONE: 5,
  REJECTED: 6,
};

export function compareMouStatus(statusA: MouStatus, statusB: MouStatus): number {
  const orderA = MOU_STATUS_ORDER[statusA] ?? 99;
  const orderB = MOU_STATUS_ORDER[statusB] ?? 99;
  return orderA - orderB;
}

export const MOU_SEARCH_KEYS: (keyof MarcomMou)[] = [
  "partnerName",
  "outletName",
  "mouType",
  "picName",
  "picPhone",
  "notes",
];
```

#### Replacement Code
```ts
import type { MouStatus, MarcomMou } from "@/types";
import { extractSearchableText } from "../shared/searchUtils";
import { extractCleanFilename } from "./mouDocumentHelpers";

export const MOU_STATUS_ORDER: Record<MouStatus, number> = {
  DRAFT: 1,
  SUBMITTED: 2,
  REVISION: 3,
  APPROVED: 4,
  DONE: 5,
  REJECTED: 6,
};

export function compareMouStatus(statusA: MouStatus, statusB: MouStatus): number {
  const orderA = MOU_STATUS_ORDER[statusA] ?? 99;
  const orderB = MOU_STATUS_ORDER[statusB] ?? 99;
  return orderA - orderB;
}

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
 * Extracts normalized lowercase search text for an MOU record across visible columns
 * (partner, outlet, branch, normalized type, status, PIC, notes, and document filenames)
 * while excluding internal IDs and full asset URLs.
 */
export function extractMouSearchText(mou: MarcomMou): string {
  const parts: string[] = [];

  const baseText = extractSearchableText(mou, { keys: MOU_SEARCH_KEYS as string[] });
  if (baseText) parts.push(baseText);

  if (mou.mouType) {
    const spacedType = mou.mouType.replaceAll("_", " ").trim();
    if (spacedType && spacedType !== mou.mouType) {
      parts.push(spacedType);
    }
  }

  if (mou.status) {
    const spacedStatus = mou.status.replaceAll("_", " ").trim();
    if (spacedStatus && spacedStatus !== mou.status) {
      parts.push(spacedStatus);
    }
  }

  const rawDocPaths = [mou.docPath, ...(Array.isArray(mou.docPaths) ? mou.docPaths : [])];
  const seenDocs = new Set<string>();
  for (const rawPath of rawDocPaths) {
    if (typeof rawPath !== "string") continue;
    const trimmed = rawPath.trim();
    if (!trimmed || trimmed === "—" || trimmed === "-" || seenDocs.has(trimmed)) continue;
    seenDocs.add(trimmed);
    const filename = extractCleanFilename(trimmed);
    if (filename) parts.push(filename);
  }

  return parts.join(" ").toLowerCase();
}
```

---

### 2.4 `src/components/views/MousView/mouSortingHelpers.test.ts`

#### Current Code (Lines 1–26)
```ts
import test from "node:test";
import assert from "node:assert/strict";
import { compareMouStatus, MOU_STATUS_ORDER, MOU_SEARCH_KEYS } from "./mouSortingHelpers";
import type { MouStatus } from "@/types";

test("MOU_STATUS_ORDER prioritizes workflow lifecycle", () => {
  assert.equal(MOU_STATUS_ORDER["DRAFT"], 1);
  assert.equal(MOU_STATUS_ORDER["SUBMITTED"], 2);
  assert.equal(MOU_STATUS_ORDER["REVISION"], 3);
  assert.equal(MOU_STATUS_ORDER["APPROVED"], 4);
  assert.equal(MOU_STATUS_ORDER["DONE"], 5);
  assert.equal(MOU_STATUS_ORDER["REJECTED"], 6);
});

test("compareMouStatus sorts statuses by operational lifecycle, not alphabetically", () => {
  const statuses: MouStatus[] = ["REJECTED", "APPROVED", "DRAFT", "DONE", "SUBMITTED", "REVISION"];
  statuses.sort(compareMouStatus);
  assert.deepEqual(statuses, ["DRAFT", "SUBMITTED", "REVISION", "APPROVED", "DONE", "REJECTED"]);
});

test("MOU_SEARCH_KEYS includes critical operational search fields", () => {
  assert.ok(MOU_SEARCH_KEYS.includes("partnerName"));
  assert.ok(MOU_SEARCH_KEYS.includes("outletName"));
  assert.ok(MOU_SEARCH_KEYS.includes("mouType"));
  assert.ok(MOU_SEARCH_KEYS.includes("picName"));
});
```

#### Replacement Import (Line 3–4) and Append Tests
```ts
import {
  compareMouStatus,
  MOU_STATUS_ORDER,
  MOU_SEARCH_KEYS,
  extractMouSearchText,
} from "./mouSortingHelpers";
import { matchesSearchTokens } from "../shared/searchUtils";
import type { MouStatus, MarcomMou } from "@/types";
```
Append at end of file:
```ts
test("MOU_SEARCH_KEYS includes branch, outlet, and status relations", () => {
  assert.ok(MOU_SEARCH_KEYS.includes("branch"));
  assert.ok(MOU_SEARCH_KEYS.includes("outlet"));
  assert.ok(MOU_SEARCH_KEYS.includes("status"));
});

test("extractMouSearchText + matchesSearchTokens handles multi-word, branch, normalized type, status, and filenames", () => {
  const sampleMou: MarcomMou = {
    id: "mou-internal-999",
    branchId: "branch-bdg-01",
    outletId: "outlet-internal-777",
    outletName: "Dunia Seluler BEC Bandung",
    partnerName: "Yudi Purnomo",
    mouType: "EXCLUSIVE_PREMIUM",
    submissionDate: "2026-11-01T00:00:00.000Z",
    startDate: "2025-11-06T00:00:00.000Z",
    endDate: "2026-11-01T00:00:00.000Z",
    status: "DONE",
    picName: "Maya Safitri",
    picPhone: "081299998888",
    docPath: "/uploads/mous/123e4567-e89b-12d3-a456-426614174000-kontrak-dunia-bec.pdf",
    docPaths: [
      "/uploads/mous/123e4567-e89b-12d3-a456-426614174000-kontrak-dunia-bec.pdf",
      "https://r2.example.com/lampiran-spesifikasi.pdf",
    ],
    compensationValue: 15000000,
    notes: "Booth pojok lantai 1",
    branch: { id: "branch-bdg-01", code: "BR-BDG-01", name: "Bandung Dago Raya" },
    outlet: { id: "outlet-internal-777", code: "OUT-BDG-001", name: "Dunia Seluler BEC Bandung" },
  };

  const indexed = extractMouSearchText(sampleMou);

  assert.equal(matchesSearchTokens(indexed, "Bandung"), true);
  assert.equal(matchesSearchTokens(indexed, "Bandung D"), true);
  assert.equal(matchesSearchTokens(indexed, "Bandung Dago"), true);
  assert.equal(matchesSearchTokens(indexed, "Yudi Bandung"), true);
  assert.equal(matchesSearchTokens(indexed, "Bandung Yudi"), true);
  assert.equal(matchesSearchTokens(indexed, "exclusive premium"), true);
  assert.equal(matchesSearchTokens(indexed, "bandung done"), true);
  assert.equal(matchesSearchTokens(indexed, "BR-BDG-01 OUT-BDG-001"), true);
  assert.equal(matchesSearchTokens(indexed, "kontrak-dunia-bec.pdf"), true);
  assert.equal(matchesSearchTokens(indexed, "lampiran-spesifikasi.pdf"), true);

  // Excludes internal IDs and URL origins
  assert.equal(indexed.includes("mou-internal-999"), false);
  assert.equal(indexed.includes("outlet-internal-777"), false);
  assert.equal(indexed.includes("https://"), false);
});

test("extractMouSearchText handles missing optional branch/outlet/docPaths without throwing", () => {
  const minimalMou: MarcomMou = {
    id: "mou-min-1",
    branchId: "branch-1",
    outletId: null,
    outletName: "",
    partnerName: "Mitra Mandiri",
    mouType: "Compensation",
    submissionDate: null,
    startDate: null,
    endDate: null,
    status: "DRAFT",
    picName: "",
    picPhone: "",
    docPath: "—",
    compensationValue: 0,
    notes: "",
  };

  const indexed = extractMouSearchText(minimalMou);
  assert.equal(matchesSearchTokens(indexed, "mitra draft"), true);
  assert.equal(matchesSearchTokens(indexed, "mitra bandung"), false);
});
```

---

### 2.5 `src/components/views/shared/MarcomTableShell.tsx`

#### Current Code (Lines 35–37 & 184–191)
```tsx
import { cn } from "@/lib/utils";
import { extractSearchableText } from "./searchUtils";
import { CustomDropdown } from "@/components/ui/CustomDropdown";
```
```tsx
  // High-performance filter: matches against pre-computed text with zero string allocations or object traversal per keystroke
  const filteredData = useMemo(() => {
    const q = globalFilter.trim().toLowerCase();
    if (!q) return data;
    return searchIndex
      .filter((item) => item.text.includes(q))
      .map((item) => item.row);
  }, [searchIndex, globalFilter, data]);
```

#### Replacement Code
```tsx
import { cn } from "@/lib/utils";
import { extractSearchableText, tokenizeSearchQuery, matchesSearchTokens } from "./searchUtils";
import { CustomDropdown } from "@/components/ui/CustomDropdown";
```
```tsx
  // High-performance filter: matches against pre-computed text with zero string allocations or object traversal per keystroke
  const filteredData = useMemo(() => {
    const tokens = tokenizeSearchQuery(globalFilter);
    if (tokens.length === 0) return data;
    return searchIndex
      .filter((item) => matchesSearchTokens(item.text, tokens))
      .map((item) => item.row);
  }, [searchIndex, globalFilter, data]);
```

---

### 2.6 `src/components/views/PlacementsView/PlacementsView.tsx`

#### Current Code (Lines 18 & 87–90)
```tsx
import { extractPlacementSearchText, PLACEMENT_SEARCH_KEYS } from "./placementSearchHelpers";
```
```tsx
  const mapPlacements = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return q ? filteredPlacements.filter((p) => extractPlacementSearchText(p).includes(q)) : filteredPlacements;
  }, [filteredPlacements, searchTerm]);
```

#### Replacement Code
```tsx
import { matchesSearchTokens } from "@/components/views/shared/searchUtils";
import { extractPlacementSearchText, PLACEMENT_SEARCH_KEYS } from "./placementSearchHelpers";
```
```tsx
  const mapPlacements = useMemo(() => {
    return filteredPlacements.filter((p) =>
      matchesSearchTokens(extractPlacementSearchText(p), searchTerm)
    );
  }, [filteredPlacements, searchTerm]);
```

---

### 2.7 `src/components/views/MousView/MousView.tsx`

#### Current Code (Lines 14–16 & 270–276)
```tsx
import { buildMouColumns } from "./mouColumns";
import { MOU_SEARCH_KEYS } from "./mouSortingHelpers";
import { MouDetailDrawer } from "@/components/mous/MouDetailDrawer";
```
```tsx
        <MarcomTableShell
          noPadding
          hideHeader
          searchKeys={MOU_SEARCH_KEYS}
          data={filteredMous}
          columns={columns}
```

#### Replacement Code
```tsx
import { buildMouColumns } from "./mouColumns";
import { MOU_SEARCH_KEYS, extractMouSearchText } from "./mouSortingHelpers";
import { MouDetailDrawer } from "@/components/mous/MouDetailDrawer";
```
```tsx
        <MarcomTableShell
          noPadding
          hideHeader
          searchKeys={MOU_SEARCH_KEYS}
          getSearchableText={extractMouSearchText}
          data={filteredMous}
          columns={columns}
```

---

### 2.8 `src/components/views/MousView/MousHeader.tsx`

#### Current Code (Lines 129–135)
```tsx
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => onSearchChange(e.target.value)}
            placeholder="Cari partner, outlet, nomor MoU..."
            className="w-full pl-8 pr-8 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50/50 dark:bg-slate-800/50 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-1 focus:ring-fuchsia-500"
          />
```

#### Replacement Code
```tsx
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => onSearchChange(e.target.value)}
            placeholder="Cari partner, outlet, cabang, tipe, status, PIC..."
            className="w-full pl-8 pr-8 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50/50 dark:bg-slate-800/50 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-1 focus:ring-fuchsia-500"
          />
```

---

## 3. Do Not Touch List

| File / Area | Reason |
| :--- | :--- |
| `prisma/schema.prisma` | No DB schema changes required; all searchable fields already exist on `Mou`, `Branch`, and `Outlet`. |
| `src/types/index.ts` | `MarcomMou` already includes all target fields (`branch`, `outlet`, `docPath`, `docPaths`, etc.). |
| `src/app/api/marcom/mous/route.ts` | Out of scope per ADR-0111 Option B; `marcomDataStore.fetchMous()` loads MOUs and filters client-side. |
| `src/components/views/shared/searchUtils.ts` (`isIgnoredKey`, `isIgnoredValue`, `extractSearchableText`) | Keep existing ID/URL/timestamp filtering contracts intact (`searchUtils.test.ts` relies on exact output). |
| `src/components/views/shared/MarcomTableShell.tsx` JSX/sticky/header props | Existing layout & contract tests (`mouColumns.test.ts`, `placementsFilterLayout.test.ts`, `eventTableView.test.ts`, `customDropdownZIndex.test.ts`) inspect exact markup/props. |
| `src/lib/marcom/pipelineEngine.ts` (`filterPipelineRows`) | Separate Cockpit pipeline domain; explicitly out of scope. |

---

## 4. Numbered Execution Order

1. Add failing unit tests for `tokenizeSearchQuery` and `matchesSearchTokens` in `src/components/views/shared/searchUtils.test.ts`.
2. Implement `tokenizeSearchQuery` and `matchesSearchTokens` in `src/components/views/shared/searchUtils.ts`; run `npm test -- src/components/views/shared/searchUtils.test.ts`.
3. Add failing unit tests for expanded `MOU_SEARCH_KEYS` and `extractMouSearchText` in `src/components/views/MousView/mouSortingHelpers.test.ts`.
4. Update `MOU_SEARCH_KEYS` and add `extractMouSearchText` in `src/components/views/MousView/mouSortingHelpers.ts`; run `npm test -- src/components/views/MousView/mouSortingHelpers.test.ts`.
5. Update `src/components/views/shared/MarcomTableShell.tsx` to use `tokenizeSearchQuery` + `matchesSearchTokens`.
6. Update `src/components/views/PlacementsView/PlacementsView.tsx` `mapPlacements` to use `matchesSearchTokens`.
7. Wire `getSearchableText={extractMouSearchText}` in `src/components/views/MousView/MousView.tsx` and update placeholder in `src/components/views/MousView/MousHeader.tsx`.
8. Run all verification gates:
   - `npm run drift:check`
   - `npm run build:check`
   - `npm test`
9. Manually verify at `http://localhost:3000/?mode=marcom&view=mous`: `"Bandung"`, `"Bandung D"`, `"Bandung Dago"`, `"Yudi Bandung"`, `"Exclusive Premium"`, `"Bandung Done"`, and `"Clear search"`.
10. Update `docs/SESSION_STATE.md` and `CHANGELOG.md`, then commit using the plan's commit convention.

---

## 5. Acceptance Criteria Checklist

- [ ] `"Bandung D"` and `"Bandung Dago"` match MOUs whose Branch is `"Bandung Dago Raya"`.
- [ ] `"Yudi Bandung"` and `"Bandung Yudi"` match MOUs spanning `partnerName` (`"Yudi Purnomo"`) and `outletName`/`branch.name`.
- [ ] `"exclusive premium"` matches `mouType: "EXCLUSIVE_PREMIUM"`; `"bandung done"` matches `status: "DONE"` in Bandung.
- [ ] Branch codes (`BR-BDG-01`), outlet codes (`OUT-...`), and clean document filenames match without exposing internal IDs or HTTP/S3 URLs.
- [ ] Multi-word `AND` search works consistently across all 7 `MarcomTableShell` views and `PlacementsMapTab`.
- [ ] `npm run drift:check`, `npm run build:check`, and `npm test` all pass with 0 errors/failures.

