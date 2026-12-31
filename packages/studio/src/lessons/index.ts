// Everything a page needs to show lessons: see docs/LESSONS.md.
export { course, drafts, lessons, programming101, projects, showDrafts } from "@lasse-engine/lessons";
export type * from "@lasse-engine/lessons";
export type { CheckOutcome } from "./judge";
export type { Problem, ProgramResult } from "./program";
export { mountCodeBox, type CodeBox, type CodeBoxOptions } from "./code-box";
export { mountNotebook, type Notebook, type NotebookOptions } from "./notebook";
export { Device, NOBODY, type Person } from "./device";
export { LessonProgress, type ProgressStore, type StepName, type TopicRecord, type TopicStatus } from "./progress";
export { openPreview } from "./preview";
export { checkChange, checkChoice, checkPrediction, checkProgram, checkTypes, runProgram, type TaskResult } from "./run";
