// The sidebar: projects, and spaces that belong to none.

import { div, svg } from "gpui-kit";
import { v_flex, h_flex } from "gpui-base";
import { spaces, panes, run, theme, layout, pickFolder, nextCommand, checking, notify } from "herdr";
import { load, save, stale, place, inside, trim, tilde } from "./store.js";
import { openMenu, addProjectAt } from "./dialogs.js";

const ICON = (name) => `mods/workspace-chrome/${name}.svg`;
const MARK = ["#22a99a", "#e3814f", "#5b8def", "#8b7cf6", "#3fae6a", "#d9649a"];
const RAIL = 160;

function find(node, id) {
  if (node?.id === id) return node;
  for (const child of node?.children ?? []) {
    const found = find(child, id);
    if (found) return found;
  }
  return null;
}

const hash = (s) => [...s].reduce((h, c) => (Math.imul(h, 31) + c.codePointAt(0)) | 0, 7);
export const colorOf = (project) => MARK[Math.abs(hash(project.id)) % MARK.length];

export function avatar(project, size = 18) {
  return h_flex().size(size).flex_none().rounded(5).bg(colorOf(project)).items_center().justify_center()
    .text_size(size * 0.58).font_bold().text_color("#ffffff").child([...project.name][0]?.toUpperCase() ?? "?");
}

// What agents are doing, in the space of a glyph.
function statusMark(t, status) {
  if (status === "working") return svg(ICON("spinner")).size(11).flex_none().text_color(t.working).spin(900);
  if (status === "blocked" || status === "done") return div().size(7).mx(2).flex_none().rounded(4).bg(t[status]);
  return div().size(11).flex_none();
}

// The project a folder is in: the deepest project folder holding it.
function projectAt(d, at) {
  return d.projects.filter((p) => inside(at, p.folder)).sort((a, b) => b.folder.length - a.folder.length)[0] ?? null;
}

// Shows a project: its space, or a new one in its folder (which it takes back).
export function showProject(project) {
  if (project.space && spaces().some((s) => s.id === project.space)) run("space.select", { id: project.space });
  else run("space.new", { folder: project.folder, name: project.name, machine: "" });
}

export class Sidebar {
  init(cx) {
    if (checking()) return;
    cx.timer.every(700, () => this.sync());
    this.sync();
    cx.spawn(async (cx) => {
      for (;;) {
        const c = await nextCommand();
        if (c === "next" || c === "next-task") this.step(1);
        else if (c === "prev" || c === "prev-task") this.step(-1);
        else if (c === "add-project") this.addProject(cx);
        cx.notify();
      }
    });
  }

  // Ties spaces to projects: a project without a space takes one that is open
  // in its folder.
  sync() {
    const d = load();
    const sp = spaces().filter((s) => !s.machine);
    const ps = panes();
    const alive = new Set(sp.map((s) => s.id));
    let changed = false;

    for (const p of d.projects) if (p.space && !alive.has(p.space)) { p.space = null; changed = true; }
    const gone = d.gone.filter((id) => alive.has(id));
    if (gone.length !== d.gone.length) { d.gone = gone; changed = true; }

    const taken = new Set([...d.projects.map((p) => p.space).filter(Boolean), ...gone]);
    for (const s of sp) {
      if (taken.has(s.id)) continue;
      const p = projectAt(d, s.folder) ?? projectAt(d, place(s, ps));
      if (!p || p.space) continue;
      p.space = s.id;
      taken.add(s.id);
      changed = true;
    }
    if (changed || stale()) save(d);
  }

  // The next or previous project (or other space), top to bottom, wrapping around.
  step(by) {
    const d = load();
    const sp = spaces().filter((s) => !s.machine);
    const claimed = new Set(d.projects.map((p) => p.space).filter(Boolean));
    const list = [
      ...d.projects.map((p) => ({ space: p.space, go: () => showProject(p) })),
      ...sp.filter((s) => !claimed.has(s.id)).map((s) => ({ space: s.id, go: () => run("space.select", { id: s.id }) })),
    ];
    if (!list.length) return run(by > 0 ? "space.next" : "space.prev");
    const active = sp.find((s) => s.active)?.id;
    const at = list.findIndex((e) => e.space && e.space === active);
    const from = at < 0 && by < 0 ? 0 : at;
    list[(from + by + list.length) % list.length].go();
  }

  addProject(cx) {
    cx.spawn(async (cx) => {
      const picked = await pickFolder({ prompt: "Choose a project folder" });
      if (!picked) return;
      const { project, added } = addProjectAt(trim(picked));
      if (added) notify({ title: `Added ${project.name}`, body: tilde(project.folder), level: "success", timeout: 3000 });
      this.sync();
      showProject(load().projects.find((p) => p.id === project.id) ?? project);
      cx.notify();
    });
  }

  newTab(project) {
    if (project.space && spaces().some((s) => s.id === project.space)) run("tab.new", { space: project.space });
    else showProject(project);
  }

