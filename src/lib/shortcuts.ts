export interface TrainerShortcut {
  keys: string;
  description: string;
}

export const TRAINER_SHORTCUTS: readonly TrainerShortcut[] = [
  { keys: "n", description: "Next scenario (on feedback step)" },
  { keys: "?", description: "Open or close keyboard shortcuts" },
  { keys: "Esc", description: "Close this dialog" },
];

export function isTypingTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  const tag = target.tagName;
  if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return true;
  return target.isContentEditable;
}

export type TrainerShortcutAction = "next" | "open-help" | "close-help" | null;

export function resolveTrainerShortcut(
  event: {
    key: string;
    ctrlKey?: boolean;
    metaKey?: boolean;
    altKey?: boolean;
    defaultPrevented?: boolean;
    target: EventTarget | null;
  },
  state: { helpOpen: boolean; canNext: boolean },
): TrainerShortcutAction {
  if (event.defaultPrevented || event.ctrlKey || event.metaKey || event.altKey) {
    return null;
  }
  if (event.key === "Escape") {
    return state.helpOpen ? "close-help" : null;
  }
  if (isTypingTarget(event.target)) {
    return null;
  }
  if (event.key === "?") {
    return state.helpOpen ? "close-help" : "open-help";
  }
  if (state.helpOpen) {
    return null;
  }
  if ((event.key === "n" || event.key === "N") && state.canNext) {
    return "next";
  }
  return null;
}
