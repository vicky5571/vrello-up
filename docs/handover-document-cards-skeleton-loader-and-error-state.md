# Handover: Document Cards Skeleton Loader, Error State Recovery, and Empty-State Upload CTA Guard

- **Date:** 2026-12-04
- **Status:** Planning Complete — Ready for Implementation
- **ADR:** [ADR-0113](adr/0113-document-cards-skeleton-loader-error-state-and-upload-cta-guard.md)
- **Spec:** [2026-12-04-document-cards-skeleton-loader-and-error-state-design.md](superpowers/specs/2026-12-04-document-cards-skeleton-loader-and-error-state-design.md)
- **Plan:** [2026-12-04-document-cards-skeleton-loader-and-error-state.md](superpowers/plans/2026-12-04-document-cards-skeleton-loader-and-error-state.md)

---

## 1. Exact File Paths & Purpose

| File Path | One-Line Purpose |
| :--- | :--- |
| `src/components/views/DocumentsView/documentCardsView.test.ts` | New invariant test suite verifying skeleton render order, error/retry panel, and `canUpload` gating. |
| `src/components/views/DocumentsView/DocumentCardsView.tsx` | Export `DocumentCardsSkeleton` and add `isLoading`, `error`, `onRetry` states before `documents.length === 0`. |
| `src/components/views/DocumentsView/DocumentsView.tsx` | Wire `isLoading`, `error`, `onRetry`, and `canUpload` empty-state guard into `<DocumentCardsView />`. |

---

## 2. Exact Code Changes

### 2.1 Create `src/components/views/DocumentsView/documentCardsView.test.ts`

```ts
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
```

---

### 2.2 Update `src/components/views/DocumentsView/DocumentCardsView.tsx`

#### A. Imports & Props (Current Lines 4–44)
```tsx
import {
  FileText,
  Table,
  Archive,
  Film,
  Image as ImageIcon,
  Copy,
  Edit2,
  Trash2,
  Building2,
  User,
  Calendar,
  Files,
  Plus,
} from "lucide-react";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import type { MarcomDocument, DocFileType } from "./DocumentsView";
import {
  getDocumentTypeMeta,
  formatFileSize,
} from "@/lib/marcom/documentWorkflow";
import { buildShareableDocumentUrl } from "@/lib/router/urlState";

interface DocumentCardsViewProps {
  documents: MarcomDocument[];
  onSelectDocument: (doc: MarcomDocument) => void;
  onEditDocument?: (doc: MarcomDocument) => void;
  onDeleteDocument: (id: string) => Promise<boolean>;
  onAddNewDocument?: () => void;
  canManage?: boolean;
}

export function DocumentCardsView({
  documents,
  onSelectDocument,
  onEditDocument,
  onDeleteDocument,
  onAddNewDocument,
  canManage = false,
}: DocumentCardsViewProps) {
```

