# Estella: what the other files don't have yet

A second look at Estella, the TypeScript engine, in 2D and in the browser. These specs add to the other files and don't repeat them. How to read them is in `README.md`.
Everything here is about Estella unless it says otherwise. In code, `y` goes up, and 100 units are one metre for the physics.

## Where Estella has something that Godot doesn't

Facts only, no advice. "Doesn't" means: not found as a ready-made part in Godot's class reference and 2D manual, as far as these files catalogue them. In Godot a game can still build most of it.
"Here" are the numbers in this file.

| Topic | What Estella has | Here | Other files |
|---|---|---|---|
| Nodes and saving | A speed without a script, slow motion as a thing in the scene, effects that remove themselves, saved games with versions | EST-001 to 012 | `NODE-103`, `SAVE-021` to `030` |
| Errors | A list of different problems with counts, to send to a server of your own | EST-013 to 025 | `CODE` and `RUN` rows |
| Areas and sight | Line of sight, and fog of war that remembers | EST-026 to 039 | `SHADE-042` |
| Drawing | Outline, glow and shadow without writing a shader; sets of pictures by name; roofs that fade; footsteps; pictures written as recipes | EST-045 to 062, EST-063 to 068, EST-069 to 083, EST-084 to 088 | `SPRITE-018` to `022`, `DRAW-051` to `054`, `DRAW-066`, `DRAW-067` |
| Animation | A timeline with camera shots that blend and objects that exist for a part of it; a skeleton's net and weights made from one picture; Spine and DragonBones | EST-089 to 112, EST-119 to 135 | `ANIM-089` to `104`, `BONE-012` to `020` |
| Camera | Glides between cameras, shakes with a place, framing of a group, choice of camera by animation | EST-136 to 140 | `CAM-055` to `078` |
| Particles | Force fields as things in the scene, hits against the 2D physics | EST-141 to 167 | `PART-055` to `074` |
| Light, weather, water | Lights that flicker by themselves, light that bounces in 2D, rain with shelter, water that answers | EST-168 to 172, EST-173 to 177 | `LIGHT-033` to `044`, `SHADE-030` to `043` |
| Device | The same four answers for every request to the device; tilting that stops with the page | EST-187 to 198 | `INPUT-105`, `INPUT-133` to `146` |
| Audio | Sounds and music written as recipes; one limit of sounds for the whole game, with priorities | EST-202 to 210, EST-211 to 218 | `AUDIO-062` to `064`, `AUDIO-101` to `118` |
| Around a game | Achievements, adverts, scores, and a way for a test to see that a game can be finished | EST-219 to 226 | `PLAY-138` to `157` (worlds made by rules) |
| Interface | Meters with a shadow behind the bar; signs at the edge of the screen; pages built when opened | EST-239 to 251, EST-252 to 256 | `UI-033` and further, `WIDGET-126`, `TEXT-009` and further |
| Editor | A window that explains the interface of a running game, with longer texts as a test; undo of everything an assistant did | EST-262 to 270 | `ED` to `SET` rows |
| Performance | Quality levels that choose and correct themselves, saving power, work in turns where workers are forbidden | EST-271 to 274, EST-275 to 279 | `PERF-033`, `PERF-063` to `066`, `PERF-095` |

## Nodes, time and saved entities

| # | Spec | Source | Lasse |
|---|---|---|---|
| EST-001 | `Velocity` moves an entity without a script: `linear` in units a second and `angular` in radians a second, both 0 by default. It works in `Update`, only while the game plays, and does nothing when no time has passed. | `E:sdk/src/velocity.ts:25` | no |
| EST-002 | `Velocity` leaves an entity alone only when it has an enabled body of the dynamic kind. Entities with a static or kinematic body, or a body that is switched off, are moved by it. | `E:sdk/src/velocity.ts:27` | no |
| EST-003 | `TimeDilation` slows down or speeds up the whole game while it exists (`scale` 1). Several of them multiply, and a value below 0 counts as 0. | `E:sdk/src/timeline/timeDilation.ts:25` | no |
| EST-004 | When the last `TimeDilation` is gone, the speed that the game had set itself comes back. A speed that the game sets in the meantime becomes the new base. | `E:sdk/src/timeline/timeDilation.ts:41` | no |
| EST-005 | A `TimeDilation` is counted after the frame's other work, so it is felt from the next frame. | `E:sdk/src/timeline/timeDilation.ts:35` | no |
| EST-006 | `EffectLifetime` removes an entity and everything in it after `seconds` (5) of game time. It waits while the game is paused. | `E:sdk/src/particle/effectLifetime.ts:19` | no |
| EST-007 | An entity with the tag `RuntimeOnly` was made by a system and is left out when the scene is saved. | `E:sdk/src/ecs/component.ts:1285` | no |
| EST-008 | One entity can be kept as JSON: all its saved components, without those that only exist while playing. References to other entities are written as 0. | `E:sdk/src/persist/entitySnapshot.ts:39` | no |
| EST-009 | Putting such an entity back writes over the components that are named and leaves the others. A component that no longer exists gives a warning and is skipped. | `E:sdk/src/persist/entitySnapshot.ts:62` | no |
| EST-010 | Records can be kept with a version that every write raises. A write that names the version it expects is refused when someone else wrote in between; 0 means that the record must not exist yet. | `E:sdk/src/persist/store.ts:13` | no |
| EST-011 | Several records can be written in one step: all of them or none. Naming the same record twice in one step is an error. | `E:sdk/src/persist/store.ts:53` | no |
| EST-012 | This store can be in memory, in files on a server, or on a server that is asked over a connection. None of the three keeps anything in the browser; there, only the simple saves do (`SAVE-021`). | `E:sdk/src/persist/store.ts:80`, `E:sdk/src/persist/fileStore.ts:73`, `E:sdk/src/persist/remote.ts:158` | no |

**Easy to get wrong:** EST-002: a comment in the engine's own code and the guide both say that every entity with a body is skipped.

## Scripts and errors

| # | Spec | Source | Lasse |
|---|---|---|---|
| EST-013 | When a script file is loaded again while playing, it is first run apart, only to see which components it declares. The shape of those components decides whether the change can go in without a restart. | `E:sdk/src/hotReload.ts:35` | no |
| EST-014 | Problems can be collected with `Diagnostics`. It sends nothing until the game gives it a destination. | `E:docs/astro/src/content/docs/performance/profiling/logging.mdx:69` | no |
| EST-015 | Equal problems are counted, not repeated. At most 64 different ones are kept between two deliveries; past that, new ones are dropped and the earliest stay. | `E:sdk/src/diagnostics/Diagnostics.ts:25` | no |
| EST-016 | They are delivered every 10 seconds. That time is the game's, so a paused game, or one in a hidden tab, delivers nothing until it runs again or closes. | `E:sdk/src/diagnostics/Diagnostics.ts:124`, `E:sdk/src/diagnostics/DiagnosticsPlugin.ts:100` | no |
| EST-017 | To see that two messages are the same problem, numbers in them are replaced by `#` and only the first 200 characters count. | `E:sdk/src/diagnostics/events.ts:68`, `E:sdk/src/diagnostics/events.ts:78` | no |
| EST-018 | A destination that is set late gets only what was collected since the last 10 seconds were over, because the list is emptied then even without a destination. | `E:sdk/src/diagnostics/Diagnostics.ts:52`, `E:sdk/src/diagnostics/Diagnostics.ts:105` | no |
| EST-019 | A destination that throws an error doesn't stop the game. | `E:sdk/src/diagnostics/Diagnostics.ts:114` | no |
| EST-020 | Losing the graphics card is reported once, not in every frame. | `E:sdk/src/diagnostics/DiagnosticsPlugin.ts:65` | no |
| EST-021 | When the WASM core stops with a fatal error, that is final: later guarded calls throw `WasmModuleAborted` with the first cause, instead of strange errors that hide it. | `E:sdk/src/wasm/moduleHealth.ts:3`, `E:sdk/src/wasm/moduleHealth.ts:64` | no: later calls aren't guarded |
| EST-022 | Log messages have four levels: debug, info, warning, error. Below `Info`, the default, nothing is shown. | `E:docs/astro/src/content/docs/performance/profiling/logging.mdx:25` | partly: the studio's console shows all, without a level to hide some |
| EST-023 | An error inside a function that receives log messages is caught, and reported. | `E:docs/astro/src/content/docs/performance/profiling/logging.mdx:34` | no |
| EST-024 | Each function and type in the API has a tag that says how certain it is: stable candidate, beta, experimental or internal. Without a tag it counts as experimental. | `E:docs/astro/src/content/docs/reference/api-stability.mdx:13` | no |
| EST-025 | Something only becomes stable when it has documentation, tests and a game in use that depends on it. | `E:docs/astro/src/content/docs/reference/api-stability.mdx:23` | no |

