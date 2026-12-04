// The menus and dialogs the sidebar opens: other copies of this mod.

import { div, svg } from "gpui-kit";
import { v_flex, h_flex, InputState, Input } from "gpui-base";
import { run, props, openOverlay, closeOverlay, theme, spaces, panes, exec, notify } from "herdr";
import { load, save, uid, place, trim, base, tilde } from "./store.js";

const MOD = "my-projects";
const ICON = (name) => `mods/workspace-chrome/${name}.svg`;

export const openMenu = (kind, id) =>
  openOverlay({ mod: MOD, kind: "popup", width: 220, height: 240, props: { view: "menu", kind, id } });
export const openRename = (kind, id) =>
  openOverlay({ mod: MOD, kind: "dialog", width: 420, height: 190, props: { view: "rename", kind, id } });
export const openRemoveProject = (id) =>
  openOverlay({ mod: MOD, kind: "dialog", width: 440, height: 230, props: { view: "remove-project", id } });

const close = () => closeOverlay(props()?.overlay);
const alive = (id) => !!id && spaces().some((s) => s.id === id);

// A folder becomes a project. Returns the project, or the one already there.
export function addProjectAt(folder) {
  const root = trim(folder);
  const d = load();
  const known = d.projects.find((p) => trim(p.folder) === root);
  if (known) return { project: known, added: false };
  const project = { id: uid("pj"), name: base(root), folder: root, space: null };
  d.projects.push(project);
  save(d);
  return { project, added: true };
}

// ---- pieces ----

function button(t, id, label, primary, onClick, danger = false) {
  const bg = danger ? t.blocked : primary ? t.solid : t.raised;
  return h_flex().id(id).h(32).px(14).items_center().rounded(8).border_1().border_color(primary || danger ? bg : t.input).bg(bg)
    .text_color(primary || danger ? t.solid_foreground : t.foreground).text_size(12.5).font_medium().cursor_pointer()
    .hover((s) => s.opacity(0.88)).on_click((_e, cx) => onClick(cx)).child(label);
}

function check(t, id, on, label, onClick, detail) {
  return h_flex().id(id).gap(9).items_start().cursor_pointer().on_click((_e, cx) => { onClick(); cx.notify(); })
    .child(h_flex().mt(1).size(16).flex_none().rounded(4).border_1().items_center().justify_center()
      .border_color(on ? t.accent : t.input).bg(on ? t.accent : t.background)
      .when(on, (el) => el.child(svg(ICON("check")).size(11).text_color(t.accent_foreground))))
    .child(v_flex().gap(2).min_w(0)
      .child(div().text_color(t.foreground).child(label))
      .when(Boolean(detail), (el) => el.child(div().text_size(11.5).text_color(t.dim).child(detail))));
}

function field(t, state, focused) {
  return Input.new(state).h(34).px(10).items_center().rounded(8).border_1().border_color(focused ? t.accent : t.input)
    .bg(t.background).text_size(12.8).text_color(t.foreground);
}

const label = (t, text) => div().pt(12).pb(6).text_size(11.5).text_color(t.dim).child(text);

function frame(face, t, title, body, footer) {
  return v_flex().id("pj-dialog").track_focus(face.handle)
    .on_key_down((e, cx) => {
      if (e.key === "escape") { close(); cx.stop_propagation(); }
      else if (e.key === "enter" && face.submit) { face.submit(cx); cx.stop_propagation(); }
      else if (e.key === "tab" && face.tab) { face.tab(cx); cx.stop_propagation(); }
    })
    .size_full().min_h(0).p(18).bg(t.popover).text_size(13).text_color(t.foreground)
    .child(h_flex().items_center().child(div().flex_1().min_w(0).truncate().text_size(15).font_semibold().child(title))
      .child(div().text_size(11).text_color(t.dim).child("Esc")))
    .child(v_flex().flex_1().min_h(0).child(body))
    .when(Boolean(face.error), (el) => el.child(div().pb(8).text_size(12).text_color(t.blocked).child(face.error)))
    .child(h_flex().gap(8).justify_end().items_center().children(footer));
}

function input(face, key, value, placeholder, onChange) {
  const state = InputState.new({ value, placeholder });
  face.focusedInput ??= key;
  state.on("change", (_e, cx) => { onChange?.(state.value()); face.error = ""; cx.notify(); });
  state.on("submit", (_e, cx) => face.submit?.(cx));
  state.on("focus", (_e, cx) => { face.focusedInput = key; cx.notify(); });
  state.on("blur", (_e, cx) => { if (face.focusedInput === key) face.focusedInput = null; cx.notify(); });
  return state;
}

// ---- the right-click menu ----

export class Menu {
  init(cx) {
    this.at = 0;
    this.handle = cx.focus_handle();
    this.handle.focus();
  }

