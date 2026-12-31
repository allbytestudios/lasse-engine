# Areas

Places that notice who comes in and goes out: event triggers, reach, hurt boxes, pickups, zones with their own gravity or sound, and things to click. How to read this: `README.md`.

Prefix: `AREA`.

In Godot's text below, a **step** is one physics step (60 a second unless changed), the **flush** is the moment when the server hands over what it found, and a **pair** is one shape of the area with one shape of something else.

## What is noticed

| # | Spec | Source | Lasse |
|---|---|---|---|
| AREA-001 | An `Area2D` notices physics bodies (`body_entered`, `body_exited`) and other areas (`area_entered`, `area_exited`), as two separate families of signals and lists. | `C:Area2D.body_entered`, `C:Area2D.area_entered` | partly: characters (`enter`, `leave`); other areas are started (`areaEnter`, `areaLeave`) |
| AREA-002 | Static bodies, such as walls, count as bodies. A mask that has the wall's layer makes the area report walls as well. | `S:modules/godot_physics_2d/godot_area_pair_2d.cpp:36`, `C:Area2D.body_entered` | no: an area never notices a `Solid` |
| AREA-003 | The collision shapes of a `TileMapLayer` count as bodies. The signal gives the layer node, not a tile. | `S:scene/2d/tile_map_layer.cpp:896`, `C:Area2D.body_entered` | no |
| AREA-004 | Tiles are grouped in blocks of 16 × 16 cells with one body per block and kind (`physics_quadrant_size`, default 16). `get_coords_for_body_rid` with the id from `body_shape_entered` gives the block. With a size of 1 it gives the exact cell. | `C:TileMapLayer.physics_quadrant_size`, `C:TileMapLayer.get_coords_for_body_rid` | no |
| AREA-005 | All blocks belong to the same node, so `body_entered` comes once for the whole layer, however many tiles are touched. It comes once more only after the area has left all of them. | `S:scene/2d/tile_map_layer.cpp:896`, `S:scene/2d/physics/area_2d.cpp:196` | no |
| AREA-006 | Things without a collision object, such as a `Sprite2D`, are never noticed. Only shapes that are direct children of a body or area take part. | `S:scene/2d/physics/collision_shape_2d.cpp:55`, `S:scene/2d/physics/collision_object_2d.cpp:587` | yes: only characters and areas, by their `Shape` children |
| AREA-007 | An area without any shape notices nothing and is noticed by nothing. The editor warns about it. | `S:scene/2d/physics/collision_object_2d.cpp:587` | partly: the same, without a warning |
| AREA-008 | Two areas notice each other independently: both, one or neither may report the other (AREA-015, AREA-061). | `S:modules/godot_physics_2d/godot_area_pair_2d.cpp:123`, `S:modules/godot_physics_2d/godot_area_pair_2d.cpp:133` | started |
| AREA-009 | An area can notice the character that it is attached to. Only layers and masks prevent it. | `S:modules/godot_physics_2d/godot_area_pair_2d.cpp:36` | differs: an area never notices the character it belongs to, nor that character's other areas |
| AREA-010 | Only things on the same canvas should be compared. Areas and bodies on different `CanvasLayer`s aren't supported together. | `C:CollisionObject2D` | differs: there is one world without canvas layers |
| AREA-011 | Hiding an area or a body changes nothing about noticing. It only stops mouse picking (AREA-125). | `S:scene/2d/physics/collision_object_2d.cpp:75`, `S:scene/2d/physics/collision_object_2d.cpp:576` | yes: something hidden still notices and is noticed |
| AREA-012 | What a body does (moving, sleeping, frozen) doesn't matter for being inside: a sleeping body stays in the list. | `S:modules/godot_physics_2d/godot_area_pair_2d.cpp:42`, `S:scene/2d/physics/area_2d.cpp:463` | yes: nothing sleeps |

**Easy to get wrong**
- An area with the default mask reports the floor and the walls, because everything starts on layer 1 (AREA-002, AREA-013).
- A sensor that belongs to a character reports that character at once (AREA-009).
- One `body_entered` for a whole tile map says nothing about which tile (AREA-005).

## Layers and masks

| # | Spec | Source | Lasse |
|---|---|---|---|
| AREA-013 | `collision_layer` (where it is) and `collision_mask` (what it looks for) are both 1 by default: layer 1 only. | `C:CollisionObject2D.collision_layer`, `C:CollisionObject2D.collision_mask`, `S:scene/2d/physics/collision_object_2d.h:51` | differs: an area notices "people" by default, and is in no layer |
| AREA-014 | An area reports a body when `body layer & area mask` isn't 0. The body's own mask and the area's own layer don't matter. | `S:modules/godot_physics_2d/godot_area_pair_2d.cpp:36`, `S:modules/godot_physics_2d/godot_collision_object_2d.h:186` | yes |
| AREA-015 | For two areas each direction is decided alone: A reports B when `B layer & A mask` isn't 0, B reports A when `A layer & B mask` isn't 0. | `S:modules/godot_physics_2d/godot_area_pair_2d.cpp:123` | started |
| AREA-016 | There are 32 layers, numbered 1 to 32 in `set_collision_layer_value` and `set_collision_mask_value`. Another number is an error and changes nothing. | `S:scene/2d/physics/collision_object_2d.cpp:169`, `C:CollisionObject2D.set_collision_layer_value` | differs: names, at most 32; an unknown name is an error |
| AREA-017 | A mask of 0 notices nothing. A layer of 0 is noticed by nobody. | `S:modules/godot_physics_2d/godot_collision_object_2d.h:186` | yes |
| AREA-018 | Changing the area's own mask or layer while things are inside is worked out in the next step: who no longer matches is reported as leaving, who matches now as entering. | `S:modules/godot_physics_2d/godot_collision_object_2d.h:157`, `S:modules/godot_physics_2d/godot_area_2d.cpp:49` | yes: at the end of the same update |
| AREA-019 | Changing the layer of a **moving** body does the same. For a `CharacterBody2D` or `StaticBody2D` that stands still in an area that stands still, nothing is reported until one of the two gets a new transform. | `S:modules/godot_physics_2d/godot_body_2d.h:287`, `S:modules/godot_physics_2d/godot_body_2d.cpp:295`, `S:modules/godot_physics_2d/godot_step_2d.cpp:172` | differs: always noticed at the end of the same update |
| AREA-020 | Layers and masks may be changed inside a signal, without deferring. | `S:modules/godot_physics_2d/godot_physics_server_2d.cpp:488`, `S:modules/godot_physics_2d/godot_physics_server_2d.cpp:502` | yes |
| AREA-021 | `collision_priority` does nothing for areas. | `S:scene/2d/physics/collision_object_2d.cpp:204` | no: nothing has a collision priority |
| AREA-022 | Estella: a sensor and a visitor match only when **both** agree: each one's `categoryBits` must be in the other's `maskBits`. There are 16 layers. A collider is on layer 1 and collides with all by default. | `E:docs/gameplay/physics-2d/bodies.mdx`, `E:sdk/src/physics/PhysicsComponents.ts:142` | differs: one direction |
| AREA-023 | Estella: a project-wide matrix of layer pairs can replace each collider's own mask. It applies when the collider is on exactly one layer that the matrix has. | `E:sdk/src/physics/PhysicsSystem.ts:66` | no |

