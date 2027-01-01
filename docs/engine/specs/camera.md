# Camera and backdrops

What part of the world the screen shows, and backdrops that move along more slowly. How to read this: `README.md`.

Prefixes: `CAM` the camera, `BACK` backdrops (parallax).

# CAM: the camera

## Which camera is used

| # | Spec | Source | Lasse |
|---|---|---|---|
| CAM-001 | One `Camera2D` at a time is current in a viewport. The canvas is moved so that this camera's view fills the screen. | `C:Camera2D`, `S:scene/2d/camera_2d.cpp:47-60` | yes: the camera in the fewest scenes inside each other |
| CAM-002 | A camera that enters the tree becomes current by itself when it is `enabled` (default true) and there is no current camera yet. So the first one wins. | `S:scene/2d/camera_2d.cpp:354-356`, `C:Camera2D.enabled` | yes |
| CAM-003 | `make_current` switches to a camera, at once. It is an error for a camera that isn't enabled or isn't in the tree. | `S:scene/2d/camera_2d.cpp:584-593` | no: no switching |
| CAM-004 | When the current camera is disabled or removed, the first enabled camera of that viewport in tree order takes over. | `S:scene/2d/camera_2d.cpp:374-379`, `S:scene/2d/camera_2d.cpp:532-536`, `S:scene/main/viewport.cpp:4408-4429` | partly: the next one in the tree is used after a camera is removed, but a camera can't be turned off |
| CAM-005 | Without any camera, the canvas isn't moved: 0, 0 of the world is at the top left of the screen. | `S:scene/main/viewport.cpp:4426-4428` | otherwise, on purpose: 0, 0 is in the middle |
| CAM-006 | The camera moves only the normal canvas. Items on a `CanvasLayer` stay where they are on the screen, unless the layer follows the viewport. | `C:CanvasLayer`, `M:tutorials/2d/canvas_layers.rst` | no: no layers, so nothing can stay on the screen |
| CAM-007 | `custom_viewport` lets a camera work for another viewport than the one it is in. | `C:Camera2D.custom_viewport`, `S:scene/2d/camera_2d.cpp:807-839` | no |
| CAM-008 | Limits, smoothing and margins aren't used in the editor's own view. The editor can draw the camera's frame (on by default), its limits and its margins (off). | `C:Camera2D.editor_draw_screen`, `C:Camera2D.editor_draw_limits`, `S:scene/2d/camera_2d.cpp:387-450` | partly: the editor has a room view, but doesn't draw what the camera shows |

**Easy to get wrong**
- CAM-004: after a level is changed, a camera that was left somewhere else in the tree can suddenly be the current one.
- CAM-002: adding a second camera changes nothing until `make_current` is called.

## Position, anchor and offset

| # | Spec | Source | Lasse |
|---|---|---|---|
| CAM-009 | `anchor_mode` is "drag center" by default: the camera's position is in the middle of the screen. With "fixed top left" it is at the top left corner. | `C:Camera2D.anchor_mode`, `S:scene/2d/camera_2d.cpp:158-162` | partly: always the middle |
| CAM-010 | The camera follows by being a child of what it follows. There is no target to set. | `C:Camera2D`, `S:scene/2d/camera_2d.cpp:126` | differs: `follow` follows the player, whoever has the walking script; as a child it works too |
| CAM-011 | `offset` (default 0, 0) is added after the limits. It can therefore show what lies beyond them. Meant for looking around and for shaking. | `S:scene/2d/camera_2d.cpp:253-255`, `C:Camera2D.offset` | no |
| CAM-012 | A change of `offset` shows at once, also with smoothing. The smoothing isn't disturbed by it. | `S:scene/2d/camera_2d.cpp:455-463` | no |
| CAM-013 | `get_screen_center_position` gives the real middle of the view, after margins, limits, smoothing and offset. The position of the camera node can be somewhere else. | `C:Camera2D.get_screen_center_position`, `S:scene/2d/camera_2d.cpp:264` | yes: `center` |
| CAM-014 | `get_target_position` gives the place the camera is going to, after the margins and (with smoothed limits) the limits, but before the smoothing. | `C:Camera2D.get_target_position`, `S:scene/2d/camera_2d.cpp:662-664` | no |
| CAM-015 | `RemoteTransform2D` pushes its position, turn and scale (all on by default) onto a node elsewhere in the tree. This lets a camera follow something it isn't a child of, or follow only the position. | `C:RemoteTransform2D`, `S:scene/2d/remote_transform_2d.cpp:63-87` | no |
| CAM-016 | `RemoteTransform2D` does nothing when its target is itself, a parent or a child of it. No message. | `S:scene/2d/remote_transform_2d.cpp:34-43` | no |

