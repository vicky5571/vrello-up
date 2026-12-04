import test from "node:test";
import assert from "node:assert/strict";
import {
  compareMouStatus,
  MOU_STATUS_ORDER,
  MOU_SEARCH_KEYS,
  extractMouSearchText,
} from "./mouSortingHelpers";
import { matchesSearchTokens } from "../shared/searchUtils";
import type { MouStatus, MarcomMou } from "@/types";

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
