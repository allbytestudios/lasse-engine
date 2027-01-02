// One frame for a project: its files on the left, and a tab for each open one. See docs/engine/WORKSPACE.md.
export { kindOf, type Done, type FileContext, type FileView, type Kind } from "./kinds";
export { Bench } from "./bench";
export { code, startAgain } from "./code";
export { lineTo, Live, Refusal, type Line } from "./live";
export { notebooks } from "./notebooks";
export { scenes } from "./scenes";
export { arrangedAs, givenIn, placesIn, ProjectError, readProject, resolve, type Place, type Project, type ProjectEntry, type ProjectFile, type ProjectFolder } from "./project";
export { forgetWorkspace, mountWorkspace, type Shown, type Workspace, type WorkspaceOptions } from "./workspace";
