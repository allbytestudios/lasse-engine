import { course, lessons, projects, topicsOf, type Lesson, type Milestone, type Task, type Topic } from "@lasse-engine/lessons";

export type TopicStatus = "not started" | "in progress" | "completed";
export type StepName = "explain" | "examples" | "use" | "test";

/** What is saved about one topic. */
export interface TopicRecord {
  /** Tasks that were answered, and whether they were ever right. Also the programs in the explanation that were run. */
  tasks: Record<string, boolean>;
  /** Which version of each test problem the learner is at. */
  versions: number[];
  /** Programs the learner changed, by the id of their cell. */
  code?: Record<string, string>;
}

/** Keeps progress somewhere. A host site can use its own, for example to save it on a server. */
export interface ProgressStore {
  load(): Promise<Record<string, TopicRecord>> | Record<string, TopicRecord>;
  /** Called after every change, with the topic that changed. */
  save(id: string, topic: TopicRecord): void;
}

/** The ids of the programs in the explanation, in order. */
export const explainIds = ({ explain }: Pick<Lesson, "explain">) => explain.filter(({ kind }) => kind === "code").map((_, i) => `explain-${i + 1}`);

/** Under which id the changed program of an example is kept. */
export const changeId = ({ id }: Pick<Task, "id">) => `${id}-change`;

/** A lesson or a milestone, as far as saving is concerned. */
type Saved = Pick<Lesson, "id">;

/** What a learner has done, and what to suggest next. Nothing is ever locked. */
export class LessonProgress {
  private constructor(private readonly store: ProgressStore, private readonly topics: Record<string, TopicRecord>) {}

  static async open(store: ProgressStore): Promise<LessonProgress> {
    const topics: Record<string, TopicRecord> = {};
    for (const [id, saved] of Object.entries(await store.load())) {
      if (typeof saved !== "object" || saved === null) continue;
      topics[id] = { ...saved, tasks: { ...saved.tasks }, versions: Array.isArray(saved.versions) ? [...saved.versions] : [] };
    }
    return new LessonProgress(store, topics);
  }

  /** For a lesson or a milestone. */
  status(id: string): TopicStatus {
    if (this.isMilestoneDone(id)) return "completed";
    const topic = this.topics[id];
    if (!topic) return "not started";
    const lesson = lessons[id];
    if (lesson && this.isDone(lesson, "test")) return "completed";
    return Object.keys(topic.tasks).length > 0 ? "in progress" : "not started";
  }

  /** The final test decides whether a topic is completed. The other steps only show what was done. */
  isDone(lesson: Lesson, step: StepName): boolean {
    const { tasks = {} } = this.topics[lesson.id] ?? {};
    switch (step) {
      case "explain": return explainIds(lesson).every((id) => tasks[id]);
      case "examples": return lesson.examples.every((task) => this.isCleared(lesson, task));
      case "use": return lesson.use.every(({ id }) => tasks[id]);
      case "test": return lesson.test.every((versions) => versions.some(({ id }) => tasks[id]));
    }
  }

  /**
   * How much of a lesson is covered, from 0 to 100: each program in the explanation, each example, each exercise and each test problem.
   * For a milestone it is the steps that work. This is not what completes a topic: only the final test does.
   */
  percent(id: string): number {
    const project = projects[id];
    if (project) return Math.floor((100 * project.steps.filter((step) => this.hasPassed(project, step)).length) / project.steps.length);
    const lesson = lessons[id];
    if (!lesson) return 0;
    const parts = [
      ...explainIds(lesson).map((id) => this.hasPassed(lesson, { id })),
      ...[...lesson.examples, ...lesson.use].map((task) => this.isCleared(lesson, task)),
      ...lesson.test.map((versions) => versions.some((task) => this.hasPassed(lesson, task))),
    ];
    return Math.floor((100 * parts.filter(Boolean).length) / parts.length);
  }

  /** The same for a book, without its milestone. Topics that aren't written yet count as 0. */
  bookPercent(bookId: string): number {
    return this.percentOf(course.filter(({ id }) => id === bookId).flatMap(topicsOf));
  }

