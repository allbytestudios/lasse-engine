import type { GameGuide } from "@lasse-engine/games/guides";
import { compile } from "../compile";
import { isBlank, type FunctionInfo } from "../outline";
import type { Progress } from "../progress";
import { checkInFrame, type CheckJob } from "./frame";
import { isolate } from "./isolate";
import type { CheckResult } from "./run";

/** How long someone must stop typing before their code is looked at. */
const PAUSE_MS = 700;

export interface SyntaxProblem {
  path: string;
  message: string;
  line?: number;
}

export interface CheckerStatus {
  /** The code changed, and hasn't been looked at yet. */
  waiting: boolean;
  /** How many functions are still being tested. */
  testing: number;
  problems: SyntaxProblem[];
}

interface CheckerOptions {
  /** Where the hidden frame goes. */
  parent: HTMLElement;
  gameId: string;
  guide: GameGuide;
  functions: FunctionInfo[];
  progress: Progress;
  source(path: string): string;
  onSyntax(path: string, problem: SyntaxProblem | undefined): void;
  onStatus(status: CheckerStatus): void;
  /** A function failed, and someone had asked about it. */
  onFailure(id: string): void;
}

/**
 * Looks for syntax errors and tests the learner's functions: quietly after each pause in typing, or because someone
 * asked. Only when asked does it say what is wrong.
 */
export class Checker {
  /** Functions still to be tested, and whether someone asked for it. */
  private readonly pending = new Map<string, boolean>();
  private readonly edited = new Set<string>();
  private readonly problems = new Map<string, SyntaxProblem>();
  private timer: ReturnType<typeof setTimeout> | undefined;
  private stop: (() => void) | undefined;

  constructor(private readonly options: CheckerOptions) {}

  /** A file changed. */
  edit(path: string): void {
    this.edited.add(path);
    clearTimeout(this.timer);
    this.timer = setTimeout(() => this.check([]), PAUSE_MS);
    this.report();
  }

  /** Tests these functions now, along with any in files that changed. */
  check(ids: string[], asked = false): void {
    clearTimeout(this.timer);
    for (const { id, path } of this.options.functions) {
      if (ids.includes(id)) this.pending.set(id, asked || (this.pending.get(id) ?? false));
      else if (this.edited.has(path)) this.pending.set(id, this.pending.get(id) ?? false);
    }
    this.edited.clear();
    if (asked) this.options.progress.forget(ids);
    this.start();
  }

  destroy(): void {
    clearTimeout(this.timer);
    this.stop?.();
  }

  /** Starts over with everything that is pending, using the code as it is now. */
  private start(): void {
    const { parent, gameId, guide, functions, progress, source } = this.options;
    this.stop?.();
    this.stop = undefined;
    for (const path of new Set(functions.map((item) => item.path))) this.readFile(path);

    const blanks = functions.filter(({ id, path }) => isBlank(source(path), id)).map(({ id }) => id);
    progress.setBlanks(blanks);
    const jobs: CheckJob[] = [];
    for (const { id, path } of functions) {
      if (!this.pending.has(id)) continue;
      const total = guide.functions[id]!.checks.length;
      const problem = this.problems.get(path);
      if (blanks.includes(id)) {
        this.pending.delete(id);
      } else if (problem) {
        const place = problem.line ? `${path}, line ${problem.line}` : path;
        const failure = { name: "the file can be read", detail: `${place}: ${problem.message}` };
        // Unless someone asked, the marks stay as they are until the file can be read again.
        if (this.pending.get(id) || !progress.result(id)) this.finish(id, { passed: 0, total, failure });
        else this.pending.delete(id);
      } else {
        jobs.push({ id, total, code: isolate(source(path), id, progress.ids) });
      }
    }
    if (jobs.length > 0) this.stop = checkInFrame(parent, gameId, jobs, (id, result) => this.finish(id, result));
    this.report();
  }

  private readFile(path: string): void {
    const result = compile(this.options.source(path));
    const had = this.problems.delete(path);
    if ("error" in result) {
      this.problems.set(path, { path, message: result.error, ...(result.line && { line: result.line }) });
    } else if (!had) {
      return;
    }
    this.options.onSyntax(path, this.problems.get(path));
  }

  private finish(id: string, result: CheckResult): void {
    const asked = this.pending.get(id);
    this.pending.delete(id);
    if (asked) this.options.progress.set(id, result);
    else this.options.progress.setQuietly(id, result);
    this.report();
    if (asked && result.failure) this.options.onFailure(id);
  }

  private report(): void {
    this.options.onStatus({
      waiting: this.edited.size > 0,
      testing: this.pending.size,
      problems: [...this.problems.values()],
    });
  }
}