**Easy to get wrong**
- "The player is on layer 2" isn't enough: the **area's mask** needs layer 2 (AREA-014). Setting the player's mask does nothing here.
- Switching a standing character to another layer, for example to make it unseen, isn't noticed until it moves (AREA-019).

**Godot and Estella differ**
- Godot looks in one direction (AREA-014), Estella in both (AREA-022). With one direction an area can watch something that knows nothing about it. With both, one wrong mask on either side silences the pair.

## Entering and leaving

| # | Spec | Source | Lasse |
|---|---|---|---|
| AREA-024 | `body_entered` comes when the first pair of a body starts to overlap, `body_exited` when its last pair ends. Moving around inside gives nothing. | `S:scene/2d/physics/area_2d.cpp:196`, `S:scene/2d/physics/area_2d.cpp:226` | yes |
| AREA-025 | There is no signal for being inside. Whoever wants "every second in the fire" keeps a timer or reads the list in each step. | `C:Area2D` | yes: the same; there is the set `visitors` |
| AREA-026 | The area counts pairs per body, so walking from one of its shapes to another that overlaps the first gives no exit and no enter. | `S:scene/2d/physics/area_2d.cpp:209`, `S:scene/2d/physics/area_2d.cpp:219` | yes: one signal per visitor, whatever the shapes |
| AREA-027 | If the two shapes don't overlap and the body is between them for one step, it is an exit and then an enter. | `S:scene/2d/physics/area_2d.cpp:226` | yes |
| AREA-028 | What starts and ends between two flushes cancels out and is never reported. Leaving and coming back within one step gives nothing. | `S:modules/godot_physics_2d/godot_area_2d.cpp:210` | yes: only the state at the end of each update counts |
| AREA-029 | Overlap is tested at places, not along the way. Something that is before the area in one step and past it in the next is never noticed, also not a `RigidBody2D` with `continuous_cd`. | `S:modules/godot_physics_2d/godot_area_pair_2d.cpp:36` | yes: the same limit; `move` can't jump over walls, but it can over thin areas |
| AREA-030 | So the speed per step has to be smaller than the area's thickness plus the visitor's size: at 60 steps a second, 1200 pixels a second is 20 pixels each step. | `M:tutorials/physics/troubleshooting_physics_issues.rst`, `S:modules/godot_physics_2d/godot_area_pair_2d.cpp:36` | yes: the same limit |
| AREA-031 | Setting a position far away is judged only at the new place: exit from the old area, enter in the new one, nothing for areas in between. | `S:modules/godot_physics_2d/godot_area_pair_2d.cpp:36`, `S:modules/godot_physics_2d/godot_body_2d.cpp:305` | yes |
| AREA-032 | Something that is inside when the scene starts is reported as entering, after the first step. Nothing tells that it was there from the start. | `S:modules/godot_physics_2d/godot_area_2d.cpp:88`, `S:scene/2d/physics/area_2d.cpp:205` | started: `walkedIn` tells the difference |
| AREA-033 | In `_ready` the lists are still empty, also when things overlap. They are filled after the first step. | `C:Area2D.get_overlapping_bodies`, `S:scene/2d/physics/area_2d.cpp:463` | differs: who is there is known before the first update |
| AREA-034 | An area that moves notices just as one that is moved into: its place at the start of the step counts. | `S:modules/godot_physics_2d/godot_area_2d.cpp:55`, `S:modules/godot_physics_2d/godot_step_2d.cpp:172` | yes |
| AREA-035 | A `StaticBody2D` that is put or moved onto an area that stands still isn't noticed until the area moves: neither side is looked at. The other way round, an area that is put onto a wall notices it. | `S:modules/godot_physics_2d/godot_step_2d.cpp:172`, `S:modules/godot_physics_2d/godot_body_2d.cpp:316`, `S:modules/godot_physics_2d/godot_body_2d.cpp:657` | no: solids aren't noticed |
| AREA-036 | An area with `monitorable = false` counts as "static" and static things aren't compared with each other. So it notices **no static bodies and no tiles** at all, and no other area that isn't monitorable. | `S:modules/godot_physics_2d/godot_broad_phase_2d_bvh.cpp:36`, `S:modules/godot_physics_2d/godot_area_2d.cpp:196`, `C:TileMapLayer` | no: there is nothing like it |
| AREA-037 | A character that is pushed or carried by someone else is noticed like one that walks. | `S:modules/godot_physics_2d/godot_step_2d.cpp:196` | yes |

**Easy to get wrong**
- A bullet or a dash that crosses a thin trigger (AREA-029). Remedies: a thicker area, more steps a second, or a ray or shape query along the way (`QUERY` in `collision.md`).
- A trigger under the start place fires at once (AREA-032). A door that leads back to the place where one arrives sends the player back.
- `monitorable = false` looks like a harmless saving, and stops an area from seeing walls (AREA-036).

## When it is reported

