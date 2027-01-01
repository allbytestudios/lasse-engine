import { Arrow, Button, Dial, Grid, Script, Text, type Square } from "@lasse-engine/world";

const JUMPS = [[1, 2], [2, 1], [2, -1], [1, -2], [-1, -2], [-2, -1], [-2, 1], [-1, 2]] as const;
const START: Square = [0, 5];

/** A fox that jumps like the knight in chess, and has to get to the bear in a few jumps. */
export class Jump extends Script {
  most = 6;
  private left = 0;

  override ready(): void {
    const board = this.node.find("board", Grid);
    board.on("choose", (square) => this.jump(square));
    board.on("point", (square) => this.point(square));
    this.node.find("again", Button).on("tap", () => this.begin());
    this.begin();
  }

  private begin(): void {
    const board = this.node.find("board", Grid);
    this.left = this.most;
    board.put(board.find("fox"), START);
    this.show(START, "Jump to the bear.");
  }

  private jump(square: Square): void {
    const board = this.node.find("board", Grid), home = board.squareOf(board.find("den"))!;
    this.left--;
    board.move(board.find("fox"), square, { seconds: 0.25 });
    const there = square.join() === home.join();
    this.show(square, there ? "The fox is there!" : this.left === 0 ? "No jumps left." : `${this.left} jumps left.`, there || this.left === 0);
    if (there) this.report("finished", this.most - this.left);
  }

  /** Marks where the fox can go from here. */
  private show([column, row]: Square, news: string, over = false): void {
    const board = this.node.find("board", Grid), ways = JUMPS.map(([x, y]): Square => [column + x, row + y]).filter((square) => board.has(square));
    board.choices = over ? [] : ways;
    board.mark("ways", board.choices, { fill: "#4f7a45", edge: "#a8e08f" });
    this.point(undefined);
    this.node.find("news", Text).text = news;
    const dial = board.find("fox/left", Dial);
    dial.parts = this.most;
    dial.filled = this.left;
  }

  /** An arrow to the square under the mouse. */
  private point(square: Square | undefined): void {
    const board = this.node.find("board", Grid), arrow = board.find("way", Arrow);
    arrow.visible = square !== undefined && board.canChoose(square);
    if (!square || !arrow.visible) return;
    arrow.from = board.placeOf(board.squareOf(board.find("fox"))!);
    arrow.to = board.placeOf(square);
  }
}
