# Areas and triggers

A trigger is an **area** that notices someone, and a **script** that decides what happens. The engine only knows areas. Doors, chests and enemies are scripts.

## The rules

| Rule | Why |
|---|---|
| One enter and one leave for each visitor, however many shapes it has | A second shape mustn't open the door twice |
| Leaves are told before enters, and both in the same update | Going from one area to the next never looks like being in both. Godot mixes them (AREA-045) and is a step late for a walking character (AREA-039) |
| One-directional: an area says what it looks for | An enemy can notice the player without the player noticing the enemy |
| Who starts in an area gets an enter marked `fromStart` | A door can tell "already stood here" from "walked in" (`walkedIn`) |
| Being removed, switched off or changing room is a leave | Estella can lose these (AREA-155) |
| Scripts may add, remove and switch areas in the middle of an event | Godot refuses some of that (AREA-066) |

## Every type, and whether it can be made

"Now" means with the code as it is.

| Trigger | How | Now? |
|---|---|---|
| Door, exit | Area and `world.go`; `starter/door.ts` | yes |
| Exit with a condition | The script asks before it goes | yes |
| Exit by pushing against an edge | An area at the edge, and a script that looks at the direction | yes |
| Chest, switch, bed: walk up, look at it, press a key | Area for the reach, script for key and direction | yes |
| Only once, also after coming back | `world.memory` with `this.key` | yes; saving it to disk is missing |
| Conversation or story event by walking in | Area and script. `Walk.locked` keeps the player still | the trigger yes; text box and story commands are missing |
| Enemy or event that is armed later | The area is switched on by a script | yes |
| Two things at once ("player **and** key are here") | Look at who is in the area now | yes |
| Zone that changes something while you are in it (size, speed, music) | Enter and leave | size and speed yes; music needs the Sound node |
| Thing to pick up, made while playing | A scene added by a script, with its own area | yes |
| Attack that hits a body (area against area) | Areas that notice areas, on their own layers | yes |
| What an enemy sees | A large area, then a line of sight | the area yes; the line of sight is missing |
| Area that belongs to someone (don't notice yourself) | `owner`; never your own character | yes |
| Jump or bridge that moves the player | Script that moves a locked player | partly: moving over time has to be written by hand |
| Place on a map that shows its name | Area and a label | the area yes; text in the game is missing |
| Under the pointer or a finger | A question to the core: what is at this point? `Area.contains` for one area | partly: for one area, not for "whatever is on top" |
| Walls or tiles that enter an area (a ball in a hole, a crate on a plate) | Areas that notice solids | **no** |
| Which of its shapes was touched | Signals for each shape | **no**; use two areas |
| Stop everything except the menu | Pause for a part of the tree | **no** |

**So:** no trigger that we looked at needs something Lasse can't get. What is missing comes from other parts: text, sound, saving, line of sight, story commands and pause.

## To do

1. ~~Tests for what was started~~ Done on 2026-12-31 (`packages/world/src/areas.test.ts`). They turned up three mistakes, now fixed: an area that is removed didn't say that its visitors left; a visitor was forgotten
   when a listener switched the area off and it was switched on again; and the editor broke capsules when it changed them.
2. Areas that notice solids.
3. "What is at this point?", with the topmost first.
4. Line of sight: a ray against walls, giving the nearest hit (QUERY-001).
5. Pause for a part of the tree.
6. The editor: choosing layers.