## Zoom and turning

| # | Spec | Source | Lasse |
|---|---|---|---|
| CAM-017 | `zoom` 2 shows everything twice as large, 0.5 half as large. 1 by default, separately for x and y. | `C:Camera2D.zoom` | yes: one number for both |
| CAM-018 | A zoom of 0 is an error and the old one stays. A negative one is allowed and mirrors the view. | `S:scene/2d/camera_2d.cpp:102-106` | partly: a file needs at least 0.01; a script can set anything |
| CAM-019 | Zooming goes about the middle of the screen (or the corner, with the other anchor), not about the mouse. | `S:scene/2d/camera_2d.cpp:212-224` | yes |
| CAM-020 | A change of zoom shows at once. Smoothing is only for position and turning. Animate `zoom` yourself for a slow zoom. | `S:scene/2d/camera_2d.cpp:102-111` | yes: at once |
| CAM-021 | Text drawn at one size gets blurred when the camera zooms in, unless it is on a layer of its own or uses a font that scales. | `C:Camera2D.zoom` | no: no text in a room |
| CAM-022 | `ignore_rotation` is true by default: the view stays upright when what the camera is a child of turns. Off, the view turns with it. | `C:Camera2D.ignore_rotation`, `S:scene/2d/camera_2d.cpp:214-222` | yes: nothing turns |
| CAM-023 | With `rotation_smoothing_enabled` (default false) the view turns along the shortest way, at `rotation_smoothing_speed` (default 5.0). It only counts when the rotation isn't ignored. | `C:Camera2D.rotation_smoothing_speed`, `S:scene/2d/camera_2d.cpp:215-217` | no |
| CAM-024 | Limits are worked out for an upright view. With a turned view, corners can show what lies beyond them. | `S:scene/2d/camera_2d.cpp:224-251` | no: no turning |

## Limits

| # | Spec | Source | Lasse |
|---|---|---|---|
| CAM-025 | `limit_left`, `limit_top`, `limit_right` and `limit_bottom` are the edges of what may be seen, in whole pixels of the world. The edges of the view stop there, not the middle. | `C:Camera2D.limit_left`, `S:scene/2d/camera_2d.cpp:226-250` | yes: `limits` |
| CAM-026 | Without setting them they are at −10,000,000 and 10,000,000, so there is no limit in practice. `limit_enabled` (default true) turns all four off. | `C:Camera2D.limit_right`, `C:Camera2D.limit_enabled` | yes: no limits unless given |
| CAM-027 | Limits take the zoom into account: zoomed out, the camera stops earlier, because it sees more. | `S:scene/2d/camera_2d.cpp:224` | yes |
| CAM-028 | When the area is smaller than the view, it is shown in the middle, for each direction separately. | `S:scene/2d/camera_2d.cpp:229-231`, `S:scene/2d/camera_2d.cpp:241-243` | yes |
| CAM-029 | With the anchor at the top left and unsmoothed limits, the right and bottom limits stop the corner of the view, not its far edge. The view then goes a whole screen too far. | `S:scene/2d/camera_2d.cpp:227`, `S:scene/2d/camera_2d.cpp:235-237` | no: the anchor is always the middle |
| CAM-030 | With smoothing on and `limit_smoothed` off (default), the smoothed view is stopped at the limit. The hidden position goes on beyond it, so when the player comes back, the camera starts to move late. | `S:scene/2d/camera_2d.cpp:196-201`, `S:scene/2d/camera_2d.cpp:226-250` | no: Lasse always limits first |
| CAM-031 | With `limit_smoothed` the target is limited first and the camera slows down towards the edge. | `C:Camera2D.limit_smoothed`, `S:scene/2d/camera_2d.cpp:165-189` | yes: this is how Lasse always does it |
| CAM-032 | Changing limits while playing, with `limit_smoothed`, glides to the new area. Without it the view jumps. | `S:scene/2d/camera_2d.cpp:165-189`, `S:scene/2d/camera_2d.cpp:620-629` | yes: it glides when it follows with `smooth` |

