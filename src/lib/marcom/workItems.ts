import type {
  MarcomWorkItemType,
  MarcomWorkItem,
  ProjectsColumn,
  PostStatus,
  EventStatus,
  PlacementStatus,
  WorkItemSubStatus,
} from "@/types";

export type { MarcomWorkItemType, MarcomWorkItem, ProjectsColumn, WorkItemSubStatus };

export const PROJECTS_COLUMN_ORDER: ProjectsColumn[] = [
  "To Do",
  "In Progress",
  "In Review",
  "Done",
  "Blocked",
  "Cancelled",
];

export const PROJECTS_COLUMN_ORDER_WITH_ARCHIVED: ProjectsColumn[] = [
  ...PROJECTS_COLUMN_ORDER,
  "Archived",
];

/** Maps legacy persisted `"REVISION_NEEDED"` strings to canonical `"REVISION"`. */
export function normalizeContentStatus(status: string): PostStatus | string {
  return status === "REVISION_NEEDED" ? "REVISION" : status;
}

export function getWorkItemColumn(item: MarcomWorkItem): ProjectsColumn {
  switch (item._type) {
    case "content":
      switch (normalizeContentStatus(item.status)) {
        case "DRAFT":     return "To Do";
        case "IN_REVIEW": return "In Review";
        case "REVISION":  return "In Progress";
        case "APPROVED":  return "In Review";
        case "SCHEDULED": return "In Review";
        case "PUBLISHED": return "Done";
        case "ARCHIVED":  return "Archived";
        default:          return "To Do";
      }
    case "event":
      switch (item.status) {
        case "UPCOMING":    return "To Do";
        case "ON_PROGRESS": return "In Progress";
        case "COMPLETED":   return "Done";
        case "CANCELLED":   return "Cancelled";
        default:            return "To Do";
      }
    case "placement":
      switch (item.status) {
        case "NOT_STARTED": return "To Do";
        case "ON_PROGRESS": return "In Progress";
        case "DONE":        return "Done";
        case "ISSUE":       return "Blocked";
        default:            return "To Do";
      }
  }
}

export function mapColumnToStatus(
  type: MarcomWorkItemType,
  column: ProjectsColumn,
): string | null {
  switch (type) {
    case "content":
      if (column === "To Do")       return "DRAFT";
      if (column === "In Progress") return "REVISION";
      if (column === "In Review")   return "IN_REVIEW";
      if (column === "Done")        return "PUBLISHED";
      if (column === "Archived")    return "ARCHIVED";
      return null;
    case "event":
      if (column === "To Do")       return "UPCOMING";
      if (column === "In Progress") return "ON_PROGRESS";
      if (column === "Done")        return "COMPLETED";
      if (column === "Cancelled")   return "CANCELLED";
      return null;
    case "placement":
      if (column === "To Do")       return "NOT_STARTED";
      if (column === "In Progress") return "ON_PROGRESS";
      if (column === "Done")        return "DONE";
      if (column === "Blocked")     return "ISSUE";
      return null;
  }
}

export const CONTENT_SUB_STATUS: Record<PostStatus, WorkItemSubStatus> = {
  DRAFT:     { label: "Draft",             color: "#64748B" },
  IN_REVIEW: { label: "Menunggu Review",   color: "#F59E0B" },
  REVISION:  { label: "Perlu Revisi",      color: "#EF4444" },
  APPROVED:  { label: "Approved",          color: "#3B82F6" },
  SCHEDULED: { label: "Terjadwal",         color: "#8B5CF6" },
  PUBLISHED: { label: "Published",         color: "#10B981" },
  ARCHIVED:  { label: "Arsip",             color: "#94A3B8" },
};

export const EVENT_SUB_STATUS: Record<EventStatus, WorkItemSubStatus> = {
  UPCOMING:    { label: "Akan Datang",        color: "#3B82F6" },
  ON_PROGRESS: { label: "Sedang Berlangsung", color: "#F59E0B" },
  COMPLETED:   { label: "Selesai",            color: "#10B981" },
  CANCELLED:   { label: "Dibatalkan",         color: "#EF4444" },
};

export const PLACEMENT_SUB_STATUS: Record<PlacementStatus, WorkItemSubStatus> = {
  NOT_STARTED: { label: "Belum Dipasang",  color: "#64748B" },
  ON_PROGRESS: { label: "Sedang Dipasang", color: "#F59E0B" },
  DONE:        { label: "Terpasang",       color: "#10B981" },
  ISSUE:       { label: "Ada Kendala",     color: "#EF4444" },
};

export function getWorkItemSubStatus(item: MarcomWorkItem): WorkItemSubStatus {
  switch (item._type) {
    case "content": {
      const normalized = normalizeContentStatus(item.status) as PostStatus;
      return CONTENT_SUB_STATUS[normalized] ?? { label: item.status, color: "#64748B" };
    }
    case "event":
      return EVENT_SUB_STATUS[item.status] ?? { label: item.status, color: "#64748B" };
    case "placement":
      return PLACEMENT_SUB_STATUS[item.status] ?? { label: item.status, color: "#64748B" };
  }
}

export const VALID_COLUMNS_BY_TYPE: Record<MarcomWorkItemType, ProjectsColumn[]> = {
  content:   ["To Do", "In Progress", "In Review", "Done", "Archived"],
  event:     ["To Do", "In Progress", "Done", "Cancelled"],
  placement: ["To Do", "In Progress", "Done", "Blocked"],
};

export function getWorkItemTitle(item: MarcomWorkItem): string {
  if (item._type === "content") return item.title;
  if (item._type === "event") return item.name;
  return `${item.material?.name ?? "Placement"} @ ${item.outlet?.name ?? ""}`;
}