#### Replacement Imports, Skeleton Component & Props
```tsx
import {
  FileText,
  Table,
  Archive,
  Film,
  Image as ImageIcon,
  Copy,
  Edit2,
  Trash2,
  Building2,
  User,
  Calendar,
  Files,
  Plus,
  AlertTriangle,
  RefreshCw,
} from "lucide-react";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import type { MarcomDocument, DocFileType } from "./DocumentsView";
import {
  getDocumentTypeMeta,
  formatFileSize,
} from "@/lib/marcom/documentWorkflow";
import { buildShareableDocumentUrl } from "@/lib/router/urlState";

export function DocumentCardsSkeleton({ count = 8 }: { count?: number }) {
  return (
    <div
      role="presentation"
      aria-hidden="true"
      className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4"
    >
      {Array.from({ length: count }).map((_, idx) => (
        <div
          key={idx}
          className={cn(
            "rounded-2xl bg-white dark:bg-[#18191B] border border-slate-200 dark:border-slate-800/80 p-4 shadow-2xs flex flex-col justify-between animate-pulse",
            idx >= 4 && "hidden sm:flex"
          )}
        >
          <div>
            {/* Card Header: Type Badge & Size */}
            <div className="flex items-center justify-between gap-2 mb-3">
              <div className="w-16 h-6 rounded-lg bg-slate-200 dark:bg-slate-800" />
              <div className="w-12 h-3.5 rounded bg-slate-200 dark:bg-slate-800" />
            </div>

            {/* Title & Category */}
            <div className="w-4/5 h-4 rounded bg-slate-200 dark:bg-slate-800" />
            <div className="mt-2 flex items-center gap-1.5">
              <div className="w-24 h-3 rounded bg-slate-200 dark:bg-slate-800" />
              <div className="w-10 h-3 rounded bg-slate-100 dark:bg-slate-800/60" />
            </div>

            {/* Description Lines */}
            <div className="mt-3 space-y-1.5">
              <div className="w-full h-3 rounded bg-slate-100 dark:bg-slate-800/60" />
              <div className="w-3/4 h-3 rounded bg-slate-100 dark:bg-slate-800/60" />
            </div>

            {/* Metadata Rows */}
            <div className="mt-3 pt-2.5 border-t border-slate-100 dark:border-slate-800/80 space-y-2">
              <div className="w-2/3 h-3 rounded bg-slate-100 dark:bg-slate-800/60" />
              <div className="w-1/2 h-3 rounded bg-slate-100 dark:bg-slate-800/60" />
              <div className="w-1/3 h-3 rounded bg-slate-100 dark:bg-slate-800/60" />
            </div>
          </div>

          {/* Card Footer Actions */}
          <div className="mt-4 pt-3 border-t border-slate-100 dark:border-slate-800/80 flex items-center justify-end gap-1.5">
            <div className="w-6 h-6 rounded-lg bg-slate-100 dark:bg-slate-800/60" />
            <div className="w-6 h-6 rounded-lg bg-slate-100 dark:bg-slate-800/60" />
          </div>
        </div>
      ))}
    </div>
  );
}

export interface DocumentCardsViewProps {
  documents: MarcomDocument[];
  isLoading?: boolean;
  error?: string | null;
  onRetry?: () => void;
  onSelectDocument: (doc: MarcomDocument) => void;
  onEditDocument?: (doc: MarcomDocument) => void;
  onDeleteDocument: (id: string) => Promise<boolean>;
  onAddNewDocument?: () => void;
  canManage?: boolean;
}

export function DocumentCardsView({
  documents,
  isLoading = false,
  error = null,
  onRetry,
  onSelectDocument,
  onEditDocument,
  onDeleteDocument,
  onAddNewDocument,
  canManage = false,
}: DocumentCardsViewProps) {
```

#### B. Render Precedence Before Empty Check (Current Lines 82–106)
```tsx
  if (documents.length === 0) {
    return (
      <div className="py-20 text-center rounded-2xl bg-white dark:bg-[#18191B] border border-slate-200 dark:border-slate-800 p-8 space-y-3">
        <Files className="w-10 h-10 mx-auto text-slate-300 dark:text-slate-600" />
        <div>
          <h3 className="text-sm font-bold text-slate-800 dark:text-slate-200">
            Tidak ada dokumen yang ditemukan
          </h3>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 max-w-sm mx-auto">
            Coba sesuaikan kata kunci pencarian, filter kategori, atau unggah dokumen aset baru.
          </p>
        </div>
        {onAddNewDocument && (
          <button
            type="button"
            onClick={onAddNewDocument}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl text-xs font-bold text-white bg-teal-600 hover:bg-teal-700 shadow-xs transition-colors cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Upload Dokumen Pertama</span>
          </button>
        )}
      </div>
    );
  }
```

#### Replacement (insert `isLoading` and `error` checks immediately before `if (documents.length === 0)`)
```tsx
  if (isLoading) {
    return <DocumentCardsSkeleton />;
  }

  if (error) {
    return (
      <div className="py-16 text-center rounded-2xl bg-white dark:bg-[#18191B] border border-rose-200 dark:border-rose-900/50 p-8 space-y-3">
        <AlertTriangle className="w-10 h-10 mx-auto text-rose-500" />
        <div>
          <h3 className="text-sm font-bold text-slate-800 dark:text-slate-200">
            Gagal memuat dokumen
          </h3>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 max-w-sm mx-auto">
            {error}
          </p>
        </div>
        {onRetry && (
          <button
            type="button"
            onClick={onRetry}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl text-xs font-bold text-white bg-rose-600 hover:bg-rose-700 shadow-xs transition-colors cursor-pointer"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>Coba Lagi</span>
          </button>
        )}
      </div>
    );
  }

  if (documents.length === 0) {
    return (
      <div className="py-20 text-center rounded-2xl bg-white dark:bg-[#18191B] border border-slate-200 dark:border-slate-800 p-8 space-y-3">
        <Files className="w-10 h-10 mx-auto text-slate-300 dark:text-slate-600" />
        <div>
          <h3 className="text-sm font-bold text-slate-800 dark:text-slate-200">
            Tidak ada dokumen yang ditemukan
          </h3>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 max-w-sm mx-auto">
            Coba sesuaikan kata kunci pencarian, filter kategori, atau unggah dokumen aset baru.
          </p>
        </div>
        {onAddNewDocument && (
          <button
            type="button"
            onClick={onAddNewDocument}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl text-xs font-bold text-white bg-teal-600 hover:bg-teal-700 shadow-xs transition-colors cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Upload Dokumen Pertama</span>
          </button>
        )}
      </div>
    );
  }
```