**Easy to get wrong**
- CAM-011: shaking near the edge of a level shows what is outside. Draw the level a little larger than its limits.
- CAM-030: the camera seems stuck for a moment after leaving a wall. `limit_smoothed` solves it.

## Smoothing

| # | Spec | Source | Lasse |
|---|---|---|---|
| CAM-033 | `position_smoothing_enabled` is false by default. On, each step covers a part of the distance that is left: `speed × time` (speed 5.0 by default). It goes fast at first and slower near the end. | `S:scene/2d/camera_2d.cpp:196-201`, `C:Camera2D.position_smoothing_speed` | yes: `smooth`, 0 (off) by default |
| CAM-034 | The class reference gives this speed in pixels per second. By the code it isn't: at speed 5, a camera 1000 pixels behind starts at 5000 pixels per second. | `C:Camera2D.position_smoothing_speed`, `S:scene/2d/camera_2d.cpp:199-200` | yes: described as calm or quick, without a unit |
| CAM-035 | The part per step is a plain product, so the movement differs a little with the frame rate. When `speed × time` is above 1 (speed 60 at 30 frames per second gives 2) the camera overshoots and swings. | `S:scene/2d/camera_2d.cpp:198-200` | differs: an exponential, the same at every rate and never past the target |
| CAM-036 | The smoothing step happens each time the view is worked out. Several calls in one frame, such as `force_update_scroll`, move the camera further. The source calls this a known bug. | `S:scene/2d/camera_2d.cpp:191-201` | no: exactly one step per update |
| CAM-037 | A negative smoothing speed becomes 0, and with 0 the camera doesn't move at all. | `S:scene/2d/camera_2d.cpp:699-705` | differs: 0 means no smoothing |
| CAM-038 | When a camera enters the tree, it is at its place at once, without gliding from 0, 0. | `S:scene/2d/camera_2d.cpp:207-210`, `S:scene/2d/camera_2d.cpp:359-360` | yes |
| CAM-039 | `reset_smoothing` puts the view at its target at once. Call it after moving the player to another place. | `S:scene/2d/camera_2d.cpp:670-673`, `C:Camera2D.reset_smoothing` | partly: only by itself after a change of room |
| CAM-040 | Smoothing gives positions between pixels. With pixel art this shimmers, unless positions are rounded. | `C:ProjectSettings.rendering/2d/snap/snap_2d_transforms_to_pixel` | no: nothing is rounded |

## Margins: room to move without the camera

| # | Spec | Source | Lasse |
|---|---|---|---|
| CAM-041 | `drag_horizontal_enabled` and `drag_vertical_enabled` (default false) let the target move inside a box in the middle of the screen before the camera moves. At the edge, the camera moves along exactly. | `C:Camera2D.drag_horizontal_enabled`, `S:scene/2d/camera_2d.cpp:131-133` | no |
| CAM-042 | Each side has its own margin, 0.2 by default, as a part of the distance from the middle to that edge. With 1 the camera only moves when the target reaches the edge of the screen. | `C:Camera2D.drag_left_margin`, `S:scene/2d/camera_2d.cpp:132-133` | no |
| CAM-043 | The camera doesn't return to the middle when the target stands still. It stays where it was pushed to. | `S:scene/2d/camera_2d.cpp:129-146` | no |
| CAM-044 | Margins only work with the anchor in the middle. | `S:scene/2d/camera_2d.cpp:130`, `S:scene/2d/camera_2d.cpp:158-160` | no |
| CAM-045 | `drag_horizontal_offset` (−1 to 1, default 0) places the target inside the box on purpose, for example to see more ahead. It is applied once when set, and isn't updated by the margins. | `C:Camera2D.drag_horizontal_offset`, `S:scene/2d/camera_2d.cpp:134-142` | no |
| CAM-046 | With margins turned off for a direction, the offset of that direction still counts, always. | `S:scene/2d/camera_2d.cpp:131-139` | no |
| CAM-047 | The offset doesn't take the zoom into account, while the margins do. | `S:scene/2d/camera_2d.cpp:132`, `S:scene/2d/camera_2d.cpp:136` | no |

