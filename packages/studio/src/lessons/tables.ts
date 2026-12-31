// What differs between the games of the milestones: what is on the table, what a program starts with in each turn, and what the game does with the result.
// The released Rock, paper, scissors works in an older way, and goes when the new one is released: there, the program is the whole game and calls the game's functions.
import type { Picks, Plain } from "@lasse-engine/lessons";
import { Hand, HandFist, Scissors } from "lucide";
import { element, icon } from "@lasse-engine/studio/src/parts";

/**
 * The game's own functions as a program that goes above the learner's, with fixed picks. So a check never depends on chance.
 */
export const fixedGame = (picks: Picks): string => `const { playerChooses, computerChooses, showRound } = (() => {
  const rounds = ${JSON.stringify(picks.rounds)};
  const turns = [0, 0];
  const last = ["", ""];
  const choose = (who) => {
    if (turns[who] === rounds.length) throw new Error("Your program asked for another choice, but the game should be over by now.");
    return (last[who] = rounds[turns[who]++][who]);
  };
  return {
    playerChooses: () => choose(0),
    computerChooses: () => choose(1),
    showRound: (result, player, computer) => console.log(last[0] + " against " + last[1] + ": " + (result === "" ? "(no result yet)" : result) + ", " + player + " to " + computer),
  };
})();`;

/** What goes above the learner's program in a check: nothing, except in the released Rock, paper, scissors. */
export const gameAbove = ({ rounds }: Partial<Picks>): string[] => (rounds ? [fixedGame({ rounds })] : []);

/** What the variables of a program held at its end. They could be anything. */
export type Held = Record<string, unknown>;

/** What is on the table, and how it follows the learner's program. */
export interface Board {
  /** Said at the first turn. */
  prompt: string;
  /** Above what is said, and below it. */
  top: HTMLElement[];
  bottom: HTMLElement;
  /** Everything as it is before the first turn. */
  reset(): void;
  /** Whether the player can choose now. */
  allow(can: boolean): void;
  /** What the program starts with in a turn, after the player picked something. */
  given(value: string): Record<string, Plain>;
  /** Shows what the program made of the turn. Gives back what to say. */
  after(held: Held): string;
  isOver(): boolean;
  /** Said when the game is over. */
  over(): string;
  /** For a program that is the whole game. */
  whole?: {
    /** The function that waits for the player. */
    asks: string;
    /** The game's functions for playing. `__send` tells the board something, and `__ask()` waits for the player. */
    functions: string;
    /** Something the functions sent, which could be anything. Gives back what to say, if that changes. */
    show(data: Record<string, unknown>): string | undefined;
  };
}

/** `choose` passes on what the player picked. */
export type MakeBoard = (choose: (value: string) => void) => Board;

const choiceButton = (className: string, onClick: () => void, ...content: (string | Node)[]) => {
  const item = element("button", className, ...content);
  item.type = "button";
  item.disabled = true;
  item.addEventListener("click", onClick);
  return item;
};

const CHOICES = { rock: HandFist, paper: Hand, scissors: Scissors };
type Choice = keyof typeof CHOICES;
const isChoice = (value: unknown): value is Choice => typeof value === "string" && Object.hasOwn(CHOICES, value);

const text = (value: unknown, most: number) => (typeof value === "string" ? value.slice(0, most) : "");
const count = (value: unknown) => (typeof value === "number" && Number.isFinite(value) ? value : 0);
const oneOf = <Item>(items: readonly Item[]): Item => items[Math.floor(Math.random() * items.length)]!;

const hands: MakeBoard = (choose) => {
  let mine: Choice | undefined;
  let its: Choice | undefined;
  let points: [number, number] = [0, 0];
  let stars: [string, string] = ["", ""];
  const names = Object.keys(CHOICES) as Choice[];
  const score = element("p", "jq-table-score");
  const both = element("div", "jq-table-hands");
  const buttons = names.map((choice) => choiceButton("jq-table-choice", () => {
    mine = choice;
    choose(choice);
  }, icon(CHOICES[choice]), choice));
  const hand = (who: string, choice: Choice | undefined, points: string) => {
    const row = element("span", "jq-table-stars", points);
    row.setAttribute("aria-hidden", "true"); // the score says the same
    return element("div", "", element("span", "jq-quiet", who), ...(choice ? [icon(CHOICES[choice]), choice] : [element("span", "jq-table-empty", "?")]), row);
  };
  const draw = () => {
    score.textContent = `You ${points[0]} : ${points[1]} Computer`;
    both.replaceChildren(hand("You", mine, stars[0]), hand("Computer", its, stars[1]));
  };
  return {
    prompt: "Make your choice.",
    top: [score, both],
    bottom: element("div", "jq-table-choices", ...buttons),
    reset() {
      mine = its = undefined;
      points = [0, 0];
      stars = ["", ""];
      draw();
    },
    allow(can) {
      for (const item of buttons) item.disabled = !can;
    },
    given(value) {
      its = oneOf(names);
      return { player: value, computer: its, playerPoints: points[0], computerPoints: points[1] };
    },
    after({ result, playerPoints, computerPoints, playerStars, computerStars }) {
      points = [count(playerPoints), count(computerPoints)];
      stars = [text(playerStars, 10), text(computerStars, 10)];
      draw();
      return text(result, 100);
    },
    isOver: () => Math.max(...points) >= 3,
    over() {
      const [player, computer] = points;
      return player === computer ? "The game is over." : player > computer ? "The game is over. You win!" : "The game is over. The computer wins.";
    },
    whole: {
      asks: "playerChooses",
      functions: `const playerChooses = __ask;
const computerChooses = () => {
  const choice = ["rock", "paper", "scissors"][Math.floor(Math.random() * 3)];
  __send({ kind: "computer", choice });
  return choice;
};
const showRound = (result, player, computer) => __send({ kind: "round", result: String(result), player: Number(player), computer: Number(computer) });`,
      show(data) {
        if (data.kind === "computer" && isChoice(data.choice)) its = data.choice;
        if (data.kind !== "round" || typeof data.result !== "string") return;
        points = [Number(data.player), Number(data.computer)];
        draw();
        return data.result.slice(0, 100);
      },
    },
  };
};