**Easy to get wrong:** EST-015: with many different problems at once, the newest are missing from the report.

## Areas, walls and sight

| # | Spec | Source | Lasse |
|---|---|---|---|
| EST-026 | `SightTarget` hides a sprite that no `SightViewer` can see. It fades to `hiddenOpacity` (0) in 0.15 seconds. | `E:sdk/src/render/sight.ts:52` | no |
| EST-027 | A viewer's `radius` is 0 by default, which means that it sees as far as there is no wall. | `E:sdk/src/render/sight.ts:32` | no |
| EST-028 | With targets but no viewer in the scene, all targets are hidden. | `E:sdk/src/render/sight.ts:200` | no |
| EST-029 | What blocks the sight is the same as what blocks light (`ShadowCaster2D`), not the walls of the physics. | `E:docs/astro/src/content/docs/graphics/sprites/visibility.mdx:70` | no |
| EST-030 | Only the point where a target stands is tested. A large figure whose feet are behind a corner is hidden as a whole. | `E:sdk/src/render/sight.ts:199` | no |
| EST-031 | A wall that contains the viewer or the target blocks nothing between those two, so a figure standing in its own shadow shape can still see. | `E:sdk/src/render/sight.ts:107` | no |
| EST-032 | A line of sight that only touches a corner isn't blocked. | `E:sdk/src/render/sight.ts:71` | no |
| EST-033 | Shadows ignore the scale of an entity: its `ShadowCaster2D` keeps its own size. Sight does count the scale. So on a scaled wall the shadow and what a viewer can see don't match. | `E:src/esengine/renderer/frame/RenderFrameShadow2D.cpp:70`, `E:sdk/src/render/sight.ts:115` | no |
| EST-034 | `FogOfWar` darkens the map in three states: never seen, seen before, and seen now. It covers 4096 × 4096 units with 512 × 512 points, and a viewer sees 400 units far. | `E:sdk/src/render/fogOfWar.ts:45` | no |
| EST-035 | Only the first enabled `FogOfWar` in a scene counts. | `E:sdk/src/render/fogOfWar.ts:252` | no |
| EST-036 | Without that component the fog effect turns itself off. It doesn't leave the screen black. | `E:sdk/src/render/fogOfWar.ts:203` | no |
| EST-037 | Changing the number of points (`texels`, 32 to 2048) forgets everything that was explored. | `E:sdk/src/render/fogOfWar.ts:257` | no |
| EST-038 | What was explored can be written as text for a save. Reading it back gives `false` when the text is damaged or has another size, and then leaves the map as it was. | `E:sdk/src/render/fogOfWar.ts:145`, `E:sdk/src/render/fogOfWar.ts:159` | no |
| EST-039 | The edge of what is seen is found with 256 rays (16 to 1024) for each viewer. | `E:sdk/src/render/fogOfWar.ts:45` | no |

**Easy to get wrong:** EST-033. EST-026: it only changes how visible a sprite is. The figure still moves, collides and can be clicked.

## Collision

| # | Spec | Source | Lasse |
|---|---|---|---|
| EST-040 | A collider that is switched off counts as missing everywhere, for physics and for characters. | `E:sdk/src/physics/PhysicsComponents.ts:220` | partly: `Solid.active` for walls |
| EST-041 | A chain has a friction of 0.6, every other shape 0.3. | `E:sdk/src/physics/PhysicsComponents.ts:208`, `E:sdk/src/physics/PhysicsComponents.ts:138` | no friction |
| EST-042 | Without any choice, a collider is in the first of 16 layers and touches all of them. | `E:sdk/src/physics/PhysicsComponents.ts:142` | differs: named layers |
| EST-043 | A rod joint has a length of 1 metre. When its spring is switched on, it swings once a second with a damping of 0.5. | `E:sdk/src/physics/PhysicsComponents.ts:311` | no |
| EST-044 | A fixed joint is rigid until it gets a frequency above 0. A motor joint does nothing until it gets a force, because all its limits start at 0. | `E:sdk/src/physics/PhysicsComponents.ts:386`, `E:sdk/src/physics/PhysicsComponents.ts:462` | no |

**Easy to get wrong:** EST-041: a floor drawn as a chain is less slippery than the same floor made of boxes.

## Drawing: sprites and ribbons

| # | Spec | Source | Lasse |
|---|---|---|---|
| EST-045 | A sprite made in code is 1 × 1 unit. The editor gives a new one 100 × 100. | `E:src/esengine/ecs/components/Sprite.hpp:62` | differs: the size comes from the sheet |
| EST-046 | `drawMode` can force a sprite to be plain, repeated or a nine-patch. When the data for that is missing (no tile size, no borders), it is drawn plain. | `E:src/esengine/ecs/components/Sprite.hpp:24`, `E:src/esengine/ecs/components/Sprite.hpp:106` | no |
| EST-047 | `uvOffset` and `uvScale` choose a part of the picture; `flipX` and `flipY` mirror it without changing the size or place. | `E:src/esengine/ecs/components/Sprite.hpp:70`, `E:src/esengine/ecs/components/Sprite.hpp:100` | partly: a cell of a sheet, and `flipped` sideways |
| EST-048 | Each sprite has its own `parallax`. With 0 it stays fixed to the camera, with 1 it is an ordinary thing in the world. | `E:src/esengine/ecs/components/Sprite.hpp:120` | no |
| EST-049 | A sprite with a size or scale of 0 in one direction isn't drawn. | `E:src/esengine/renderer/plugins/SpritePlugin.cpp:294` | yes: nothing is visible |
| EST-050 | Sprites that didn't change are kept from frame to frame. Those with their own parallax are placed again each frame. | `E:src/esengine/renderer/plugins/SpritePlugin.cpp:205` | no: all are placed each frame |
| EST-051 | Sprites that follow each other in the order and share a texture and material are drawn in one step. | `E:src/esengine/renderer/plugins/SpritePlugin.cpp:136` | yes: PixiJS does this |
| EST-052 | A sprite that is also an interface element (`UINode`) isn't drawn as a sprite. | `E:src/esengine/renderer/plugins/SpritePlugin.cpp:203`, `E:docs/astro/src/content/docs/ui/sprite-or-ui.mdx:47` | no: there is no interface system |
| EST-053 | The rounding of a `ShapeRenderer`'s corners grows with the average of its two scales, so with an uneven scale the corners stay round. | `E:src/esengine/renderer/plugins/ShapePlugin.cpp:74` | no |
| EST-054 | A `ShapeRenderer` always mixes in the normal way; it can't be made to add light. | `E:src/esengine/renderer/plugins/ShapePlugin.cpp:116` | no |
| EST-055 | While `emitting`, the front of a trail stays on the moving thing itself. The other points follow at their distance. | `E:src/esengine/renderer/plugins/TrailPlugin.cpp:61` | no |
| EST-056 | A trail needs two points before anything is drawn. | `E:src/esengine/renderer/plugins/TrailPlugin.cpp:74` | no |
| EST-057 | The width and colour of a trail change in a straight line with the age of each point, from the start values to the end values. | `E:src/esengine/renderer/plugins/TrailPlugin.cpp:131` | no |
| EST-058 | The whole trail is sorted by the place of its front. A long one can't be behind one tree and before another. | `E:src/esengine/renderer/plugins/TrailPlugin.cpp:97` | no |
| EST-059 | `BitmapText` draws letters from a picture with a multiple of their own size (1 by default), and can have its own parallax and layer. | `E:src/esengine/ecs/components/BitmapText.hpp:23` | no |
| EST-060 | `ContentRect` (100 × 100 by default) gives an entity without a picture a size, for masks and for clicking. | `E:src/esengine/ecs/components/ContentRect.hpp:20` | no |
| EST-061 | There are ten ways to mix with what is behind: normal, additive, multiply, screen, two for pictures with alpha already multiplied in, lighten, darken, overlay and none. | `E:src/esengine/renderer/draw/BlendMode.hpp:16` | no: only normal |
| EST-062 | An outline looks at the eight points around each point of the sprite, at a distance of 0 to 8. | `E:sdk/src/render/spriteFilter.ts:19`, `E:sdk/src/render/spriteFilter.ts:33` | no |

