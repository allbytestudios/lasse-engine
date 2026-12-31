import type { AssetLibrary } from "@lasse-engine/assets";
import type { AudioPlayer } from "@lasse-engine/audio";
import type { Point, Scene } from "@lasse-engine/core";
import type { Drawable, Label, Line, Renderer } from "@lasse-engine/render";
import { COLORS } from "./assets";
import type * as finished from "../functions";
import type { Board, GameState, Mark } from "../types";

/** The functions the game is built from: the finished ones, or a learner's. */
export type GameFunctions = Omit<typeof finished, "functionIds">;

export const WIDTH = 480;
export const HEIGHT = 640;
const BOARD = { x: 40, y: 110, size: 400 };
const CELL = BOARD.size / 3;
const BUTTON = { size: 56, y: 575, restartX: 200, soundX: 280 };
const POP_SECONDS = 0.18;
const LINE_SECONDS = 0.35;

/** Connects the game's functions to the screen, input and sound. It holds no rules of its own. */
export class TicTacToeScene implements Scene {
  private state!: GameState;
  private readonly status: Label;
  private readonly soundOn: Drawable;
  private readonly soundOff: Drawable;
  private marks: { picture: Drawable; age: number }[] = [];
  private win: { from: Point; to: Point; line: Line; age: number } | undefined;

  constructor(
    private readonly game: GameFunctions,
    private readonly renderer: Renderer,
    private readonly assets: AssetLibrary,
    private readonly audio: AudioPlayer,
  ) {
    const middle = BOARD.size / 2;
    renderer.image(assets.image("board"), BOARD.x + middle, BOARD.y + middle, BOARD.size, BOARD.size);
    this.status = renderer.label("", WIDTH / 2, 58, { size: 40, color: COLORS.text });
    const button = (name: string, x: number) =>
      renderer.image(assets.image(name), x, BUTTON.y, BUTTON.size, BUTTON.size);
    button("restart", BUTTON.restartX);
    this.soundOn = button("soundOn", BUTTON.soundX);
    this.soundOff = button("soundOff", BUTTON.soundX);
    this.showSoundButton();
  }

  enter(): void {
    this.audio.playMusic("music");
    this.restart();
  }

  exit(): void {
    this.audio.stopMusic();
  }

  tap(point: Point): void {
    this.audio.unlock();
    if (onButton(point, BUTTON.restartX)) {
      this.restart();
    } else if (onButton(point, BUTTON.soundX)) {
      this.audio.muted = !this.audio.muted;
      this.showSoundButton();
    } else {
      const cell = this.game.cellAtPoint(point.x - BOARD.x, point.y - BOARD.y, BOARD.size);
      if (cell >= 0) this.takeTurn(cell);
    }
  }

  update(dt: number): void {
    for (const mark of this.marks) {
      mark.age += dt;
      mark.picture.setScale(easeOut(mark.age / POP_SECONDS));
    }
    if (this.win) {
      const { from, to, line } = this.win;
      this.win.age += dt;
      const progress = easeOut(this.win.age / LINE_SECONDS);
      line.set(from.x, from.y, from.x + (to.x - from.x) * progress, from.y + (to.y - from.y) * progress);
    }
  }

  private restart(): void {
    for (const mark of this.marks) mark.picture.destroy();
    this.marks = [];
    this.win?.line.destroy();
    this.win = undefined;
    this.state = { board: this.game.createBoard(), player: "X" };
    this.showStatus();
  }

  private takeTurn(cell: number): void {
    // A copy, in case a learner's function changes the board it was given.
    const before = [...this.state.board];
    this.state = this.game.playTurn(this.state, cell);
    const { board } = this.state;
    const allowed = board.some((mark, i) => mark !== before[i]);
    if (allowed) {
      this.drawNewMarks(before, board);
      this.showStatus();
      this.drawWin(board);
    }
    this.audio.play(this.game.soundForTurn(board, allowed));
  }

  private drawNewMarks(before: Board, after: Board): void {
    after.forEach((mark, cell) => {
      if (!mark || mark === before[cell]) return;
      const { x, y } = cellCenter(cell);
      const picture = this.renderer.image(this.assets.image(mark), x, y, 110, 110);
      picture.setScale(0);
      this.marks.push({ picture, age: 0 });
    });
  }

  private drawWin(board: Board): void {
    const cells = this.game.getWinningLine(board);
    if (!cells) return;
    const line = this.renderer.line({ width: 12, color: COLORS.win });
    this.win = { from: cellCenter(cells[0]!), to: cellCenter(cells[cells.length - 1]!), line, age: 0 };
  }

  private showStatus(): void {
    const { board, player } = this.state;
    const mark: Mark | null = this.game.isGameOver(board) ? this.game.getWinner(board) : player;
    this.status.text = this.game.statusMessage(this.state);
    this.status.color = mark ? COLORS[mark] : COLORS.text;
  }

  private showSoundButton(): void {
    this.soundOn.visible = !this.audio.muted;
    this.soundOff.visible = this.audio.muted;
  }
}

function cellCenter(cell: number): Point {
  return { x: BOARD.x + ((cell % 3) + 0.5) * CELL, y: BOARD.y + (Math.floor(cell / 3) + 0.5) * CELL };
}

function onButton(point: Point, x: number): boolean {
  return Math.abs(point.x - x) <= BUTTON.size / 2 && Math.abs(point.y - BUTTON.y) <= BUTTON.size / 2;
}

function easeOut(progress: number): number {
  return 1 - (1 - Math.min(1, progress)) ** 3;
}