## When it updates

| # | Spec | Source | Lasse |
|---|---|---|---|
| CAM-048 | The camera updates with each drawn frame by default (`CAMERA2D_PROCESS_IDLE`), or in the fixed step. | `C:Camera2D.process_callback`, `S:scene/2d/camera_2d.cpp:78-99` | differs: always in the fixed step |
| CAM-049 | It updates in tree order together with the scripts. A camera below the player in the tree updates after the player's script of that frame. One above it is a frame behind when it copies the position in a script. | `S:scene/main/scene_tree.cpp:1201-1204`, `S:scene/2d/camera_2d.cpp:296-298` | yes: after all scripts, animations and areas, so the order can't be wrong |
| CAM-050 | Without smoothing, the camera also updates at the moment it is moved itself. | `S:scene/2d/camera_2d.cpp:325-328` | no: once per update |
| CAM-051 | The order of work is: position, margins, smoothed limits, smoothing, turning, hard limits, offset. | `S:scene/2d/camera_2d.cpp:117-267` | partly: position, limits, smoothing |
| CAM-052 | With physics interpolation the camera is always worked out in the fixed step, and what is shown lies between the last two steps. | `S:scene/2d/camera_2d.cpp:52-55`, `S:scene/2d/camera_2d.cpp:78-87` | no: no interpolation |
| CAM-053 | When the player moves in the fixed step and the camera in the drawn frame (or the other way round), the player seems to tremble. Use the same for both. | `C:Camera2D.process_callback`, `M:tutorials/rendering/jitter_stutter.rst` | yes: both are in the fixed step |

**Easy to get wrong**
- CAM-041 together with CAM-033: a large margin plus slow smoothing lets a quick player leave the screen. Estella has an outer zone against this (CAM-068).
- CAM-036: reading the view several times is harmless, but forcing it isn't.

## Shaking

| # | Spec | Source | Lasse |
|---|---|---|---|
| CAM-054 | Godot has no shake. The usual way is to change `offset` at random for a short time. Since CAM-011 comes after the limits and doesn't touch the smoothing, the camera comes back exactly. | `C:Camera2D.offset`, `S:scene/2d/camera_2d.cpp:455-463` | no |
| CAM-055 | Estella: `shakeCamera` moves only what is drawn, never the camera itself. Default: 12 units, no turning, 22 times per second, gone after 0.4 seconds. | `E:docs/astro/src/content/docs/graphics/camera/shake.mdx` | no |
| CAM-056 | Estella: several shakes can run at the same time. They are added to the view after everything else, also after a blend between two cameras. | `E:docs/astro/src/content/docs/graphics/camera/shake.mdx`, `E:docs/astro/src/content/docs/graphics/camera/blending.mdx` | no |
| CAM-057 | Estella: a click is worked out with the view before the shake, so aiming stays steady. | `E:docs/astro/src/content/docs/graphics/camera/overview.mdx`, `E:docs/astro/src/content/docs/graphics/camera/blending.mdx` | no |
| CAM-058 | Estella: an impulse is a shake from a place in the world: at full strength within 300 units, and fading to nothing over 2000 more. It can arrive later further away. | `E:docs/astro/src/content/docs/graphics/camera/shake.mdx` | no |
| CAM-059 | Estella: noise makes a camera drift all the time, as if held by hand (0.3 times per second, half a degree). It stops while the game is paused. | `E:docs/astro/src/content/docs/graphics/camera/shake.mdx` | no |

## Estella's camera

