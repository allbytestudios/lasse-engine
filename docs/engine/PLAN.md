# What comes next, and why

From 2027-01-01, after a review of the engine that the owner asked for. The aim: someone changes a game, sees it at once, lets it be played and tested, and can trust what was tested. Each point was compared with the code.

## First: tests that can be trusted

| | State |
|---|---|
| Several games at once, each with its own commands | Done (`MCP.md`) |
| Wrong commands are refused before the game hears of them | Done |
| Every action ends, with a reason, and says when the game takes input again | Was there already |
| Nothing waits for ever for a movement that was cut off | Done (`STORIES.md`) |
| A recording says which engine, game and files it was made with | Done (`PLAYING.md`, section 3) |
| A recording notices more than looks | Done: also what the game remembers and the values of scripts. Older recordings can still be read |
| A difference says what is different | Done: what was expected and what came, for what the game knows. For pictures it only says that they differ |
| Playing the same build again and testing a new one are two things | Done: `checkRecording` |
| A program can keep a recording over MCP, and check it after a change | Done (`MCP.md`) |

## Second: quicker, and for any game

1. Times from a change to a playable page. Measured on 2027-01-02 with the small example: 0.2 to 0.4 seconds from a folder (`LIVE.md`), about two minutes from a push to the website. So beginning again is quick, and what it costs is the place in the game.
2. For changed code, the recording is played up to the same moment. Done: **Keep my place** (`PLAYER.md`). Changed data that goes into the running scene without a new run isn't there, and is only worth it where playing up to the moment takes long.
3. Several files that belong together arrive together.
4. Autoplay for any game: whoever plays uses only `look`, actions and the log. What a game knows about its own goals stays in that game. The first step is done (`AUTOPLAY.md`): it explores a small game that it doesn't know, and finds the mistake that was put into it. It also plays on a page, at `#room/watch`. Next: play styles, and playing over MCP.

## Third: numbers, and other people

1. The same rooms in Godot and here: download, start, update, pictures per second, memory. With the conditions written down, and as often as it takes. Only once a whole game is there in both, because before that it says little.
2. Later one small game in two or three other engines for browsers, built the same way in each.
3. A way in for developers from outside: a starter, two examples and a list of what browsers need. The owner decides about publishing packages.

## Words that are easy to mix up

| | Now |
|---|---|
| **Only changed files are sent** | On this computer (`LIVE.md`), for text files. On the websites, program files have names that change with their content, so browsers fetch only those |
| **Only what changed is built again** | In the workspace, yes. The websites are built whole |
| **The game goes on with new code** | The scene begins again. With **Keep my place** it then plays the same keys very quickly, and goes on from the same moment |

## Not now

3D, programs for desktop and phones outside the browser, and a large library of ready-made rules.