**Easy to get wrong:** EST-062: the effect is drawn within the sprite's own rectangle. A picture that is filled to its edges has no room for an outline.

## Drawing: sprite libraries

| # | Spec | Source | Lasse |
|---|---|---|---|
| EST-063 | Names of categories and labels are cut to 64 characters, without spaces around them. A label without a name or texture is dropped, and of two with the same name the first stays. | `E:sdk/src/spritelib/spriteLibrary.ts:33` | no |
| EST-064 | A label can name a part of a larger picture. | `E:sdk/src/spritelib/spriteLibrary.ts:12` | partly: cells of a sheet, by number |
| EST-065 | All pictures of a library are loaded together the first time one is needed, so later exchanges are immediate. They stay in memory until they are released by hand. | `E:sdk/src/spritelib/libraryPictures.ts:41`, `E:sdk/src/spritelib/libraryPictures.ts:107` | partly: a sheet is one picture |
| EST-066 | While a library is loading, the sprite keeps its old picture. | `E:sdk/src/spritelib/spriteResolver.ts:55` | no |
| EST-067 | A change of picture doesn't change the size of the sprite. | `E:sdk/src/spritelib/spriteResolver.ts:65` | no |
| EST-068 | The library only acts when a name changes. A texture that a script sets afterwards stays. | `E:sdk/src/spritelib/spriteResolver.ts:53` | no |

## Drawing: ground, meshes and marks

| # | Spec | Source | Lasse |
|---|---|---|---|
| EST-069 | `TerrainBand2D` makes ground from a line of points. An open line is filled down to 200 units below its lowest point; a closed one is filled inside. | `E:docs/astro/src/content/docs/graphics/sprites/ground-bands.mdx:26` | no |
| EST-070 | The ground is made again only when something about it changes, not in each frame. | `E:docs/astro/src/content/docs/graphics/sprites/ground-bands.mdx:30` | no |
| EST-071 | Edges with their own picture are chosen by the angle of the line: up to 45 degrees from flat is top (or underside), the rest is side. | `E:docs/astro/src/content/docs/graphics/sprites/ground-bands.mdx:40` | no |
| EST-072 | With `collider` on (off by default), the line itself also becomes the wall. It needs a static body beside it. | `E:docs/astro/src/content/docs/graphics/sprites/ground-bands.mdx:58` | partly: room outlines are walls, without a picture |
| EST-073 | There are no special pictures for corners and no random variants. The edges simply meet. | `E:docs/astro/src/content/docs/graphics/sprites/ground-bands.mdx:71` | no |
| EST-074 | A flat mesh can be drawn from corners and triangles. It must be changed with `MeshRenderers.setGeometry`; writing into its data isn't noticed. | `E:docs/astro/src/content/docs/graphics/drawing/meshes.mdx:40` | no |
| EST-075 | One mesh from code can hold 64K numbers and 16K indices at most. More throws an error. | `E:docs/astro/src/content/docs/graphics/drawing/meshes.mdx:98` | no |
| EST-076 | `CoverFade` makes a roof or treetop see-through when a chosen thing is under it: down to 0.25 of its own opacity, in 0.25 seconds. | `E:sdk/src/render/coverFade.ts:37` | no |
| EST-077 | What counts is the point where the target stands, within the rectangle of the sprite (or an ellipse with `round`), made larger by `margin` (0). The rotation of the sprite is ignored. | `E:sdk/src/render/coverFade.ts:120`, `E:sdk/src/render/coverFade.ts:52` | no |
| EST-078 | The sprite's opacity is remembered when the fade first sees it. When a script changes it later, the fade writes over that. Removing the component puts the remembered value back. | `E:sdk/src/render/coverFade.ts:126` | no |
| EST-079 | `Footsteps` leaves a mark every 28 units, left and right in turn, 10 apart. A print is 14 long and lasts 6 seconds. | `E:sdk/src/render/footsteps.ts:94` | no |
| EST-080 | On water it draws rings instead, which last 1.4 seconds and start at a third of their size. | `E:sdk/src/render/footsteps.ts:135` | no |
| EST-081 | Where two grounds overlap, the one in the higher layer decides which mark is made. | `E:sdk/src/render/footsteps.ts:116` | no |
| EST-082 | There are never more than 256 marks in the whole scene; the oldest goes first. Marks aren't saved. | `E:sdk/src/render/footsteps.ts:142`, `E:sdk/src/render/footsteps.ts:231` | no |
| EST-083 | A jump of more than 20 steps in one frame leaves no marks, so a door to another place doesn't draw a path across the map. | `E:sdk/src/render/footsteps.ts:295` | no |

**Easy to get wrong:** EST-076, EST-078: a tree that a script fades out and that also has `CoverFade` jumps back. EST-069: the line is the surface; the filled part below has no wall of its own.

## Drawing: pictures as recipes

| # | Spec | Source | Lasse |
|---|---|---|---|
| EST-084 | A picture can be a text file (`.esimage`) with a list of layers instead of pixels. It is at most 2048 pixels on a side. | `E:sdk/src/image/imageSource.ts:104` | partly: the stock pictures are SVG text |
| EST-085 | Layers can be mixed in 23 ways and changed with 20 filters. | `E:sdk/src/image/imageSource.ts:9`, `E:sdk/src/image/imageSource.ts:80` | no |
| EST-086 | Noise in a picture comes from a `seed`, so every computer makes the same picture. | `E:sdk/src/image/imageSource.ts:111` | no |
| EST-087 | A field that doesn't exist is an error, and the message lists the names that do. | `E:sdk/src/image/imageSource.ts:95` | no |
| EST-088 | Pixel art can be written as rows of characters, each standing for a colour in a palette. | `E:sdk/src/image/imageSource.ts:162` | no |

## Animation: timelines

