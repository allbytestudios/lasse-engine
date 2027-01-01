// Loads files that were compiled with `compile` inside a closed frame. Each one can import the others, and what the page gives it.

export type Exports = Record<string, unknown>;
type Module = (require: (path: string) => Exports, exports: Exports, recorder: object) => void;

export interface CompiledFile { path: string; code: string }

export class Modules {
  /** The files, by the blob: address they were loaded from. */
  private readonly paths = new Map<string, string>();

  /** `helper` gives each file its `__jq`. `given` has packages that the files can import by name. */
  constructor(private readonly helper: (path: string) => object, private readonly given: Readonly<Record<string, Exports>> = {}) {}

  /** Runs the files and gives what each of them exports, by path. */
  async load(files: readonly CompiledFile[]): Promise<Map<string, Exports>> {
    const modules = new Map<string, Module>();
    // Each file is a script that hands over one function. Adding nothing before its first line keeps line numbers.
    Object.assign(window, { __jqDefine: (path: string, module: Module) => void modules.set(path, module) });
    for (const { path, code } of files) {
      const text = `__jqDefine(${JSON.stringify(path)},function(require,exports,__jq){${code}\n});`;
      const url = URL.createObjectURL(new Blob([text], { type: "text/javascript" }));
      this.paths.set(url, path);
      const script = document.createElement("script");
      script.src = url;
      await new Promise<void>((resolve, reject) => {
        script.onload = () => resolve();
        script.onerror = () => reject(new Error(`Could not load ${path}`));
        document.head.append(script);
      });
    }

    const loaded = new Map<string, Exports>();
    const get = (path: string): Exports => {
      let exports = loaded.get(path);
      if (!exports) {
        loaded.set(path, (exports = {}));
        const require = (to: string) => {
          if (Object.hasOwn(this.given, to)) return this.given[to]!;
          const target = new URL(to, `file:///${path}`).pathname.slice(1);
          const found = [target, `${target}.ts`, `${target}/index.ts`].find((name) => modules.has(name));
          if (!found) throw new Error(`${path} imports "${to}", which can't be found`);
          return get(found);
        };
        modules.get(path)!(require, exports, this.helper(path));
      }
      return exports;
    };
    for (const path of modules.keys()) get(path);
    return loaded;
  }

  /** Where in the files an error happened, when its stack says so. */
  placeOf(error: unknown): { file: string; line: number } | undefined {
    for (const [, url, line] of error instanceof Error ? (error.stack ?? "").matchAll(/(blob:[^\s)]*?):(\d+):\d+/g) : []) {
      const file = this.paths.get(url!);
      if (file) return { file, line: Number(line) };
    }
    return undefined;
  }
}