| # | Spec | Source | Lasse |
|---|---|---|---|
| AREA-038 | A step first finds pairs, then moves bodies. What it found is kept, and handed over in the flush. No signal comes in the middle of a step. | `S:modules/godot_physics_2d/godot_step_2d.cpp:158`, `S:modules/godot_physics_2d/godot_step_2d.cpp:256`, `S:modules/godot_physics_2d/godot_step_2d.cpp:275`, `S:modules/godot_physics_2d/godot_physics_server_2d.cpp:1312` | yes: collected first, then told |
| AREA-039 | A `CharacterBody2D` that walks in during step N is still tested at its old place in step N, because its new transform is applied at the end of it. It is found in step N+1. A moved **area** is tested at its new place in the same step. | `S:modules/godot_physics_2d/godot_body_2d.cpp:305`, `S:modules/godot_physics_2d/godot_body_2d.cpp:627`, `S:modules/godot_physics_2d/godot_area_2d.cpp:55` | differs: noticed in the same update |
| AREA-040 | A rigid body is tested where it was at the start of the step, before it moves in that step. | `S:modules/godot_physics_2d/godot_step_2d.cpp:158`, `S:modules/godot_physics_2d/godot_step_2d.cpp:278` | no: there are no rigid bodies |
| AREA-041 | The lists (`get_overlapping_bodies` and so on) change only during the flush, one entry at a time, together with the signals. Moving something and asking right after gives the old answer. | `C:Area2D.get_overlapping_bodies`, `C:Area2D.overlaps_body`, `S:scene/2d/physics/area_2d.cpp:209` | differs: `visitors` changes with the signals too, but at the end of the same update |
| AREA-042 | The remedy for "now": a point or shape query, or `ShapeCast2D.force_shapecast_update`. | `C:ShapeCast2D` | partly: `contains` for a point is started, and uses the places after the last update |
| AREA-043 | In one flush, bodies first get their new state (contacts, sleeping), then the areas report. | `S:modules/godot_physics_2d/godot_space_2d.cpp:1120` | no: no such stages |
| AREA-044 | For one area, all changes about bodies come before all changes about areas. | `S:modules/godot_physics_2d/godot_area_2d.cpp:201`, `S:modules/godot_physics_2d/godot_area_2d.cpp:243` | partly: all areas say who left first, then who came in; characters and areas are mixed by number |
| AREA-045 | Among bodies, entering and leaving aren't sorted: they come in the order in which the pairs changed. When one body leaves and another comes in during the same step, either can be first. | `S:modules/godot_physics_2d/godot_area_2d.cpp:209`, `S:modules/godot_physics_2d/godot_area_pair_2d.cpp:74` | differs: first everyone who left, then everyone who came in, for all areas together |
| AREA-046 | Several areas report one after another in the order in which they had their first change in this step. That order isn't documented. | `S:modules/godot_physics_2d/godot_area_2d.cpp:185`, `S:modules/godot_physics_2d/godot_space_2d.cpp:1127` | differs: always in the order of the nodes' numbers |
| AREA-047 | During `body_entered` the body is already in the list. During `body_exited` it is already gone. | `S:scene/2d/physics/area_2d.cpp:197`, `S:scene/2d/physics/area_2d.cpp:227` | yes |
| AREA-048 | During a signal the lists don't yet have the changes that are still to be told in the same flush. | `S:modules/godot_physics_2d/godot_area_2d.cpp:231`, `S:scene/2d/physics/area_2d.cpp:197` | yes: the same |
| AREA-049 | When a frame has several steps, each has its own flush, so a visit that is as short as one step is still reported. | `S:modules/godot_physics_2d/godot_physics_server_2d.cpp:1290`, `S:modules/godot_physics_2d/godot_physics_server_2d.cpp:1312` | yes: signals after each update |
| AREA-050 | Signals are immediate calls: all listeners run before the next change is told. A listener can ask to be called later in the same step instead (deferred). | `S:modules/godot_physics_2d/godot_area_2d.cpp:231` | partly: immediate; no deferred listeners |
| AREA-163 | The order in each step: the areas' signals from the step before, then `_physics_process` of all nodes, then the deferred calls, then the new step (finding pairs, moving bodies), then deferred calls once more. So signals come **before** the scripts of a step, and tell what was found in the previous one. | `S:main/main.cpp:4865`, `S:main/main.cpp:4869`, `S:main/main.cpp:4897`, `S:main/main.cpp:4909`, `S:main/main.cpp:4912` | differs: scripts first, then noticing and signals, in the same update |
| AREA-164 | A change that a listener defers is made in the same step, before pairs are looked for again. So an area that switches itself off with `set_deferred` in its own signal can't report anything new in between. | `S:main/main.cpp:4865`, `S:main/main.cpp:4897`, `S:main/main.cpp:4909` | differs: changes in a listener are allowed and work at once |

**Easy to get wrong**
- Placing an area and reading its list in the same function gives an empty list (AREA-041). This is the most common mistake with areas.
- "The area I am in" kept in one variable goes wrong when the enter of the new one comes before the exit of the old one (AREA-045). Compare on exit: only clear it when it is still that one. Lasse's order prevents this.
- A character is noticed one step late (AREA-039): about 17 ms, which matters for exact timing and for replays.

## Signals per shape

| # | Spec | Source | Lasse |
|---|---|---|---|
| AREA-051 | `body_shape_entered` and `area_shape_entered` come for every pair, with four things: the other's id, the other's node, the index of its shape, and the index of this area's shape. | `C:Area2D.body_shape_entered`, `C:Area2D.area_shape_entered` | no |
| AREA-052 | On entering, `body_entered` comes first and then the first `body_shape_entered`. | `S:scene/2d/physics/area_2d.cpp:205`, `S:scene/2d/physics/area_2d.cpp:215` | no |
| AREA-053 | On leaving normally, `body_exited` comes first and then the last `body_shape_exited`. | `S:scene/2d/physics/area_2d.cpp:232`, `S:scene/2d/physics/area_2d.cpp:237` | no |
| AREA-054 | When the area itself is switched off or leaves the scene it is the other way round: all `body_shape_exited` of a body, then its `body_exited`. | `S:scene/2d/physics/area_2d.cpp:379`, `S:scene/2d/physics/area_2d.cpp:383` | no |
| AREA-055 | A body with 2 shapes in an area with 3 shapes can give up to 6 `body_shape_entered`, but one `body_entered`. | `S:scene/2d/physics/area_2d.cpp:196`, `S:scene/2d/physics/area_2d.cpp:215` | no |
| AREA-056 | The index counts all shapes of the object. `shape_find_owner` and `shape_owner_get_owner` turn it into the `CollisionShape2D` node. | `C:CollisionObject2D.shape_find_owner`, `C:CollisionObject2D.shape_owner_get_owner` | no |
| AREA-057 | When a shape is removed, the shapes after it move down one number. An index that was kept points to another shape. | `S:scene/2d/physics/collision_object_2d.cpp:472` | no |
| AREA-058 | A `CollisionPolygon2D` in solid mode is cut in convex parts, each with its own index, so one polygon can give several shape signals. | `S:scene/2d/physics/collision_polygon_2d.cpp:45` | no: outlines may be concave and stay one shape |
| AREA-059 | Something that only exists in the physics server and has no node gives only the shape signals, with nothing (`null`) as node. | `S:scene/2d/physics/area_2d.cpp:169` | no |

