import { describe, it } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import {
  BRANCH_STATUS_OPTIONS,
  CUSTOM_REGION_SENTINEL,
  BranchSaveError,
  buildRegionDropdownOptions,
  normalizeBranchPayload,
  validateBranchForm,
} from "./branchFormHelpers";

describe("branchFormHelpers", () => {
  it("exposes all valid BranchStatus options", () => {
    assert.deepEqual(
      BRANCH_STATUS_OPTIONS.map((o) => o.value),
      ["PENDING", "ON_PROGRESS", "DONE"]
    );
  });

  it("buildRegionDropdownOptions merges custom currentRegion, deduplicates, sorts, and appends sentinel", () => {
    const options = buildRegionDropdownOptions(
      ["West Java", "DKI Jakarta", "West Java "],
      "Sumatera Utara"
    );
    assert.deepEqual(
      options.map((o) => o.value),
      ["DKI Jakarta", "Sumatera Utara", "West Java", CUSTOM_REGION_SENTINEL]
    );
  });

  it("normalizeBranchPayload trims all strings, uppercases code, and defaults status", () => {
    const normalized = normalizeBranchPayload({
      code: "  br-jkt-01  ",
      name: "  Jakarta Pusat Hub ",
      region: " DKI Jakarta ",
      city: " Jakarta Pusat ",
      picName: " Budi ",
      picPhone: " 08123456 ",
      address: " Jl. Sudirman ",
    });
    assert.deepEqual(normalized, {
      code: "BR-JKT-01",
      name: "Jakarta Pusat Hub",
      region: "DKI Jakarta",
      city: "Jakarta Pusat",
      status: "PENDING",
      picName: "Budi",
      picPhone: "08123456",
      address: "Jl. Sudirman",
    });
  });

  it("validateBranchForm rejects whitespace-only required fields and sentinel region", () => {
    const res = validateBranchForm({
      code: "   ",
      name: "",
      region: CUSTOM_REGION_SENTINEL,
      city: "  ",
    });
    assert.equal(res.isValid, false);
    assert.ok(res.errors.code);
    assert.ok(res.errors.name);
    assert.ok(res.errors.region);
    assert.ok(res.errors.city);
  });

  it("validateBranchForm passes when required fields have non-whitespace values", () => {
    const res = validateBranchForm({
      code: "br-bdg-01",
      name: "Bandung Hub",
      region: "West Java",
      city: "Bandung",
    });
    assert.equal(res.isValid, true);
    assert.deepEqual(res.errors, {});
  });

  it("BranchSaveError carries HTTP status code", () => {
    const err = new BranchSaveError("Branch code already exists", 409);
    assert.equal(err.status, 409);
    assert.equal(err.message, "Branch code already exists");
  });
});

describe("BranchesView RBAC & BranchFormModal UX invariants", () => {
  const viewPath = path.resolve(
    process.cwd(),
    "src/components/views/BranchesView/BranchesView.tsx"
  );
  const modalPath = path.resolve(
    process.cwd(),
    "src/components/views/BranchesView/BranchFormModal.tsx"
  );

  it("gates canAddBranch strictly on MANAGE_MASTER_DATA (canManage) without role !== 'viewer'", () => {
    const viewCode = fs.readFileSync(viewPath, "utf-8");
    assert.ok(
      viewCode.includes("const canAddBranch = canManage;"),
      "BranchesView must gate canAddBranch strictly on canManage"
    );
    assert.equal(
      viewCode.includes('role !== "viewer"'),
      false,
      "BranchesView must not allow non-admin roles via role !== 'viewer'"
    );
  });

  it("enforces responsive mobile grids, CustomDropdown, a11y, and double-submit guards in BranchFormModal", () => {
    const modalCode = fs.readFileSync(modalPath, "utf-8");
    assert.ok(modalCode.includes("grid-cols-1 sm:grid-cols-2"));
    assert.ok(modalCode.includes("grid-cols-1 sm:grid-cols-3"));
    assert.ok(modalCode.includes("max-h-[90dvh]"));
    assert.ok(modalCode.includes("CustomDropdown"));
    assert.ok(modalCode.includes('role="dialog"'));
    assert.ok(modalCode.includes('aria-modal="true"'));
    assert.ok(modalCode.includes("hidden sm:inline"));
    assert.ok(modalCode.includes("whitespace-nowrap"));
    assert.ok(modalCode.includes('type="tel"'));
    assert.ok(modalCode.includes("if (isSaving) return;"));
  });
});