| # | Spec | Source | Lasse |
|---|---|---|---|
| CAM-060 | Of the active cameras that fill the screen, the one with the highest `priority` (default 0) is live. With the same priority, the one that was turned on last. | `E:docs/astro/src/content/docs/graphics/camera/blending.mdx` | no: the first in the tree |
| CAM-061 | `setViewTarget` glides to another camera: position, zoom and turn over a given time. A time of 0, the default, cuts. | `E:docs/astro/src/content/docs/graphics/camera/blending.mdx` | no |
| CAM-062 | When the target changes during a glide, the new one starts from what is seen at that moment, so nothing jumps. | `E:docs/astro/src/content/docs/graphics/camera/blending.mdx` | no |
| CAM-063 | A `CameraBrain` in the scene makes every change of camera a glide (1 second), with exceptions for pairs of cameras by name. Without it, changes cut. | `E:docs/astro/src/content/docs/graphics/camera/blending.mdx` | no |
| CAM-064 | The game is told when a camera becomes live and when a glide has finished, in the next frame. | `E:docs/astro/src/content/docs/graphics/camera/blending.mdx` | no |
| CAM-065 | A camera can be chosen by the state of an animation, with a time that the state must last first, and a time the camera stays at least. | `E:docs/astro/src/content/docs/graphics/camera/blending.mdx` | no |
| CAM-066 | `FollowTarget` follows an entity with an offset, a round dead zone (0 by default) and a time constant (0.25 seconds). It gives the same movement at every frame rate. | `E:sdk/src/camera/FollowTarget.ts:57-72`, `E:docs/astro/src/content/docs/graphics/camera/follow.mdx` | partly: follows the player only, no offset, no dead zone |
| CAM-067 | When the target doesn't exist (any more), the camera stays where it is, without an error. | `E:sdk/src/camera/FollowTarget.ts:80` | differs: without a player the camera goes to its own position |
| CAM-068 | `PositionComposer` holds a target at a chosen point of the screen, with a dead zone where the camera rests and an outer zone (0.8 of the screen) that the target can never leave, however quick it is. | `E:sdk/src/camera/PositionComposer.ts:90-134`, `E:docs/astro/src/content/docs/graphics/camera/follow.mdx` | no |
| CAM-069 | `CameraBounds` keeps the view in a rectangle. A direction counts only when its maximum is above its minimum, so a level can be endless in one direction. | `E:sdk/src/camera/CameraBounds.ts:33-42`, `E:docs/astro/src/content/docs/graphics/camera/follow.mdx` | partly: `limits` needs all four sides |
| CAM-070 | The bounds are the last step before noise, whatever moved the camera. A narrower area is shown in the middle. | `E:docs/astro/src/content/docs/graphics/camera/follow.mdx`, `E:sdk/src/camera/CameraBounds.ts:40` | differs: limits first, then smoothing |
| CAM-071 | A `CameraTargetGroup` gives the middle of several things, each with a weight and a size, and `GroupFraming` zooms so that they fill 0.8 of the screen. For games with two players on one screen. | `E:docs/astro/src/content/docs/graphics/camera/follow.mdx` | no |
| CAM-072 | A camera can ride on a path: at a fixed place, at the point nearest to a target, or at a speed. | `E:docs/astro/src/content/docs/graphics/camera/follow.mdx` | no |
| CAM-073 | Each camera has a rectangle of the screen (`viewport`, all of it by default). Smaller ones are drawn over the main one, for a split screen or a small map. | `E:docs/astro/src/content/docs/graphics/camera/multiple-cameras.mdx` | no |
| CAM-074 | `cullingMask` chooses which of the 32 layers a camera draws. A small map can then leave out effects. | `E:docs/astro/src/content/docs/graphics/camera/multiple-cameras.mdx` | no |
| CAM-075 | A camera can draw to a texture instead of the screen. These cameras go first. | `E:docs/astro/src/content/docs/graphics/camera/multiple-cameras.mdx` | no |
| CAM-076 | One object turns positions on the screen into positions in the world and back, and gives the rectangle that is seen. Without a camera the answer is `null`. | `E:docs/astro/src/content/docs/graphics/camera/overview.mdx` | no: a script can't ask where the pointer is in the world |
| CAM-077 | The zoom is the camera's height in units (`orthoSize`, half the height). Scaling the camera's node distorts the picture. | `E:docs/astro/src/content/docs/graphics/camera/overview.mdx` | differs: `zoom`; the scale of the node does nothing |
| CAM-078 | Far from 0, 0 numbers get less precise and things tremble. The engine can draw everything measured from a point near the camera. | `E:docs/astro/src/content/docs/graphics/camera/multiple-cameras.mdx` | no |

**Godot and Estella differ**
- Godot follows by the tree (CAM-010); Estella has a target on the camera (CAM-066).
- Godot switches at once (CAM-003); Estella can glide (CAM-061).
- Godot's smoothing depends on the frame rate (CAM-035); Estella's and Lasse's don't (CAM-066).
- Godot applies the offset for a shake after the limits, so it can show what is beyond them (CAM-011). Estella does the same with its shake (CAM-056).

