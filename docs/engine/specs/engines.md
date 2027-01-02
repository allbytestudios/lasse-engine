# ENGINES: ideas from six other engines

Studied on 2027-01-01 by AI agents, which compared each engine with ours and ran none of them. Nothing here was measured. Only ideas were taken: no code, no texts. The licences differ, and Defold's forbids selling it or what is made from it as an engine, so nothing of its code may come near ours.

| Engine | Read | Licence |
|---|---|---|
| GDevelop | source, `7cbb3b0` | MIT |
| Phaser | source, 4.3.0 | MIT |
| Excalibur | source, `63112df` | BSD-2-Clause |
| PlayCanvas | source of engine, editor, docs and MCP server | MIT |
| Defold | manuals, and parts of the source (1.14.4) | its own |
| Construct 3 | search summaries of its public pages, and its public examples | closed |

## Done

- Plants sway by a lean in the drawing rows, and not with a filter for each (GDevelop, Phaser).
- What the camera can't see isn't drawn (both).
- Sound comes back after an interruption on an iPhone (Phaser).
- Every wait of a story ends, also when what it waits for is cut off (Excalibur).

## Worth taking, the most useful first

| Idea | From | Ours now |
|---|---|---|
| Changing data, such as a position or an effect, in the running scene, and beginning again only for code. A recording has to know of it | PlayCanvas, Defold | Any changed file begins the scene again |
| After a change of code, playing the recording up to the same moment | none of them | Recordings are there, and this isn't |
| Interface that holds to an edge of the screen, with its safe area, and another arrangement upright and sideways | Defold, Construct, PlayCanvas | One fixed screen. Only the touch controls know the safe area |
| Drawing between two steps, so that 90 and 120 Hz screens are smooth | Excalibur | 60 pictures a second at most are different |
| The settings of a script described by its types and a few comments, for fields, pickers, checks and AI at once | PlayCanvas | Fields are guessed from the values |
| A few tools to edit over MCP: read a scene, change nodes, what changed, undo, a named checkpoint | PlayCanvas, which has 130 and pays for it with very long descriptions | Only playing |
| Changed values of a placed scene are marked, with "back to the original" and "for all" | Construct, PlayCanvas | Settings for each copy, without marks. What is deeper inside can't be changed |
| Events as numbered sentences, with the same numbers on the scene and the running step lit up | Construct | The data is there, and no view |
| Downloads are tried again a few times, and the player can too | Defold, Phaser | One try |
| A limit for the sharpness: a phone with ratio 3 draws nine points for each one | Defold | At least 2, without a limit |
| Lowering the sharpness by itself when pictures come too slowly | GDevelop | Nothing |
| Loading the next room early; files named by what is in them, with a list for each room | GDevelop, Defold | Pictures load with their room |
| Pixel art that stays even at any zoom, with a small shader | Excalibur | Nearest point, which is uneven at 1.25 |
| Pictures and heights for the squares of a board | Excalibur | One color for a kind |
| Ready-made scripts: line of sight, follow, patrol, drag and drop, platform | Construct | `Walk`, ways and sight on a board |
| Maps of Tiled turned into our own files once, in the editor | Excalibur | Nothing, and no tile maps |
| Names of rooms, sheets and sounds as types | Excalibur | Wrong names are errors while running |
| Short guides for AI that makes games, tested with the code | Phaser | Documents for people who build the engine |
| Particles; more curves, such as one that overshoots; a profiler by script and effect | several | Nothing |

## What not to do

- **Changing living objects when code changes** (GDevelop, `swap()` in PlayCanvas): old state meets new code, and mistakes are silent.
- **Conditions checked in every step** (Construct, GDevelop): people stumble over "only once" and over waits that overlap.
- **Several scenes at once** (Phaser, Defold): listeners that outlive their scene, and nobody knows who has the keys.
- **Entities, components and systems** (Excalibur): more to learn and to get wrong, and the core packs its data already.
- **Names and messages as free text** (Defold, Phaser): mistakes show late.
- **A filter for each picture**, random numbers outside the seed, fixed limits for the number of things, and real waiting time inside a game.