const WORDS = [
  "apple", "bread", "bridge", "candle", "castle", "circle", "cloud", "coffee", "desert", "engine", "forest", "garden", "guitar", "hammer",
  "island", "jacket", "kitchen", "ladder", "lemon", "letter", "market", "mirror", "monkey", "music", "orange", "paper", "pencil", "planet",
  "rabbit", "river", "rocket", "school", "silver", "spider", "summer", "table", "ticket", "tiger", "train", "tree", "violin", "window", "winter",
];

const letters: MakeBoard = (choose) => {
  let word = "";
  let shown = "";
  let wrong = 0;
  let result: unknown;
  const used = new Set<string>();
  const place = element("p", "jq-table-word");
  const counted = element("p", "jq-quiet");
  const buttons = [..."abcdefghijklmnopqrstuvwxyz"].map((letter) => choiceButton("jq-table-letter", () => {
    used.add(letter);
    choose(letter);
  }, letter));
  const draw = () => {
    place.textContent = shown || "?";
    // Read aloud, a row of lines says nothing.
    place.setAttribute("aria-label", shown ? [...shown].map((sign) => (sign === "_" ? "blank" : sign)).join(", ") : "The word");
    counted.textContent = `Wrong guesses: ${wrong} of 8`;
    for (const item of buttons) item.toggleAttribute("data-right", used.has(item.textContent!) && shown.includes(item.textContent!));
  };
  return {
    prompt: "Guess a letter.",
    top: [place, counted],
    bottom: element("div", "jq-table-letters", ...buttons),
    reset() {
      word = oneOf(WORDS);
      shown = "_".repeat(word.length);
      wrong = 0;
      result = null;
      used.clear();
      draw();
    },
    allow(can) {
      for (const item of buttons) item.disabled = !can || used.has(item.textContent!);
    },
    given: (value) => ({ word, guess: value, guesses: [...used], wrong }),
    after(held) {
      shown = text(held.shown, 40);
      wrong = count(held.wrong);
      result = held.result;
      draw();
      return "Guess another letter.";
    },
    // With all letters used, nothing is left to guess, whatever the program says.
    isOver: () => result === "won" || result === "lost" || used.size === buttons.length,
    over: () => (result === "won" ? "The game is over. You won!" : result === "lost" ? `The game is over. You lost. The word was "${word}".` : "The game is over."),
  };
};

/** How many guesses the rules allow. */
const MOST_GUESSES = 7;

const numbers: MakeBoard = (choose) => {
  let secret = 0;
  let guesses: { guess: number; answer: string }[] = [];
  let left = MOST_GUESSES;
  let result: unknown;
  const history = element("ol", "jq-table-guesses");
  const counted = element("p", "jq-quiet");
  const input = element("input", "jq-table-number");
  input.type = "text"; // the learner's program has to cope with anything
  input.inputMode = "numeric";
  input.maxLength = 20;
  input.autocomplete = "off";
  input.setAttribute("aria-label", "Your guess");
  const send = choiceButton("jq-table-guess", () => {}, "Guess");
  send.type = "submit";
  const form = element("form", "jq-table-ask", input, send);
  form.addEventListener("submit", (event) => {
    event.preventDefault();
    if (!send.disabled) choose(input.value);
  });
  const draw = () => {
    history.replaceChildren(...guesses.map(({ guess, answer }) => element("li", "", element("b", "", String(guess)), ` ${answer}`)));
    counted.textContent = `Guesses left: ${left}`;
  };
  return {
    prompt: "I picked a number from 1 to 100. Type your guess.",
    top: [history, counted],
    bottom: form,
    reset() {
      secret = 1 + Math.floor(Math.random() * 100);
      guesses = [];
      left = MOST_GUESSES;
      result = null;
      input.value = "";
      draw();
    },
    allow(can) {
      input.disabled = send.disabled = !can;
      if (can) input.focus({ preventScroll: true });
    },
    given: (value) => ({ secret, typed: value, guesses: guesses.map(({ guess }) => guess) }),
    after(held) {
      result = held.result;
      left = count(held.left);
      input.value = "";
      const answer = text(held.answer, 40);
      const counts = typeof held.guess === "number";
      if (counts) guesses.push({ guess: count(held.guess), answer });
      draw();
      return counts ? `${count(held.guess)} is ${answer || "a guess, but your program has no answer"}. Guess again.` : "That isn't a whole number from 1 to 100. Try again.";
    },
    // After the last guess it ends, whatever the program says.
    isOver: () => result === "won" || result === "lost" || guesses.length >= MOST_GUESSES,
    over: () => (result === "won" ? `The game is over. You won! The number was ${secret}.` : result === "lost" ? `The game is over. You lost. The number was ${secret}.` : "The game is over."),
  };
};

/** The table of each game, by the milestone's id. */
export const boards: Record<string, MakeBoard> = { "rock-paper-scissors": hands, "guess-the-word": letters, "guess-the-number": numbers };