**Easy to get wrong**
- Using the shape signals to count visitors counts pairs (AREA-052).
- The exit order depends on the reason (AREA-053, AREA-054).

## Switching on and off

| # | Spec | Source | Lasse |
|---|---|---|---|
| AREA-060 | `monitoring` (default true) decides whether this area reports anything. `monitorable` (default true) decides whether **other areas** can notice it. They are separate, and all four combinations work. | `C:Area2D.monitoring`, `C:Area2D.monitorable` | partly: `active` is like `monitoring`; others decide by its `layer`, which is started |
| AREA-061 | `monitorable` has no effect on bodies: they never notice areas anyway. | `C:Area2D.monitorable` | yes: characters notice nothing |
| AREA-062 | Setting `monitoring = false` reports everyone who is inside as leaving **at once**, within the assignment. | `S:scene/2d/physics/area_2d.cpp:436`, `S:scene/2d/physics/area_2d.cpp:383` | differs: at the end of the same update |
| AREA-063 | While those exits are told, the lists are already empty, for all bodies: `get_overlapping_bodies` is an error because monitoring is off. | `S:scene/2d/physics/area_2d.cpp:361`, `S:scene/2d/physics/area_2d.cpp:462` | differs: the visitors leave one by one |
| AREA-064 | Setting `monitoring = true` reports everyone who is inside as entering after the next step, although nobody moved. | `S:modules/godot_physics_2d/godot_area_2d.cpp:88`, `S:modules/godot_physics_2d/godot_area_2d.cpp:90` | yes: at the end of the same update; `walkedIn` is false for them (started) |
| AREA-065 | Setting it to the value it has does nothing, so no second round of signals. | `S:scene/2d/physics/area_2d.cpp:423` | yes |
| AREA-066 | Inside one of its own signals an area refuses to change `monitoring`: an error, and the value stays. `set_deferred("monitoring", false)` does it a little later in the same step (AREA-164). | `S:scene/2d/physics/area_2d.cpp:426`, `C:Object.set_deferred` | differs: allowed; the rest of its enters are then not told |
| AREA-067 | Changing `monitoring` of **another** area inside a signal works at once. | `S:scene/2d/physics/area_2d.cpp:426` | yes |
| AREA-068 | `monitorable` is refused inside **any** signal of the physics flush, also of another object, once the area is in the scene. | `S:scene/2d/physics/area_2d.cpp:445`, `S:modules/godot_physics_2d/godot_physics_server_2d.cpp:483` | no: there is no such property |
| AREA-069 | Setting `monitorable = false` while other areas are over it: they report it as leaving, after the next step. | `S:modules/godot_physics_2d/godot_area_2d.cpp:190`, `S:modules/godot_physics_2d/godot_area_pair_2d.cpp:189` | started: with a `layer` of none |
| AREA-070 | With monitoring off, `get_overlapping_*` give an error and an empty list, `has_overlapping_*` an error and false. `overlaps_body` and `overlaps_area` give false without an error. | `S:scene/2d/physics/area_2d.cpp:462`, `S:scene/2d/physics/area_2d.cpp:495`, `S:scene/2d/physics/area_2d.cpp:504` | differs: `visitors` is just empty |

## Shapes that change

| # | Spec | Source | Lasse |
|---|---|---|---|
| AREA-071 | A disabled shape doesn't take part. Its pairs end, so someone who was only in that shape is reported as leaving. | `S:modules/godot_physics_2d/godot_collision_object_2d.cpp:75`, `S:modules/godot_physics_2d/godot_area_pair_2d.cpp:106` | no: shapes can't be disabled, only the whole area |
| AREA-072 | Disabling a shape inside a signal of the physics flush is refused with an error. Defer it: `set_deferred("disabled", true)`. | `S:modules/godot_physics_2d/godot_physics_server_2d.cpp:355`, `S:modules/godot_physics_2d/godot_physics_server_2d.cpp:654` | no |
| AREA-073 | Enabling a shape again takes effect in the next step. | `S:modules/godot_physics_2d/godot_collision_object_2d.cpp:95` | no |
| AREA-074 | Another size, form or place of a shape takes effect at the start of the next step. Who is out of it then has left. | `S:modules/godot_physics_2d/godot_collision_object_2d.cpp:64`, `S:modules/godot_physics_2d/godot_physics_server_2d.cpp:1295` | yes: at the end of the same update |
| AREA-075 | Adding a shape while someone is in the others gives no new enter, only the shape signal. | `S:scene/2d/physics/area_2d.cpp:209` | yes |
| AREA-076 | Removing a shape ends the pairs of that shape **and of all shapes after it**, and the ones after it are made again. A visitor who is only in one of those later shapes can be reported as leaving and entering again, although nothing moved. | `S:modules/godot_physics_2d/godot_collision_object_2d.cpp:112`, `S:modules/godot_physics_2d/godot_collision_object_2d.cpp:178`, `S:scene/2d/physics/area_2d.cpp:226` | differs: a visitor who is still inside another shape isn't told |
| AREA-077 | `one_way_collision` has no effect in an area. The editor warns about it. | `S:scene/2d/physics/collision_object_2d.cpp:340`, `S:scene/2d/physics/collision_shape_2d.cpp:181` | no: no one-way shapes |
| AREA-078 | Estella: any change to a collider's data takes all shapes off the body and makes them again. | `E:sdk/src/physics/PhysicsSystem.ts:836` | differs: shapes are changed in place |

## Nodes that come and go

