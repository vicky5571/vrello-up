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
