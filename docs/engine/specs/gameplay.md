# Ready-made parts for games

Things that many games need and that sit above the engine itself: ways to move, minds for characters, saving, paths, chance and generated worlds. How to read this: `README.md`.

Prefix: `PLAY`.

Estella has many of these as ready-made components. Godot mostly has the building blocks, and shows in its manual how to write the rest as a script. Collision itself, ways through a level and animation state machines have files of their own.

# PLAY: ready-made parts for games

## Moving from above

| # | Spec | Source | Lasse |
|---|---|---|---|
| PLAY-001 | Moving in eight directions: the direction from the keys has a length of at most 1, times a speed (400 px a second in Godot's example). So a diagonal isn't faster. | `M:tutorials/2d/2d_movement.rst` | yes: the script `Walk` |
| PLAY-002 | Turning and driving: left and right turn someone (1.5 radians a second in the example), up and down move along where they look. | `M:tutorials/2d/2d_movement.rst` | no |
| PLAY-003 | Looking at the mouse: someone turns to the pointer every step, and moves toward or away from it. | `M:tutorials/2d/2d_movement.rst` | no |
| PLAY-004 | Walking to a click: someone goes straight to the place and stops within 10 px of it. Without that margin they step over it and back forever. | `M:tutorials/2d/2d_movement.rst` | no |
| PLAY-005 | Godot has no ready-made component for any of these; its manual gives the scripts. | `M:tutorials/2d/2d_movement.rst` | differs: `Walk` is ready made |

## Moving from the side (Estella)

| # | Spec | Source | Lasse |
|---|---|---|---|
| PLAY-006 | `PlatformerController2D` runs, jumps and falls without any code. It sits next to a `CharacterController2D`, which does the collisions. | `E:docs/astro/src/content/docs/gameplay/physics-2d/characters.mdx` | no |
| PLAY-007 | Running reaches 260 px a second. It speeds up with 2400 px/s² on the ground and 1500 in the air, and slows down with 3000 and 900. | `E:docs/astro/src/content/docs/gameplay/physics-2d/characters.mdx` | no |
| PLAY-008 | A jump starts at 620 px a second, against a gravity of 1600 px/s². While falling, gravity is 1.25 times as strong. Falling is never faster than 1000 px a second. | `E:docs/astro/src/content/docs/gameplay/physics-2d/characters.mdx` | no |
| PLAY-009 | Letting go of the jump key early keeps half of the upward speed (`jumpCut` 0.5), for low and high jumps. | `E:docs/astro/src/content/docs/gameplay/physics-2d/characters.mdx` | no |
| PLAY-010 | A jump up to 0.1 s after walking off an edge still counts as a jump from the ground (`coyoteTime`). | `E:docs/astro/src/content/docs/gameplay/physics-2d/characters.mdx` | no |
| PLAY-011 | A jump that is pressed up to 0.12 s before landing happens on landing (`jumpBuffer`). | `E:docs/astro/src/content/docs/gameplay/physics-2d/characters.mdx` | no |
| PLAY-012 | `airJumps` allows more jumps before landing. It is 0 by default. | `E:docs/astro/src/content/docs/gameplay/physics-2d/characters.mdx` | no |
| PLAY-013 | Down with jump drops through a platform that is solid from above only, for 0.2 s. | `E:docs/astro/src/content/docs/gameplay/physics-2d/characters.mdx` | no |
| PLAY-014 | A jump from a moving platform keeps the platform's speed by default. | `E:docs/astro/src/content/docs/gameplay/physics-2d/characters.mdx` | no |
| PLAY-015 | A dash is off until `dashSpeed` is above 0. It lasts 0.18 s, without gravity, and the next can come 0.35 s later. In the air there is one until landing. | `E:docs/astro/src/content/docs/gameplay/physics-2d/characters.mdx` | no |
| PLAY-016 | A dash costs 20 of the character's `Stamina`, if it has that, and during it no blow lands on its `Health`. | `E:docs/astro/src/content/docs/gameplay/physics-2d/characters.mdx` | no |
| PLAY-017 | A key press is remembered until the next fixed step, so a quick tap between two steps isn't lost. | `E:docs/astro/src/content/docs/gameplay/physics-2d/characters.mdx` | no |
| PLAY-018 | With `readKeyboard` false, something else gives the input through fields: a touch control, or the mind of an enemy. | `E:docs/astro/src/content/docs/gameplay/physics-2d/characters.mdx` | partly: only the keys of the whole game can be replaced |
| PLAY-019 | `enabled` false stops the controller, for a conversation or a film. | `E:docs/astro/src/content/docs/gameplay/physics-2d/characters.mdx` | yes: `Script.talk` for a conversation, `Walk.locked` for the rest |

## State machines (Estella)

| # | Spec | Source | Lasse |
|---|---|---|---|
| PLAY-020 | A `StateMachineAgent` runs a machine from a file or from code. Each state can have an action when it begins, in every update, and when it ends. | `E:docs/astro/src/content/docs/gameplay/ai/state-machines.mdx` | no |
| PLAY-021 | After a change of state, `onEnter` of the new state runs in the next update, not at once. | `E:sdk/src/ai/fsm/FsmRunner.ts:48` | no |
| PLAY-022 | Transitions are tried in the order they are written. The first that may go is taken, and there is at most one in an update. | `E:sdk/src/ai/fsm/FsmRunner.ts:53` | no |
| PLAY-023 | In an update with a transition, the old state runs `onExit` but not `onUpdate`. | `E:sdk/src/ai/fsm/FsmRunner.ts:53`, `E:sdk/src/ai/fsm/FsmRunner.ts:64` | no |
| PLAY-024 | A transition can ask for a trigger, a condition and a comparison with a remembered value. All that are given have to be true. Without any it goes at once. | `E:sdk/src/ai/fsm/FsmRunner.ts:68` | no |
| PLAY-025 | A condition with a name that isn't registered is never true. | `E:sdk/src/ai/fsm/FsmRunner.ts:75` | no |
| PLAY-026 | A machine that goes to a state that doesn't exist does nothing from then on, without an error at that moment. | `E:sdk/src/ai/fsm/FsmRunner.ts:45` | no |
| PLAY-027 | Giving an agent another machine starts that from its first state. What it remembered stays. | `E:sdk/src/ai/fsm/FsmPlugin.ts:95` | no |
| PLAY-028 | Machines stand still while the game is paused: an update of 0 seconds does nothing. | `E:sdk/src/ai/fsm/FsmPlugin.ts:70` | no |

## What a character remembers: the blackboard

| # | Spec | Source | Lasse |
|---|---|---|---|
| PLAY-029 | Each character has a blackboard: values by name, for its machine or tree and for the game's code. | `E:docs/astro/src/content/docs/gameplay/ai/blackboard.mdx` | partly: only `world.memory`, for the whole game |
| PLAY-030 | A trigger stays set until a transition uses it up. If nothing uses it, it goes off much later. | `E:sdk/src/ai/fsm/Blackboard.ts:32` | no |
| PLAY-031 | `==` and `!=` compare without converting, so the text "3" isn't the number 3. `<` and `>` turn both into numbers. | `E:sdk/src/ai/fsm/Blackboard.ts:51` | no |
| PLAY-032 | A name that was never set is `undefined`: not equal to anything, and false. | `E:sdk/src/ai/fsm/Blackboard.ts:50` | no |

## Behaviour trees (Estella)

| # | Spec | Source | Lasse |
|---|---|---|---|
| PLAY-033 | A tree is asked from its root in every update. Each part answers success, failure or still running. | `E:docs/astro/src/content/docs/gameplay/ai/behavior-trees.mdx`, `E:sdk/src/ai/bt/BtRunner.ts:29` | no |
| PLAY-034 | A sequence or a choice begins again with its first child each time, also when a later child was still running. So conditions at the front are always checked again. | `E:sdk/src/ai/bt/BtRunner.ts:108` | no |
| PLAY-035 | A sequence stops at the first failure, and a selector at the first success. Both stop at a child that is still running. | `E:sdk/src/ai/bt/BtRunner.ts:114` | no |
| PLAY-036 | An empty sequence succeeds and an empty selector fails. | `E:sdk/src/ai/bt/BtRunner.ts:119` | no |
| PLAY-037 | A parallel runs all children each time. By default it needs all to succeed and fails with one failure; with the policy `one`, one success is enough. | `E:sdk/src/ai/bt/BtRunner.ts:122` | no |
| PLAY-038 | An action that returns nothing counts as success. An action or condition that isn't registered counts as failure. | `E:sdk/src/ai/bt/BtRunner.ts:45`, `E:sdk/src/ai/bt/BtRunner.ts:51` | no |
| PLAY-039 | An inverter turns success and failure around, a succeeder always gives success. Both leave "still running" as it is. | `E:sdk/src/ai/bt/BtRunner.ts:55`, `E:sdk/src/ai/bt/BtRunner.ts:60` | no |
| PLAY-040 | A repeater runs its child again in the next update, and counts failures as well. A count of 0 repeats forever. | `E:sdk/src/ai/bt/BtRunner.ts:64` | no |
| PLAY-041 | `wait` succeeds after so many seconds of game time. It is the tree that keeps the time, not the action. | `E:sdk/src/ai/bt/BtRunner.ts:77` | no |
| PLAY-042 | A part that changes the answer of its child fails if it has no child. | `E:sdk/src/ai/bt/BtRunner.ts:98` | no |
| PLAY-043 | Machines, trees and graphs use the same list of actions and conditions by name. Ready-made ones play animations and sounds and set properties. Registering a name again replaces it. | `E:docs/astro/src/content/docs/gameplay/ai/actions.mdx` | partly: scripts by name, no actions |

## Seeing and hearing (Estella)

| # | Spec | Source | Lasse |
|---|---|---|---|
| PLAY-044 | A `Perceiver` sees what has a `PerceptionTarget`: within 220 units and all around by default. `fovDegrees` makes it a cone, along `facingAxis`. | `E:docs/astro/src/content/docs/gameplay/ai/perception.mdx` | partly: an area notices who is in it, without a cone or walls |
| PLAY-045 | Something exactly at the edge of the range is seen, and something at the same place always is. | `E:sdk/src/ai/perception/sense.ts:56`, `E:sdk/src/ai/perception/sense.ts:59` | no |
| PLAY-046 | If several are in sight, only the nearest is reported. It never sees itself. | `E:sdk/src/ai/perception/PerceptionPlugin.ts:71` | no |
| PLAY-047 | Solid things in between block the view, if the game uses physics. Something in the last 2 % of the way doesn't count, nor do the two themselves. | `E:sdk/src/ai/perception/PerceptionPlugin.ts:113` | no |
| PLAY-048 | The answer is ready before the game's scripts run in the same frame: whether it sees something, where, how far, and which way. | `E:docs/astro/src/content/docs/gameplay/ai/perception.mdx` | no |
| PLAY-049 | A `Noise` is heard within `hearingRange` times its loudness, also through walls. `hearingRange` is 0 by default: deaf. | `E:docs/astro/src/content/docs/gameplay/ai/perception.mdx`, `E:sdk/src/ai/perception/PerceptionPlugin.ts:84` | no |
| PLAY-050 | A noise is heard one frame after it was made. The nearest counts, and nobody hears their own. | `E:docs/astro/src/content/docs/gameplay/ai/perception.mdx`, `E:sdk/src/ai/perception/PerceptionPlugin.ts:85` | no |
| PLAY-051 | The place of the last noise is kept, and `sinceHeard` counts the seconds since then. It is −1 if nothing was ever heard. | `E:docs/astro/src/content/docs/gameplay/ai/perception.mdx`, `E:sdk/src/ai/perception/PerceptionPlugin.ts:91` | no |

## Health and stamina (Estella)

| # | Spec | Source | Lasse |
|---|---|---|---|
| PLAY-052 | Damage is an event, and only one place takes it from `Health` (100 of 100 by default). Health never goes below 0, and a blow on someone who has 0 is ignored. | `E:sdk/src/gameplay/Health.ts:102` | no |
| PLAY-053 | After a blow, `graceTime` seconds go by in which others don't land. It is 0 by default. | `E:sdk/src/gameplay/Health.ts:112` | no |
| PLAY-054 | `poise` is how much damage makes someone stagger. The damage adds up, and starts from 0 again after a stagger. With 0, the default, nobody staggers. | `E:sdk/src/gameplay/Health.ts:117` | no |
| PLAY-055 | Something that costs stamina is allowed while there is any left, also if it costs more than that. It then goes to 0. | `E:sdk/src/gameplay/Stamina.ts:50`, `E:sdk/src/gameplay/Stamina.ts:65` | no |
| PLAY-056 | Stamina comes back 0.7 s after the last use, with 26 a second. | `E:sdk/src/gameplay/Stamina.ts:77` | no |
| PLAY-057 | Someone without `Stamina` can do everything for free. | `E:sdk/src/gameplay/Stamina.ts:65` | no |

## Graphs instead of scripts (Estella)

| # | Spec | Source | Lasse |
|---|---|---|---|
| PLAY-058 | A script graph is a script made of boxes and wires. One kind of wire says what comes next; the other carries values. | `E:docs/astro/src/content/docs/gameplay/script-graphs.mdx` | no |
| PLAY-059 | A graph begins at an event: the start, every frame, the end, or a named event such as someone entering an area. | `E:docs/astro/src/content/docs/gameplay/script-graphs.mdx` | no |
| PLAY-060 | A value is worked out when a box needs it. A box without a "next" wire is worked out once for each box that runs, so two inputs get the same random number. | `E:docs/astro/src/content/docs/gameplay/script-graphs.mdx` | no |
| PLAY-061 | A sequence finishes everything behind its first pin before it begins with the second. It has 1 to 16 pins. | `E:docs/astro/src/content/docs/gameplay/script-graphs.mdx` | no |
| PLAY-062 | A delay that is already counting can't be started again. | `E:docs/astro/src/content/docs/gameplay/script-graphs.mdx`, `E:sdk/src/logic/ScriptGraphRunner.ts:362` | no |
| PLAY-063 | A graph that takes more than 4096 steps in one update is stopped for good, and the box where it happened is named. So a loop without an end doesn't freeze the game. | `E:docs/astro/src/content/docs/gameplay/script-graphs.mdx`, `E:sdk/src/logic/ScriptGraphRunner.ts:311` | partly: only the studio's checks have a time limit |
| PLAY-064 | Graphs can call each other, 16 deep. A graph that is called can't have a delay, because a call ends in the same step. | `E:docs/astro/src/content/docs/gameplay/script-graphs.mdx`, `E:sdk/src/logic/ScriptGraphRunner.ts:441` | no |
| PLAY-065 | Each object that uses a graph has its own values for the graph's variables. | `E:docs/astro/src/content/docs/gameplay/script-graphs.mdx` | yes: for scripts |
| PLAY-066 | Something that is missing, such as a graph or an action, is reported once and not every frame. | `E:docs/astro/src/content/docs/gameplay/script-graphs.mdx` | no |

## Saving

| # | Spec | Source | Lasse |
|---|---|---|---|
| PLAY-067 | Godot has no ready-made saving. Its manual puts what must be kept in a group `Persist`, asks each node for its values with `save()`, and writes them as a line of JSON each. | `M:tutorials/io/saving_games.rst` | partly: `world.memory` lasts between rooms, not after the page closes |
| PLAY-068 | Loading first removes the nodes that are kept, or else they are there twice. Then it makes them again from their scenes. | `M:tutorials/io/saving_games.rst` | no |
| PLAY-069 | JSON doesn't know places, colours and rectangles. They have to be taken apart when saving and put together when loading. | `M:tutorials/io/saving_games.rst` | no |
| PLAY-070 | A kept node inside another kept node needs more care: the parents have to be loaded first. | `M:tutorials/io/saving_games.rst` | no |
| PLAY-071 | `ConfigFile` keeps settings in groups by name. Asking for one that isn't there gives the fallback, or an error without a fallback. | `C:ConfigFile.get_value` | no |
| PLAY-072 | Estella's `SaveManager` saves plain data in named slots, each with a version and the time. An empty or unreadable slot loads as `null`. | `E:docs/astro/src/content/docs/scripting/save.mdx`, `E:sdk/src/scene/saveGame.ts:84` | no |
| PLAY-073 | For each version there is a step that turns old data into the next form. Loading runs all steps in order. | `E:docs/astro/src/content/docs/scripting/save.mdx`, `E:sdk/src/scene/saveGame.ts:31` | no |
| PLAY-074 | A save from a newer version is an error, and so is a step that is missing. Nothing is overwritten. | `E:sdk/src/scene/saveGame.ts:27`, `E:sdk/src/scene/saveGame.ts:33` | no |
| PLAY-075 | In a browser, saves are in `localStorage`, under `save:` and the name of the slot. The browser limits how much fits. | `E:docs/astro/src/content/docs/scripting/save.mdx`, `E:sdk/src/scene/saveGame.ts:70` | no: only the studio keeps code there |
| PLAY-076 | `saveAsync` waits until the data is really written, for places where that takes time. | `E:docs/astro/src/content/docs/scripting/save.mdx`, `E:sdk/src/scene/saveGame.ts:78` | no |

## Paths and following them (Godot)

| # | Spec | Source | Lasse |
|---|---|---|---|
| PLAY-077 | A `Path2D` holds a `Curve2D`: points with a handle on each side. Without handles, which is the default, the line between points is straight. | `C:Path2D.curve`, `C:Curve2D.add_point` | no |
| PLAY-078 | Going along a curve from 0 to 1 between two points isn't at an even speed. For that, Godot divides the curve in equal pieces first and measures in pixels. | `M:tutorials/math/beziers_and_curves.rst` | no |
| PLAY-079 | The pieces are 5 px long by default (`bake_interval`) and are made the first time they are needed after a change. | `C:Curve2D.bake_interval`, `S:scene/resources/curve.cpp:909` | no |
| PLAY-080 | `sample_baked(offset)` gives the place after so many pixels. Before the start it is the start, after the end the end. | `C:Curve2D.sample_baked`, `S:scene/resources/curve.cpp:1079` | no |
| PLAY-081 | On a curve without points it is an error and (0, 0). With one point it is that point. | `S:scene/resources/curve.cpp:1073`, `S:scene/resources/curve.cpp:1075` | no |
| PLAY-082 | `get_closest_point` and `get_closest_offset` look at every piece. If two are equally near, the first counts. | `C:Curve2D.get_closest_point`, `S:scene/resources/curve.cpp:1159` | no |
| PLAY-083 | `tessellate` gives points for drawing: more in bends and fewer in straight parts, until the angle is below 4 degrees. | `C:Curve2D.tessellate` | no |
| PLAY-084 | A `PathFollow2D` has to be a direct child of the `Path2D`. What should move is its child. | `C:PathFollow2D`, `S:scene/2d/path_2d.cpp:347` | no |
| PLAY-085 | It doesn't move by itself. A script or a tween changes `progress` (pixels) or `progress_ratio` (0 to 1). | `C:PathFollow2D.progress`, `C:PathFollow2D.progress_ratio` | no |
| PLAY-086 | With `loop` (true by default) a place after the end goes on from the start. Without it, it stops at the end. | `C:PathFollow2D.loop`, `S:scene/2d/path_2d.cpp:431` | no |
| PLAY-087 | With `loop`, a place that is exactly the length of the path stays at the end and doesn't jump to the start. | `S:scene/2d/path_2d.cpp:433` | no |
| PLAY-088 | Changing `loop` doesn't move the follower. It counts from the next change of `progress`. | `S:scene/2d/path_2d.cpp:495` | no |
| PLAY-089 | It turns with the path by default, with +x to the front. `rotates` false keeps its own angle. | `C:PathFollow2D.rotates`, `S:scene/2d/path_2d.cpp:321` | no |
| PLAY-090 | `h_offset` and `v_offset` move it along and beside the path when it turns with it, and otherwise right and down. | `S:scene/2d/path_2d.cpp:321`, `S:scene/2d/path_2d.cpp:326` | no |
| PLAY-091 | Changing the curve moves the followers at once. | `S:scene/2d/path_2d.cpp:259` | no |
| PLAY-092 | Setting `progress_ratio` is an error if there is no path, no curve, or a length of 0. | `S:scene/2d/path_2d.cpp:472` | no |
| PLAY-093 | `progress` that isn't a real number is an error, and the old value stays. | `S:scene/2d/path_2d.cpp:425` | no |

## Paths and following them (Estella)

| # | Spec | Source | Lasse |
|---|---|---|---|
| PLAY-094 | A `Spline` goes through its points in a smooth line by itself. A point can also have its own handles, begin a straight part, or hold its place until the next (`constant`). | `E:sdk/src/spline/curve.ts:13` | no |
| PLAY-095 | `closed` joins the end to the start, and needs three points. With fewer it stays open. | `E:sdk/src/spline/curve.ts:65` | no |
| PLAY-096 | A `PathFollower` does move by itself, 4 units a second by default, evenly along the curve. A negative speed goes backward. | `E:sdk/src/spline/splinePlugin.ts:55` | no |
| PLAY-097 | At the end it goes on from the start (the default), turns back, or stops and sets `playing` to false. | `E:sdk/src/spline/splinePlugin.ts:73` | no |
| PLAY-098 | It keeps its angle by default. With `FaceXY` it looks along the path, also when it goes backward. | `E:sdk/src/spline/splinePlugin.ts:108` | no |
| PLAY-099 | It sets its own position, so it works only at the top of the tree, not inside something that moves. | `E:sdk/src/spline/splinePlugin.ts:49` | no |

## Copying a place, named places, on screen or not

| # | Spec | Source | Lasse |
|---|---|---|---|
| PLAY-100 | `RemoteTransform2D` makes another node follow it: place, angle and size, each of which can be left out. For a camera that follows without being a child. | `C:RemoteTransform2D`, `C:RemoteTransform2D.update_position` | partly: a camera can follow the player |
| PLAY-101 | It copies when it moves itself. If the other node is moved, that stays until then. | `S:scene/2d/remote_transform_2d.cpp:128` | no |
| PLAY-102 | It copies the place in the world by default, or the place in the parent with `use_global_coordinates` false. | `C:RemoteTransform2D.use_global_coordinates` | no |
| PLAY-103 | A target that is itself, one of its parents or something inside it is ignored, without an error. | `S:scene/2d/remote_transform_2d.cpp:37` | no |
| PLAY-104 | If the target is removed and another one gets its name, `force_update_cache` is needed to find that. | `C:RemoteTransform2D.force_update_cache` | no |
| PLAY-105 | `Marker2D` is a named place that shows as a cross in the editor only, 10 px by default. In the game it is an empty node. | `C:Marker2D.gizmo_extents`, `S:scene/2d/marker_2d.cpp:85` | partly: an empty node, without a cross |
| PLAY-106 | Estella's `Marker` also has a type and properties as text. Objects from the map editor Tiled become markers. | `E:docs/astro/src/content/docs/gameplay/markers.mdx` | no |
| PLAY-107 | `nearestMarkers` gives those of a type or with certain properties, nearest first, within a radius and up to a number. Without a radius, distance doesn't matter. | `E:docs/astro/src/content/docs/gameplay/markers.mdx`, `E:sdk/src/gameplay/nearest.ts:102` | no |
| PLAY-108 | A trigger area in Estella is a marker with a shape that notices others and blocks nobody. | `E:docs/astro/src/content/docs/gameplay/markers.mdx` | yes: `Area` |
| PLAY-109 | `VisibleOnScreenNotifier2D` tells `screen_entered` and `screen_exited` for its rectangle, 20×20 px around its place by default. | `C:VisibleOnScreenNotifier2D.rect`, `C:VisibleOnScreenNotifier2D.screen_entered` | no |
| PLAY-110 | `is_on_screen` is always false in the first frame, because it is found out while drawing. | `C:VisibleOnScreenNotifier2D.is_on_screen` | no |
| PLAY-111 | Removing it while it is on screen gives no `screen_exited`. | `S:scene/2d/visible_on_screen_notifier_2d.cpp:117` | no |
| PLAY-112 | `VisibleOnScreenEnabler2D` stops a node, by default its parent, while the rectangle isn't on screen, for enemies that wait. The node starts stopped. | `C:VisibleOnScreenEnabler2D.enable_node_path`, `S:scene/2d/visible_on_screen_notifier_2d.cpp:220` | no |

## Trails

| # | Spec | Source | Lasse |
|---|---|---|---|
| PLAY-113 | Estella's `TrailRenderer` draws a ribbon behind something that moves. Each point lasts 0.5 s. The ribbon goes from 20 units wide to 0, and from white to clear. | `E:docs/astro/src/content/docs/graphics/sprites/effects.mdx` | no |
| PLAY-114 | A new point comes after 5 units of movement. With 0 there is one every frame. | `E:docs/astro/src/content/docs/graphics/sprites/effects.mdx` | no |
| PLAY-115 | `emitting` false lets go of the trail, which stays where it is and fades. | `E:docs/astro/src/content/docs/graphics/sprites/effects.mdx` | no |
| PLAY-116 | After a jump to another place, `Trail.clear` is needed, or the ribbon goes across the whole map. | `E:docs/astro/src/content/docs/graphics/sprites/effects.mdx` | no |
| PLAY-117 | Godot has no trail. `Line2D` can draw one: a script adds a point each step and removes the oldest. It is 10 px wide by default, and a curve and a gradient change width and colour along it. | `C:Line2D.add_point`, `C:Line2D.remove_point`, `C:Line2D.width`, `C:Line2D.width_curve`, `C:Line2D.gradient` | no |

## Chance

| # | Spec | Source | Lasse |
|---|---|---|---|
| PLAY-118 | Godot chooses a new seed each time a game starts. `seed()` with a fixed number gives the same row of numbers every time. | `C:@GlobalScope.randomize`, `C:@GlobalScope.seed` | no: only the browser's own |
| PLAY-119 | A `RandomNumberGenerator` has a seed and a row of its own, so other parts of the game can't disturb it. | `C:RandomNumberGenerator.seed`, `M:tutorials/math/random_number_generation.rst` | no |
| PLAY-120 | Saving `state` and putting it back later goes on with the same numbers. The seed has to be set before the state. | `C:RandomNumberGenerator.state`, `C:RandomNumberGenerator.seed` | no |
| PLAY-121 | Seeds that look alike can give rows that look alike. A text can be made into a seed with `hash`. | `C:RandomNumberGenerator.seed`, `M:tutorials/math/random_number_generation.rst` | no |
| PLAY-122 | `randf` gives 0.0 to 1.0 and can give both. `randi_range` and `randf_range` include both limits. | `C:@GlobalScope.randf`, `C:@GlobalScope.randi_range`, `C:@GlobalScope.randf_range` | no |
| PLAY-123 | `randfn` gives numbers around a middle (0 by default), with a usual distance of 1: most are close to it, few are far. | `C:RandomNumberGenerator.randfn` | no |
| PLAY-124 | `rand_weighted` gives a place in a list, more often where the weight is larger. An empty list gives −1 and an error. | `C:RandomNumberGenerator.rand_weighted` | no |
| PLAY-125 | `pick_random` and `shuffle` of a list always use the common row, not a generator of your own. `pick_random` of an empty list gives null and an error. | `C:Array.pick_random`, `C:Array.shuffle` | no |
| PLAY-126 | A shuffle bag feels fairer than chance: shuffle all choices, take them one by one, and shuffle again when it is empty. Nothing comes back before everything has been. | `M:tutorials/math/random_number_generation.rst` | no |
| PLAY-127 | Noise gives values that change gradually with the place, for ground and clouds. In Godot, `FastNoiseLite` gives a value for a place with `get_noise_2d(x, y)`. | `M:tutorials/math/random_number_generation.rst`, `C:Noise.get_noise_2d` | no |
| PLAY-128 | `seed` is 0 by default, so noise is the same in every game until the game sets another one. | `C:FastNoiseLite.seed` | no |
| PLAY-129 | Most values are between −1 and 1, but not all: some cellular kinds go above 1. | `C:FastNoiseLite` | no |
| PLAY-130 | `frequency` (0.01) says how fast the values change. A low one gives smooth, wide shapes, a high one rough, small ones. | `C:FastNoiseLite.frequency` | no |
| PLAY-131 | There are six kinds: smooth simplex (the default), simplex, cellular, Perlin, value cubic and value. | `C:FastNoiseLite.noise_type` | no |
| PLAY-132 | Several layers of noise are added by default (`FRACTAL_FBM`): 5 of them, each twice as fine (`fractal_lacunarity`) and half as strong (`fractal_gain`) as the one before. `FRACTAL_NONE` gives one plain layer. | `C:FastNoiseLite.fractal_octaves`, `C:FastNoiseLite.fractal_lacunarity`, `C:FastNoiseLite.fractal_gain`, `C:FastNoiseLite.fractal_type` | no |
| PLAY-133 | Cellular noise makes regions around points, for cells or stones. It gives the distance to the nearest point by default, or one value for each region. `cellular_jitter` 0 puts the points in an even grid. | `C:FastNoiseLite.cellular_return_type`, `C:FastNoiseLite.cellular_jitter` | no |
| PLAY-134 | `domain_warp_enabled` bends the noise with other noise, by at most 30 by default. It is off by default. | `C:FastNoiseLite.domain_warp_enabled`, `C:FastNoiseLite.domain_warp_amplitude` | no |
| PLAY-135 | `offset` moves the place that is looked at, for clouds that drift. | `C:FastNoiseLite.offset` | no |
| PLAY-136 | `get_seamless_image` gives a picture whose edges fit together, for repeating it. By default it blends the edges over 0.1 of the size. | `C:Noise.get_seamless_image`, `C:Noise` | no |
| PLAY-137 | `NoiseTexture2D` makes a picture of 512×512 from noise, with the values stretched to 0 to 1. It is made in the background: until `changed` is sent, `get_image` can give null. | `C:NoiseTexture2D`, `C:NoiseTexture2D.width`, `C:NoiseTexture2D.normalize` | no |
| PLAY-138 | Estella's `createRng(seed)` gives the same row in every browser. The seed is a number, a text or a list of them. | `E:sdk/src/math/random.ts:52`, `E:sdk/src/math/random.ts:158` | no |
| PLAY-139 | Its `float` is at least 0 and always below 1. `int(min, max)` includes both limits, each number is equally likely, and limits that aren't whole numbers are an error. | `E:sdk/src/math/random.ts:98`, `E:sdk/src/math/random.ts:102` | no |
| PLAY-140 | `fork(label)` makes another row from the seed and the label. How many numbers were already taken doesn't matter, so adding a step in one place doesn't change the rest. | `E:sdk/src/math/random.ts:153` | no |
| PLAY-141 | Choosing from an empty list is an error. A weight of 0 is never chosen, and all weights 0 is an error. | `E:sdk/src/math/random.ts:119`, `E:sdk/src/math/random.ts:124` | no |
| PLAY-142 | `shuffle` gives a new list and leaves the old one as it was. | `E:sdk/src/math/random.ts:142` | no |

## Generated worlds (Estella)

| # | Spec | Source | Lasse |
|---|---|---|---|
| PLAY-143 | The same rules, seed and name always make the same world, in whichever order its parts are made. | `E:docs/astro/src/content/docs/world/generation.mdx` | no |
| PLAY-144 | Rules are data: kinds of land (biomes), groups of things (recipes) and layers. They can be a file, which is checked when it loads; a mistake is reported with its place. | `E:docs/astro/src/content/docs/world/generation.mdx` | no |
| PLAY-145 | Everything is decided from values that each place has. In 2D that is slow noise such as moisture and temperature, and values that the game adds itself. | `E:docs/astro/src/content/docs/world/generation.mdx` | no |
| PLAY-146 | A biome says between which values it belongs, with soft edges. Where two overlap, each place takes one by chance, so they mix instead of meeting at a line. | `E:docs/astro/src/content/docs/world/generation.mdx` | no |
| PLAY-147 | Layers are placed in order, large things first. Each layer tries one place in each cell of a grid. If two groups overlap, a chance number decides which stays. | `E:docs/astro/src/content/docs/world/generation.mdx` | no |
| PLAY-148 | Later layers keep clear of what is already there, unless that layer has `occupies: false`. | `E:docs/astro/src/content/docs/world/generation.mdx` | no |
| PLAY-149 | In a group, something that can't stand is left out; the rest of the group stays. | `E:docs/astro/src/content/docs/world/generation.mdx` | no |
| PLAY-150 | A zone keeps a place free, or gives it a biome: a circle of 10 by default with an edge of 4 where it fades. By default it keeps everything out. | `E:docs/astro/src/content/docs/world/generation.mdx` | no |
| PLAY-151 | `createWorld2D` makes the world in squares of 512 units, around the camera or places that the game gives. They come within 1.5 squares and go beyond 2.5. | `E:sdk/src/worldgen/world2d.ts:61` | no |
| PLAY-152 | It draws nothing. The game's `publish` shows a square, and returns a function that takes it away again. | `E:sdk/src/worldgen/world2d.ts:80` | no |
| PLAY-153 | Each square also says which biome each cell of 32 units has, for the ground tiles. | `E:sdk/src/worldgen/world2d.ts:53` | no |
| PLAY-154 | What players change is kept apart from the rules: removed, moved, turned or enlarged, by the fixed name of each thing. A save only holds those changes. | `E:sdk/src/worldgen/diffs.ts:14`, `E:sdk/src/worldgen/diffs.ts:36` | no |
| PLAY-155 | Loading changes makes only the squares again in which something is different. | `E:sdk/src/worldgen/diffs.ts:70` | no |
| PLAY-156 | The number of the rules' version is kept with a world. Rules that don't have that version any more give an error, not another world. | `E:docs/astro/src/content/docs/world/generation.mdx` | no |
| PLAY-157 | Something can be put back with `restore`, for a tree that grows again. | `E:sdk/src/worldgen/diffs.ts:44` | no |
| PLAY-158 | Godot has nothing ready made for worlds. It has noise (PLAY-127), chance and tile maps to write one with. | `M:tutorials/math/random_number_generation.rst` | no |

**Easy to get wrong**
- A state's `onEnter` comes one update late, and the update of the change has no `onUpdate` (PLAY-021, PLAY-023).
- Walking to a place needs a margin at the end (PLAY-004).
- A trigger that nothing used yet fires much later (PLAY-029 and the row after it).
- Loading without removing first gives everything twice (PLAY-068), and a place or colour doesn't survive JSON (PLAY-069).
- `RandomNumberGenerator` with a fixed seed doesn't make `shuffle` repeatable (PLAY-125).
- Noise doesn't get a new seed by itself (PLAY-128), though chance does (PLAY-118). And it doesn't stay between −1 and 1 for certain (PLAY-129).
- `progress_ratio` 1.0 with `loop` is the end, not the start (PLAY-087).
- A follower on a `Path2D` stands still until something changes its `progress` (PLAY-085).
- An enemy that is removed on screen never says that it left the screen (PLAY-111).
- A trail goes across the map after a jump to another place (PLAY-116).

**Godot and Estella differ**
- Godot gives building blocks and example scripts (PLAY-001, PLAY-067, PLAY-117); Estella gives components with settings (PLAY-006, PLAY-020, PLAY-052, PLAY-113).
- A curve in Godot has handles at each point (PLAY-077); in Estella it goes through the points smoothly by itself (PLAY-094).
- A follower in Godot is moved by a script; in Estella it has a speed (PLAY-096).
- Godot can save the place in a row of chance numbers (PLAY-120). In the code of Estella's generator there is no way to do that; it makes separate rows by name instead (PLAY-140).
- Chance from 0 to 1 can be exactly 1.0 in Godot (PLAY-122), and never in Estella (PLAY-138 and the row after it).
- Neither has conversations ready made: we found no component or guide for them. In Estella a table of texts can be loaded as data (`E:docs/astro/src/content/docs/assets/overview.mdx`).

## Covered

**From Godot:** `Path2D`, `PathFollow2D`, `Curve2D`, `RemoteTransform2D`, `Marker2D`, `VisibleOnScreenNotifier2D`, `VisibleOnScreenEnabler2D`, `RandomNumberGenerator`, the chance functions of `@GlobalScope` and `Array`, `ConfigFile` (briefly), `Line2D` (as a trail), `FastNoiseLite`, `Noise` and `NoiseTexture2D` (in 2D); the manual's `2d_movement`, `beziers_and_curves`, `random_number_generation` and `saving_games`. **From Estella:** the guides for the platformer controller, state machines, behaviour trees, blackboard, actions, perception, markers, script graphs, saving, trails and generated worlds, and `sdk/src/ai`, `gameplay` (`Health`, `Stamina`, `nearest`), `math/random.ts`, `scene/saveGame.ts`, `spline`, `worldgen` (2D).

**Left out:** Estella's `Hunter`, `MeleeAttack`, first-person and third-person controllers (only for 3D), building pieces and path traffic (made for 3D models), plants, planets and terrain of `WorldGen` (3D), `Terrain bands` and road decals (drawing, not play), multiplayer (as agreed), noise in 3D and as a normal map (3D or light), ways through a level and `NavAgent` (in another file), `CharacterController2D` (collision, in another file).