| # | Spec | Source | Lasse |
|---|---|---|---|
| AREA-079 | A body that leaves the scene while inside is reported as leaving at once, while it is still there and can be read (it comes with `tree_exiting`). | `S:scene/2d/physics/area_2d.cpp:203`, `S:scene/2d/physics/area_2d.cpp:158` | yes: `leave` comes at once; the node is already marked as removed |
| AREA-080 | When that body is also freed, its shapes are reported a second time after the next step, with `null` as node: only `body_shape_exited`. | `S:scene/2d/physics/area_2d.cpp:236`, `S:modules/godot_physics_2d/godot_area_pair_2d.cpp:113` | no: said only once |
| AREA-081 | An area that leaves the scene reports everyone inside as leaving, at once. Its listeners must be prepared to run while it is being taken away. | `S:scene/2d/physics/area_2d.cpp:416`, `S:scene/2d/physics/collision_object_2d.cpp:105` | differs: a removed area tells nothing about its visitors |
| AREA-082 | `queue_free()` waits until the end of the step, so the signals of a removal don't come in the middle of the same signal. | `S:scene/main/scene_tree.cpp:655`, `C:Node.queue_free` | no: `remove()` works at once, also in a signal |
| AREA-083 | Removing the **area** from the scene inside its own enter or exit signal is an error, and leaves it half removed. Use a deferred call. | `S:scene/2d/physics/collision_object_2d.cpp:97`, `S:scene/2d/physics/area_2d.cpp:192` | differs: allowed |
| AREA-084 | A body that goes out of the scene and back in while the area still knows it is reported as entering at once. A step later the real overlap is checked and corrected. | `S:scene/2d/physics/area_2d.cpp:134`, `S:scene/2d/physics/area_2d.cpp:144` | differs: a removed node can't come back |
| AREA-085 | Giving a body another parent is such an out and in: `body_exited` and `body_entered` within the same call, although it didn't move. | `S:scene/2d/physics/area_2d.cpp:150`, `S:scene/2d/physics/area_2d.cpp:134` | differs: `add` to another parent gives no signals as long as it stays inside |
| AREA-086 | Giving the **area** another parent reports everyone as leaving at once, and those who are inside as entering after the next step. | `S:scene/2d/physics/collision_object_2d.cpp:105`, `S:scene/2d/physics/area_2d.cpp:416`, `S:modules/godot_physics_2d/godot_area_2d.cpp:88` | differs: no signals for who stays inside |
| AREA-087 | If a body has another place after that, it is reported as entering first and as leaving a step later. | `S:scene/2d/physics/area_2d.cpp:144`, `S:scene/2d/physics/area_2d.cpp:188` | no: only the place at the end of the update counts |
| AREA-088 | Between leaving the scene and the next flush a body can still be in `get_overlapping_bodies`, although `overlaps_body` says false. | `S:scene/2d/physics/area_2d.cpp:463`, `S:scene/2d/physics/area_2d.cpp:519` | no: taken out at once |
| AREA-089 | A body that was freed is left out of the list. | `S:scene/2d/physics/area_2d.cpp:467` | yes |
| AREA-090 | A node that is moved to another world (`SubViewport`) leaves the areas of the old one and enters those of the new one. | `S:scene/2d/physics/collision_object_2d.cpp:122` | differs: on `go` to another room the player leaves the old room's areas and is noticed by the new ones |

**Easy to get wrong**
- Freeing a coin in `body_entered` with `free()` or `remove_child` is an error, with `queue_free()` it isn't (AREA-083).
- Picking something up by giving it another parent gives an extra exit and enter (AREA-085).
- Closing a scene gives a rain of exits: saving "the player left the room" in `body_exited` also saves it when the game ends (AREA-081).

## Disabled nodes and pause

| # | Spec | Source | Lasse |
|---|---|---|---|
| AREA-091 | `disable_mode` says what happens when the node's `process_mode` becomes `PROCESS_MODE_DISABLED`. The default, `DISABLE_MODE_REMOVE`, takes it out of the physics: everyone inside is reported as leaving. | `C:CollisionObject2D.disable_mode`, `S:scene/2d/physics/collision_object_2d.cpp:241` | differs: no process modes; `active` for areas and solids |
| AREA-092 | After it is enabled again, everyone inside is reported as entering after the next step. | `S:scene/2d/physics/collision_object_2d.cpp:270` | no |
| AREA-093 | `DISABLE_MODE_MAKE_STATIC` has no effect on areas; `DISABLE_MODE_KEEP_ACTIVE` lets an area go on noticing. | `S:scene/2d/physics/collision_object_2d.cpp:256`, `C:CollisionObject2D` | no |
| AREA-094 | Disabling a node inside its own signal is refused with an error; defer it. | `S:scene/2d/physics/collision_object_2d.cpp:243` | no |
| AREA-095 | When the game is paused (`SceneTree.paused`), 2D physics stops completely: no step, no flush, no signals, also not for nodes with "always". | `S:scene/main/scene_tree.cpp:1140`, `S:modules/godot_physics_2d/godot_physics_server_2d.cpp:1290`, `M:tutorials/scripting/pausing_games.rst` | no: there is no pause; while a room changes everything stands still |
| AREA-096 | The lists keep what they had during the pause and can still be read. | `S:modules/godot_physics_2d/godot_physics_server_2d.cpp:1313`, `S:scene/2d/physics/area_2d.cpp:460` | no |
| AREA-097 | An area that has to work in a paused menu needs `PhysicsServer2D.set_active(true)`, or a query. | `M:tutorials/scripting/pausing_games.rst`, `C:PhysicsServer2D.set_active` | no |
| AREA-098 | Changing `monitoring` or removing nodes during a pause still reports leaving at once, because that doesn't wait for a step (AREA-062, AREA-079). | `S:scene/2d/physics/area_2d.cpp:436`, `S:scene/2d/physics/area_2d.cpp:150` | no |
| AREA-099 | Estella: physics and its events run only in play mode, never in the editor's own view of the scene. | `E:sdk/src/physics/PhysicsSystem.ts:926`, `E:sdk/src/physics/PhysicsEventBridge.ts:77` | yes: the editor runs a room only while it is played |

## Edges, margins and sizes

