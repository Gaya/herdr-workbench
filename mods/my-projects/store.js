// Projects, kept in shared state so the sidebar and its dialogs (other copies
// of this mod, with other props) see the same list.
//
//   projects: [{ id, name, folder, space }]
//             space: the Herdr space showing it (null while closed)
//   gone:     spaces of removed projects, closing: not to be taken in again

import { shared, setShared, home } from "herdr";

export const KEY = "workbench.projects";

export function load() {
  const d = shared(KEY);
  const projects = (Array.isArray(d?.projects) ? d.projects : []).map((p) => ({ ...p }));
  // Older data kept tasks under projects: a project takes its latest open task's space.
  if (Array.isArray(d?.tasks)) {
    for (const p of projects) {
      if (p.space !== undefined) continue;
      const pick = d.tasks.filter((t) => t.project === p.id && t.space).sort((a, b) => (b.at ?? 0) - (a.at ?? 0))[0];
      p.space = pick?.space ?? null;
    }
  }
  for (const p of projects) { p.space ??= null; delete p.common; }
  return { projects, gone: Array.isArray(d?.gone) ? [...d.gone] : [] };
}

// The stored data still has the older shape (with tasks).
export const stale = () => Array.isArray(shared(KEY)?.tasks);

export function save(d) {
  setShared(KEY, { projects: d.projects, gone: d.gone });
}

export const uid = (prefix) => `${prefix}${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}`;

export const trim = (path) => (path ?? "").replace(/\/+$/, "") || "/";
export const base = (path) => trim(path).split("/").pop();
export const inside = (p, dir) => !!p && !!dir && (trim(p) === trim(dir) || p.startsWith(trim(dir) + "/"));
export const tilde = (path) => {
  const h = home();
  return path && h && inside(path, h) ? `~${path.slice(trim(h).length)}` : path;
};

// Where a space is now: its first terminal's live folder, else where it was made.
export function place(s, ps) {
  const tabs = new Set((s.tabs ?? []).map((c) => c.id));
  return ps.find((p) => tabs.has(p.tab) && p.cwd)?.cwd || s.folder || null;
}