| # | Spec | Source | Lasse |
|---|---|---|---|
| EST-089 | A timeline has 14 kinds of track. Besides values, sounds, events and other timelines there are tracks for sprite frames, sprite clips, particles and camera shakes. | `E:sdk/src/timeline/TimelineTypes.ts:37`, `E:docs/astro/src/content/docs/animation/timeline/overview.mdx:17` | no |
| EST-090 | Before the first key and after the last one, the value of that key holds. A line without keys gives 0. | `E:sdk/src/math/keyframes.ts:126` | no |
| EST-091 | A value for a yes/no field counts as yes when it isn't 0. | `E:sdk/src/timeline/TimelineRuntime.ts:33` | no |
| EST-092 | A key for a rotation is in radians around the axis of the screen. | `E:sdk/src/timeline/TimelineEvaluator.ts:57` | no |
| EST-093 | A track for a component or child that doesn't exist does nothing, without a message. | `E:sdk/src/timeline/TimelineEvaluator.ts:259` | no |
| EST-094 | The player's own `wrapMode` (once, loop, back and forth) goes before the one in the file. A misspelt one is ignored; in a file, a misspelt one means once. | `E:sdk/src/timeline/TimelinePlayerComponent.ts:36`, `E:sdk/src/timeline/TimelineTypes.ts:21` | no |
| EST-095 | `stop` goes back to the start; `pause` stays. Setting the time while paused shows that moment, but sends no events and plays no sounds. | `E:sdk/src/timeline/TimelineControl.ts:95`, `E:sdk/src/timeline/TimelineDrive.ts:264` | no |
| EST-096 | In each step a timeline works in this order: objects that appear or go, values, sounds and other cues, events and markers, timelines inside it, and last the camera. | `E:sdk/src/timeline/TimelineDrive.ts:298` | no |
| EST-097 | A timeline comes after the state machine for animations. When both set the same value, the timeline wins. | `E:sdk/src/timeline/TimelinePlugin.ts:269` | no |
| EST-098 | When a listener ends the timeline or jumps to another time, the rest of that step is dropped. | `E:sdk/src/timeline/TimelineDrive.ts:192` | no |
| EST-099 | An event is also sent to the entity of its track as `timeline:` with its name, in the same frame, and goes up to the player. | `E:sdk/src/timeline/TimelinePlugin.ts:230` | no |
| EST-100 | A cue at time 0 comes at the start and again in each round. | `E:sdk/src/timeline/timelineEvents.ts:89` | no |
| EST-101 | After a hitch longer than a whole round, each cue still comes only once. | `E:sdk/src/timeline/timelineEvents.ts:34` | no |
| EST-102 | A timeline that goes back and forth also sends its events on the way back. | `E:sdk/src/timeline/timelineEvents.ts:65` | no |
| EST-103 | Several events within one step come in the order of the tracks, not in the order of their times. | `E:sdk/src/timeline/timelineEvents.ts:234` | no |
| EST-104 | A sound part starts again at the right place when the time jumps back, or by more than 0.25 seconds. | `E:sdk/src/timeline/timelineAudio.ts:39` | no |
| EST-105 | A thing on an activation or spawn track is there from the start of its part up to, but not including, the end. | `E:sdk/src/timeline/TimelineRuntime.ts:83`, `E:sdk/src/timeline/timelineSpawns.ts:36` | no |
| EST-106 | An inner timeline that doesn't repeat holds its last picture until its part ends. | `E:sdk/src/timeline/timelineSequences.ts:44` | no |
| EST-107 | When two camera shots start at the same time, the later one in the list wins. A shot of the outer timeline goes before one of an inner timeline. | `E:sdk/src/timeline/timelineSequences.ts:171`, `E:sdk/src/timeline/timelineSequences.ts:197` | no |
| EST-108 | When two tracks show frames on one sprite, the last one wins. After the last frame it stays. | `E:sdk/src/timeline/timelineSpriteFrames.ts:45` | no |
| EST-109 | A camera shake on a timeline without its own settings is 12 units and half a degree, 22 times a second, for 0.4 seconds. | `E:sdk/src/timeline/timelineCameraShake.ts:23` | no |
| EST-110 | Playing a particle track first clears the emitter, so each round looks the same. | `E:sdk/src/timeline/TimelineRuntime.ts:48` | no |
| EST-111 | A timeline file of an older version is brought up to date when it loads. A kind of track that isn't known is skipped with a warning. | `E:sdk/src/timeline/TimelineLoader.ts:33` | differs: other versions are refused |
| EST-112 | The code for timelines is only part of a game that uses one. | `E:docs/astro/src/content/docs/animation/timeline/overview.mdx:61` | no |

**Easy to get wrong:** EST-093: after renaming a child, its track stops working and nothing says so. EST-103: two events that depend on each other belong on one track.

## Animation: state graphs and tweens

| # | Spec | Source | Lasse |
|---|---|---|---|
| EST-113 | In the editor's data for a state graph, the first state made becomes the one it starts in. When that one is removed, the first that is left takes over. | `E:sdk/src/stateGraph.ts:69`, `E:sdk/src/stateGraph.ts:83` | no |
| EST-114 | Renaming a state changes all transitions that name it. An empty name or one that is taken is refused, and nothing changes. | `E:sdk/src/stateGraph.ts:97` | no |
| EST-115 | Removing a state also removes the transitions to it. | `E:sdk/src/stateGraph.ts:73` | no |
| EST-116 | A tween that moves an interface element holds off the layout for that direction only, in that frame. The layout keeps the other direction. | `E:src/esengine/animation/TweenSystem.cpp:183` | no |
| EST-117 | Tweens for the colour and size of a sprite do nothing on an interface element. | `E:src/esengine/animation/TweenSystem.cpp:235` | no |
| EST-118 | A tween with a duration of 0 is at its end value at once. | `E:src/esengine/animation/TweenSystem.cpp:81` | no |

## Animation: skeletons

| # | Spec | Source | Lasse |
|---|---|---|---|
| EST-119 | A limb whose target is too far away stretches straight towards it. A target that is too near folds it as far as it goes. | `E:sdk/src/rig2d/solve2d.ts:61` | no |
| EST-120 | Two bones are solved exactly. A longer chain gets up to 12 rounds, until it is within 0.01 units. | `E:sdk/src/rig2d/solve2d.ts:71` | no |
| EST-121 | `bend` 0, the default, keeps the knee on the side where the animation has it. | `E:sdk/src/rig2d/rig2dPlugin.ts:192` | no |
| EST-122 | The limits on the bones also hold while reaching. | `E:sdk/src/rig2d/solve2d.ts:34` | no |
| EST-123 | The end of the chain is the end of the last bone: its `length` along its own x direction. That is 0 unless it is set. | `E:sdk/src/rig2d/rig2dPlugin.ts:24` | no |
| EST-124 | Reaching starts each frame from the pose of the animation, so with a `weight` below 1 it doesn't creep towards the target. | `E:sdk/src/rig2d/rig2dPlugin.ts:7` | no |
| EST-125 | Without a target, or with one that is switched off, the animation is left as it is. | `E:sdk/src/rig2d/rig2dPlugin.ts:180` | no |
| EST-126 | Reaching and the limits run only while playing, after animation, timelines and physics, from the trunk outwards. | `E:sdk/src/rig2d/rig2dPlugin.ts:239` | no |
| EST-127 | In a skeleton file a parent comes before its children, and names are unique. A damaged file is refused as a whole, with a list of all mistakes. | `E:sdk/src/rig2d/rigSource.ts:81` | no |
| EST-128 | Each bone has a number that stays when it is renamed or moved, so what a scene hung on it stays there. | `E:sdk/src/rig2d/rigRebind.ts:7` | no |
| EST-129 | Removing a bone gives its children and its hold on the picture to its parent. | `E:sdk/src/rig2d/rigSource.ts:191` | no |
| EST-130 | Putting another skeleton under a picture matches bones by name. A bone without a match goes to the nearest ancestor that has one. | `E:sdk/src/rig2d/rigRebind.ts:92` | no |
| EST-131 | Cutting a picture into parts joins all points that touch and have an alpha of at least 8 (of 255). Specks below 16 pixels are ignored. | `E:sdk/src/rig2d/rigMesh.ts:24` | no |
| EST-132 | The net over a picture has a point every 16 pixels (at least 2). | `E:sdk/src/rig2d/rigMesh.ts:56` | no |
| EST-133 | While painting by hand which bone holds a point, the weights of each point always add up to 1. | `E:sdk/src/rig2d/rigMesh.ts:143` | no |
| EST-134 | `SpringBone` has gravity of −980 units a second squared. The last bone of a chain only swings when `endLength` is set (0 by default). | `E:src/esengine/ecs/components/SpringBone.hpp:41`, `E:src/esengine/ecs/components/SpringBone.hpp:57` | no |
| EST-135 | A figure from Spine or DragonBones plays and repeats from the start, at speed 1. | `E:src/esengine/ecs/components/SpineAnimation.hpp:45`, `E:src/esengine/ecs/components/DragonBonesAnimation.hpp:35` | no |

**Easy to get wrong:** EST-123: without a length, the hand of an arm isn't counted, and the wrist goes to the target.

## Camera

| # | Spec | Source | Lasse |
|---|---|---|---|
| EST-136 | A `Camera` made in code is a perspective one, half 5 units high, and not active. The editor sets a new one to flat, 540 and active. | `E:src/esengine/ecs/components/Camera.hpp:50` | differs: one kind, active from the start |
| EST-137 | A camera on a path is held at a place, at the point nearest to a target, or at a speed. It gets there with a damping of 0.3. | `E:sdk/src/camera/CameraDolly.ts:44` | no |
| EST-138 | An impulse has a shape in time: 0.02 seconds up, 0.1 at full strength, 0.6 down. By default 20 units, one degree and 8 times a second. | `E:sdk/src/camera/CameraImpulse.ts:42` | no |
| EST-139 | An impulse is sent on one or more of 8 channels, and only cameras listening to one of them feel it. | `E:sdk/src/camera/CameraImpulse.ts:80` | no |
| EST-140 | Zooming to fit a group stays between a half height of 1 and 5000, with a damping of 0.5. | `E:sdk/src/camera/CameraTargetGroup.ts:99` | no |