| # | Spec | Source | Lasse |
|---|---|---|---|
| AREA-100 | Touching exactly counts as overlapping: a gap of 0 is inside. | `S:modules/godot_physics_2d/godot_collision_solver_2d_sat.cpp:264` | differs: touching isn't enough; it needs an overlap of a millionth |
| AREA-101 | There is no margin for areas. A character is kept 0.08 pixels away from walls by its safe margin, so an area with exactly the form of a wall never notices someone who stands against it. | `S:modules/godot_physics_2d/godot_area_pair_2d.cpp:36`, `S:scene/2d/physics/character_body_2d.h:41` | yes: the same; make the area a little larger than the wall |
| AREA-102 | Something that rests exactly on the edge can be in or out depending on rounding. No distance is kept between "in" and "out". | `S:modules/godot_physics_2d/godot_collision_solver_2d_sat.cpp:264` | partly: exact edges are always out, but just beyond them the same can happen |
| AREA-103 | A `CollisionPolygon2D` with `BUILD_SEGMENTS`, or a `ConcavePolygonShape2D`, is hollow: only its lines notice. Whoever is in the middle isn't noticed, and walking from the line to the middle is leaving. | `C:CollisionPolygon2D`, `C:ConcavePolygonShape2D` | differs: every outline is filled, also a concave one |
| AREA-104 | Two hollow shapes never notice each other. There is one warning in the log. | `S:modules/godot_physics_2d/godot_collision_solver_2d.cpp:260` | no: there are no hollow shapes |
| AREA-105 | A `WorldBoundaryShape2D` as area is everything below an endless line: useful for falling out of the world. Exactly touching the line isn't inside. | `C:WorldBoundaryShape2D`, `S:modules/godot_physics_2d/godot_collision_solver_2d.cpp:59` | no: use a large box |
| AREA-106 | A circle or rectangle of size 0 is allowed and works like a point. | `S:scene/resources/2d/circle_shape_2d.cpp:46`, `S:scene/resources/2d/rectangle_shape_2d.cpp:61` | differs: a radius or size of 0 is an error |
| AREA-107 | Scaling an area or its shapes isn't supported; the manual says to change the shape's size instead. | `M:tutorials/physics/physics_introduction.rst`, `M:tutorials/physics/troubleshooting_physics_issues.rst` | differs: one scale for both directions works and is taken into account |
| AREA-108 | A negative scale (mirroring) has the same warning. Mirror a sprite, and move the shapes by changing the sign of their place. | `M:tutorials/physics/physics_introduction.rst` | differs: a scale below 0 is an error; `flipped` changes only the picture |
| AREA-109 | An area can be turned; its shapes turn with it. | `S:scene/2d/physics/collision_object_2d.cpp:84`, `S:modules/godot_physics_2d/godot_area_pair_2d.cpp:36` | no: nodes don't turn |

## Gravity, damping and sound

| # | Spec | Source | Lasse |
|---|---|---|---|
| AREA-110 | An area changes gravity or damping only when the matching `*_space_override` isn't `SPACE_OVERRIDE_DISABLED`, which is the default. | `C:Area2D.gravity_space_override`, `S:scene/2d/physics/area_2d.h:51` | no: there is no gravity |
| AREA-111 | A body in several areas goes through them from the highest `priority` to the lowest, and then the world's own values. The default is 0. | `S:modules/godot_physics_2d/godot_body_2d.cpp:446`, `C:Area2D.priority` | no |
| AREA-112 | `COMBINE` adds to what was found so far and goes on. `COMBINE_REPLACE` adds and stops. `REPLACE` throws away what was found so far, uses its own value and stops. `REPLACE_COMBINE` throws away what was found so far and goes on. | `S:modules/godot_physics_2d/godot_body_2d.cpp:453`, `S:modules/godot_physics_2d/godot_body_2d.cpp:458` | no |
| AREA-113 | Gravity, linear damping and angular damping each have their own mode and stop separately. | `S:modules/godot_physics_2d/godot_body_2d.cpp:447`, `S:modules/godot_physics_2d/godot_body_2d.cpp:468`, `S:modules/godot_physics_2d/godot_body_2d.cpp:488` | no |
| AREA-114 | For equal priorities the order isn't documented. | `C:Area2D.priority` | no |
| AREA-115 | Gravity is `gravity_direction × gravity` in pixels per second², with 980 and (0, 1) as defaults. The direction isn't normalized: (0, 2) pulls twice as hard. | `S:modules/godot_physics_2d/godot_area_2d.cpp:302`, `C:Area2D.gravity_direction`, `S:scene/2d/physics/area_2d.h:52` | no |
| AREA-116 | With `gravity_point` it pulls toward `gravity_point_center`, a place measured from the area. `gravity_point_unit_distance` is the distance at which the strength is exactly `gravity`; at twice that distance it is a quarter. 0 (default) means the same strength everywhere. | `S:modules/godot_physics_2d/godot_area_2d.cpp:287`, `C:Area2D.gravity_point_unit_distance` | no |
| AREA-117 | In the exact center of a point with a unit distance the pull is 0, not endless. Just beside it, it is very large. | `S:modules/godot_physics_2d/godot_area_2d.cpp:292` | no |
| AREA-118 | Damping: speed is multiplied by `1 − damp × step` in each step, and never goes below 0. An area's defaults are 0.1 (linear) and 1.0 (angular). | `S:modules/godot_physics_2d/godot_body_2d.cpp:577`, `C:Area2D.linear_damp`, `C:Area2D.angular_damp` | no |
| AREA-119 | Overrides act on rigid bodies. A `CharacterBody2D` has to ask with `get_gravity()`, which includes the areas it is in. | `S:scene/2d/physics/physics_body_2d.cpp:140`, `C:PhysicsBody2D.get_gravity` | no |
| AREA-120 | The override works also when `monitoring` is off. | `S:modules/godot_physics_2d/godot_area_pair_2d.cpp:50` | no |
| AREA-121 | With `audio_bus_override` on, an `AudioStreamPlayer2D` whose **place** is in the area plays through the area's bus (`audio_bus_name`, default `Master`), for example for the sound under water. | `S:scene/2d/audio_stream_player_2d.cpp:85`, `C:Area2D.audio_bus_override` | no |
| AREA-122 | The player looks for areas with its `area_mask` (layer 1), at most 32, and takes the first that overrides. With several, which one isn't defined; `priority` isn't used. | `S:scene/2d/audio_stream_player_2d.cpp:99`, `S:scene/2d/audio_stream_player_2d.h:47`, `C:AudioStreamPlayer2D.area_mask` | no |
| AREA-123 | A bus name that doesn't exist becomes `Master`. | `S:scene/2d/physics/area_2d.cpp:534` | no |

