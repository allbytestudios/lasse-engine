import { Button, Grid, Script, Text, Turns, type Square } from "@lasse-engine/world";

/** How far each one walks in a turn, and how long it waits for the next one. */
const WALKERS: Record<string, { most: number; every: number }> = { fox: { most: 4, every: 10 }, bear: { most: 3, every: 16 }, cub: { most: 5, every: 12 } };

/** Each animal walks in its turn. The bear covers four squares, and mud costs two steps. */
export class March extends Script {
  private turns = new Turns({ rounds: true });
  private get board(): Grid { return this.node.find("board", Grid); }

  override ready() {
    for (const [who, { every }] of Object.entries(WALKERS)) this.turns.add(who, { every });
    this.board.on("choose", (square) => this.walk(square));
    this.node.find("stay", Button).on("tap", () => this.next());
    this.next();
  }

  private next() {
    const { board } = this, who = this.turns.next()!, walker = board.find(who), places = board.reach(walker, WALKERS[who]!.most);
    board.choices = places.map(({ square }) => square);
    board.mark("ways", board.choices, { fill: "#e8d98a70", edge: "#e8d98a" });
    board.mark("turn", board.squaresOf(walker), { edge: "#ffffff", around: true });
    this.node.find("news", Text).text = `The ${who}'s turn.\nThen: ${this.turns.ahead(4).join(", ")}`;
  }

  private walk(to: Square) {
    const { board } = this, walker = board.find(this.turns.now!);
    board.choices = [];
    board.unmark("ways");
    board.walk(walker, board.way(walker, to)!, { seconds: 0.18, then: () => this.next() });
  }
}
