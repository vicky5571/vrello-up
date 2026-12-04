import { create } from "zustand";
import type { MarcomWorkItemType } from "@/types";

interface ProjectsStatusGuideState {
  isOpen: boolean;
  focusType: MarcomWorkItemType | null;
  openGuide: (focusType?: MarcomWorkItemType | null) => void;
  setFocusType: (focusType: MarcomWorkItemType | null) => void;
  closeGuide: () => void;
}

/** Ephemeral UI store managing the centered Projects Kanban & List status guide dialog. */
export const useProjectsStatusGuideStore = create<ProjectsStatusGuideState>((set) => ({
  isOpen: false,
  focusType: null,
  openGuide: (focusType = null) => set({ isOpen: true, focusType }),
  setFocusType: (focusType) => set({ focusType }),
  closeGuide: () => set({ isOpen: false, focusType: null }),
}));
