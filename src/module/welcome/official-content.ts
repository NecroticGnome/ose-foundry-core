/**
 * @file Necrotic Gnome's Foundry modules for the welcome screen. The local copy merges with
 * the copy on GitHub to show new content without needing a system release.
 */

export interface ContentEntry {
  name: string;
  description: string;
  img?: string; // relative to the assets folder
}

/** Section key -> module id -> entry. */
export type ContentListing = Record<string, Record<string, ContentEntry>>;

export interface ContentSection {
  key: string;
  entries: (ContentEntry & { id: string })[];
}

export const REMOTE_ASSETS = "https://raw.githubusercontent.com/NecroticGnome/ose-foundry-core/main/assets/";

/** Merge the local and remote listings. */
export const mergeListings = (
  local: ContentListing,
  remote: ContentListing | undefined,
  localBase: string,
  remoteBase: string,
): ContentSection[] => {
  const entries = (list: Record<string, ContentEntry>, base: string, skip: Record<string, ContentEntry> = {}) =>
    Object.entries(list)
      .filter(([id]) => !(id in skip))
      .map(([id, e]) => ({ ...e, id, img: e.img ? `${base}${e.img}` : undefined }));
  const keys = [...new Set([...Object.keys(local), ...Object.keys(remote ?? {})])];
  return keys.map((key) => ({
    key,
    entries: [...entries(local[key] ?? {}, localBase), ...entries(remote?.[key] ?? {}, remoteBase, local[key])],
  }));
};

/** Each module with it's installed and enabled state. */
export const withStatus = (sections: ContentSection[], getModule: (id: string) => { active?: boolean } | undefined) =>
  sections.map((s) => ({
    ...s,
    entries: s.entries.map((e) => {
      const mod = getModule(e.id);
      return { ...e, installed: !!mod, enabled: mod?.active === true };
    }),
  }));

/** Core Rules modules aren't meant to be enabled together. */
export const contentConflict = (coreIds: string[], enabled: Record<string, boolean>) =>
  coreIds.filter((id) => enabled[id]).length > 1;

/** Core Rules is a one-off choice: once a core module is enabled its section starts collapsed. */
export const isCollapsed = (section: { key: string; entries: { enabled: boolean }[] }) =>
  section.key === "Core" && section.entries.some((e) => e.enabled);
