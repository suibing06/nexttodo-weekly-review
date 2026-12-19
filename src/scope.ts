// Options for the scope <nt-select>. Pure logic: no DOM, no `nt`, safe to unit test.
//
// <nt-select> hands its <option>s to `nt.ui.choose`, and the host refuses a list with an empty or
// duplicate value, a label over 100 characters, or more than 100 items. An empty value for
// "所有事项" made opening the dropdown reject, and an uncaught rejection shows “插件出错”.

/** Value standing for "所有事项"; never a folder id (those are UUIDs). */
export const ALL_SCOPE = "__all__";

/** `nt.ui.choose` takes at most this many options. */
export const MAX_CHOOSE_OPTIONS = 100;
const MAX_VALUE = 200;
const MAX_LABEL = 100;

export type ScopeChoice = { value: string; label: string };
export type ScopeFolder = { id: string; name?: string | null };

/** Host counts code points for labels, not UTF-16 units. */
const clip = (s: string, max: number): string => [...s].slice(0, max).join("");

/**
 * The select's options: "all tasks" first, then folders that the host will accept. Keeps the already
 * chosen folder listed even past the cap; every value is non-empty and unique, labels 1–100 chars.
 */
export function scopeChoices(
  folders: readonly ScopeFolder[],
  allLabel: string,
  selectedId: string | null = null,
): ScopeChoice[] {
  const usable = folders.filter(
    (f): f is ScopeFolder & { id: string } =>
      typeof f.id === "string" && f.id.length > 0 && f.id.length <= MAX_VALUE && f.id !== ALL_SCOPE,
  );
  const room = MAX_CHOOSE_OPTIONS - 1;
  let picked = usable.slice(0, room);
  if (selectedId && selectedId !== ALL_SCOPE && !picked.some((f) => f.id === selectedId)) {
    const chosen = usable.find((f) => f.id === selectedId);
    if (chosen) picked = [...usable.slice(0, room - 1), chosen];
  }
  const all: ScopeChoice = { value: ALL_SCOPE, label: clip(allLabel.trim() || ALL_SCOPE, MAX_LABEL) };
  return [
    all,
    ...picked.map((f) => ({
      value: f.id,
      label: clip((f.name ?? "").trim() || f.id, MAX_LABEL),
    })),
  ];
}

/** Select value → config's `scopeFolderId` (`null` for all tasks). */
export function scopeValueToFolderId(value: string): string | null {
  return value && value !== ALL_SCOPE ? value : null;
}

/** Config's `scopeFolderId` → select value. */
export function folderIdToScopeValue(id: string | null | undefined): string {
  return id && id !== ALL_SCOPE ? id : ALL_SCOPE;
}
