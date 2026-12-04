import { describe, it, beforeEach } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { useProjectsStatusGuideStore } from "./useProjectsStatusGuideStore";

describe("Projects status guide store & UI invariants (ADR-0115)", () => {
  beforeEach(() => {
    useProjectsStatusGuideStore.setState({ isOpen: false, focusType: null });
  });

  it("opens, switches focusType, and resets state on close", () => {
    assert.equal(useProjectsStatusGuideStore.getState().isOpen, false);

    useProjectsStatusGuideStore.getState().openGuide("placement");
    assert.equal(useProjectsStatusGuideStore.getState().isOpen, true);
    assert.equal(useProjectsStatusGuideStore.getState().focusType, "placement");

    useProjectsStatusGuideStore.getState().setFocusType("content");
    assert.equal(useProjectsStatusGuideStore.getState().focusType, "content");

    useProjectsStatusGuideStore.getState().closeGuide();
    assert.equal(useProjectsStatusGuideStore.getState().isOpen, false);
    assert.equal(useProjectsStatusGuideStore.getState().focusType, null);
  });

  it("enforces modal accessibility, filter-only overlay CTA, and <= 250 LOC coordinators", () => {
    const projectsDir = path.resolve(
      process.cwd(),
      "src/components/views/ProjectsView",
    );
    const modalCode = fs.readFileSync(path.join(projectsDir, "ProjectsStatusGuideModal.tsx"), "utf-8");
    const boardViewCode = fs.readFileSync(path.join(projectsDir, "ProjectsBoardView.tsx"), "utf-8");
    const listViewCode = fs.readFileSync(path.join(projectsDir, "ProjectsListView.tsx"), "utf-8");
    const colCode = fs.readFileSync(path.join(projectsDir, "ProjectsBoardColumn.tsx"), "utf-8");

    assert.ok(modalCode.includes('role="dialog"') && modalCode.includes('aria-modal="true"'));
    assert.ok(colCode.includes('unsupportedInfo.mode === "filter"'));
    assert.ok(!colCode.includes("disabled:"));
    assert.ok(boardViewCode.split("\n").length <= 250);
    assert.ok(listViewCode.split("\n").length <= 250);
  });

  it("wires multi-surface guide triggers and REVISION_NEEDED normalization in list view", () => {
    const projectsDir = path.resolve(
      process.cwd(),
      "src/components/views/ProjectsView",
    );
    const cardCode = fs.readFileSync(path.join(projectsDir, "ProjectsWorkItemCard.tsx"), "utf-8");
    const boardHookCode = fs.readFileSync(path.join(projectsDir, "useProjectsBoard.ts"), "utf-8");
    const listHeaderCode = fs.readFileSync(path.join(projectsDir, "ProjectsListHeader.tsx"), "utf-8");
    const listRowCode = fs.readFileSync(path.join(projectsDir, "ProjectsListRow.tsx"), "utf-8");
    const listHookCode = fs.readFileSync(path.join(projectsDir, "useProjectsList.ts"), "utf-8");

    assert.ok(cardCode.includes("useProjectsStatusGuideStore"));
    assert.ok(boardHookCode.includes('label: "Panduan"'));
    assert.ok(listHeaderCode.includes("useProjectsStatusGuideStore"));
    assert.ok(listRowCode.includes("useProjectsStatusGuideStore"));
    assert.ok(listHookCode.includes("normalizeContentStatus(item.status)"));
  });

  it("mounts ProjectsStatusGuideModal globally in page.tsx without per-view duplicate mounts", () => {
    const projectsDir = path.resolve(
      process.cwd(),
      "src/components/views/ProjectsView",
    );
    const pageCode = fs.readFileSync(path.resolve(process.cwd(), "src/app/page.tsx"), "utf-8");
    const boardViewCode = fs.readFileSync(path.join(projectsDir, "ProjectsBoardView.tsx"), "utf-8");
    const listViewCode = fs.readFileSync(path.join(projectsDir, "ProjectsListView.tsx"), "utf-8");

    assert.ok(
      pageCode.includes("ProjectsStatusGuideModal"),
      "WorkspacePage must mount ProjectsStatusGuideModal globally",
    );
    assert.ok(
      !boardViewCode.includes("<ProjectsStatusGuideModal"),
      "ProjectsBoardView should rely on global mount in page.tsx",
    );
    assert.ok(
      !listViewCode.includes("<ProjectsStatusGuideModal"),
      "ProjectsListView should rely on global mount in page.tsx",
    );
    assert.ok(pageCode.split("\n").length <= 250);
  });
});
