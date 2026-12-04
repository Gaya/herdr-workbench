// Projects, in place of Herdr's Spaces list.
//
// A project is a folder with one Herdr space; the sidebar lists every project
// and lets you add, rename and remove them. Spaces that belong to no project are listed under "Other spaces".
//
// One mod, several faces, chosen by props().view:
//   (none)            the sidebar
//   "menu"            a right-click menu       { kind: "project" | "space", id }
//   "rename"          rename a project         { kind, id }
//   "remove-project"  remove a project         { id }

import { View } from "gpui-kit";
import { props } from "herdr";
import { Sidebar } from "./sidebar.js";
import { Menu, Rename, RemoveProject } from "./dialogs.js";

const VIEWS = { menu: Menu, rename: Rename, "remove-project": RemoveProject };

export default class Projects extends View {
  init(_props, cx) {
    const Face = VIEWS[props()?.view] ?? Sidebar;
    this.face = new Face();
    this.face.init(cx);
  }

  render(cx) {
    return this.face.render(cx);
  }
}