# BACK: backdrops

## `Parallax2D`

| # | Spec | Source | Lasse |
|---|---|---|---|
| BACK-001 | `scroll_scale` (default 1, 1) says how fast a backdrop moves compared with the world. 1 moves with the world, 0 stays still on the screen, 0.5 seems further away, above 1 seems nearer. | `C:Parallax2D.scroll_scale`, `M:tutorials/2d/2d_parallax.rst` | no: no backdrops |
| BACK-002 | A backdrop is an ordinary item. Its place in the tree or its z index puts it behind the rest. | `C:Parallax2D`, `C:CanvasItem.z_index` | no |
| BACK-003 | The node sets its own position from the camera. A position set in a script or the inspector is overwritten; use `scroll_offset` to move it. | `C:Parallax2D`, `S:scene/2d/parallax_2d.cpp:102-141` | no |
| BACK-004 | `repeat_size` (default 0, 0: no repeating) is the distance after which the backdrop repeats, per direction. The node jumps back by that size when the camera has moved far enough, which nobody sees. | `C:Parallax2D.repeat_size`, `S:scene/2d/parallax_2d.cpp:122-134` | no |
| BACK-005 | A negative `repeat_size` becomes 0. | `S:scene/2d/parallax_2d.cpp:165` | no |
| BACK-006 | The part that repeats starts at 0, 0 of the node and goes right and down. A picture that is centred on 0, 0 leaves a gap: put its top left corner there. | `M:tutorials/2d/2d_parallax.rst` | no |
| BACK-007 | A picture smaller than the screen can't fill it with one repeat. Make the picture larger, repeat it in the sprite, or use `repeat_times`. | `M:tutorials/2d/2d_parallax.rst` | no |
| BACK-008 | `repeat_times` (default 1, at least 1) is the number of extra copies, around the original (BACK-029). Needed when the camera zooms out. | `C:Parallax2D.repeat_times`, `S:scene/2d/parallax_2d.cpp:176-184`, `M:tutorials/2d/2d_parallax.rst` | no |
| BACK-029 | The backdrop is drawn `repeat_times` + 1 times per direction it repeats in: twice by default, and 2 × 2 times when it repeats both ways. With an even number the copies lie evenly around the original; with an odd one, the extra copy is on the right and below. | `S:drivers/gles3/rasterizer_canvas_gles3.cpp:648-660` | no |
| BACK-030 | The copies count as one item: when any of them touches the screen, all are drawn. | `S:servers/rendering/renderer_canvas_cull.cpp:382-407`, `S:servers/rendering/renderer_canvas_cull.cpp:259`, `S:drivers/gles3/rasterizer_canvas_gles3.cpp:645-661` | no |
| BACK-009 | The repeat distance is multiplied by the scale of the backdrop, but not by the scale of the sprites in it. With a sprite at double size, `repeat_size` must be doubled too. | `S:scene/2d/parallax_2d.cpp:123`, `M:tutorials/2d/2d_parallax.rst` | no |
| BACK-010 | `autoscroll` (default 0, 0) moves the backdrop by itself, in pixels per second, for clouds. | `C:Parallax2D.autoscroll`, `S:scene/2d/parallax_2d.cpp:48-62` | no |
| BACK-011 | `autoscroll` only works when `repeat_size` is set in at least one direction. | `S:scene/2d/parallax_2d.cpp:98-100` | no |
| BACK-012 | While scrolling by itself, `scroll_offset` changes and stays between 0 and `repeat_size`, so it doesn't grow without end. | `S:scene/2d/parallax_2d.cpp:49-60` | no |
| BACK-013 | `limit_begin` and `limit_end` (−10,000,000 and 10,000,000) are the camera positions between which the backdrop moves. Outside them it doesn't scroll any further. They only count when the area is at least as large as the screen. | `C:Parallax2D.limit_begin`, `S:scene/2d/parallax_2d.cpp:109-118` | no |
| BACK-014 | `ignore_camera_scroll` (default false) makes the backdrop ignore the camera, to move it from a script with `screen_offset`. | `C:Parallax2D.ignore_camera_scroll`, `S:scene/2d/parallax_2d.cpp:84-96` | no |
| BACK-015 | `follow_viewport` (default true) keeps the backdrop with the camera. Turn it off when the backdrop is in a `CanvasLayer` that doesn't move itself. | `C:Parallax2D.follow_viewport`, `S:scene/2d/parallax_2d.cpp:136-138` | no |
| BACK-016 | It moves at the moment the camera moves the view, in the same frame. It never lags behind the world. | `S:scene/2d/camera_2d.cpp:66`, `S:scene/2d/parallax_2d.cpp:84-96` | no |
| BACK-017 | With positions rounded to whole pixels, the backdrop's position is rounded too, with half a pixel extra for a screen of an even size. | `S:scene/2d/parallax_2d.cpp:86-91` | no |
| BACK-018 | In the editor there is no scrolling and no limits: a backdrop shows as it is at the start. | `S:scene/2d/parallax_2d.cpp:98-109` | no |
| BACK-019 | A backdrop is at one place only, so with two cameras each needs its own copy, with visibility layers that hide the other's. | `M:tutorials/2d/2d_parallax.rst` | no: one camera |

