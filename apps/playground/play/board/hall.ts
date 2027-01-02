import { Grid, Script, type Square } from "@lasse-engine/world";

/** A hall with depth: whoever goes to the back gets smaller, and so do the squares. */
export class Hall extends Script {
  override ready(): void {
    const board = this.node.find("board", Grid);
    board.on("choose", (square) => this.go(square));
    this.show();
  }

  private go(square: Square): void {
    const board = this.node.find("board", Grid), fox = board.find("fox");
    board.choices = [];
    board.mark("ways", [], {});
    board.walk(fox, board.way(fox, square)!, { seconds: 0.25, then: () => this.show() });
  }

  /** Marks where the fox can go with three steps. */
  private show(): void {
    const board = this.node.find("board", Grid), ways = board.reach(board.find("fox"), 3).map(({ square }) => square);
    board.choices = ways;
    board.mark("ways", ways, { fill: "#4f7a4599", edge: "#a8e08f" });
  }
}