  /** The same for some topics, such as those of a chapter. */
  percentOf(topics: Topic[]): number {
    return topics.length === 0 ? 0 : Math.floor(topics.reduce((sum, { id }) => sum + this.percent(id), 0) / topics.length);
  }

  /** Whether something works, so that it gets the "cleared" sign. An example is cleared when its change works. */
  isCleared(lesson: Lesson, task: Task): boolean {
    if (task.kind !== "predict" || task.needs) return this.hasPassed(lesson, task);
    return task.change ? this.hasPassed(lesson, { id: changeId(task) }) : this.hasAnswered(lesson, task);
  }

  hasPassed(lesson: Saved, task: Pick<Task, "id">): boolean {
    return this.topics[lesson.id]?.tasks[task.id] === true;
  }

  /** Whether a task was ever answered, right or wrong. */
  hasAnswered(lesson: Saved, task: Pick<Task, "id">): boolean {
    return task.id in (this.topics[lesson.id]?.tasks ?? {});
  }

  /** The learner's own version of a program, if they changed it. */
  code(lesson: Saved, id: string): string | undefined {
    const saved = this.topics[lesson.id]?.code?.[id];
    return typeof saved === "string" ? saved : undefined;
  }

  /** Keeps the learner's version of a program, or forgets it. */
  saveCode(lesson: Saved, id: string, code: string | undefined): void {
    if (code === this.code(lesson, id)) return;
    this.change(lesson.id, (topic) => {
      topic.code = { ...topic.code };
      if (code === undefined) delete topic.code[id];
      else topic.code[id] = code;
    });
  }

  /** The test problems to show now: for each, the version that was passed, or the one the learner is at. */
  test(lesson: Lesson): Task[] {
    return lesson.test.map((versions, i) => {
      const at = this.topics[lesson.id]?.versions[i] ?? 0;
      return versions.find((task) => this.hasPassed(lesson, task)) ?? versions[at % versions.length]!;
    });
  }

  /**
   * The topic to suggest, in the whole course or in one book: one that was started, or else the first that isn't
   * completed. Only topics with a lesson, so undefined when there is nothing left to do yet.
   */
  suggested(bookId?: string): Topic | undefined {
    const books = course.filter(({ id }) => bookId === undefined || id === bookId);
    const open = books.flatMap(topicsOf).filter(({ id }) => lessons[id] && this.status(id) !== "completed");
    return open.find(({ id }) => this.status(id) === "in progress") ?? open[0];
  }

  isMilestoneDone(id: string): boolean {
    return this.topics[`milestone:${id}`]?.tasks.done === true;
  }

  /** The learner's game works. It stays completed, whatever they change later. */
  completeMilestone(id: string): void {
    this.change(`milestone:${id}`, (topic) => (topic.tasks.done = true));
  }

  /** Takes that back. For trying things out. */
  forgetMilestone(id: string): void {
    this.change(`milestone:${id}`, (topic) => (topic.tasks = {}));
  }

  /** The first step of a lesson that isn't done, or undefined when the topic is completed. */
  nextStep(lesson: Lesson): StepName | undefined {
    if (this.status(lesson.id) === "completed") return undefined;
    return (["explain", "examples", "use", "test"] as const).find((step) => !this.isDone(lesson, step));
  }

  /** Remembers an answer. A task that was once right stays right. */
  record(lesson: Saved, task: Pick<Task, "id">, passed: boolean): void {
    this.change(lesson.id, (topic) => (topic.tasks[task.id] = passed || topic.tasks[task.id] === true));
  }

  /** Moves on to another version of a test problem. For after a wrong answer whose explanation has been read. */
  nextVersion(lesson: Lesson, problem: number): void {
    this.change(lesson.id, (topic) => {
      const versions = lesson.test.map((_, i) => topic.versions[i] ?? 0);
      versions[problem]!++;
      topic.versions = versions;
    });
  }

  private change(id: string, edit: (topic: TopicRecord) => void): void {
    edit((this.topics[id] ??= { tasks: {}, versions: [] }));
    this.store.save(id, structuredClone(this.topics[id]!));
  }
}