**Easy to get wrong**
- BACK-006: sprites are centred by default, so the first attempt always shows a gap.
- BACK-011: a cloud with a speed but without a repeat size stands still.
- BACK-008: everything looks right until the camera zooms out.

## The older `ParallaxBackground`

| # | Spec | Source | Lasse |
|---|---|---|---|
| BACK-020 | `ParallaxBackground` with `ParallaxLayer` below it is the older way, and deprecated. It is a canvas layer at −100, so it is behind everything. | `C:ParallaxBackground.layer`, `C:ParallaxBackground` | no |
| BACK-021 | A `ParallaxLayer` works only directly below a `ParallaxBackground`; elsewhere it does nothing and the editor warns. | `S:scene/2d/parallax_layer.cpp:135-143` | no |
| BACK-022 | `motion_mirroring` repeats a layer at a distance, but only two copies are drawn. On a screen wider than twice that distance there is a gap. | `C:ParallaxLayer.motion_mirroring` | no |
| BACK-023 | Despite its name, nothing is mirrored; it only repeats. | `C:ParallaxLayer.motion_mirroring` | no |
| BACK-024 | Its limits only count when the begin is lower than the end. Both are 0 by default, so there are none. | `S:scene/2d/parallax_background.cpp:79-93` | no |
| BACK-025 | `scroll_ignore_camera_zoom` (default false) keeps the backdrop at the same size when the camera zooms. | `C:ParallaxBackground.scroll_ignore_camera_zoom`, `S:scene/2d/parallax_background.cpp:104-108` | no |

## Estella's backdrops

| # | Spec | Source | Lasse |
|---|---|---|---|
| BACK-026 | Every sprite, text and tile layer has a `parallax` of its own (1, 1 by default). It is moved by the camera's middle times (1 − parallax) while drawing. | `E:docs/astro/src/content/docs/graphics/sprites/overview.mdx`, `E:docs/astro/src/content/docs/world/tilemaps/overview.mdx` | no |
| BACK-027 | The position in the game doesn't change, only where it is drawn. | `E:docs/astro/src/content/docs/graphics/sprites/overview.mdx` | no |
| BACK-028 | There is no repeating of a whole backdrop. A sprite can repeat its picture over a larger size instead. | `E:docs/astro/src/content/docs/graphics/sprites/textures.mdx` | no |

**Godot and Estella differ**
- Godot has a node that moves its children (BACK-003); in Estella it is a number on each picture (BACK-026).
- Godot's backdrops can be endless (BACK-004) and move by themselves (BACK-010); in Estella that takes a large repeated sprite and a script.

## Covered

Catalogued: `Camera2D`, `RemoteTransform2D`, `Parallax2D`, `ParallaxBackground`, `ParallaxLayer`, the switching of cameras in `Viewport`; the manual on parallax; the drawing of repeated backdrops in Godot's code for browsers; Estella's guides on cameras (basics, following, blending, shaking, several cameras) and parallax of sprites.

Left out: `Camera3D` and perspective cameras (3D), `LookAtTarget` and `CameraDeoccluder` (3D only), the depth part of `PositionComposer` (3D), VR cameras (VR), `SubViewport` for split screens (in `drawing.md`), screen fitting (in `drawing.md`), timeline camera tracks (in `animation.md`, if there).
