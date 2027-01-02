// A program that stands for a player. It only uses the game interface: see docs/engine/AUTOPLAY.md.
export { describeTour, explore, type Goal, type ExploreOptions, type Finding, type Tour } from "./explore";
export { describeSuspect, suspectOf, type Layer, type Suspect } from "./suspect";
export { mistakesIn, type Condition, type Pick, type Plan, type PlanGoal, type Rule, type Situation, type Value } from "./plan";
export { describeDiary, describeRun, play, trials, type Decision, type PlayFinding, type PlayOptions, type Run, type Trials } from "./play";