**Easy to get wrong:** EST-136: a scene made completely in code shows nothing until these three are set.

## Effects: particles

| # | Spec | Source | Lasse |
|---|---|---|---|
| EST-141 | The amounts and speeds of one emitter can all be slowed with `simulationSpeed` (1). With 0 it stands still but stays visible. | `E:src/esengine/particle/ParticleSystem.cpp:164`, `E:src/esengine/ecs/components/ParticleEmitter.hpp:90` | no |
| EST-142 | Switching an emitter off hides its particles and stops them. Switched on again, they go on where they were. | `E:src/esengine/particle/ParticleSystem.cpp:161` | no |
| EST-143 | `duration` counts from the end of `startDelay`. | `E:src/esengine/particle/ParticleSystem.cpp:231` | no |
| EST-144 | `play` starts the time again, with the delay, and keeps the particles that are alive. `reset` clears them and stops, so `play` is needed after it. | `E:src/esengine/particle/ParticleSystem.cpp:334` | no |
| EST-145 | A list of bursts repeats with each `duration` only when `looping` is on. | `E:src/esengine/particle/ParticleBursts.hpp:17` | no |
| EST-146 | An emitter takes at most 64 scheduled bursts. | `E:src/esengine/particle/ParticleSystem.cpp:400` | no |
| EST-147 | After a long frame all particles that were due appear at once, in one place, not spread along the way. | `E:src/esengine/particle/ParticleSystem.cpp:255` | no |
| EST-148 | Where particles begin: a point, circle, box, cone (the default, 25 degrees), sphere or half sphere. `shapeThickness` 1 fills the shape, 0 uses only its edge. | `E:src/esengine/ecs/components/ParticleEmitter.hpp:117` | no |
| EST-149 | From a circle they fly outwards. From a point or box they fly in a chosen range of angles, all round by default. | `E:src/esengine/particle/ParticleShapes.hpp:78` | no |
| EST-150 | Each particle is worked out in this order: gravity, force fields, damping, speed limit, movement, circling, noise, collision, ribbon, turn, size, colour, picture. | `E:src/esengine/particle/ParticleSystem.cpp:739` | no |
| EST-151 | With a minimum above its maximum, the minimum is used every time. | `E:src/esengine/particle/ParticleSystem.cpp:850` | no |
| EST-152 | `damping` is taken off once a step without a limit. A value above the number of steps in a second turns the particles around. | `E:src/esengine/particle/ParticleSystem.cpp:760` | no |
| EST-153 | `addedVelocityMin` and `Max` are a steady drift that gravity, damping, noise and the speed limit leave alone. | `E:src/esengine/ecs/components/ParticleEmitter.hpp:201` | no |
| EST-154 | `speedLimit` 0 means no limit. | `E:src/esengine/particle/ParticleSpeedLimit.hpp:20` | no |
| EST-155 | `orbitalVelocity` turns particles around the emitter, in degrees a second. It moves them without changing their speed, so gravity doesn't bend the circle. | `E:src/esengine/ecs/components/ParticleEmitter.hpp:213` | no |
| EST-156 | The guide and the editor give a particle's turn in degrees. The code uses the number as radians: 90 isn't a quarter turn but a little over 14 whole turns. | `E:docs/astro/src/content/docs/world/particles/motion.mdx:43`, `E:src/esengine/particle/ParticleSystem.cpp:523`, `E:src/esengine/resource/ShaderCanonicalStages.cpp:507` | no |
| EST-157 | A curve for the size multiplies the size at birth, and then `endSize` isn't used. | `E:src/esengine/particle/ParticleSystem.cpp:814` | no |
| EST-158 | Curves and colour gradients are measured at 32 points over a life, so a shorter change is lost. | `E:src/esengine/particle/ParticleSystem.hpp:32` | no |
| EST-159 | A particle can show the frames of a sheet, at 10 a second and repeating. Every particle starts at the first frame. | `E:src/esengine/ecs/components/ParticleEmitter.hpp:238`, `E:src/esengine/particle/ParticleSystem.cpp:541` | no |
| EST-160 | All particles of an emitter are sorted as one thing, by the y of the emitter. | `E:src/esengine/renderer/plugins/ParticlePlugin.cpp:266` | no |
| EST-161 | A force field has a strength of 200 and no edge: with its default `radius` of 0 it reaches the whole scene. | `E:src/esengine/ecs/components/ParticleForceField.hpp:35` | no |
| EST-162 | `ParticleCollider` is a circle, box or capsule against which particles bounce without physics. With `inverted` it holds them inside. | `E:src/esengine/ecs/components/ParticleCollider.hpp:26` | no |
| EST-163 | When the number of physics checks for a frame is used up, or physics isn't there, particles use the flat floor instead (the default). | `E:src/esengine/particle/ParticleSystem.cpp:869`, `E:src/esengine/particle/ParticleSystem.cpp:894` | no |
| EST-164 | The flat floor only stops particles that move down. One that starts below it and rises goes through. | `E:src/esengine/particle/ParticleSystem.cpp:906` | no |
| EST-165 | An emitter that is set off by another gives its own `burstCount`, but at least 1, and doesn't take over any speed by default. | `E:src/esengine/particle/ParticleSystem.cpp:614` | no |
| EST-166 | `emitAt` also works while the emitter doesn't play, and says how many it made. It doesn't work for emitters on the graphics card. | `E:src/esengine/particle/ParticleSystem.cpp:570` | no |
| EST-167 | On the graphics card, in WebGL 2, emitters with ribbons, events or emitters after them stay on the processor. | `E:src/esengine/particle/ParticleSystem.cpp:558` | no |

**Easy to get wrong:** EST-147, EST-156, EST-163.

**Order matters:** EST-150: gravity counts before damping, so a falling particle with damping reaches a steady speed.

## Effects: light

| # | Spec | Source | Lasse |
|---|---|---|---|
| EST-168 | The `intensity` of a pulsing light is its brightest moment. A pulse goes down from there by `pulseDepth` (0.5), 2 times a second. | `E:src/esengine/renderer/LightPulse.hpp:38`, `E:src/esengine/ecs/components/Light.hpp:71` | no |
| EST-169 | A flicker is smooth noise: a slow part (0.65) and one 2.7 times as fast (0.35). Each light starts somewhere else, by the number of its entity. | `E:src/esengine/renderer/LightPulse.hpp:56` | no |
| EST-170 | A thing that throws shadows isn't darkened by its own shadow, unless `selfShadow` is on. | `E:src/esengine/ecs/components/ShadowCaster2D.hpp:37` | no |
| EST-171 | Light that bounces is worked out at half the resolution of the screen, and half of it comes back at each bounce. `smooth` is off, because it costs about four times as much. | `E:src/esengine/ecs/components/GlobalIllumination2D.hpp:30`, `E:src/esengine/ecs/components/GlobalIllumination2D.hpp:38`, `E:src/esengine/ecs/components/GlobalIllumination2D.hpp:55` | no |
| EST-172 | `Emitter2D` is a rectangle of 16 × 16 that gives light to that system and isn't visible itself. | `E:src/esengine/ecs/components/Emitter2D.hpp:32` | no |

## Effects: weather and water

| # | Spec | Source | Lasse |
|---|---|---|---|
| EST-173 | `RainShelter` keeps rain away from a rectangle or ellipse. A roof that is seen still gets wet on top. As `CoverFade` makes the roof see-through, the dry room under it appears. | `E:docs/astro/src/content/docs/graphics/sprites/visibility.mdx:44` | no |
| EST-174 | `Water2D` gives a water picture ripples where things enter it. A picture holds 8 at a time, and the oldest makes room. | `E:sdk/src/render/water2d.ts:59` | no |
| EST-175 | The height of a ripple follows the speed: 4 units for each 100 units a second, at most 24. | `E:sdk/src/render/water2d.ts:90` | no |
| EST-176 | Seen from above, a body gives a ring when it goes in and one every 0.3 seconds while it moves, half as high. | `E:sdk/src/render/water2d.ts:174` | no |
| EST-177 | Only entities with a physics body make ripples by themselves. A script can ask for one anywhere on the water. | `E:sdk/src/render/water2d.ts:107` | no |

