import { describe, it } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

describe("Projects Kanban unsupported column overlay & collision invariants (ADR-0114)", () => {
  const projectsDir = path.resolve(
    process.cwd(),
    "src/components/views/ProjectsView",
  );
  const hookCode = fs.readFileSync(path.join(projectsDir, "useProjectsBoard.ts"), "utf-8");
  const colCode = fs.readFileSync(path.join(projectsDir, "ProjectsBoardColumn.tsx"), "utf-8");
  const viewCode = fs.readFileSync(path.join(projectsDir, "ProjectsBoardView.tsx"), "utf-8");

  it("keeps useDroppable enabled and overlay non-blocking so closestCenter cannot spill drops", () => {
    assert.ok(
      colCode.includes("useDroppable({\n    id: column,\n  })"),
      "ProjectsBoardColumn must keep useDroppable({ id: column }) without disabled: true",
    );
    assert.ok(
      !colCode.includes("disabled:"),
      "ProjectsBoardColumn must NOT pass disabled to useDroppable",
    );
    assert.ok(
      colCode.includes("pointer-events-none"),
      "Unsupported overlay must use pointer-events-none",
    );
    assert.ok(
      colCode.includes("unsupported-column-overlay-${column}"),
      "ProjectsBoardColumn must expose deterministic data-testid for unsupported overlay",
    );
  });

  it("suppresses positive blue ring, empty drop hint, and DropLineIndicator on unsupported columns", () => {
    assert.ok(
      colCode.includes("isOver && !unsupportedInfo"),
      "Blue isOver highlight must be suppressed when unsupportedInfo is active",
    );
    assert.ok(
      colCode.includes("isOver && Boolean(unsupportedInfo)"),
      "Amber warning highlight must be gated on isOver && unsupportedInfo",
    );
    assert.ok(
      colCode.includes("items.length === 0 && !unsupportedInfo"),
      "Empty column drop prompt must be hidden when unsupported overlay is active",
    );
    assert.ok(
      hookCode.includes("isColumnSupportedForTypes(targetColumn, [activeItemData._type])"),
      "useProjectsBoard handleDragOver must guard against unsupported target columns",
    );
  });

  it("exposes activeFilterTypes and handleDragCancel and wires them cleanly under 250 LOC", () => {
    assert.ok(
      hookCode.includes("activeFilterTypes: projectsFilters.types"),
      "useProjectsBoard must expose activeFilterTypes",
    );
    assert.ok(
      hookCode.includes("handleDragCancel"),
      "useProjectsBoard must define and export handleDragCancel",
    );
    assert.ok(
      hookCode.includes("if (!newStatus)"),
      "moveToColumn runtime status guard must remain intact",
    );
    assert.ok(
      viewCode.includes("onDragCancel={handleDragCancel}"),
      "ProjectsBoardView DndContext must wire onDragCancel={handleDragCancel}",
    );
    assert.ok(
      viewCode.includes("getUnsupportedColumnInfo"),
      "ProjectsBoardView must compute unsupportedInfo per column via getUnsupportedColumnInfo",
    );
    const viewLoc = viewCode.split("\n").length;
    assert.ok(
      viewLoc <= 250,
      `ProjectsBoardView.tsx must stay <= 250 LOC (actual: ${viewLoc})`,
    );
  });
});
