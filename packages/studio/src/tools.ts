// For other projects that show or run code, such as a site with lessons. Together with `parts.ts` this is all they may use of the studio: everything else can change at any time.
// Nothing here needs a page, so it also works in tests and workers.
export { runScripts } from "./checks/frame";
export { closedPage } from "./sandbox/closed-page";
export { isSame } from "./checks/run";
export type { Rules } from "./allowed";
export { compile, type CompileResult } from "./compile";
export { instrument } from "./debug/instrument";
export { describe } from "./debug/recorder";
export { nextStep, type Move, type Recording } from "./debug/steps";
export { explainError, explainTypeError, redLine } from "./errors";
export { keys } from "./keys";
export { changedNames, freeNames, madeNames, placeOfName } from "./names";
export { memoryRecords, openRecords, type Records } from "./records";
export type { TypeProblem, TypeReport, TypeRequest } from "./types/check";
export { neededPrograms } from "./share";
export { findTypeErrors } from "./types/client";