---

### 2.3 Update `src/components/views/DocumentsView/DocumentsView.tsx`

#### Current Code (Lines 393–404)
```tsx
      {/* Main Stage Content */}
      <div className="p-4 sm:p-6 flex-1">
        {viewMode === "cards" ? (
          <DocumentCardsView
            documents={filteredDocuments}
            onSelectDocument={handleSelectDrawerDoc}
            onEditDocument={handleSelectDrawerDoc}
            onDeleteDocument={deleteOne}
            onAddNewDocument={() => setIsCreateModalOpen(true)}
            canManage={canManage}
          />
        ) : (
```

#### Replacement Code
```tsx
      {/* Main Stage Content */}
      <div className="p-4 sm:p-6 flex-1">
        {viewMode === "cards" ? (
          <DocumentCardsView
            documents={filteredDocuments}
            isLoading={isLoading}
            error={error}
            onRetry={fetchDocuments}
            onSelectDocument={handleSelectDrawerDoc}
            onEditDocument={handleSelectDrawerDoc}
            onDeleteDocument={deleteOne}
            onAddNewDocument={canUpload ? () => setIsCreateModalOpen(true) : undefined}
            canManage={canManage}
          />
        ) : (
```

---

## 3. Do Not Touch List

| File / Area | Reason |
| :--- | :--- |
| `src/components/views/shared/MarcomTableShell.tsx` | User confirmed keeping the existing circular spinner in `Table` mode; shared across 7 views. |
| `src/components/views/DocumentsView/DocumentsHeader.tsx` | KPI skeleton (`KpiSummaryCards`) and responsive header are verified by `documentsHeaderResponsiveness.test.ts`. |
| `src/components/views/shared/KpiSummaryCards.tsx` | Existing `KpiSummaryCardsSkeleton` already works as intended. |
| `src/components/views/DocumentsView/DocumentDrawer.tsx` & `DocumentCreateModal.tsx` | Drawer/modal logic and `documentDrawer.test.ts` contracts are unrelated. |
| `src/components/views/DocumentsView/DocumentCardsView.tsx` (lines 108–224 card items) | Preserves `onSelectDocument`, `cursor-pointer`, and `buildShareableDocumentUrl` asserted by `documentDrawer.test.ts`. |

---

## 4. Numbered Execution Order

1. Create `src/components/views/DocumentsView/documentCardsView.test.ts` (TDD invariants).
2. Update `src/components/views/DocumentsView/DocumentCardsView.tsx` (`DocumentCardsSkeleton`, `isLoading`, `error`, `onRetry`).
3. Update `src/components/views/DocumentsView/DocumentsView.tsx` (wire `isLoading`, `error`, `onRetry`, and `canUpload` empty-state guard).
4. Run targeted tests:
   - `npm test -- src/components/views/DocumentsView/documentCardsView.test.ts src/components/views/DocumentsView/documentDrawer.test.ts src/components/views/DocumentsView/documentsHeaderResponsiveness.test.ts`
5. Run non-negotiable gates:
   - `npm run drift:check`
   - `npm run build:check`
   - `npm test`
6. Manually verify at `http://localhost:3000/?mode=marcom&view=documents` under Slow 3G throttling (Cards skeleton + KPI skeleton sync, error/Retry, Table circular spinner preserved, and `viewer` empty-state CTA hidden).
7. Update `docs/SESSION_STATE.md` and `CHANGELOG.md`, then commit using the plan's commit convention.

---

## 5. Acceptance Criteria Checklist

- [ ] `DocumentCardsView` displays `DocumentCardsSkeleton` while `isLoading === true` (no premature *"Tidak ada dokumen yang ditemukan"* flash).
- [ ] Error panel with `"Coba Lagi"` retry renders when `!isLoading && error` in Cards mode.
- [ ] `"+ Upload Dokumen Pertama"` only renders when `canUpload` (`can("UPLOAD_DOCUMENT")`) is `true`.
- [ ] `Table` mode continues using `MarcomTableShell`'s existing circular spinner.
- [ ] `npm run drift:check`, `npm run build:check`, and `npm test` all pass with 0 errors/failures.

