# Working with AI: requirements for the engine and the editor

**Decided by the owner (2026-12-30):** Lasse has to work with AI throughout. AI writes most of the code, so it needs proper support, built in from the start: tools over MCP, and a game that an AI can read and play.
People need a visual editor for what has to be judged by eye. The rest of this page is a **proposal** of how; nothing is built.

It is based on what a larger web game learned from being built with AI, with its own MCP server and an automatic player. The lessons come from its written notes.
**How the layers are kept apart, how input is confirmed and how to tell whose fault something is: `LAYERS.md`. It goes first where the two differ.**
This is about making games. The Academy's lessons stay without AI answers, as decided earlier.

## 1. Who does what

| Work | Who | What it needs |
|---|---|---|
| Game rules, scripts, menus, data, tests | AI | Files, checks, a game it can run and read. **No visual tool for people**, only a way to look at the result. |
| Collision shapes, places of events, scale of art, placing things, sorting, camera limits, timing of animations | A person, by eye | A visual editor that is quick to use: drag, nudge, number fields, undo, try at once |
| First version of the visual work | AI | It puts shapes and places in roughly, as a suggestion. The person corrects it. |
| Whether it looks and feels right | A person | Short way from seeing a problem to changing it, in the running game |

So a visual tool is only built for what a person has to judge by eye. This also sets the order of work for the editor: a visual builder for menus isn't needed.

**Art and events must agree, and a person decides that.** The AI doesn't guess events from a picture. It reports what doesn't fit: a door without an event, an event that can't be reached, a shape much larger than its picture.

## 2. One set of commands

Every change to a project is a command with a name, such as `setShape` or `addThing`. The editor's buttons, an AI over MCP, scripts and tests all use the same ones. The editor already has its edits as plain functions, apart from its panels, so this is a short step.

- The input is checked, and an error says what was wrong, where, and what would be allowed.
- A name that fits more than one thing is refused, not guessed (PLUG-027).
- A list of commands is done completely or not at all, and is one step to undo (PLUG-026). Everything an AI did in one go can be undone at once (EST-268).
- A command names the version it was based on. If a person changed the same thing in the meantime, it is refused with the new value.
- The answer is what really happened, read back afterwards, never only "ok".

### Handing over by scene

**Decided by the owner (2026-12-30):** nothing is locked for good. The commit is the handover.

1. A person changes things in the editor. Until they are committed, these changes are theirs: an AI sees them and doesn't write over them.
2. The person tells the AI to take the changes. It commits them **scene by scene**, exactly as they are, without improving or rounding anything.
3. From then on, an AI may change anything in the scene, **as far as the person asks for it at that time**. What wasn't asked for stays as it is.

What this needs:

- **A file for each scene,** so that a commit holds one scene and nothing else. A project in one large file with its pictures inside doesn't work for this; it stays as a way to pass a project on.
- **Files that are always written the same way** (order, spacing, numbers), so that a commit only shows what was really changed.
- **"What did the person change?"** as a command: per scene, in words, such as "chest: scale 1 to 1.2, moved 14 to the right".
- A warning when an AI's change touches more than the scene or the things it named.

## 3. A game that can be read

What an AI needs instead of eyes. The core has all of this in its memory, so it can be read in one go.

- **What is there:** things, areas, walls and ways out in this room, with name, place, size and whether they can be used now. Always complete. A list that is sometimes partial is worse than none.
- **What can be done now,** and if something can't, why not ("the door is locked: `hasKey` is false").
- **What happened:** a numbered list of events since the last look, such as entered, collided, signal sent, script error.
- **Is it alive?** Steps done, last step, last action, and what it is waiting for. This tells apart: the game hangs, the player is stuck, or only the connection is gone. In the other project, a stopped connection was several times mistaken for a frozen game.
- **Which build is it?** A number made from the project's content, in every answer, so nobody tests an old build.
- **One truth:** a value is read where the game itself reads it, not from a copy that can be out of date.
- **A picture** when it counts, also with shapes, names and areas drawn over it.

## 4. A game that can be played

- **Real input** (keys, buttons, pointer) for whatever tests the game, because otherwise a test passes where a player gets stuck.
- **Intentions on top of that:** `walkTo("door")`, `use("chest")`, `choose("Yes")`. They find the way and press the same buttons, and end with a result and a reason: arrived, blocked by what, no way, interrupted.
- **Every event can be reached** with `walkTo`. A check goes through all rooms and names the ones that can't. That is nearly always a problem for players too.
- **Waiting for something, not for a time:** "until the dialogue is open", with a limit. No fixed pauses.
- **Prepare a situation, but don't fake an action:** start in a room with a saved state is fine; setting the result of an action isn't a test of it.
- **The same every time:** fixed steps, and chance from a seed. The same input gives the same game, so a bug can be played back. Our debugger already works with recordings.
- **Without pictures and as fast as it can**, for tests and automatic players.
- **An automatic player (Autoplay) is a layer of its own** that only uses these commands. The concept belongs to Lasse (`LAYERS.md`), but no other layer depends on it. If it needs something they can't do, that is a gap to close here, not a reason to reach around them.
- **One at a time has the controls:** a person, an AI or a script. It can be seen who, and a person can take over at any moment.

## 5. Small answers

The cost of an AI is mostly the text of the answers, not the number of actions. In the other project, a full look at the game cost about 2,500 tokens, and the short answer to an action about 400. By its own estimate, a long session cost 3 to 7 times less with short answers.

- Short by default. More on request, by naming the parts.
- "What changed since number 812?" in place of everything again.
- Outlines of walls and long lists never come unasked.
- Few tools with clear names. A tool that nobody uses is removed. One call can do a whole task, such as "play until this fight is over".
- The goal is a player that needs **less and less AI**: what works becomes a normal script, and the AI only improves the script.

## 6. How an AI connects

- The engine and the editor run in a browser tab, and a tab can't be called from outside. So a **small program on the person's computer** speaks MCP to the AI and passes commands to the open tab. It holds no logic of its own. Someone who doesn't use AI doesn't need it.
- **Safety:** only from this computer, with a code that is shown in the editor and typed in once, because any website could try to reach such a program. It may only read until the person allows changes (EST-267). Code from the project still runs in the sandbox and can't use the connection.
- **Files on disk:** an AI that writes code works best with ordinary files and version control. A project can be opened from a folder, and the tab follows changes in it. The browser's own storage stays the way that works everywhere.
- **It mustn't hang:** each call has a limit, a call that takes too long fails alone, "is it alive?" and "start again" always work, and after a break the connection comes back by itself.
- **Changed by the owner on 2026-12-31:** delivered games do have the hooks for looking, acting and testing. For now anyone may use them; permissions come later (`LAYERS.md`, section 9).

## 7. What it changes in the plan

1. **Commands** with checks and read-back, and **a file for each scene**, before more editor panels are built.
2. **Reading a room and the list of events**, along with the triggers. Both need the same information.
3. **Chance from a seed, running without pictures, waiting for something.**
4. **The connection over MCP**, with few tools: look, change, run, play, picture, check.
5. **`walkTo`, and the check that everything can be reached**, with finding a way.
6. **Editor: only the visual work from section 1**, also while the game runs, with the values kept.

What it costs in speed: reading only happens when someone asks, and copies from the core's memory. The numbered list of events is only kept in the editor and in tests. Both have to be measured (`docs/engine/CHOICES.md`, rule 2).

## 8. Open

- Who may do what by default when an AI connects.
- Whether there is also an assistant inside the editor's page. That would need an account with an AI provider, and nothing here depends on it.