  projectRow(project, s, t) {
    const on = !!s?.active;
    const live = !!s;
    return h_flex().id(`pj-${project.id}`).h(32).flex_none().pl(8).pr(4).gap(8).items_center().rounded(8)
      .when(on, (el) => el.bg(t.selected))
      .when(!on, (el) => el.hover((st) => st.bg(t.hover)))
      .on_click(() => showProject(project))
      .on_mouse_down("right", (_e, cx) => { cx.stop_propagation(); openMenu("project", project.id); })
      .tooltip(live ? tilde(project.folder) : `${tilde(project.folder)} · closed, click to open`)
      .child(avatar(project))
      .child(div().flex_1().min_w(0).truncate().font_medium().text_color(on ? t.foreground : live ? t.muted : t.dim)
        .when(!live, (el) => el.italic()).child(project.name))
      .child(statusMark(t, s?.status))
      .child(div().id(`pj-new-${project.id}`).size(22).flex_none().flex().items_center().justify_center().rounded(5).text_color(t.dim)
        .hover((st) => st.bg(t.hover).text_color(t.foreground))
        .tooltip(live ? "New tab" : "Open")
        .on_click((_e, cx) => { cx.stop_propagation(); this.newTab(project); })
        .child(svg(ICON("plus")).size(12)));
  }

  otherRow(s, t) {
    return h_flex().id(`sp-${s.id}`).h(28).flex_none().pl(12).pr(8).gap(8).items_center().rounded(7)
      .when(s.active, (el) => el.bg(t.selected))
      .when(!s.active, (el) => el.hover((st) => st.bg(t.hover)))
      .on_click(() => run("space.select", { id: s.id }))
      .on_mouse_down("right", (_e, cx) => { cx.stop_propagation(); openMenu("space", s.id); })
      .child(svg(ICON("terminal")).size(12).flex_none().text_color(t.dim))
      .child(div().flex_1().min_w(0).truncate().text_color(s.active ? t.foreground : t.muted).child(s.name))
      .child(statusMark(t, s.status));
  }

  rail(d, byId, others, t) {
    const cell = (el) => h_flex().flex_none().justify_center().child(el);
    return v_flex().size_full().bg(t.chrome).pt(6).gap(4)
      .child(cell(div().id("pj-add").size(28).flex().items_center().justify_center().rounded(6).text_color(t.dim)
        .hover((s) => s.bg(t.hover).text_color(t.foreground)).tooltip("Add project")
        .on_click((_e, cx) => this.addProject(cx)).child(svg(ICON("folder-plus")).size(14))))
      .children(d.projects.map((p) => {
        const s = byId.get(p.space);
        const status = s?.status;
        return cell(div().id(`pj-${p.id}`).relative().size(32).flex().items_center().justify_center().rounded(7)
          .when(!!s?.active, (el) => el.bg(t.selected)).hover((st) => st.bg(t.hover))
          .when(!s, (el) => el.opacity(0.55))
          .tooltip(p.name).on_click(() => showProject(p))
          .on_mouse_down("right", (_e, cx) => { cx.stop_propagation(); openMenu("project", p.id); })
          .child(avatar(p, 20))
          .when(status === "blocked" || status === "done", (el) => el.child(div().absolute().right(3).top(3).size(7).rounded(4).bg(t[status]))));
      }))
      .when(others.length > 0, (el) => el.child(cell(div().mx(8).my(4).h(1).w(24).bg(t.border))))
      .children(others.map((s) => cell(div().id(`sp-${s.id}`).size(28).flex().items_center().justify_center().rounded(6)
        .when(s.active, (el) => el.bg(t.selected)).hover((st) => st.bg(t.hover)).tooltip(s.name)
        .on_click(() => run("space.select", { id: s.id }))
        .child(svg(ICON("terminal")).size(13).text_color(t.muted)))));
  }

  render(cx) {
    const t = theme();
    const d = load();
    const sp = spaces().filter((s) => !s.machine);
    const byId = new Map(sp.map((s) => [s.id, s]));
    const claimed = new Set(d.projects.map((p) => p.space).filter(Boolean));
    const ps = panes();
    // A space opening in a project's folder waits for the next sync rather than flash under Other.
    const waiting = (s) => { const p = projectAt(d, s.folder) ?? projectAt(d, place(s, ps)); return !!p && !p.space; };
    const others = sp.filter((s) => !claimed.has(s.id) && !waiting(s));
    const narrow = (find(layout(), "sidebar")?.size?.px ?? Infinity) < RAIL;
    if (narrow) return this.rail(d, byId, others, t);

    const rows = [];
    rows.push(...d.projects.map((p) => this.projectRow(p, byId.get(p.space), t)));
    if (!d.projects.length) rows.push(v_flex().id("pj-first").mx(4).my(4).p(10).gap(4).flex_none().rounded(8).border_1().border_color(t.border)
      .text_size(12).text_color(t.muted).hover((s) => s.bg(t.hover)).on_click((_e, cx) => this.addProject(cx))
      .child(h_flex().gap(7).items_center().text_color(t.foreground).child(svg(ICON("folder-plus")).size(13)).child("Add a project"))
      .child(div().text_color(t.dim).child("Pick a folder to open as a project.")));
    if (others.length) {
      rows.push(h_flex().h(26).mt(6).flex_none().px(8).items_center().text_size(11).text_color(t.dim).child("Other spaces"));
      rows.push(...others.map((s) => this.otherRow(s, t)));
    }

    return v_flex().size_full().min_h(0).bg(t.chrome).text_size(13)
      .child(h_flex().h(31).flex_none().pl(16).pr(10).items_center().justify_between().text_size(11.5).text_color(t.dim)
        .child("Projects")
        .child(div().id("pj-add").size(26).flex_none().flex().items_center().justify_center().rounded(6)
          .hover((s) => s.bg(t.hover).text_color(t.foreground)).tooltip("Add project")
          .on_click((_e, cx) => this.addProject(cx)).child(svg(ICON("folder-plus")).size(14))))
      .child(v_flex().flex_1().min_h(0).px(8).pb(14).overflow_y_scrollbar().children(rows));
  }
}
