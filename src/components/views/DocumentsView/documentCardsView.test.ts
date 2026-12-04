import { describe, it } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

describe("DocumentCardsView skeleton, error, and RBAC invariants (ADR-0113)", () => {
  const docsDir = path.resolve(
    process.cwd(),
    "src/components/views/DocumentsView"
  );
  const cardsPath = path.join(docsDir, "DocumentCardsView.tsx");
  const viewPath = path.join(docsDir, "DocumentsView.tsx");

  it("exports DocumentCardsSkeleton with animate-pulse and 4-column responsive grid", () => {
    const cardsCode = fs.readFileSync(cardsPath, "utf-8");
    assert.ok(
      cardsCode.includes("export function DocumentCardsSkeleton"),
      "DocumentCardsView.tsx must export DocumentCardsSkeleton"
    );
    assert.ok(
      cardsCode.includes("animate-pulse"),
      "DocumentCardsSkeleton must use animate-pulse"
    );
    assert.ok(
      cardsCode.includes("grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4"),
      "DocumentCardsSkeleton must match DocumentCardsView responsive grid"
    );
  });

  it("evaluates isLoading before error before empty documents check", () => {
    const cardsCode = fs.readFileSync(cardsPath, "utf-8");
    const loadingIdx = cardsCode.indexOf("if (isLoading)");
    const errorIdx = cardsCode.indexOf("if (error)");
    const emptyIdx = cardsCode.indexOf("if (documents.length === 0)");

    assert.ok(loadingIdx !== -1, "DocumentCardsView must handle if (isLoading)");
    assert.ok(errorIdx !== -1, "DocumentCardsView must handle if (error)");
    assert.ok(emptyIdx !== -1, "DocumentCardsView must keep if (documents.length === 0)");
    assert.ok(
      loadingIdx < errorIdx && errorIdx < emptyIdx,
      "Render order must be isLoading -> error -> documents.length === 0"
    );
    assert.ok(
      cardsCode.includes("onRetry"),
      "DocumentCardsView error state must wire onRetry action"
    );
  });

  it("wires isLoading, error, onRetry, and canUpload guard in DocumentsView without changing Table spinner", () => {
    const viewCode = fs.readFileSync(viewPath, "utf-8");
    assert.ok(
      viewCode.includes("isLoading={isLoading}"),
      "DocumentsView must pass isLoading={isLoading} to DocumentCardsView"
    );
    assert.ok(
      viewCode.includes("error={error}"),
      "DocumentsView must pass error={error} to DocumentCardsView"
    );
    assert.ok(
      viewCode.includes("onRetry={fetchDocuments}"),
      "DocumentsView must pass onRetry={fetchDocuments} to DocumentCardsView"
    );
    assert.ok(
      viewCode.includes("canUpload ? () => setIsCreateModalOpen(true) : undefined"),
      "DocumentsView must gate empty-state upload CTA on canUpload"
    );
  });
});
