import { describe, it } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

describe("MoreAppsMenu & SettingsModal YAGNI Elimination (ADR-0031)", () => {
  const moreAppsMenuPath = path.resolve(
    process.cwd(),
    "src/components/modals/MoreAppsMenu.tsx"
  );
  const sidebarPath = path.resolve(
    process.cwd(),
    "src/components/layout/Sidebar.tsx"
  );
  const settingsModalPath = path.resolve(
    process.cwd(),
    "src/components/modals/SettingsModal.tsx"
  );

  const moreContent = fs.readFileSync(moreAppsMenuPath, "utf-8");
  const sidebarContent = fs.readFileSync(sidebarPath, "utf-8");

  it("does not render or reference the redundant Quick Views section", () => {
    assert.strictEqual(
      moreContent.includes("Quick Views"),
      false,
      "Expected MoreAppsMenu not to contain 'Quick Views' heading"
    );
    assert.strictEqual(
      moreContent.includes("handleLaunchView"),
      false,
      "Expected MoreAppsMenu not to define or call handleLaunchView"
    );
  });

  it("does not import unused Quick View icons or ViewMode type", () => {
    assert.strictEqual(
      moreContent.includes("ListIcon"),
      false,
      "Expected MoreAppsMenu not to import ListIcon"
    );
    assert.strictEqual(
      moreContent.includes("Kanban"),
      false,
      "Expected MoreAppsMenu not to import Kanban"
    );
    assert.strictEqual(
      moreContent.includes("ViewMode"),
      false,
      "Expected MoreAppsMenu not to import ViewMode"
    );
  });

  it("eliminates the redundant New Task action from MoreAppsMenu", () => {
    assert.strictEqual(
      moreContent.includes("New Task"),
      false,
      "Expected MoreAppsMenu not to contain 'New Task' button"
    );
    assert.strictEqual(
      moreContent.includes("setCreateTaskModalOpen"),
      false,
      "Expected MoreAppsMenu not to bind setCreateTaskModalOpen"
    );
  });

  it("integrates Backup & Data actions into MoreAppsMenu", () => {
    assert.ok(
      moreContent.includes("Export Backup (JSON)"),
      "Expected MoreAppsMenu to render 'Export Backup (JSON)'"
    );
    assert.ok(
      moreContent.includes("Import Backup (JSON)"),
      "Expected MoreAppsMenu to render 'Import Backup (JSON)'"
    );
    assert.ok(
      moreContent.includes("handleExportData"),
      "Expected MoreAppsMenu to define handleExportData"
    );
    assert.ok(
      moreContent.includes("handleImportFile"),
      "Expected MoreAppsMenu to define handleImportFile"
    );
    assert.ok(
      moreContent.includes("importBackup"),
      "Expected MoreAppsMenu to invoke importBackup"
    );
  });

  it("retains core system tools and eliminates dark mode toggle in MoreAppsMenu", () => {
    assert.ok(
      moreContent.includes("Command Palette"),
      "Expected MoreAppsMenu to retain Command Palette"
    );
    assert.strictEqual(
      moreContent.includes("Brain² AI Assistant"),
      false,
      "Expected MoreAppsMenu to omit Brain² AI Assistant per ADR-0056"
    );
    assert.strictEqual(
      moreContent.includes("Toggle"),
      false,
      "Expected MoreAppsMenu not to contain Toggle Light/Dark mode"
    );
    assert.strictEqual(
      moreContent.includes("next-themes"),
      false,
      "Expected MoreAppsMenu not to import next-themes"
    );
    assert.strictEqual(
      moreContent.includes("setTheme"),
      false,
      "Expected MoreAppsMenu not to call setTheme"
    );
  });

  it("completely eliminates SettingsModal file and references in Sidebar", () => {
    assert.strictEqual(
      fs.existsSync(settingsModalPath),
      false,
      "Expected SettingsModal.tsx to be deleted from disk"
    );
    assert.strictEqual(
      sidebarContent.includes("SettingsModal"),
      false,
      "Expected Sidebar.tsx not to import or render SettingsModal"
    );
    assert.strictEqual(
      sidebarContent.includes("isSettingsOpen"),
      false,
      "Expected Sidebar.tsx not to maintain isSettingsOpen state"
    );
  });

  it("integrates Export Center into Main Tools section (ADR-0033)", () => {
    assert.ok(
      moreContent.includes("Export Center"),
      "Expected MoreAppsMenu to render 'Export Center'"
    );
    assert.ok(
      moreContent.includes("FileSpreadsheet"),
      "Expected MoreAppsMenu to import FileSpreadsheet"
    );
    assert.ok(
      moreContent.includes("setExportCenterOpen"),
      "Expected MoreAppsMenu to ingest setExportCenterOpen"
    );
    assert.ok(
      moreContent.includes("setExportCenterOpen(true)"),
      "Expected MoreAppsMenu to dispatch setExportCenterOpen(true)"
    );
  });

  it("verifies ReportsHeader consolidates into Export Laporan PDF and removes redundant Export Center (ADR-0095)", () => {
    const reportsHeaderPath = path.resolve(
      process.cwd(),
      "src/components/views/ReportsView/ReportsHeader.tsx"
    );
    const reportsHeaderContent = fs.readFileSync(reportsHeaderPath, "utf-8");
    assert.ok(
      !reportsHeaderContent.includes("onOpenExportCenter"),
      "Expected ReportsHeader to remove redundant onOpenExportCenter prop"
    );
    assert.ok(
      !reportsHeaderContent.includes("<span>Export Center</span>"),
      "Expected ReportsHeader to remove duplicate Export Center button (retained in MoreAppsMenu)"
    );
    assert.ok(
      reportsHeaderContent.includes("Export Laporan PDF"),
      "Expected ReportsHeader to render Export Laporan PDF button"
    );
    assert.ok(
      !reportsHeaderContent.includes("1-Click Executive PDF"),
      "Expected ReportsHeader to remove obsolete 1-Click Executive PDF button"
    );
  });

  it("verifies TopNav does not render redundant Export Center button (ADR-0047)", () => {
    const topNavPath = path.resolve(
      process.cwd(),
      "src/components/layout/TopNav.tsx"
    );
    const topNavContent = fs.readFileSync(topNavPath, "utf-8");
    assert.strictEqual(
      topNavContent.includes('title="Export Center"'),
      false,
      "Expected TopNav not to render button with title='Export Center'"
    );
    assert.strictEqual(
      topNavContent.includes("setExportCenterOpen"),
      false,
      "Expected TopNav not to select setExportCenterOpen from store"
    );
  });

  it("places Status Guide ('?') trigger below Export Center invoking ProjectsStatusGuideStore (ADR-0115)", () => {
    const exportIdx = moreContent.indexOf("Export Center");
    const guideIdx = moreContent.indexOf("Status Guide");
    const backupIdx = moreContent.indexOf("Backup & Data");

    assert.ok(exportIdx !== -1 && guideIdx !== -1 && backupIdx !== -1);
    assert.ok(
      exportIdx < guideIdx && guideIdx < backupIdx,
      "Expected Status Guide button directly below Export Center and above Backup & Data"
    );
    assert.ok(
      moreContent.includes("useProjectsStatusGuideStore"),
      "Expected MoreAppsMenu to trigger useProjectsStatusGuideStore"
    );
  });
});