## Effects: on the whole screen

| # | Spec | Source | Lasse |
|---|---|---|---|
| EST-178 | An area for screen effects is 5 units from its middle to each side. When it is round, only the first of its three sizes counts, as the radius. | `E:sdk/src/ecs/component.ts:1334`, `E:sdk/src/ecs/component.ts:1348` | no |
| EST-179 | From code, each camera can have its own list of effects. | `E:docs/astro/src/content/docs/graphics/post-processing/scripting.mdx:14` | no |
| EST-180 | One effect can have several steps, also at a lower resolution. The last step is always at full size, and each can read the ones before it. | `E:docs/astro/src/content/docs/graphics/post-processing/scripting.mdx:59` | no |
| EST-181 | Each quality level has a list of effects that it leaves out as a whole, and one switch turns all effects off. | `E:docs/astro/src/content/docs/performance/quality-levels/effects.mdx:10`, `E:docs/astro/src/content/docs/performance/quality-levels/effects.mdx:29` | no |
| EST-182 | `bloom` uses 3, 4 or 5 rounds of blur at the low, medium and high level. | `E:docs/astro/src/content/docs/performance/quality-levels/effects.mdx:155` | no |
| EST-183 | `ScreenFade` covers the game and the interface with a colour. Of several, only the strongest counts; colours aren't mixed. | `E:sdk/src/ui/core/screen-fade.ts:38` | partly: the fade between rooms |
| EST-184 | A `ScreenFade` lets clicks through, even when the screen is completely black. | `E:sdk/src/ui/core/screen-fade.ts:74` | partly: only rooms fade, and the game waits |

**Easy to get wrong:** EST-174: without a physics body on the player, nothing happens when he walks in.

## Tiles

| # | Spec | Source | Lasse |
|---|---|---|---|
| EST-185 | A layer can be square, isometric, shifted in rows or hexagonal. The straight side of a hexagon is half its height unless it is set. | `E:src/esengine/ecs/components/TilemapLayer.hpp:22`, `E:src/esengine/ecs/components/TilemapLayer.hpp:58` | no |
| EST-186 | New layers aren't lit and throw no shadows. | `E:src/esengine/ecs/components/TilemapLayer.hpp:94`, `E:src/esengine/ecs/components/TilemapLayer.hpp:103` | no |

## Input and the device

| # | Spec | Source | Lasse |
|---|---|---|---|
| EST-187 | A request to the device never throws an error. The answer is `ok`, `unavailable`, `denied` or `failed`, with a reason. | `E:sdk/src/device/types.ts:5` | no |
| EST-188 | A phone's vibration lasts 15 ms, or 400 ms for `long`. How strong it is can't be chosen in a browser. | `E:sdk/src/device/web.ts:39`, `E:sdk/src/device/web.ts:102` | no |
| EST-189 | Tilting comes at most every 16, 60 or 200 ms. It stops while the page is hidden, and starts again by itself. | `E:sdk/src/device/web.ts:195`, `E:sdk/src/device/web.ts:213` | no |
| EST-190 | A sensor that a phone doesn't have gives `null`, not 0. | `E:sdk/src/device/types.ts:26` | no |
| EST-191 | Holding the mouse in the game (pointer lock) needs a click, and gives up after 2 seconds without an answer. | `E:sdk/src/device/web.ts:136` | no |
| EST-192 | Where a browser has no full screen, the answer is `unavailable`. | `E:sdk/src/device/web.ts:127` | no |
| EST-193 | Keeping the screen on is lost when the tab is hidden. It is asked for again when the player comes back. | `E:sdk/src/device/web.ts:214` | no |
| EST-194 | Battery and heat are only known in Chromium browsers. Elsewhere they are `null`, and even there they come a moment after the first question. | `E:sdk/src/device/web.ts:47` | no |
| EST-195 | The stick on the screen goes back to the middle smoothly, not at once. The value for the game is 0 at once. | `E:sdk/src/ui/behavior/virtual-controls.ts:36`, `E:sdk/src/ui/behavior/virtual-controls.ts:176` | no |
| EST-196 | A tap on a screen button that is shorter than a frame still counts for one frame. | `E:sdk/src/ui/behavior/virtual-controls.ts:135` | no |
| EST-197 | A screen button that is hidden or switched off while a finger holds it lets go. | `E:sdk/src/ui/behavior/virtual-controls.ts:74` | no |
| EST-198 | A finger that lands beside a screen button and slides onto it doesn't press it. | `E:sdk/src/ui/behavior/virtual-controls.ts:160`, `E:sdk/src/ui/behavior/virtual-controls.ts:188` | no |

## Audio: playing

| # | Spec | Source | Lasse |
|---|---|---|---|
| EST-199 | `AudioSource` plays when its `playing` is set, and the engine clears it at the end. It doesn't play by itself (`playOnAwake` false). | `E:sdk/src/audio/AudioComponents.ts:39`, `E:sdk/src/audio/AudioComponents.ts:50` | differs: `play` by name |
| EST-200 | `loopStart` says from which second a sound repeats. The part before it is heard once, as an introduction. | `E:sdk/src/audio/AudioComponents.ts:61` | no |
| EST-201 | An `AudioSource` can fade in and out; both take 0 seconds by default. | `E:sdk/src/audio/AudioComponents.ts:62` | partly: a fixed short fade for muting |

## Audio: sounds as recipes

| # | Spec | Source | Lasse |
|---|---|---|---|
| EST-202 | A sound can be a text file (`.essound`) with layers that are added up: tones, noise, struck things such as bells, a click, or a recording. | `E:sdk/src/sound/soundSource.ts:19` | partly: stock sounds are made from notes in code |
| EST-203 | The same file gives exactly the same sound on every computer, also with noise, because it has a seed. | `E:sdk/src/sound/soundSource.ts:7` | yes: for stock sounds |
| EST-204 | A sound is at most 30 seconds long, with at most 64 layers. | `E:sdk/src/sound/soundSource.ts:13`, `E:sdk/src/sound/soundSource.ts:318` | no |
| EST-205 | Each layer starts within 0.002 seconds and ends within 0.01 unless told otherwise, against clicks. | `E:sdk/src/sound/soundSource.ts:69` | partly: the notes have fades of their own |
| EST-206 | A sound can have up to 8 variants that differ a little (6% by default, 30% at most), so footsteps don't all sound the same. | `E:sdk/src/sound/soundSource.ts:108` | no |
| EST-207 | With `loop`, the end of a sound runs into its start without a click, for an engine or the wind. | `E:sdk/src/sound/soundSource.ts:106` | no |
| EST-208 | The loudest point of the result is set to 0.9. | `E:sdk/src/sound/soundSource.ts:129` | no |
| EST-209 | The recipe is what is kept. The `.wav` file is made from it and can always be made again. | `E:sdk/src/sound/soundSource.ts:6` | partly: made while playing, not kept |
| EST-210 | A set of changes to a recipe goes in completely or not at all. Mistakes name the layer and the field. | `E:sdk/src/sound/soundSource.ts:330`, `E:sdk/src/sound/soundSource.ts:288` | no |

## Audio: music as recipes

