import { Bar, Button, Script, Text } from "@lasse-engine/world";
import { damageOf } from "./rules";

/** A duel with text, a bar and buttons. */
export class Duel extends Script {
  strength = 7;
  armor = 2;
  health = 20;
  private left = 0;

  override ready(): void {
    this.node.find("attack", Button).on("tap", () => this.attack());
    this.node.find("again", Button).on("tap", () => this.begin());
    this.begin();
  }

  private begin(): void {
    this.left = this.health;
    this.show("A bear appears!");
  }

  private attack(): void {
    const damage = damageOf(this.strength, this.armor);
    this.left = Math.max(0, this.left - damage);
    this.show(this.left === 0 ? "The fox has won!" : `The fox hits for ${damage}.`);
    if (this.left === 0) this.report("finished", "fox");
  }

  private show(news: string): void {
    const bar = this.node.find("bar", Bar), over = this.left === 0;
    this.node.find("news", Text).text = news;
    this.node.find("health", Text).text = `${this.left} / ${this.health}`;
    bar.most = this.health;
    this.tween(bar, { value: this.left }, 0.3);
    this.node.find("attack", Button).enabled = !over;
    this.node.find("again", Button).enabled = over;
  }
}