## Mouse and touch

| # | Spec | Source | Lasse |
|---|---|---|---|
| AREA-124 | Areas are `input_pickable` by default, physics bodies aren't. It also needs at least one layer and a visible node. | `C:CollisionObject2D.input_pickable`, `S:scene/2d/physics/physics_body_2d.cpp:46`, `S:scene/2d/physics/collision_object_2d.cpp:576` | no: nothing can be clicked |
| AREA-125 | A hidden area gets no mouse signals, but goes on noticing bodies (AREA-011). | `S:scene/2d/physics/collision_object_2d.cpp:576` | no |
| AREA-126 | `input_event` gives the viewport, the event and the index of the shape, for mouse buttons, mouse movement, touches and drags over the shape. | `S:scene/main/viewport.cpp:844`, `S:scene/2d/physics/collision_object_2d.cpp:519` | no |
| AREA-127 | `mouse_entered` and `mouse_exited` are for the whole object, `mouse_shape_entered` and `mouse_shape_exited` for each shape. Going from one shape to the next gives only the second kind. | `C:CollisionObject2D.mouse_entered`, `C:CollisionObject2D.mouse_shape_entered` | no |
| AREA-128 | Clicks are kept and handled once per physics step, before `_physics_process`, not at the moment of the click. | `S:scene/main/scene_tree.cpp:641`, `S:scene/main/scene_tree.cpp:644` | no |
| AREA-129 | Only events that nothing else has used arrive: a button or panel (`Control`) in front of an area takes the click first. | `C:CollisionObject2D._input_event`, `S:scene/main/viewport.cpp:795` | no |
| AREA-130 | By default **all** pickable objects under the pointer get the event, also those behind others, in no fixed order. | `C:Viewport.physics_object_picking_first_only`, `S:scene/main/viewport.cpp:918` | no |
| AREA-131 | `physics_object_picking_sort` gives them from front to back: by z-index, then by place in the tree. `physics_object_picking_first_only` stops after one. For "only the top one", both are needed. Both are off by default. | `C:Viewport.physics_object_picking_sort`, `S:scene/main/viewport.cpp:907`, `S:scene/main/viewport.cpp:951` | no |
| AREA-132 | A listener can stop the event for the objects after it by marking it as handled (`set_input_as_handled`). | `S:scene/main/viewport.cpp:919`, `C:Viewport.set_input_as_handled` | no |
| AREA-133 | At most 64 objects per canvas layer are looked at. With more, which ones isn't defined, also with sorting. | `S:scene/main/viewport.cpp:898`, `C:Viewport.physics_object_picking` | no |
| AREA-134 | For one object: `mouse_entered`, then `mouse_shape_entered`, then `input_event`. | `S:scene/main/viewport.cpp:930`, `S:scene/main/viewport.cpp:941`, `S:scene/main/viewport.cpp:948` | no |
| AREA-135 | The exits come after the events of the new objects: first `mouse_entered` of the new one, then `mouse_exited` of the old one. | `S:scene/main/viewport.cpp:930`, `S:scene/main/viewport.cpp:960` | no |
| AREA-136 | When something moves under a pointer that stands still, or the camera moves, `mouse_entered` and `mouse_exited` still come. Repeats without a change give no `input_event`. | `S:scene/main/viewport.cpp:810`, `S:scene/main/viewport.cpp:933` | no |
| AREA-137 | A touch gives `input_event`, but not `mouse_entered` or `mouse_exited`, unless touches are turned into mouse events (`emulate_mouse_from_touch`, on by default). | `S:scene/main/viewport.cpp:842`, `C:ProjectSettings.input_devices/pointing/emulate_mouse_from_touch` | no |
| AREA-138 | While the mouse is over a `Control`, no enter or exit is worked out for a pointer that stands still. When it leaves the viewport, waiting events are thrown away. | `S:scene/main/viewport.cpp:795`, `S:scene/main/viewport.cpp:760` | no |
| AREA-139 | With a captured mouse (`MOUSE_MODE_CAPTURED`) picking is off. | `S:scene/main/viewport.cpp:757` | no |
| AREA-140 | An object that isn't processing, such as one in a paused game, gets no events. If it was hovered when it stopped, it gets `mouse_exited`. | `S:scene/main/viewport.cpp:924`, `S:scene/main/viewport.cpp:779`, `S:scene/main/viewport.cpp:4325` | no |
| AREA-141 | An object that is removed while hovered gets no `mouse_exited`. | `S:scene/main/viewport.cpp:4324` | no |
| AREA-142 | `physics/common/enable_object_picking` (default true) switches it on for the main window. In every other viewport `physics_object_picking` is off by default. | `S:scene/main/scene_tree.cpp:2184`, `C:Viewport.physics_object_picking` | no |
| AREA-143 | Hollow shapes (AREA-103) and rays can't be clicked, because a point is never inside them. | `S:modules/godot_physics_2d/godot_shape_2d.cpp:150`, `C:PhysicsDirectSpaceState2D.intersect_point` | no |
| AREA-144 | For a rectangle the left and top edge count as inside, the right and bottom edge don't, so two that touch never both get a click on the line between them. | `S:modules/godot_physics_2d/godot_shape_2d.cpp:335` | differs: `contains` counts no edge as inside (started) |

**Easy to get wrong**
- A click goes to everything under it (AREA-130); a door behind a character opens when the character is clicked.
- The new object's enter comes before the old one's exit (AREA-135). A shared tooltip that is hidden on exit disappears.
- A full-screen `Control` for the interface swallows all clicks on the world (AREA-129).

## Estella's sensors