| # | Spec | Source | Lasse |
|---|---|---|---|
| EST-211 | Music can be a text file (`.esmusic`) of at most 240 seconds, with instruments made as above or from recordings. | `E:sdk/src/sound/musicSource.ts:15`, `E:sdk/src/sound/musicSource.ts:67` | partly: stock music from notes in code |
| EST-212 | Notes are written as steps of the key (1 to 7). A melody only leaves the key where a `#` or `b` is written. There are 14 scales; minor is the default. | `E:sdk/src/sound/musicSource.ts:119`, `E:sdk/src/sound/musicSource.ts:21` | no: notes by name |
| EST-213 | A beat has 4 steps and a bar 4 beats by default. A row with the wrong number of steps is an error that names the bar. | `E:sdk/src/sound/musicSource.ts:110`, `E:sdk/src/sound/musicSource.ts:221` | no |
| EST-214 | In a row, `!` makes a note louder (1.3 times) and `?` softer (0.6 times). | `E:sdk/src/sound/musicSource.ts:211` | no |
| EST-215 | An instrument can follow the chord of the bar, so changing the chords changes the bass with them. | `E:sdk/src/sound/musicSource.ts:80` | no |
| EST-216 | Small differences in time and loudness are added by default (0.15), so that it sounds less like a machine. | `E:sdk/src/sound/musicSource.ts:142` | no |
| EST-217 | Music repeats by default, and what is still ringing at the end is laid over the start. A part can be marked as an introduction, which is heard once. | `E:sdk/src/sound/musicSource.ts:149`, `E:sdk/src/sound/musicSource.ts:154` | partly: it repeats, without an introduction |
| EST-218 | Each instrument can become a file of its own, for music that grows with the action (`AUDIO-117`). | `E:sdk/src/sound/musicSource.ts:163` | no |

## Gameplay: around a game

| # | Spec | Source | Lasse |
|---|---|---|---|
| EST-219 | An achievement is always recorded in the browser. `available` says whether a platform shows it; when it is false, the game shows its own message. | `E:sdk/src/services/achievements.ts:43`, `E:sdk/src/services/achievements.ts:82` | no |
| EST-220 | Unlocking an achievement twice does no harm. A name that isn't in the project is refused with an error in the console. | `E:sdk/src/services/achievements.ts:82`, `E:sdk/src/services/achievements.ts:129` | no |
| EST-221 | While an advert is shown, the game's time stands still and the sound is off. Both come back however it ends, and the player's volume isn't touched. | `E:sdk/src/services/ads.ts:7`, `E:sdk/src/services/takeover.ts:34` | no |
| EST-222 | A game that was paused before the advert is still paused after it. | `E:sdk/src/services/takeover.ts:31` | no |
| EST-223 | A second advert during the first is refused. It doesn't wait its turn. | `E:sdk/src/services/ads.ts:92` | no |
| EST-224 | While testing, an advert of 0.6 seconds that always succeeds takes the place of a real one. | `E:sdk/src/services/ads.ts:25` | no |
| EST-225 | A score that isn't a normal number is an error. A finished `submit` only means that the score was sent. | `E:sdk/src/services/scores.ts:6` | no |
| EST-226 | A game can say how far it is (`Playthrough`), so that an automatic test can prove that it can be played to the end. | `E:sdk/src/runtime/playthrough.ts:3` | no |

## Interface: layout and clicking

| # | Spec | Source | Lasse |
|---|---|---|---|
| EST-227 | `pointerEvents` `Receive` lets an element take clicks even when its parent is set to let them through. | `E:src/esengine/ecs/components/UINode.hpp:45` | no |
| EST-228 | The edges of a mask can be soft (`softness`, 0 by default). A mask can also follow the shape of a picture. | `E:src/esengine/ecs/components/UIMask.hpp:39`, `E:src/esengine/ecs/components/UIMask.hpp:31` | no |
| EST-229 | A picture's own borders for a nine-patch go before those that an element sets. | `E:src/esengine/ecs/components/UIVisual.hpp:72` | no |
| EST-230 | In a `UIScroll` the first child moves, unless another one is named. It scrolls up and down only, stops at the ends, and can be dragged. | `E:src/esengine/ecs/components/UIScroll.hpp:27`, `E:src/esengine/ecs/components/UIScroll.hpp:36` | no |
| EST-231 | A scroll area that was hidden keeps its place. Its size of 0 while hidden isn't taken as a change. | `E:sdk/src/ui/behavior/scroll.ts:134` | no |
| EST-232 | Placing the first interface element in the editor also makes a `Canvas` when there is none. | `E:docs/astro/src/content/docs/ui/first-screen.mdx:25` | no |
| EST-233 | A picture dropped on a `Canvas` becomes an interface picture in its own size. Dropped elsewhere it becomes a sprite. | `E:docs/astro/src/content/docs/ui/first-screen.mdx:40` | no |
| EST-234 | A sprite inside a `Canvas` is drawn in the order of the interface, but the layout doesn't place it. | `E:docs/astro/src/content/docs/ui/sprite-or-ui.mdx:64` | no |
| EST-235 | How far something can be dragged is set in places of the world, with a switch for each limit. | `E:src/esengine/ecs/components/Draggable.hpp:36` | no |
| EST-236 | Each finger holds its own control, so two buttons can be held at once and letting go of one leaves the other. | `E:sdk/src/ui/input/pointerBook.ts:3` | no: there is no interface system |
| EST-237 | While a finger is on the screen the mouse is ignored, because a browser also turns the first finger into mouse clicks. | `E:sdk/src/ui/input/pointerBook.ts:50` | no: there is no interface system |
| EST-238 | A quick tap that begins and ends within one frame still counts as a click. | `E:sdk/src/ui/input/pointerBook.ts:50` | no: there is no interface system |

## Interface: ready-made parts

| # | Spec | Source | Lasse |
|---|---|---|---|
| EST-239 | Toggles under one `UIToggleGroup` switch each other off, like radio buttons. The nearest group above counts. | `E:sdk/src/ui/behavior/toggle.ts:32`, `E:sdk/src/ui/behavior/toggle.ts:45` | no |
| EST-240 | A click on the one that is on does nothing, unless `allowSwitchOff` is set. | `E:sdk/src/ui/behavior/toggle.ts:78` | no |
| EST-241 | Only a click switches the others off. When a script turns one on, two can be on. | `E:sdk/src/ui/behavior/toggle.ts:73` | no |
| EST-242 | `change` of a toggle also comes after a change by a script, but not when it is first shown. | `E:sdk/src/ui/behavior/toggle.ts:95` | no |
| EST-243 | A meter climbs at a speed that fills it in 0.3 seconds. When it drops, the bar goes at once and the shadow behind it follows. | `E:sdk/src/ui/behavior/meter.ts:28`, `E:sdk/src/ui/behavior/meter.ts:73` | no |
| EST-244 | A meter keeps its value from 0 to 1. Something that isn't a number counts as 0. | `E:sdk/src/ui/behavior/meter.ts:62` | no |
| EST-245 | Tabs and pages belong together by their place in two lists. A pair with one half missing is skipped. | `E:sdk/src/ui/behavior/tab-view.ts:46` | no |
| EST-246 | A tab number that doesn't exist shows the first tab that can be used. | `E:sdk/src/ui/behavior/tab-view.ts:130` | no |
| EST-247 | A control's looks for hover, press and focus never replace a look that the game set itself, such as "loading". | `E:sdk/src/ui/controller/gear-apply.ts:93` | no |
| EST-248 | The look for focus only appears when the focus came from the keyboard. | `E:sdk/src/ui/controller/gear-apply.ts:80` | no |
| EST-249 | Between two looks, numbers, colours and places change smoothly. Everything else changes at once. | `E:sdk/src/ui/controller/gear-apply.ts:31` | no |
| EST-250 | A sign for something in the world can stay 24 units inside the edge of the screen (`clampToEdges`, off by default). It says whether the thing is on the screen, and how far away it is. | `E:sdk/src/ui/core/world-anchor.ts:58` | no |
| EST-251 | The colour picker remembers the last 8 colours (at most 32). | `E:sdk/src/ui/behavior/color-picker.ts:26` | no |

## Interface: whole pages

| # | Spec | Source | Lasse |
|---|---|---|---|
| EST-252 | An interface page is a prefab that is only built when it is first opened. | `E:sdk/src/ui/pages/ui-pages.ts:3` | no |
| EST-253 | Closing keeps the page built and hidden, so opening it again costs nothing. With `destroy` it is removed and built again. | `E:sdk/src/ui/pages/ui-pages.ts:31` | no |
| EST-254 | Closing a page that is still being built stops the building. | `E:sdk/src/ui/pages/ui-pages.ts:163` | no |
| EST-255 | Asking twice for a page that is being built gives the same page, not two. | `E:sdk/src/ui/pages/ui-pages.ts:146` | no |
| EST-256 | Two pages with one name are an error, and so is opening a name that doesn't exist. | `E:sdk/src/ui/pages/ui-pages.ts:70`, `E:sdk/src/ui/pages/ui-pages.ts:187` | no |