export function getWorkItemDate(item: MarcomWorkItem): string | null | undefined {
  if (item._type === "content") return item.publishDate;
  if (item._type === "event") return item.startDate ?? item.date;
  return item.date;
}

export function getWorkItemPic(item: MarcomWorkItem): string | undefined {
  return item.picName ?? undefined;
}

/** Visual overlay metadata describing why a Kanban column is unavailable. */
export interface UnsupportedColumnInfo {
  column: ProjectsColumn;
  mode: "drag" | "filter";
  activeTypes: MarcomWorkItemType[];
  reasonText: string;
  supportedColumnsHint: ProjectsColumn[];
}

export const WORK_ITEM_TYPE_LABELS: Record<MarcomWorkItemType, string> = {
  content: "Content",
  event: "Event",
  placement: "Placement",
};

/**
 * Resolves active work-item types governing column compatibility.
 * Drag context takes precedence over type filters so dragging an item never
 * inherits unrelated filter restrictions.
 */
export function getEffectiveColumnTypes(
  activeItemType: MarcomWorkItemType | null,
  filterTypes: readonly MarcomWorkItemType[],
): MarcomWorkItemType[] {
  if (activeItemType !== null) {
    return [activeItemType];
  }
  return Array.from(new Set(filterTypes));
}

/** Returns true when empty ("All") or at least one active type supports the column. */
export function isColumnSupportedForTypes(
  column: ProjectsColumn,
  types: readonly MarcomWorkItemType[],
): boolean {
  if (types.length === 0) return true;
  return types.some((type) => VALID_COLUMNS_BY_TYPE[type].includes(column));
}

/**
 * Evaluates whether a Kanban column should display the unsupported-status overlay
 * under the current drag or filter context, returning localized hints or null.
 */
export function getUnsupportedColumnInfo(params: {
  column: ProjectsColumn;
  activeItemType: MarcomWorkItemType | null;
  filterTypes: readonly MarcomWorkItemType[];
  showArchived?: boolean;
}): UnsupportedColumnInfo | null {
  const { column, activeItemType, filterTypes, showArchived = false } = params;
  const effectiveTypes = getEffectiveColumnTypes(activeItemType, filterTypes);
  if (isColumnSupportedForTypes(column, effectiveTypes)) {
    return null;
  }

  const labels = effectiveTypes.map((type) => WORK_ITEM_TYPE_LABELS[type]);
  const subject =
    labels.length <= 1
      ? labels[0] ?? ""
      : `${labels.slice(0, -1).join(", ")} & ${labels[labels.length - 1]}`;

  const allowedSet = new Set<ProjectsColumn>();
  for (const type of effectiveTypes) {
    for (const validCol of VALID_COLUMNS_BY_TYPE[type]) {
      if (showArchived || validCol !== "Archived") {
        allowedSet.add(validCol);
      }
    }
  }

  const orderedHint = PROJECTS_COLUMN_ORDER_WITH_ARCHIVED.filter((c) =>
    allowedSet.has(c),
  );

  return {
    column,
    mode: activeItemType !== null ? "drag" : "filter",
    activeTypes: effectiveTypes,
    reasonText: `${subject} tidak memiliki status "${column}"`,
    supportedColumnsHint: orderedHint,
  };
}

export interface GuideStatusDetail {
  rawStatus: string;
  label: string;
  color: string;
  column: ProjectsColumn;
  isDefaultWriteTarget: boolean;
}

export interface CategoryGuideSummary {
  type: MarcomWorkItemType;
  label: string;
  supportedColumns: ProjectsColumn[];
  columnWriteStatusMap: Partial<Record<ProjectsColumn, string>>;
  statuses: GuideStatusDetail[];
  workflowNote?: string;
}

const SUB_STATUS_REGISTRY: Record<
  MarcomWorkItemType,
  Record<string, WorkItemSubStatus>
> = {
  content: CONTENT_SUB_STATUS,
  event: EVENT_SUB_STATUS,
  placement: PLACEMENT_SUB_STATUS,
};

/**
 * Builds the in-app Status Guide payload directly from live SSOT mappings so
 * UI documentation stays synchronized with DnD rules and List View statuses.
 */
export function getProjectsStatusGuideData(): CategoryGuideSummary[] {
  return (["content", "event", "placement"] as const).map((type) => {
    const supportedColumns = VALID_COLUMNS_BY_TYPE[type];
    const columnWriteStatusMap: Partial<Record<ProjectsColumn, string>> = {};
    for (const col of supportedColumns) {
      const mapped = mapColumnToStatus(type, col);
      if (mapped) columnWriteStatusMap[col] = mapped;
    }

    const statusMap = SUB_STATUS_REGISTRY[type];
    const statuses: GuideStatusDetail[] = Object.entries(statusMap).map(
      ([rawStatus, meta]) => {
        const column = getWorkItemColumn({
          _type: type,
          status: rawStatus,
        } as MarcomWorkItem);
        return {
          rawStatus,
          label: meta.label,
          color: meta.color,
          column,
          isDefaultWriteTarget: columnWriteStatusMap[column] === rawStatus,
        };
      },
    );

    const workflowNote =
      type === "content"
        ? 'Kolom "In Review" menggabungkan 3 status List/Table (Menunggu Review, Approved, Terjadwal). Menggeser kartu Content ke "In Progress" menetapkan status REVISION (Perlu Revisi); untuk mengubah ke Approved atau Terjadwal, gunakan tampilan List / Table.'
        : undefined;

    return {
      type,
      label: WORK_ITEM_TYPE_LABELS[type],
      supportedColumns,
      columnWriteStatusMap,
      statuses,
      workflowNote,
    };
  });
}