| # | Spec | Source | Lasse |
|---|---|---|---|
| AREA-145 | Any collider becomes a trigger with `isSensor: true` (default false). It blocks nothing, also not characters. It needs a `RigidBody2D` on the same entity. | `E:sdk/src/physics/PhysicsComponents.ts:140`, `E:src/esengine/bindings/modules/physics/PhysicsQueries.cpp:116`, `E:docs/gameplay/physics-2d/overview.mdx` | differs: `Area` is its own kind of node |
| AREA-146 | One body can have solid and sensor colliders of different kinds together, such as a solid box and a sensor circle. | `E:sdk/src/physics/PhysicsSystem.ts:79` | differs: an `Area` as child of the character |
| AREA-147 | "Trigger Area" in the editor is a ready-made set: a place, a static body, a box as sensor, and a `Marker` with a `type` and free text properties. The game's code looks at the `Marker` to decide what happens. | `E:docs/gameplay/markers.mdx` | differs: a script on the area |
| AREA-148 | Events are lists that a system reads once each frame: `sensorEnters` and `sensorExits`, each with `sensorEntity` and `visitorEntity`. | `E:sdk/src/physics/PhysicsTypes.ts:69`, `E:docs/gameplay/physics-2d/queries.mdx` | differs: signals on the area |
| AREA-149 | The lists hold everything of all fixed steps in the frame, and are replaced in the next frame. A system that doesn't run each frame misses events. | `E:sdk/src/physics/PhysicsSystem.ts:935`, `E:sdk/src/physics/PhysicsTypes.ts:77` | no: signals can't be missed that way |
| AREA-150 | Enters and exits are in two lists without the time. When someone leaves and comes back within one frame of several steps, the order can't be told. | `E:sdk/src/physics/PhysicsSystem.ts:942`, `E:sdk/src/physics/PhysicsTypes.ts:69` | differs: signals in order after each update |
| AREA-151 | The same events are sent to **both** entities as `trigger_enter` and `trigger_exit`, with `other` and `isSensor` (true for the area, false for the visitor). | `E:sdk/src/physics/PhysicsEventBridge.ts:60` | differs: only the area tells; a character doesn't know which areas it is in |
| AREA-152 | Those come one frame later than the lists, because they are sent in the next frame's `Update`. | `E:sdk/src/physics/PhysicsEventBridge.ts:38` | no |
| AREA-153 | In one frame the order is fixed: collision enters, collision exits, hits, sensor enters, sensor exits. So a new area's enter comes before the old area's exit. | `E:sdk/src/physics/PhysicsEventBridge.ts:51` | differs: exits first |
| AREA-154 | There is one event for each pair of shapes, without the shape's number and without counting. A visitor with two colliders, or a polygon that was cut in parts, gives several enters and exits for the same two entities. | `E:src/esengine/bindings/modules/physics/PhysicsModuleEntry.cpp:504`, `E:sdk/src/physics/PhysicsSystem.ts:139` | differs: counted per visitor |
| AREA-155 | An exit is dropped when one of the two shapes no longer exists. Whoever is despawned, or whose collider data changes, while inside gives **no** exit. | `E:src/esengine/bindings/modules/physics/PhysicsModuleEntry.cpp:516`, `E:sdk/src/physics/PhysicsSystem.ts:836` | differs: removing always gives `leave` |
| AREA-156 | There is no list of who is inside now. The game keeps it, or asks with `overlapCircle` or `overlapAABB`. | `E:sdk/src/physics/PhysicsTypes.ts:69`, `E:docs/gameplay/physics-2d/queries.mdx` | differs: `visitors` |
| AREA-157 | `enabled: false` on a collider takes only that shape away; on a body the whole body. Other colliders and the speed stay. | `E:docs/gameplay/physics-2d/bodies.mdx`, `E:sdk/src/physics/PhysicsSystem.ts:805` | partly: `active` for the whole area |
| AREA-158 | Tiles can be sensors: a "Trigger" brush in the collision layer, or `sensor` on a tile from Tiled. Each tile is its own collider, so walking over a row of them gives an enter and exit for each tile. | `E:docs/world/tilemaps/collision.mdx` | no |
| AREA-159 | Shapes drawn in Tiled become trigger areas with their class as type. A polygon with more than 8 corners becomes its bounding box. | `E:docs/gameplay/markers.mdx` | no: no import |
| AREA-160 | An action can be connected to `trigger_enter` in the editor, without code. | `E:docs/gameplay/markers.mdx` | no |
| AREA-161 | `nearestMarkers` finds markers near a point, nearest first, with a type, a radius and a limit: for "press E", without areas. | `E:docs/gameplay/markers.mdx` | no |
| AREA-162 | Physics runs at 30 steps a second by default, half of Godot, so something may move twice as far between two looks (AREA-029). | `E:docs/gameplay/physics-2d/overview.mdx` | differs: 60 |

**Godot and Estella differ**
- Godot counts pairs and tells one enter per body (AREA-026); Estella tells each pair (AREA-154).
- Godot promises an exit for each enter, also when something is removed (AREA-079); Estella doesn't (AREA-155).
- Godot reports to the area only; Estella to both sides (AREA-151), which suits "I am in the water" scripts on the character.
- In Godot an area is an object of its own with gravity and sound (AREA-110, AREA-121); in Estella a sensor is only a flag on a shape (AREA-145).

## Rules that follow from this

These aren't extra behaviour. They are the promises that a trigger needs, and where each engine keeps or breaks them.

- **For every enter exactly one leave.** Godot: yes (AREA-079, AREA-062, AREA-081). Estella: no (AREA-155).
- **One enter per visitor, however many shapes.** Godot: yes (AREA-026). Estella: no (AREA-154).
- **Leaves before enters.** Godot: no (AREA-045). Estella: the opposite. Lasse: yes.
- **Known in the same update in which it moved.** Godot: only for a moved area (AREA-039).
- **No difference between things that move and things that stand still.** Godot: no (AREA-019, AREA-035).
- **A script may remove or switch off anything in a signal.** Godot: refused or to be deferred (AREA-066, AREA-072, AREA-083, AREA-068).
- **Nothing passes through unseen.** None of the three (AREA-029).
- **Someone who was already there can be told from someone who walked in.** Only Lasse (AREA-032), and that is started.

## Covered

Catalogued: `Area2D`, `CollisionObject2D` (signals, layers, disabling, picking), areas in the physics server (area, pairs, step, flush), `Viewport` (object picking), `TileMapLayer` (as body in an area), `AudioStreamPlayer2D` (area bus), the manual's pages on Area2D, physics introduction, pausing and troubleshooting; Estella's sensors, physics events, markers and trigger areas.

Left out: `Area3D` (3D only), reverb of areas (3D only), `shape_owner_*` methods (low-level duplicates), `PhysicsServer2D` area calls (same behaviour, lower level), stereo picking (for VR).

Not reached: The order of the overlap lists isn't stated anywhere. Box2D itself isn't in the sources either, so whether Estella's sensors notice static bodies, other sensors or sleeping bodies couldn't be checked. Nothing was run: all specs come from reading.