## Interface: text

| # | Spec | Source | Lasse |
|---|---|---|---|
| EST-257 | `letterSpacing` counts when lines are broken. | `E:sdk/src/ui/core/text.ts:91` | no |
| EST-258 | `fontWeight` 0 follows `bold`. A weight of 600 or more counts as bold. | `E:sdk/src/ui/core/text.ts:98` | no |
| EST-259 | A whole text can be underlined with `underline`, although the tag for a part of a text can't be drawn (`TEXT-044`). | `E:sdk/src/ui/core/text.ts:124` | no |
| EST-260 | Text in the world can get a box to break its lines in. | `E:sdk/src/ui/core/text.ts:130` | no |
| EST-261 | A text field has no limit of characters until `maxLength` is above 0. | `E:sdk/src/ui/text/text-input.ts:66` | no |

**Easy to get wrong:** EST-241: when a saved setting is loaded, the script has to switch off the old choice as well.

## Editor

| # | Spec | Source | Lasse |
|---|---|---|---|
| EST-262 | A window for the interface shows the size that each element really got, beside what was typed. Clicking an element in the game chooses it, and the game doesn't get that click. | `E:docs/astro/src/content/docs/ui/debugger.mdx:17` | no |
| EST-263 | It lists the last 200 interface events: which element, which parents they passed, and whether they were stopped. | `E:docs/astro/src/content/docs/ui/debugger.mdx:27` | no |
| EST-264 | It lists texts that don't fit, and can show all texts with accents and 35% or 100% longer, to test translations before there are any. | `E:docs/astro/src/content/docs/ui/debugger.mdx:40` | no |
| EST-265 | It shows where Tab goes next, and why an element is left out. | `E:docs/astro/src/content/docs/ui/debugger.mdx:51` | no |
| EST-266 | A double click on a file opens the editor for its kind in a tab. | `E:docs/astro/src/content/docs/editor/asset-editors.mdx:6` | partly: a panel for each kind |
| EST-267 | An assistant that works on a project may only read at first. The user allows more. | `E:docs/astro/src/content/docs/agents/first-game.mdx:20` | no: planned (`docs/engine/AI.md`) |
| EST-268 | Everything an assistant did in one go can be undone in one step. | `E:docs/astro/src/content/docs/agents/first-game.mdx:84` | no: planned (`docs/engine/AI.md`) |
| EST-269 | Looking into a running game leaves out values that only exist for the moment, and shows files by their path, not by their number. | `E:sdk/src/runtime/worldSnapshot.ts:54` | partly: the studio's debugger shows variables |
| EST-270 | What a game prints also goes to the editor. When passing it on fails, the browser's own console still works. | `E:sdk/src/runtime/consoleForward.ts:25` | partly: the studio's console |

## Performance: work beside the game

| # | Spec | Source | Lasse |
|---|---|---|---|
| EST-271 | Heavy work can go to workers. The code for them is text inside the game, so there are no extra files. | `E:sdk/src/runtime/jobs.ts:29` | partly: tests of learners' code run this way |
| EST-272 | When the page forbids workers, the same work runs in the game's own thread, in small parts within the time of a frame. | `E:sdk/src/runtime/jobs.ts:4` | no |
| EST-273 | With up to 8 processor cores there are 1 to 4 workers, always leaving two cores free where it can. With more cores it is half of them, 8 at most. | `E:sdk/src/runtime/jobs.ts:84` | no |
| EST-274 | Each worker gets at most 3 jobs ahead, urgent ones first, so a late urgent job doesn't wait behind everything. | `E:sdk/src/runtime/jobs.ts:113` | no |

**Easy to get wrong:** EST-272: a site's security policy can turn workers off without an error, and the game is then only slower.

## Performance: quality while playing

| # | Spec | Source | Lasse |
|---|---|---|---|
| EST-275 | With `auto`, a device with at most 2 GB of memory or 2 cores gets the low level, and any other gets medium. Never high. | `E:sdk/src/render/quality.ts:305` | no |
| EST-276 | Rules in the project can name devices by model, graphics card, memory or cores. All conditions of a rule must hold, and the first that fits counts. | `E:sdk/src/render/quality.ts:202`, `E:sdk/src/render/quality.ts:305` | no |
| EST-277 | The resolution goes down after half a second of trouble (more than 1.1 times the time for a frame). It goes up again after 2 seconds with room to spare (less than 0.8 times). | `E:sdk/src/render/quality.ts:244`, `E:sdk/src/render/quality.ts:265` | no |
| EST-278 | When a step up is taken back within 5 seconds, it was a mistake, and the next try waits longer, up to 32 seconds. | `E:sdk/src/render/quality.ts:268` | no |
| EST-279 | `waitForGpu` (off) starts a frame only when the graphics card has finished the last one. The picture then stays close to the input, at a lower frame rate. | `E:sdk/src/render/quality.ts:66` | no |

## Performance: starting

| # | Spec | Source | Lasse |
|---|---|---|---|
| EST-280 | The bar while loading counts eight parts with fixed shares: 40 of 100 for the engine, 22 for the app, 13 for files, and the rest for small steps. | `E:sdk/src/runtime/bootStages.ts:13` | no |
| EST-281 | The engine's own opening picture takes 2.8 seconds, and can be set from 1 to 6. | `E:sdk/src/runtime/ident.ts:3` | no |
| EST-282 | Lowering the size of textures by quality level only concerns those of 3D things. Sprites, interface and tiles keep their full size. | `E:docs/astro/src/content/docs/performance/quality-levels/texture-streaming.mdx:59` | no |

**Easy to get wrong:** EST-278: without the longer wait the resolution would jump up and down for ever.

## Corrections

What the code says differently from specs in the other files, or from Estella's own guides. `NODE-103` and `PART-065` have been corrected since.

- `NODE-103` says that `Velocity` skips entities with a physics body. Only an enabled dynamic body is skipped; static and kinematic ones are moved (EST-002). The guide has the same mistake.
- `PART-065` says that a force field pushes particles "near it". By default its `radius` is 0, and then it works in the whole scene (EST-161).
- `SHAPE-018` is right, but the code misleads: the TypeScript side lists a `radius` of 0.05 for a box, while the core has no such field, so writing it does nothing (`E:sdk/src/physics/PhysicsComponents.ts:133`, `E:docs/astro/src/content/docs/gameplay/physics-2d/bodies.mdx:45`).
- Estella's particle guide gives turns in degrees, but the code treats them as radians (EST-156).
- Estella's shadows and line of sight treat the scale of a wall differently (EST-033).

## Covered

**Catalogued:** the defaults and behaviour of 2D components as declared in the core's headers and in `defineComponent` (the pages `reference/components/*` have no content of their own in the download); the guides on mesh drawing, ground bands, visibility, effects from code, timelines (overview), logging, quality levels for effects and textures, API stability, first interface, sprite or interface picture, interface debugger, asset editors and first game with an assistant; the code of timelines, skeletons, sprite libraries, trails, shapes, sprites, particles, sight, fog of war, footsteps, cover, 2D water, sound and music recipes, saved records, services, diagnostics, device, jobs, start stages, quality, interface pages, scroll, toggles, meters, tabs and screen controls.

**Left out on purpose:** `Breakable` (hides only 3D things); building pieces and road traffic (mostly 3D); static batching (3D meshes); texture streaming beyond one spec (3D meshes); weather presets (mostly 3D sky and fog); content cache (doesn't exist on the web); signing in to a platform (needs its own server); multiplayer, player saves on a server, minigame platforms and native (not in scope).

**Not read, or only in part:** how picture, sound and music recipes are turned into files (`imageRaster` and the renderers for sound and music); the shaders and code of the screen effects; the core's own code for text, interface layout and tilemaps; the native bindings; the side modules; the API lists in `sdk/etc`; nearly all of `sdk/tests` (one test, on bursts of particles, was used). The guides on entities and components and on AI were only checked for gaps, and gave nothing new.