  items() {
    const p = props() ?? {};
    const d = load();
    const reveal = (folder) => () => exec("open", [folder]);
    if (p.kind === "project") {
      const project = d.projects.find((x) => x.id === p.id);
      if (!project) return [];
      const live = alive(project.space);
      return [
        ...(live ? [["New tab", "plus", () => run("tab.new", { space: project.space })]] : [["Open", "terminal", () => run("space.new", { folder: project.folder, name: project.name, machine: "" })]]),
        ["Rename…", "square-pen", () => openRename("project", project.id)],
        ["Show in Finder", "folder", reveal(project.folder)],
        ...(live ? [["Close, keep project", "archive", () => run("space.close", { id: project.space, confirmed: true })]] : []),
        null,
        ["Remove project…", "x", () => openRemoveProject(project.id)],
      ];
    }
    if (p.kind === "space") {
      const s = spaces().find((x) => x.id === p.id);
      if (!s) return [];
      const folder = place(s, panes());
      const adopt = () => {
        const { project, added } = addProjectAt(folder);
        notify({ title: added ? `Added ${project.name}` : `${project.name} is already a project`, body: tilde(project.folder), level: "success", timeout: 3000 });
      };
      return [
        ...(folder ? [[`Add ${base(folder)} as project`, "folder-plus", adopt]] : []),
        ["Rename…", "square-pen", () => run("space.rename", { id: s.id })],
        null,
        ["Close space", "x", () => run("space.close", { id: s.id })],
      ];
    }
    return [];
  }

  choose(it) {
    if (!it) return;
    close();
    it[2]();
  }

  render() {
    const t = theme();
    const list = this.items();
    const real = list.filter(Boolean);
    return v_flex().id("pj-menu").track_focus(this.handle).w_full().min_h(0).p(5).bg(t.popover).text_size(12.8)
      .on_key_down((e, cx) => {
        if (e.key === "down") this.at = (this.at + 1) % real.length;
        else if (e.key === "up") this.at = (this.at + real.length - 1) % real.length;
        else if (e.key === "enter") this.choose(real[this.at]);
        else if (e.key === "escape") close();
        else return;
        cx.stop_propagation();
        cx.notify();
      })
      .children(list.map((it, i) => {
        if (!it) return div().mx(7).my(4).h(1).flex_none().bg(t.border);
        const n = real.indexOf(it);
        return h_flex().id(`pm-${i}`).h(31).flex_none().px(8).gap(9).rounded(7).items_center().text_color(t.foreground)
          .when(n === this.at, (el) => el.bg(t.selected)).hover((s) => s.bg(t.hover))
          .on_click(() => this.choose(it))
          .child(svg(ICON(it[1])).size(14).flex_none().text_color(t.muted))
          .child(div().flex_1().truncate().child(it[0]));
      }));
  }
}

// ---- Rename ----

export class Rename {
  init(cx) {
    this.handle = cx.focus_handle();
    const p = props() ?? {};
    const d = load();
    this.item = d.projects.find((x) => x.id === p.id);
    this.value = this.item?.name ?? "";
    this.state = input(this, "name", this.value, "", (v) => { this.value = v; });
    if (this.value) this.state.set_selected_range({ start: 0, end: this.value.length });
    this.handle.focus();
    this.state.focus();
    cx.timer.after(150, () => this.state.focus());
  }

  submit(cx) {
    const name = this.value.trim();
    if (!name) { this.error = "A name can't be empty."; return cx.notify(); }
    const p = props();
    const d = load();
    const item = d.projects.find((x) => x.id === p.id);
    if (item) {
      item.name = name;
      save(d);
      if (alive(item.space)) run("space.rename", { id: item.space, name });
    }
    close();
  }

  render() {
    const t = theme();
    return frame(this, t, "Rename project", v_flex().child(label(t, "Name")).child(field(t, this.state, this.focusedInput === "name")), [
      button(t, "pj-cancel", "Cancel", false, close),
      button(t, "pj-ok", "Save", true, (cx) => this.submit(cx)),
    ]);
  }
}

// ---- Remove project ----

export class RemoveProject {
  init(cx) {
    this.handle = cx.focus_handle();
    this.handle.focus();
    const d = load();
    this.project = d.projects.find((x) => x.id === props()?.id);
    this.closeSpaces = true;
  }

  submit() {
    const p = this.project;
    if (!p) return close();
    const d = load();
    const space = d.projects.find((x) => x.id === p.id)?.space;
    const open = alive(space);
    if (open) d.gone.push(space); // closing, or left under Other spaces: not taken back in
    d.projects = d.projects.filter((x) => x.id !== p.id);
    save(d);
    if (open && this.closeSpaces) run("space.close", { id: space, confirmed: true });
    close();
  }

  render() {
    const t = theme();
    const p = this.project;
    if (!p) return frame(this, t, "Remove project", div().text_color(t.muted).child("That project is gone."), [button(t, "pj-cancel", "Close", false, close)]);
    const open = alive(load().projects.find((x) => x.id === p.id)?.space);
    const body = v_flex().gap(12).pt(10)
      .child(div().text_color(t.muted).child(`Takes ${p.name} off the list. Nothing on disk changes.`))
      .when(open, (el) => el.child(check(t, "pj-close", this.closeSpaces, "Close its space and every tab in it", () => { this.closeSpaces = !this.closeSpaces; },
        this.closeSpaces ? null : "They'll show under Other spaces.")));
    return frame(this, t, `Remove ${p.name}?`, body, [
      button(t, "pj-cancel", "Cancel", false, close),
      button(t, "pj-ok", "Remove", false, () => this.submit(), true),
    ]);
  }
}
