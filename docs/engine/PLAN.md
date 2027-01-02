# What comes next, and why

From 2027-01-01, after a review of the engine that the owner asked for. The aim: someone changes a game, sees it at once, lets it be played and tested, and can trust what was tested. Each point was compared with the code.

## First: tests that can be trusted

| | State |
|---|---|
| Several games at once, each with its own commands | Done (`MCP.md`) |
| Wrong commands are refused before the game hears of them | Done |
| Every action ends, with a reason, and says when the game takes input again | Was there already |
| Nothing waits for ever for a movement that was cut off | Done (`STORIES.md`) |
| A recording says which engine, game and files it was made with | **Next.** It knows the version of its form, the seed, the settings and the start, but not the build |
| A recording notices more than looks | **Next.** Its marks cover the room, what is drawn, the characters and chance. What the game remembers isn't in them, and neither are values of scripts. Older recordings have to stay readable |
| A difference says what is different | Now it says in which step. It should say what was expected and what came |
| Playing the same build again and testing a new one are two things | Not told apart yet |

## Second: quicker, and for any game

1. Times from a change to a playable page, and to the result of its tests. Measured first, so that what follows is worth it.
2. Changed data goes into the running scene. For changed code, the recording is played up to the same moment (`specs/engines.md`).
3. Several files that belong together arrive together.
4. Autoplay for any game: whoever plays uses only `look`, actions and the log. What a game knows about its own goals stays in that game. First an example without any other game's code, and a game with a mistake that it has to find.

## Third: numbers, and other people

1. The same rooms in Godot and here: download, start, update, pictures per second, memory. With the conditions written down, and as often as it takes. Only once a whole game is there in both, because before that it says little.
2. Later one small game in two or three other engines for browsers, built the same way in each.
3. A way in for developers from outside: a starter, two examples and a list of what browsers need. The owner decides about publishing packages.

## Words that are easy to mix up

| | Now |
|---|---|
| **Only changed files are sent** | On this computer (`LIVE.md`), for text files. On the websites, program files have names that change with their content, so browsers fetch only those |
| **Only what changed is built again** | In the workspace, yes. The websites are built whole |
| **The game goes on with new code** | No. The scene begins again, with the same settings |

## Not now

3D, programs for desktop and phones outside the browser, and a large library of ready-made rules.
