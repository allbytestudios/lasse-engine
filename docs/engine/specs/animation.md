# Animation

Pictures one after another, tracks with keys, state machines, tweens and 2D bones. How to read this: `README.md`.

Prefixes: `FRAME` animated sprites, `ANIM` tracks and players, `TREE` mixing and state machines, `TWEEN` changes made in code, `BONE` 2D skeletons.

# FRAME: animated sprites

## Time

| # | Spec | Source | Lasse |
|---|---|---|---|
| FRAME-001 | A frame shows for `duration / (speed in frames per second × abs(speed_scale × custom_speed))` seconds. `duration` is relative: 2.0 shows twice as long as 1.0. | `C:SpriteFrames.get_frame_duration`, `S:scene/2d/animated_sprite_2d.cpp:201` | differs: a frame's own time is in seconds, not relative |
| FRAME-002 | A new animation in `SpriteFrames` has 5 frames per second, repeats, and gives each frame a duration of 1.0. | `S:scene/resources/sprite_frames.h:46`, `S:scene/resources/sprite_frames.h:42` | differs: 10 frames per second; it also repeats |
| FRAME-003 | A frame's relative duration can't be below 0.01. A smaller value, also 0 or a negative one, becomes 0.01. | `S:scene/resources/sprite_frames.h:35`, `S:scene/resources/sprite_frames.cpp:39` | differs: 0 or less is an error |
| FRAME-004 | An animation's frames per second can't be negative: an error, and the old value stays. 0 is allowed and holds the picture still. | `S:scene/resources/sprite_frames.cpp:144`, `S:scene/2d/animated_sprite_2d.cpp:204` | differs: 0 is an error as well |
| FRAME-005 | Time that is left after a frame ends counts for the next frame, so the animation doesn't fall behind at a low screen rate. | `S:scene/2d/animated_sprite_2d.cpp:199` | yes |
| FRAME-006 | One update can go through several frames. Each of them is set, and announced, in turn; none is skipped silently. | `S:scene/2d/animated_sprite_2d.cpp:199`, `S:scene/2d/animated_sprite_2d.cpp:231` | partly: it lands on the right frame, but there is no event for frames |
| FRAME-007 | In one update, the loop runs at most as many times as there are frames, plus one. Time beyond that is dropped, so a very long update doesn't freeze the game but the animation loses its place. | `S:scene/2d/animated_sprite_2d.cpp:263` | differs: whole rounds are removed with a remainder, so no time is lost |
| FRAME-008 | `frame_progress` goes from 0.0 to 1.0 during a frame when playing forward and from 1.0 to 0.0 when playing backward. | `C:AnimatedSprite2D.frame_progress` | no |
| FRAME-009 | The next frame begins in the first update after progress reaches 1.0 with time left over. An update that ends exactly at the end of a frame still shows that frame. | `S:scene/2d/animated_sprite_2d.cpp:199`, `S:scene/2d/animated_sprite_2d.cpp:214` | differs: the next frame already shows, with a tolerance of a millionth of a second |
| FRAME-010 | Animated sprites advance once for each drawn frame (`_process` time), not in the physics steps. | `S:scene/2d/animated_sprite_2d.cpp:192`, `S:scene/2d/animated_sprite_2d.cpp:197` | differs: in the fixed step, 60 times a second |
| FRAME-011 | The speed is read again for each frame that passes, so a listener that changes `speed_scale` or the animation affects the rest of the same update. | `S:scene/2d/animated_sprite_2d.cpp:200` | no |

## Speed and direction

| # | Spec | Source | Lasse |
|---|---|---|---|
| FRAME-012 | `speed_scale` is 1.0 by default and multiplies the speed of every animation on this sprite. It stays when another animation is played. | `C:AnimatedSprite2D.speed_scale` | yes |
| FRAME-013 | `custom_speed` is given to `play` (default 1.0) and multiplies `speed_scale`. Each `play` sets it again, so `play()` without it goes back to 1.0. | `S:scene/2d/animated_sprite_2d.cpp:492` | no |
| FRAME-014 | The animation plays backward when `speed_scale × custom_speed` is negative. Two negatives make it play forward. | `S:scene/2d/animated_sprite_2d.cpp:201`, `S:scene/2d/animated_sprite_2d.cpp:212` | no: a speed below 0 is an error |
| FRAME-015 | With a speed of 0 the animation stands still, but `is_playing()` stays true. | `C:AnimatedSprite2D.is_playing` | yes |
| FRAME-016 | `get_playing_speed()` gives `speed_scale × custom_speed`, negative when playing backward, and 0 when it isn't playing. | `S:scene/2d/animated_sprite_2d.cpp:394` | no |
| FRAME-017 | `play_backwards(name)` is the same as `play(name, -1.0, true)`: speed −1, starting from the end. | `S:scene/2d/animated_sprite_2d.cpp:520` | no |

## Play, pause and stop

| # | Spec | Source | Lasse |
|---|---|---|---|
| FRAME-018 | `play(name)` with another animation starts it at frame 0 with progress 0.0. With `from_end` it starts at the last frame with progress 1.0. | `S:scene/2d/animated_sprite_2d.cpp:494` | partly: no start from the end |
| FRAME-019 | `play(name)` with the animation that is already playing goes on where it is, so it can be called in every update. | `S:scene/2d/animated_sprite_2d.cpp:504` | yes |
| FRAME-020 | `play()` without a name, or with the name of the paused animation, goes on from the same frame and progress. | `C:AnimatedSprite2D.play` | differs: `play` starts a paused animation again; `playing = true` goes on |
| FRAME-021 | `play` on an animation that has ended starts it again from the other end: from frame 0 going forward, from the last frame going backward (with `from_end`). | `S:scene/2d/animated_sprite_2d.cpp:508` | partly: only forward |
| FRAME-022 | Going backward without `from_end` from frame 0 with progress 0 doesn't jump to the end: an animation that doesn't repeat finishes in the next update. | `S:scene/2d/animated_sprite_2d.cpp:508`, `S:scene/2d/animated_sprite_2d.cpp:238` | no |
| FRAME-023 | `play` with a name that doesn't exist, or without a `SpriteFrames`, reports an error and changes nothing. | `S:scene/2d/animated_sprite_2d.cpp:484` | yes |
| FRAME-024 | `play` of an animation without frames does nothing, without an error. The old animation goes on. | `S:scene/2d/animated_sprite_2d.cpp:487` | differs: an animation without frames can't be loaded |
| FRAME-025 | `pause()` keeps the frame, the progress and the custom speed. | `S:scene/2d/animated_sprite_2d.cpp:534` | yes: `playing = false` |
| FRAME-026 | `stop()` goes to frame 0 with progress 0.0, sets the custom speed to 1.0 and stops playing. It keeps the same animation. It gives `frame_changed` if the frame was another one, but not `animation_finished`. | `S:scene/2d/animated_sprite_2d.cpp:524` | no: takes `playing = false` and `frame = 0` |
| FRAME-027 | `autoplay` names an animation that starts when the node enters the game. A name that doesn't exist is ignored. It has no effect once the node is in the scene. | `S:scene/2d/animated_sprite_2d.cpp:187`, `S:scene/2d/animated_sprite_2d.cpp:466` | partly: `play` in the scene file; a wrong name is an error |

## Going to a frame, and changing halfway

| # | Spec | Source | Lasse |
|---|---|---|---|
| FRAME-028 | Setting `frame` also sets the progress to the start of that frame: 0.0, or 1.0 when playing backward. Playing or paused stays as it was. | `S:scene/2d/animated_sprite_2d.cpp:343` | yes |
| FRAME-029 | A frame below 0 becomes 0, and one after the last becomes the last. | `S:scene/2d/animated_sprite_2d.cpp:368` | yes |
| FRAME-030 | `set_frame_and_progress(frame, progress)` sets both. Save them before `play("other")` and set them after it, to change someone's outfit without a jump in the walk. | `C:AnimatedSprite2D.set_frame_and_progress` | partly: only the frame, so the part of it that has passed is lost |
| FRAME-031 | Setting the property `animation` starts the new animation at frame 0 (or at the end when playing backward) and keeps the playing state: a paused sprite stays paused. | `S:scene/2d/animated_sprite_2d.cpp:553` | no: `animation` can only be read |
| FRAME-032 | Setting `animation` to the one it already has does nothing. | `S:scene/2d/animated_sprite_2d.cpp:554` | no |
| FRAME-033 | Setting `animation` to a name that doesn't exist reports an error, stops, and leaves the sprite with an empty animation name. | `S:scene/2d/animated_sprite_2d.cpp:571` | no |
| FRAME-034 | Setting other `sprite_frames` stops playback. The animation name stays if the new set has it; otherwise the first animation of the set is chosen. Autoplay is cleared if its name isn't there. | `S:scene/2d/animated_sprite_2d.cpp:305` | differs: `animations` can be set at any time and counts from the next `play` of another animation |
| FRAME-035 | When frames are removed from an animation that is showing, the frame number moves to the last one that exists. | `S:scene/2d/animated_sprite_2d.cpp:455` | no: animations can't change while the game runs |

## Signals and their order

| # | Spec | Source | Lasse |
|---|---|---|---|
| FRAME-036 | `frame_changed` comes each time another frame shows: from playing, from setting `frame`, and from `play` and `stop` when they change the frame. Setting the same frame again gives nothing. | `S:scene/2d/animated_sprite_2d.cpp:379`, `S:scene/2d/animated_sprite_2d.cpp:231` | no |
| FRAME-037 | When an animation repeats, `animation_looped` comes first, with `frame` already at the new frame, and then `frame_changed`. | `S:scene/2d/animated_sprite_2d.cpp:217` | no |
| FRAME-038 | At the moment of `animation_looped`, `frame_progress` is still that of the old frame. At `frame_changed` it is the new one. | `S:scene/2d/animated_sprite_2d.cpp:218`, `S:scene/2d/animated_sprite_2d.cpp:229` | no |
| FRAME-039 | `animation_finished` comes only for an animation that doesn't repeat, after its last frame has shown for its whole time. No `frame_changed` comes with it. | `S:scene/2d/animated_sprite_2d.cpp:219` | yes: the event `end` |
| FRAME-040 | At `animation_finished` the sprite is already paused on its last frame (or first, going backward), so a listener can call `play` and it isn't undone. | `S:scene/2d/animated_sprite_2d.cpp:220` | yes: `end` comes after the core has stopped it |
| FRAME-041 | After `animation_finished` the update ends for this sprite. An animation started by the listener begins with the next update, without the time that was left. | `S:scene/2d/animated_sprite_2d.cpp:223` | yes |
| FRAME-042 | `animation_finished`, `animation_looped` and `frame_changed` carry no data. The listener reads `animation` and `frame` itself. | `S:scene/2d/animated_sprite_2d.cpp:667` | differs: `end` carries the animation's name |
| FRAME-043 | With `play("other")`, `frame_changed` comes before `animation_changed` (and only if the frame number differs). With `animation = "other"`, `animation_changed` comes first. | `S:scene/2d/animated_sprite_2d.cpp:501`, `S:scene/2d/animated_sprite_2d.cpp:560` | no |
| FRAME-044 | An animation with one frame that repeats gives `animation_looped` and also `frame_changed` each time its duration has passed, though the picture is the same. | `S:scene/2d/animated_sprite_2d.cpp:215`, `S:scene/2d/animated_sprite_2d.cpp:231` | no |
| FRAME-045 | `sprite_frames_changed` comes after another `SpriteFrames` was set. | `S:scene/2d/animated_sprite_2d.cpp:336` | no |

## The set of animations

| # | Spec | Source | Lasse |
|---|---|---|---|
| FRAME-046 | A new `SpriteFrames` has one empty animation called `default`. `clear_all()` brings it back to that. | `S:scene/resources/sprite_frames.cpp:94`, `C:SpriteFrames.clear_all` | no: a set starts empty |
| FRAME-047 | Adding, renaming or copying to a name that exists is an error, and changes nothing. | `S:scene/resources/sprite_frames.cpp:99`, `S:scene/resources/sprite_frames.cpp:109` | partly: the editor refuses it when renaming |
| FRAME-048 | `get_animation_names()` gives the names in alphabetical order. | `S:scene/resources/sprite_frames.cpp:134` | no: they keep the order of the file |
| FRAME-049 | `add_frame` puts a frame at a position, or at the end for −1 or a position that doesn't exist. | `S:scene/resources/sprite_frames.cpp:43` | partly: only in the editor |
| FRAME-050 | Several sprites can share one `SpriteFrames`. A change to it shows in all of them; which animation and frame they are at is kept in each sprite. | `S:scene/2d/animated_sprite_2d.cpp:316` | partly: shared, but fixed while the game runs |
| FRAME-051 | The editor makes frames from separate picture files or from a sheet, by giving the number of columns and rows and choosing cells. | `M:tutorials/2d/2d_sprite_animation.rst:143` | yes |
| FRAME-052 | Godot's animated sprite has no "back and forth". Someone who wants it adds the frames twice or uses an `AnimationPlayer`. | `C:SpriteFrames.set_animation_loop` | yes: `back-and-forth`, without showing the first and last frame twice |

## Drawing

| # | Spec | Source | Lasse |
|---|---|---|---|
| FRAME-053 | `centered` is true by default: the middle of the picture is at the node. Otherwise its top left corner is. | `C:AnimatedSprite2D.centered`, `S:scene/2d/animated_sprite_2d.cpp:283` | differs: the sheet says where the feet are, and those are at the node |
| FRAME-054 | `offset` moves the picture without moving the node, in pixels, (0, 0) by default. | `C:AnimatedSprite2D.offset` | differs: `feet` of the sheet |
| FRAME-055 | `flip_h` and `flip_v` mirror the picture in place. They don't move or mirror children or collision shapes. | `S:scene/2d/animated_sprite_2d.cpp:293` | partly: only left to right |
| FRAME-056 | An animated sprite without a `SpriteFrames` draws nothing, and the editor warns about it. | `S:scene/2d/animated_sprite_2d.cpp:593`, `S:scene/2d/animated_sprite_2d.cpp:270` | partly: draws nothing, no warning |
| FRAME-057 | With frames of different sizes, a centered picture keeps its middle in place, not its feet. | `S:scene/2d/animated_sprite_2d.cpp:281` | differs: all cells of a sheet are equal, and each sheet has its own feet |

## Estella's sprite animation

| # | Spec | Source | Lasse |
|---|---|---|---|
| FRAME-058 | A clip has 12 frames per second by default. A frame may have its own duration in seconds, which replaces the clip's; a duration that isn't above 0 is ignored. | `E:sdk/src/animation/SpriteAnimator.ts:373`, `E:sdk/src/animation/spriteFrameTiming.ts:9` | partly: the same in seconds, but 10 per second and a wrong duration is an error |
| FRAME-059 | `speed` divides every frame's duration, also one with its own time. 0 or less counts as 0.0001, so it never stands still or plays backward. | `E:sdk/src/animation/SpriteAnimator.ts:372` | differs: 0 stands still, below 0 is an error |
| FRAME-060 | It repeats only when both the clip and the component say so. Otherwise it stays at the last frame, `playing` becomes false and `finished` true. | `E:sdk/src/animation/SpriteAnimator.ts:378`, `E:sdk/src/animation/SpriteAnimator.ts:402` | differs: only the animation says it |
| FRAME-061 | Setting `playing` to true on a finished animation plays it again from frame 0. | `E:sdk/src/animation/SpriteAnimator.ts:360` | differs: it ends again right away; use `play` |
| FRAME-062 | Changing `clip` keeps the frame number, limited to the new clip's frames, and the time in that frame. Setting a clip alone doesn't rewind. | `E:sdk/src/animation/SpriteAnimator.ts:369`, `E:sdk/src/animation/SpriteAnimator.ts:374` | differs: another animation starts at frame 0 |
| FRAME-063 | A long update skips whole rounds in one step, so no time is lost and the cost is at most two rounds. | `E:sdk/src/animation/SpriteAnimator.ts:384` | yes |
| FRAME-064 | A clip has named events at a frame, with optional data: `{ frame, name, data }`. Playing across the frame gives the event, to listeners for that object first and then to listeners for all objects. | `E:sdk/src/animation/SpriteAnimator.ts:48`, `E:sdk/src/animation/SpriteAnimator.ts:266` | no |
| FRAME-065 | Events that one update crosses come in playing order, also across the end of a round. Each comes at most once in an update, however many rounds passed. | `E:sdk/src/animation/SpriteAnimator.ts:262`, `E:docs/astro/src/content/docs/animation/sprite-animation.mdx:136` | no |
| FRAME-066 | An event at frame 0 comes when the clip starts, and again in each round. | `E:sdk/src/animation/SpriteAnimator.ts:252`, `E:sdk/src/animation/SpriteAnimator.ts:414` | no |
| FRAME-067 | Events come before the new picture is put on the sprite. If a listener changes the animation, the other events of that update are dropped. | `E:sdk/src/animation/SpriteAnimator.ts:414`, `E:sdk/src/animation/SpriteAnimator.ts:274` | no |
| FRAME-068 | `gotoFrame(index, false)` shows a frame, paused, without giving its event. `gotoLabel` goes to a frame by a name in the clip; an unknown label does nothing. | `E:sdk/src/animation/SpriteAnimator.ts:455`, `E:sdk/src/animation/SpriteAnimator.ts:467` | partly: setting `frame`; no labels |
| FRAME-069 | A clip can name the pictures it uses by category and label. Another sprite library with the same names then plays the same animation, with the same timing, in another look. | `E:docs/astro/src/content/docs/animation/sprite-animation.mdx:59` | no |
| FRAME-070 | While that library loads, the sprite keeps its old picture instead of flashing the wrong one. | `E:sdk/src/animation/SpriteAnimator.ts:430` | no |
| FRAME-071 | A frame can have its own anchor. Without one it takes the clip's, and then the middle. A clip without any anchor leaves the sprite's own alone. | `E:docs/astro/src/content/docs/animation/sprite-animation.mdx:239` | partly: one anchor (`feet`) for the whole sheet |
| FRAME-072 | When frames differ in size, a clip can also set the size of the sprite for each frame, with an offset in units. | `E:docs/astro/src/content/docs/animation/sprite-animation.mdx:198` | no |
| FRAME-073 | An Aseprite file becomes one sheet plus one clip for each tag, with each frame's own time and the tag's direction. A tag without a repeat count repeats. | `E:docs/astro/src/content/docs/animation/sprite-animation.mdx:146` | no |
| FRAME-074 | A packed sheet with a data file (TexturePacker, Aseprite's export and others, as JSON) is unpacked. Names that differ only in a number at the end become one clip, in the order of the numbers. | `E:docs/astro/src/content/docs/animation/sprite-animation.mdx:165`, `E:docs/astro/src/content/docs/animation/sprite-animation.mdx:180` | no |
| FRAME-075 | Importing a changed file again keeps the clip's speed, repeating, events and frame times, and only takes over the list of frames. | `E:docs/astro/src/content/docs/animation/sprite-animation.mdx:189` | partly: cutting again keeps them; a picture can't be replaced and matched |

**Easy to get wrong**
- `play` of the animation that is playing doesn't start it again (FRAME-019). To start an attack again, stop it first or set the frame.
- `play()` after `pause()` goes on, but it resets the custom speed to 1.0. Someone who paused a backward animation must call `play_backwards()`.
- `animation_finished` never comes for an animation that repeats, and repeating is the default (FRAME-002, FRAME-039). Waiting for it then waits forever.
- `stop()` shows frame 0 of the same animation; `pause()` keeps the frame (FRAME-026).
- After a very long update an animation in Godot can be behind the clock (FRAME-007). For music or a cutscene that matters.

**Godot and Estella differ**
- The time of a frame is relative in Godot (FRAME-001) and in seconds in Estella (FRAME-058). Changing the frames per second in Godot changes all frames; in Estella (and Lasse) frames with their own time keep it.
- Godot can play backward (FRAME-014); Estella can't.
- Estella has named events at frames (FRAME-064). In Godot's animated sprite you compare `frame` in `frame_changed`, or use an `AnimationPlayer` with a method track.
- Godot tells of repeating and ending with signals; Estella keeps a `finished` that a script reads (FRAME-060).
# ANIM: tracks with keys, and the player

An `Animation` is a list of tracks. Each track has keys at times and changes one property of one node, or calls something. An `AnimationPlayer` plays it. Lasse has nothing like this yet: only sprite
animations, whose timing is under FRAME.

## Animations and tracks

| # | Spec | Source | Lasse |
|---|---|---|---|
| ANIM-001 | An `Animation` is 1.0 second long by default and can't be shorter than 0.001 seconds. | `S:scene/resources/animation.h:281`, `S:scene/resources/animation.h:36` | no: a sprite animation is as long as its frames |
| ANIM-002 | The length is set by hand and doesn't follow the last key. Keys may lie after the end. | `C:Animation.length` | no |
| ANIM-003 | `step` (1/30 second by default) is only the grid that the editor snaps keys to. It doesn't change playback. | `S:scene/resources/animation.h:46`, `C:Animation.step` | no |
| ANIM-004 | `loop_mode` is `LOOP_NONE` (default: play once), `LOOP_LINEAR` (start again) or `LOOP_PINGPONG` (turn around at both ends). | `S:scene/resources/animation.h:283`, `C:Animation.loop_mode` | partly: `once`, `loop` and `back-and-forth`, for sprites |
| ANIM-005 | For 2D there are five types of tracks: value, bezier, method, audio and animation. | `C:Animation.TYPE_VALUE`, `C:Animation.TYPE_BEZIER`, `C:Animation.TYPE_METHOD`, `C:Animation.TYPE_AUDIO`, `C:Animation.TYPE_ANIMATION` | no |
| ANIM-006 | A track finds its target by a path from the player's `root_node`, plus a property: `Enemy:position:x`. `root_node` is the player's parent by default. | `C:Animation.track_set_path`, `C:AnimationMixer.root_node` | no |
| ANIM-007 | A track whose node isn't there is skipped with a warning; the other tracks play. | `S:scene/animation/animation_mixer.cpp:715` | no |
| ANIM-008 | A key added at the time of another key replaces it. Keys are always kept in the order of time. | `S:scene/resources/animation.cpp:1103` | no |
| ANIM-009 | A track that is switched off (`track_set_enabled`) is saved but not played. Tracks are on by default. | `C:Animation.track_set_enabled`, `S:scene/animation/animation_mixer.cpp:1215` | no |
| ANIM-010 | An animation can have named markers with a time and a colour. `play_section_with_markers` plays only the part between two of them. | `C:Animation.add_marker`, `M:tutorials/animation/introduction.rst:398` | no |
| ANIM-011 | One marker per time: adding a marker at the time of another replaces that one. | `S:scene/resources/animation.cpp:3216` | no |

## Values between keys

| # | Spec | Source | Lasse |
|---|---|---|---|
| ANIM-012 | A new value track interpolates linearly. The other ways are nearest (hold the key's value), cubic, and linear or cubic for angles. | `S:scene/resources/animation.h:109`, `C:Animation.INTERPOLATION_CUBIC` | no |
| ANIM-013 | The angle kinds turn the shortest way. Plain linear goes from 10° to 350° the long way, through 180°. | `C:Animation.INTERPOLATION_LINEAR_ANGLE`, `S:scene/resources/animation.cpp:2681` | no |
| ANIM-014 | Before the first key a track has the first key's value, and after the last key the last one's, unless it wraps around. | `S:scene/resources/animation.cpp:2563` | no |
| ANIM-015 | In a repeating animation, a track wraps around by default: between its last key and the end it already moves toward the value of its first key. | `C:Animation.track_get_interpolation_loop_wrap`, `S:scene/resources/animation.cpp:2572` | no |
| ANIM-016 | With wrapping switched off for a track, it keeps the last key's value until the end and then jumps to the first. | `M:tutorials/animation/introduction.rst:311` | no |
| ANIM-017 | A track with one key always has that key's value. | `S:scene/resources/animation.cpp:2534` | no |
| ANIM-018 | Each key has a transition number, used with `ease()` for the way to the next key: 1.0 is linear (default), 0 holds the value until the next key. | `S:scene/resources/animation.cpp:2663`, `C:Animation.track_set_key_transition` | no |
| ANIM-019 | A bezier track changes one number along a curve with two handles for each key. It never wraps around: outside its keys it has the first or last value. | `S:scene/resources/animation.cpp:3624`, `C:Animation.TYPE_BEZIER` | no |
| ANIM-020 | A bezier handle can't go back in time: the left handle's time is at most 0, the right one's at least 0. | `S:scene/resources/animation.cpp:3348` | no |
| ANIM-021 | A value track is continuous by default (set in every update). A discrete one is set only when playback passes a key, so something else may change the property in between. | `S:scene/resources/animation.h:170`, `C:Animation.UPDATE_DISCRETE` | no |
| ANIM-022 | A capture track begins from the value that the property has when playback starts, and moves from there to its first key. | `C:Animation.UPDATE_CAPTURE`, `M:tutorials/animation/introduction.rst:268` | no |
| ANIM-023 | With `playback_auto_capture` (on by default) `play` does this by itself. With the default duration of −1.0 it takes as long as the time from the current position to the first key. | `C:AnimationPlayer.playback_auto_capture`, `S:scene/animation/animation_player.cpp:557` | no |

## Tracks that do something

| # | Spec | Source | Lasse |
|---|---|---|---|
| ANIM-024 | A method track calls a method on its node, with fixed arguments, when playback passes the key. | `C:Animation.TYPE_METHOD`, `S:scene/animation/animation_mixer.cpp:1670` | no |
| ANIM-025 | A key counts as passed when its time is after the previous position and at or before the new one. So a key is never called twice in one pass and none is skipped by a long update. | `S:scene/resources/animation.cpp:2778`, `S:scene/resources/animation.cpp:2784` | no |
| ANIM-026 | When an update goes past the end of a repeating animation, the keys up to the end come first and then those from the start, including one at exactly 0. | `S:scene/resources/animation.cpp:2942` | no |
| ANIM-027 | A long update that covers more than one whole round only calls the keys between the old and the new place, not those of each round. | `S:scene/resources/animation.cpp:2856` | no |
| ANIM-028 | Playing backward passes the keys in the opposite order. Method and audio keys work then as well. | `S:scene/resources/animation.cpp:2814` | no |
| ANIM-029 | A key at 0 is called in the first update after `play`, because that update has a time step of 0 and looks for keys at exactly that place. | `S:scene/animation/animation_player.cpp:247`, `S:scene/animation/animation_mixer.cpp:1661` | no |
| ANIM-030 | By default (`callback_mode_method` deferred) the calls are collected and made after the animation has been processed. With immediate they are made right when the key is passed. | `C:AnimationMixer.callback_mode_method`, `S:scene/animation/animation_mixer.cpp:2035` | no |
| ANIM-031 | With deferred calls, a method key at the very end is called after `animation_finished` was given. | `S:scene/animation/animation_mixer.cpp:2036`, `S:scene/animation/animation_player.cpp:354` | no |
| ANIM-032 | With immediate calls, the method still sees the old values of the continuous tracks: those are put on the nodes after all keys have been handled. | `S:scene/animation/animation_mixer.cpp:1006`, `S:scene/animation/animation_mixer.cpp:1008` | no |
| ANIM-033 | Method tracks aren't called while previewing in the editor. | `M:tutorials/animation/animation_track_types.rst:44` | no |
| ANIM-034 | An audio track plays a sound on a player node, with seconds cut off at the start and end. If one update passes several keys of the track, only the last one plays. | `C:Animation.audio_track_insert_key`, `S:scene/animation/animation_mixer.cpp:1720` | no |
| ANIM-035 | After a jump to the middle of a sound, the sound starts from the matching place, not from its beginning. | `S:scene/animation/animation_mixer.cpp:1734` | no |
| ANIM-036 | At most 32 sounds play at once for each audio track's player (`audio_max_polyphony`). | `C:AnimationMixer.audio_max_polyphony` | no |
| ANIM-037 | An animation track starts an animation in another `AnimationPlayer`, or stops it with a key `[stop]`. A player can't control itself. | `M:tutorials/animation/animation_track_types.rst:197`, `S:scene/animation/animation_mixer.cpp:1837` | no |

## Playing

| # | Spec | Source | Lasse |
|---|---|---|---|
| ANIM-038 | `play(name, custom_blend = -1, custom_speed = 1.0, from_end = false)` starts an animation. The nodes change in the next update, not right away; `advance(0)` applies it at once. | `C:AnimationPlayer.play`, `S:scene/animation/animation_player.cpp:415` | no |
| ANIM-039 | The first update after `play` shows the starting position and doesn't add time. The animation moves from the second update on. | `S:scene/animation/animation_player.cpp:162` | differs: a sprite shows its first frame at once and the next update adds time |
| ANIM-040 | `play` with the animation that is already playing doesn't start it again. The new custom speed does count from then on, and the queue is emptied. | `S:scene/animation/animation_player.cpp:502`, `S:scene/animation/animation_player.cpp:510`, `S:scene/animation/animation_player.cpp:524` | differs: nothing changes at all |
| ANIM-041 | `play` with the assigned animation after `pause()` goes on from the same place; after its end it begins again. | `S:scene/animation/animation_player.cpp:517` | differs: a paused sprite animation begins again |
| ANIM-042 | `play` with an unknown name reports an error and changes nothing. | `S:scene/animation/animation_player.cpp:452` | yes: for sprites, an error |
| ANIM-043 | `pause()` keeps the position. It also empties the queue. | `S:scene/animation/animation_player.cpp:628`, `S:scene/animation/animation_player.cpp:797` | partly: `playing = false`; there is no queue |
| ANIM-044 | `stop()` goes to the start and puts the starting values on the nodes, without calling method, audio or animation keys. `stop(true)` leaves the nodes as they are. | `C:AnimationPlayer.stop`, `S:scene/animation/animation_player.cpp:778` | no |
| ANIM-045 | After `stop()`, `is_playing()` and `is_animation_active()` are both false. After `pause()`, only `is_playing()` is. | `C:AnimationPlayer.is_animation_active` | no |
| ANIM-046 | `speed_scale` (1.0) times the custom speed is the speed. Negative plays backward, 0 stands still while `is_playing()` stays true. | `S:scene/animation/animation_player.cpp:160`, `C:AnimationPlayer.is_playing` | partly: no backward |
| ANIM-047 | `play_backwards(name)` is `play` with speed −1 and `from_end`. | `S:scene/animation/animation_player.cpp:391` | no |
| ANIM-048 | At the end of an animation that doesn't repeat, the time past the end is dropped, the values of the last moment are put on the nodes, and the player stops. | `S:scene/animation/animation_player.cpp:213`, `S:scene/animation/animation_player.cpp:350` | yes: for sprites |
| ANIM-049 | With `LOOP_PINGPONG` the custom speed changes its sign at each end. `get_playing_speed()` shows that. | `S:scene/animation/animation_player.cpp:190` | differs: back-and-forth is made by adding the frames in reverse |
| ANIM-050 | `play_section(name, start, end)` plays a part. A start or end outside the animation (−1 by default) counts as the animation's own. Equal times, or a start after the end, are errors. | `C:AnimationPlayer.play_section`, `S:scene/animation/animation_player.cpp:453` | no |
| ANIM-051 | `autoplay` names the animation that begins when the scene is ready. Its first values are already on the nodes in that same moment. | `S:scene/animation/animation_player.cpp:150` | partly: `play` in the scene file, for sprites |
| ANIM-052 | `current_animation` is empty when nothing plays; `assigned_animation` keeps the name of the last one. | `C:AnimationPlayer.current_animation`, `C:AnimationPlayer.assigned_animation` | partly: `animation` keeps the last name |
| ANIM-053 | `callback_mode_process` says when the player advances: with each drawn frame (default), with each physics step, or only when `advance()` is called. Physics is meant for moving platforms and bodies. | `C:AnimationMixer.callback_mode_process`, `C:AnimationMixer.ANIMATION_CALLBACK_MODE_PROCESS_PHYSICS` | differs: always the fixed step |
| ANIM-054 | With `active` off the player does nothing, and `seek` does nothing either. | `C:AnimationMixer.active`, `S:scene/animation/animation_player.cpp:653` | no |

## Jumping to a time

| # | Spec | Source | Lasse |
|---|---|---|---|
| ANIM-055 | `seek(seconds, update = false, update_only = false)` changes the position. The nodes follow in the next update, or at once with `update`. | `C:AnimationPlayer.seek`, `S:scene/animation/animation_player.cpp:680` | partly: only to the start of a frame of a sprite |
| ANIM-056 | Keys between the old and the new place are skipped. | `C:AnimationPlayer.seek` | no |
| ANIM-057 | After a `seek`, the last method key at or before the new time is called, even if it lies far back. With `update_only` it isn't. | `S:scene/animation/animation_mixer.cpp:1656`, `S:scene/animation/animation_mixer.cpp:1661` | no |
| ANIM-058 | A discrete track gets the value of the last key at or before the new time. | `S:scene/animation/animation_mixer.cpp:1624` | no |
| ANIM-059 | A `seek` to the end stops the animation without `animation_finished`. `advance(seconds)` does pass the keys and gives the signal, so it suits "skip this scene". | `C:AnimationPlayer.seek`, `S:scene/animation/animation_player.cpp:215` | no |

## Queue, next and signals

| # | Spec | Source | Lasse |
|---|---|---|---|
| ANIM-060 | `queue(name)` plays an animation after the current one and those already waiting. If nothing plays, it starts right away. | `S:scene/animation/animation_player.cpp:370` | no |
| ANIM-061 | While a repeating animation plays, the queue never gets its turn. | `C:AnimationPlayer.queue` | no |
| ANIM-062 | `play`, `pause` and `stop` empty the queue. A `play` from a listener of `animation_finished` doesn't. | `S:scene/animation/animation_player.cpp:509`, `S:scene/animation/animation_player.cpp:797` | no |
| ANIM-063 | `animation_set_next(a, b)` always queues `b` when `a` is played. | `S:scene/animation/animation_player.cpp:541` | no |
| ANIM-064 | When `play` changes the animation, `current_animation_changed` comes first and then `animation_started`. Both come during the call, before any node has changed. | `S:scene/animation/animation_player.cpp:516`, `S:scene/animation/animation_player.cpp:535` | no |
| ANIM-065 | `animation_started` also comes when a paused or finished animation goes on, but not at the rounds of a repeating one. | `S:scene/animation/animation_player.cpp:535`, `C:AnimationMixer.animation_started` | no |
| ANIM-066 | At the end without a queue: the last values are on the nodes, then `animation_finished(name)`, then `current_animation_changed("")`. `is_playing()` is already false at the first signal. | `S:scene/animation/animation_player.cpp:349` | partly: `end` for sprites |
| ANIM-067 | At the end with a queue: `animation_finished(old)`, `current_animation_changed(new)`, `animation_started(new)`, `animation_changed(old, new)`, in that order. | `S:scene/animation/animation_player.cpp:337` | no |
| ANIM-068 | `animation_changed` comes only when the queue goes on, not after an ordinary `play`. | `C:AnimationPlayer.animation_changed` | no |
| ANIM-069 | There is no signal for a round of a repeating animation, and none for passing a key. Method tracks serve for that. | `C:AnimationMixer.animation_finished` | no: also no signal |
| ANIM-070 | The next animation from the queue doesn't get the time that was left, and starts with an update without time (ANIM-039). A chain of short animations falls behind a clock. | `S:scene/animation/animation_player.cpp:174`, `S:scene/animation/animation_player.cpp:342` | no |

## Blending between animations

| # | Spec | Source | Lasse |
|---|---|---|---|
| ANIM-071 | With a blend time, the old animation keeps playing while its share falls evenly to 0, and the new one gets the rest. The default blend time is 0: a direct change. | `S:scene/animation/animation_player.cpp:288`, `S:scene/animation/animation_player.cpp:254`, `C:AnimationPlayer.playback_default_blend_time` | no |
| ANIM-072 | Which blend time counts, in this order: the one given to `play`; the one set for this pair; from any (`*`) to this; from this to any; the default. | `S:scene/animation/animation_player.cpp:465` | no |
| ANIM-073 | The blend takes the player's `speed_scale` into account: at double speed it takes half the time. | `S:scene/animation/animation_player.cpp:288` | no |
| ANIM-074 | A track that is in only one of the two animations isn't faded: it has its full value for as long as that animation takes part. | `C:AnimationMixer.deterministic`, `S:scene/animation/animation_mixer.cpp:1231` | no |
| ANIM-075 | With `deterministic` on, shares aren't made to add up to 1, and a missing track counts as its value in `RESET`, or 0. It is off for `AnimationPlayer` and on for `AnimationTree`. | `C:AnimationMixer.deterministic`, `S:scene/animation/animation_mixer.h:327`, `C:AnimationTree.deterministic` | no |
| ANIM-076 | While blending, whole numbers and yes/no values are mixed as fractions and rounded at the end. Things that can't be mixed, such as a picture, change at their keys. | `C:AnimationMixer.ANIMATION_CALLBACK_MODE_DISCRETE_FORCE_CONTINUOUS` | no |
| ANIM-077 | When a continuous and a discrete track meet on one property, the continuous one wins in an `AnimationPlayer`. An `AnimationTree` treats discrete ones as continuous. | `C:AnimationMixer.ANIMATION_CALLBACK_MODE_DISCRETE_RECESSIVE`, `C:AnimationMixer.callback_mode_discrete` | no |
| ANIM-078 | If the current animation ends during a blend, the blend stops and the end values count fully. | `S:scene/animation/animation_player.cpp:216`, `S:scene/animation/animation_player.cpp:278` | no |
| ANIM-079 | A bezier track and a value track for the same property can't be blended. | `M:tutorials/animation/animation_track_types.rst:140` | no |

## RESET, libraries and the editor

| # | Spec | Source | Lasse |
|---|---|---|---|
| ANIM-080 | An animation called `RESET` (capitals count) holds the normal values, one key at 0 for each track. Blending measures from it. | `M:tutorials/animation/introduction.rst:361`, `S:scene/animation/animation_mixer.cpp:753` | no |
| ANIM-081 | With `reset_on_save` (on by default) the scene is saved with the `RESET` values, so an animation that is open in the editor doesn't change the saved scene. | `C:AnimationMixer.reset_on_save` | no |
| ANIM-082 | The game itself doesn't play `RESET` by itself when it starts or when an animation stops. | `S:scene/animation/animation_player.cpp:150`, `S:scene/animation/animation_player.cpp:778` | no |
| ANIM-083 | Animations are in libraries. `movement/run` is `run` in the library `movement`; the library with the empty name needs no prefix. | `C:AnimationPlayer`, `C:AnimationMixer.add_animation_library` | partly: sets of animations, by name |
| ANIM-084 | An animation's name can't be empty or have `/`, `:`, `,` or `[` in it. | `S:scene/resources/animation_library.cpp:35` | no |
| ANIM-085 | Adding an animation to a library under a name that exists replaces it. Renaming to an existing name is an error. | `S:scene/resources/animation_library.cpp:51`, `C:AnimationLibrary.rename_animation` | partly: the editor refuses to rename |
| ANIM-086 | Removing or renaming an animation also corrects the blend times that name it; renaming corrects `autoplay`. | `S:scene/animation/animation_player.cpp:895`, `S:scene/animation/animation_player.cpp:921` | partly: renaming corrects the scenes that play it |
| ANIM-087 | Any property of any node can be a track. The editor has a key button next to each property that adds the track and a key at the current time. | `M:tutorials/animation/introduction.rst:321` | no |
| ANIM-088 | Onion skinning shows see-through copies of the poses before (and, if chosen, after) the current moment. | `M:tutorials/animation/introduction.rst:381` | partly: the previous frame of a sprite |

## Estella's timelines

| # | Spec | Source | Lasse |
|---|---|---|---|
| ANIM-089 | A `TimelinePlayer` plays a timeline while `playing` is true (false by default). Setting it on a finished timeline plays it from the start. | `E:docs/astro/src/content/docs/animation/timeline/playback.mdx:18` | no |
| ANIM-090 | Each number has its own keys. Between two keys the first key decides: a curve with tangents (default), a straight line, a step, or easing in, out or both. | `E:docs/astro/src/content/docs/animation/timeline/tracks.mdx:17` | no |
| ANIM-091 | `rangeStart` and `rangeEnd` play a part. `rangeEnd` 0 means the end. A repeating timeline repeats within the part. | `E:docs/astro/src/content/docs/animation/timeline/playback.mdx:45` | no |
| ANIM-092 | With `unscaledTime` it runs on real time, so a menu can move while the game is paused. | `E:docs/astro/src/content/docs/animation/timeline/playback.mdx:46` | no |
| ANIM-093 | The player tells `played`, `paused`, `stopped`, `finished` and `looped`, with its time. Listeners get them in the next frame. | `E:docs/astro/src/content/docs/animation/timeline/playback.mdx:90` | no |
| ANIM-094 | Events and markers on a track have a name, and events also have data. Each comes once in each round, with the player and the target. | `E:docs/astro/src/content/docs/animation/timeline/tracks.mdx:197`, `E:docs/astro/src/content/docs/animation/timeline/tracks.mdx:220` | no |
| ANIM-095 | A sound without a length plays whole when it is passed. With a length it only sounds inside that part, can fade in and out, stops at its end, and pauses with the timeline. | `E:docs/astro/src/content/docs/animation/timeline/tracks.mdx:44`, `E:docs/astro/src/content/docs/animation/timeline/tracks.mdx:57` | no |
| ANIM-096 | An activation track switches a node with everything in it on and off for given parts. It only writes when that changes. | `E:docs/astro/src/content/docs/animation/timeline/tracks.mdx:186`, `E:docs/astro/src/content/docs/animation/timeline/tracks.mdx:193` | no |
| ANIM-097 | A spawn track makes an object from a prefab when playback enters a part and removes it when it leaves, or when the timeline stops. | `E:docs/astro/src/content/docs/animation/timeline/tracks.mdx:163`, `E:docs/astro/src/content/docs/animation/timeline/tracks.mdx:174` | no |
| ANIM-098 | A timeline can play another one inside it, at most four levels deep and never itself. | `E:docs/astro/src/content/docs/animation/timeline/tracks.mdx:141` | no |
| ANIM-099 | A path that begins with `@Hero` goes to whichever object the player has bound to the name `Hero`. So one timeline can move different characters. | `E:docs/astro/src/content/docs/animation/timeline/tracks.mdx:236` | no |
| ANIM-100 | A camera track shows shots. Two shots that touch are a cut; where they overlap, the view blends. | `E:docs/astro/src/content/docs/animation/timeline/tracks.mdx:127` | no |
| ANIM-101 | Fading the screen and slow motion are ordinary values with keys. Several slow motions multiply, also with the game's own speed. | `E:docs/astro/src/content/docs/animation/timeline/tracks.mdx:29`, `E:docs/astro/src/content/docs/animation/timeline/tracks.mdx:37` | no: only the fade between rooms, 0.25 seconds each way |
| ANIM-102 | A track can be muted (it plays nowhere, also not in the game) and locked (it can't be edited). Both are saved. | `E:docs/astro/src/content/docs/animation/timeline/sequencer.mdx:123` | no |
| ANIM-103 | While recording, moving an object or changing a field makes a key at the current time, for the tracks that exist already. It also changes the object in the scene. | `E:docs/astro/src/content/docs/animation/timeline/sequencer.mdx:49` | no |
| ANIM-104 | A preview in the editor never changes the scene's own values. | `E:docs/astro/src/content/docs/animation/timeline/sequencer.mdx:144` | yes: for sprites, which have a preview of their own |

**Easy to get wrong**
- `play` changes nothing until the next update (ANIM-038). Mirroring a sprite in the same moment shows one wrong frame. `advance(0)` prevents that.
- `seek` calls the last method key before the new place (ANIM-057). Use `update_only` when only the picture should change.
- `seek` to the end gives no `animation_finished` (ANIM-059).
- A method key at the end that removes the node, and a listener of `animation_finished`: the listener comes first (ANIM-031).
- `stop()` puts the nodes back to the animation's start, not to how they were before it played (ANIM-044).
- Rotations need the angle kind, or someone turns the long way (ANIM-013).
- A continuous track writes its property in every update while it plays. A script that sets the same property loses (ANIM-021).

**Godot and Estella differ**
- Godot calls a method on a node by name (ANIM-024). Estella sends a named event with data and lets the game listen (ANIM-094), so an animation doesn't have to know which script is there.
- Godot has no signal for a round (ANIM-004); Estella has `looped` (ANIM-093).
- In Estella the played state is data on the object (`playing`, `finished`), as with its sprites. In Godot it is reached with calls and signals.
- Estella finds other objects through named bindings (ANIM-099); Godot through paths from `root_node` (ANIM-006).
# TREE: states and blending

A state machine decides which animation plays: each state is an animation, and transitions with conditions lead from one to another. Lasse has none; `Walk` picks `walk-<direction>` or `stand-<direction>` itself.

## The tree

| # | Spec | Source | Lasse |
|---|---|---|---|
| TREE-001 | An `AnimationTree` has no animations of its own. It plays those of the `AnimationPlayer` in `anim_player`, which should then not be played directly. | `M:tutorials/animation/animation_tree.rst:20`, `C:AnimationTree` | no |
| TREE-002 | Its `tree_root` is one of these: a single animation, a state machine, a blend tree, or a blend space with one or two axes. They can be put inside each other. | `C:AnimationRootNode`, `M:tutorials/animation/animation_tree.rst:47` | no |
| TREE-003 | The tree's structure is shared by everything that uses it. What changes while playing is kept in each `AnimationTree`, under `parameters/…`, so 50 enemies can share one tree. | `M:tutorials/animation/animation_tree.rst:432`, `M:tutorials/animation/animation_tree.rst:437` | no |
| TREE-004 | A request, such as `parameters/OneShot/request`, is a value that the tree sets back by itself after handling it in the next update. | `C:AnimationNodeOneShot`, `C:AnimationNodeTimeSeek` | no |

## State machines

| # | Spec | Source | Lasse |
|---|---|---|---|
| TREE-005 | A state machine has states, and one-way transitions between them. Every machine also has the states `Start` and `End`. | `M:tutorials/animation/animation_tree.rst:203`, `M:tutorials/animation/animation_tree.rst:212` | no |
| TREE-006 | It only runs after `start(state)`, or when a transition leads on from `Start`. | `M:tutorials/animation/animation_tree.rst:313` | no |
| TREE-007 | `advance_mode` of a transition: disabled (never used), enabled (default: only for `travel()`), or auto (taken by itself as soon as its condition holds). | `C:AnimationNodeStateMachineTransition.advance_mode`, `S:scene/animation/animation_node_state_machine.cpp:1120` | no |
| TREE-008 | `advance_condition` names one yes/no parameter that must be true. It can't test for false; that takes a second parameter with the opposite value. | `M:tutorials/animation/animation_tree.rst:242`, `S:scene/animation/animation_node_state_machine.cpp:1126` | no |
| TREE-009 | `advance_expression` is an expression such as `velocity.x != 0`, read from the node in `advance_expression_base_node` (the tree itself by default). With both set, both must hold. | `C:AnimationNodeStateMachineTransition.advance_expression`, `S:scene/animation/animation_node_state_machine.cpp:1130` | no |
| TREE-010 | An auto transition without a condition or expression is always taken. | `S:scene/animation/animation_node_state_machine.cpp:1148` | no |
| TREE-011 | `switch_mode`: immediate (default); sync (the new state goes on at the old one's time); at end (wait until the current animation ends). | `C:AnimationNodeStateMachineTransition.switch_mode` | no: `Walk` changes at once |
| TREE-012 | With "at end" the change comes earlier by the cross-fade time, so that the fade is done when the old animation ends. | `S:scene/animation/animation_node_state_machine.cpp:1037` | no |
| TREE-013 | "At end" never comes for a repeating animation, unless `break_loop_at_end` is on: then it changes at the end of the current round. | `C:AnimationNodeStateMachineTransition.break_loop_at_end` | no |
| TREE-014 | `xfade_time` (0 by default) blends the two states over that many seconds, along `xfade_curve` if there is one. | `C:AnimationNodeStateMachineTransition.xfade_time` | no |
| TREE-015 | While a cross-fade is going on, no other transition is taken. The new state counts as the current one from the start of the fade. | `S:scene/animation/animation_node_state_machine.cpp:1032`, `C:AnimationNodeStateMachinePlayback.get_current_node` | no |
| TREE-016 | If several auto transitions hold at once, the one with the lowest `priority` number (1 by default) is taken; of equal ones, the one added last. | `S:scene/animation/animation_node_state_machine.cpp:1096` | no |
| TREE-017 | Transitions without a fade are followed on in the same update, so a state can be passed without being seen. A circle is noticed and stopped with a warning. | `S:scene/animation/animation_node_state_machine.cpp:930`, `S:scene/animation/animation_node_state_machine.cpp:937` | no |
| TREE-018 | With `reset` (on by default) the new state starts from its beginning; without it, it goes on where it was. | `C:AnimationNodeStateMachineTransition.reset` | no |
| TREE-019 | `travel(state)` follows the shortest path over the transitions, through the states between. The length of the way counts the distances in the editor's drawing times `priority`. | `S:scene/animation/animation_node_state_machine.cpp:577`, `S:scene/animation/animation_node_state_machine.cpp:623` | no |
| TREE-020 | If there is no path, `travel` jumps straight there, without a fade. | `S:scene/animation/animation_node_state_machine.cpp:799`, `C:AnimationNodeStateMachinePlayback.travel` | no |
| TREE-021 | `travel` to the current state does nothing, unless `allow_transition_to_self` is on. | `C:AnimationNodeStateMachine.allow_transition_to_self` | no |
| TREE-022 | `start`, `travel`, `next` and `stop` are kept and carried out in the next update. Until then, `get_current_node()` gives the old state. | `S:scene/animation/animation_node_state_machine.cpp:283`, `S:scene/animation/animation_node_state_machine.cpp:289` | no |
| TREE-023 | `state_started(name)` comes when a state becomes the current one, `state_finished(name)` when it no longer has a share: at the end of the fade. | `C:AnimationNodeStateMachinePlayback.state_started`, `C:AnimationNodeStateMachinePlayback.state_finished` | no |
| TREE-024 | A state can be a state machine itself. There are three kinds: root (default); nested, which works by itself; grouped, which the machine above it controls with paths such as `attack/swing`. | `C:AnimationNodeStateMachine.state_machine_type`, `S:scene/animation/animation_node_state_machine.cpp:262` | no |

## Blend spaces and blend trees

| # | Spec | Source | Lasse |
|---|---|---|---|
| TREE-025 | A `AnimationNodeBlendSpace1D` places animations along a line (−1 to 1 by default) and mixes the two on either side of `blend_position`. | `C:AnimationNodeBlendSpace1D` | no |
| TREE-026 | A `AnimationNodeBlendSpace2D` places them in a plane, joined into triangles, and mixes the three around the position. Outside the triangles the nearest edge counts. | `C:AnimationNodeBlendSpace2D`, `S:scene/animation/animation_blend_space_2d.cpp:482` | no |
| TREE-027 | For drawn frames, `blend_mode` discrete plays only the nearest animation. This is the usual way to choose one of four or eight directions from a movement. | `C:AnimationNodeBlendSpace2D.BLEND_MODE_DISCRETE`, `S:scene/animation/animation_blend_space_2d.cpp:542` | differs: `Walk` picks by name |
| TREE-028 | Discrete with carry goes on at the same time in the new animation, so the legs don't jump when turning. | `C:AnimationNodeBlendSpace2D.BLEND_MODE_DISCRETE_CARRY`, `M:tutorials/animation/animation_tree.rst:330` | no |
| TREE-029 | Animations with a share of 0 stand still, unless `sync` is on. | `C:AnimationNodeBlendSpace2D.sync` | no |
| TREE-030 | In a blend tree, animations are mixed by nodes: `AnimationNodeBlend2` and `AnimationNodeBlend3` (by a number), `AnimationNodeAdd2` (one on top of the other), `AnimationNodeTimeScale` (speed), `AnimationNodeTimeSeek` (jump). | `C:AnimationNodeBlend2`, `C:AnimationNodeBlend3`, `C:AnimationNodeAdd2`, `C:AnimationNodeTimeScale`, `C:AnimationNodeTimeSeek` | no |
| TREE-031 | A filter limits a blend to chosen tracks, for example only the arms: running with the legs while the arms shoot. | `C:AnimationNode.filter_enabled`, `M:tutorials/animation/animation_tree.rst:82` | no |
| TREE-032 | `AnimationNodeOneShot` plays an animation once over the running one, for example a hit, with a fade in and out (both 0 by default). Its request is fire, abort or fade out. | `C:AnimationNodeOneShot.fadein_time`, `C:AnimationNodeOneShot.ONE_SHOT_REQUEST_FADE_OUT` | no |
| TREE-033 | Firing it again while it plays starts it from its beginning, without another fade in. | `S:scene/animation/animation_blend_tree.cpp:640` | no |
| TREE-034 | With `autorestart` it plays again by itself, 1 second after its end by default, plus a random extra (0 by default). It must be fired once first. | `C:AnimationNodeOneShot.autorestart`, `C:AnimationNodeOneShot.autorestart_delay` | no |
| TREE-035 | `AnimationNodeTransition` is a simple state machine: one of its inputs plays, chosen by name, with one fade time for all. An input can move on to the next by itself at its end. | `C:AnimationNodeTransition`, `C:AnimationNodeTransition.set_input_as_auto_advance` | no |
| TREE-036 | An animation in a tree can have a length and a starting place of its own, so that walking and running keep the same step. | `C:AnimationNodeAnimation.use_custom_timeline` | no |

## Estella's Animator

| # | Spec | Source | Lasse |
|---|---|---|---|
| TREE-037 | A game sets parameters and never names an animation: `setFloat(entity, 'speed', 1)`. The states and conditions are in a file that is made in an editor. | `E:docs/astro/src/content/docs/animation/animator.mdx:6` | no |
| TREE-038 | Parameters are numbers, yes/no values, and triggers. Numbers are compared with greater, less, equal and not equal. All conditions of a transition must hold. | `E:docs/astro/src/content/docs/animation/animator.mdx:106`, `E:docs/astro/src/content/docs/animation/animator.mdx:52` | no |
| TREE-039 | A trigger stays set until a transition uses it, and then goes off. `resetTrigger` takes it back. | `E:docs/astro/src/content/docs/animation/animator-events.mdx:106`, `E:docs/astro/src/content/docs/animation/animator.mdx:140` | no |
| TREE-040 | With `buffer` a trigger is forgotten after so many seconds. With 0 it only counts for the next update. Pressing again starts the time anew. | `E:docs/astro/src/content/docs/animation/animator-events.mdx:106`, `E:docs/astro/src/content/docs/animation/animator-events.mdx:114` | no |
| TREE-041 | `hasExitTime` waits until the animation has finished; with conditions, both must hold. A repeating one never finishes. | `E:docs/astro/src/content/docs/animation/animator.mdx:53`, `E:docs/astro/src/content/docs/animation/animator.mdx:71` | no |
| TREE-042 | Transitions from any state are looked at before those of the current state. | `E:docs/astro/src/content/docs/animation/animator.mdx:118` | no |
| TREE-043 | A transition's `duration` blends the two states. Sprite sheets can't be blended and just change. | `E:docs/astro/src/content/docs/animation/animator.mdx:159` | no |
| TREE-044 | A blend over sprite animations selects: the one with the highest threshold at or below the number, for example idle from 0, walk from 0.5, run from 4. | `E:docs/astro/src/content/docs/animation/animator.mdx:191` | no |
| TREE-045 | Blended animations of different lengths are lined up by how far they are (the phase), not by seconds. | `E:docs/astro/src/content/docs/animation/animator.mdx:225` | no |
| TREE-046 | A parameter can set a state's speed, so steps keep up with the walking speed. 0 holds the picture; negative counts as 0. | `E:docs/astro/src/content/docs/animation/animator.mdx:318` | partly: the editor works out a speed from the walking distance; it doesn't change while playing |
| TREE-047 | A state can hold a machine of its own. Its own transitions lead out of every state inside, and the current state is a path such as `locomotion/run`. | `E:docs/astro/src/content/docs/animation/animator.mdx:241` | no |
| TREE-048 | An event at a time in an animation comes exactly once in each round, also when a frame takes long. During a blend only the new state gives events, so an interrupted attack no longer hits. | `E:docs/astro/src/content/docs/animation/animator-events.mdx:43`, `E:docs/astro/src/content/docs/animation/animator-events.mdx:48` | no |
| TREE-049 | An event with a length is a window: open from its start up to its end. A script asks whether `attack-active` is open. It is seen at least once, even if shorter than a frame, and shuts at once when the animation is left. | `E:docs/astro/src/content/docs/animation/animator-events.mdx:56`, `E:docs/astro/src/content/docs/animation/animator-events.mdx:80` | no |
| TREE-050 | A transition can have "in this window" as a condition. With a buffered trigger this makes a combo: a press just before the window still counts. | `E:docs/astro/src/content/docs/animation/animator-events.mdx:93`, `E:docs/astro/src/content/docs/animation/animator-events.mdx:106` | no |
| TREE-051 | Layers put state machines on top of each other, each with a weight and a mask (which parts it may move). A layer replaces or adds. | `E:docs/astro/src/content/docs/animation/animator-layers.mdx:19`, `E:docs/astro/src/content/docs/animation/animator-layers.mdx:49` | no |

**Easy to get wrong**
- `advance_mode` is "enabled" for a new transition, which only means "may be used by `travel`" (TREE-007). A condition is ignored until the mode is auto.
- A fade must end before the next transition (TREE-015). Long fades make a character feel slow to react.
- After `travel` the current state is still the old one until the next update (TREE-022).
- A trigger without a buffer that nobody used fires much later (TREE-039, TREE-040).

**Godot and Estella differ**
- Godot reads the game's variables with expressions (TREE-009); in Estella a script pushes values into parameters (TREE-038).
- Only Estella has triggers, transitions from any state, windows and input buffers (TREE-039, TREE-042, TREE-049). In Godot they are written by hand.
- Only Godot finds its own way through the states (TREE-019).

# TWEEN: values that move by themselves

A tween changes a value from one to another in a given time. Lasse has no tweens. The closest are the camera that follows smoothly and the 0.25 second fades between rooms.

## Making and ending

| # | Spec | Source | Lasse |
|---|---|---|---|
| TWEEN-001 | `create_tween()` makes a tween, and it starts by itself in the same frame, after the scripts have run. `Tween.new()` gives an invalid one. | `C:Tween`, `S:scene/main/scene_tree.cpp:719` | no |
| TWEEN-002 | A tween made with a node's `create_tween()` is bound to that node: it ends when the node is freed, and stands still while the node isn't in the tree. | `S:scene/main/node.cpp:2648`, `S:scene/animation/tween.cpp:326` | no |
| TWEEN-003 | A tween from `SceneTree.create_tween()` is bound to nothing. If it is paused or stopped and forgotten, it stays forever. | `C:Tween.pause` | no |
| TWEEN-004 | A tween without any steps gives an error at its first update and becomes invalid. | `S:scene/animation/tween.cpp:343`, `S:scene/main/scene_tree.cpp:833` | no |
| TWEEN-005 | Steps can only be added before it has started, that is, before its first update. | `S:scene/animation/tween.cpp:39` | no |
| TWEEN-006 | When it is finished it becomes invalid and can't be played again. Make a new one each time. | `S:scene/main/scene_tree.cpp:834`, `C:Tween` | no |
| TWEEN-007 | `kill()` ends it at once. The value stays where it is, and `finished` isn't given. | `S:scene/animation/tween.cpp:200`, `S:scene/animation/tween.cpp:322` | no |
| TWEEN-008 | `stop()` goes back to the first step but doesn't put values back. `play()` then starts from the current value, over the full time. | `C:Tween.stop`, `S:scene/animation/tween.cpp:89` | no |
| TWEEN-009 | `pause()` and `play()` stop and go on in the middle. `play()` on an ended tween is an error. | `S:scene/animation/tween.cpp:190`, `S:scene/animation/tween.cpp:194` | no |
| TWEEN-010 | Two tweens on the same property both write it; the one made last wins. To start an animation again, `kill` the old tween first. | `C:Tween` | no |
| TWEEN-011 | `custom_step(seconds)` moves it on by hand, also while paused. With a time longer than the whole tween it ends at once, with all calls and signals. | `C:Tween.custom_step`, `S:scene/animation/tween.cpp:311` | no |

## Steps

| # | Spec | Source | Lasse |
|---|---|---|---|
| TWEEN-012 | `tween_property(object, "position", value, seconds)` changes a property, or one part of it: `position:x`. It ends exactly on the given value. | `C:Tween.tween_property`, `S:scene/animation/tween.cpp:664` | no |
| TWEEN-013 | An unknown property is an error (in debug builds). A value of another type is one too, except that whole and decimal numbers are converted. | `S:scene/animation/tween.cpp:106`, `S:scene/resources/animation.cpp:5710` | no |
| TWEEN-014 | It begins from the value that the property has when the step starts, not when the tween is made. | `S:scene/animation/tween.cpp:611` | no |
| TWEEN-015 | `from(value)` sets the beginning. `from_current()` takes the value of the moment when the step is made. | `S:scene/animation/tween.cpp:557`, `S:scene/animation/tween.cpp:571`, `S:scene/animation/tween.cpp:695` | no |
| TWEEN-016 | `as_relative()` makes the value a change: 100 further instead of to 100. In a loop it adds up each time. | `C:PropertyTweener.as_relative`, `S:scene/animation/tween.cpp:618` | no |
| TWEEN-017 | `set_delay(seconds)` waits first. The beginning value is then read after the wait. | `S:scene/animation/tween.cpp:637`, `S:scene/animation/tween.cpp:641` | no |
| TWEEN-018 | `tween_interval(seconds)` only waits. | `C:Tween.tween_interval` | no |
| TWEEN-019 | `tween_callback(function)` calls a function once, after the optional delay. | `C:Tween.tween_callback`, `S:scene/animation/tween.cpp:750` | no |
| TWEEN-020 | `tween_method(function, from, to, seconds)` calls a function in every update with the value between. The last call has exactly `to`. | `C:Tween.tween_method`, `S:scene/animation/tween.cpp:823` | no |
| TWEEN-021 | `tween_subtween(tween)` plays another tween as one step. The outer one decides how it is paused. Pausing the inner one, or letting it loop forever, holds up the outer one. | `C:Tween.tween_subtween` | no |
| TWEEN-022 | If an object is freed while the tween changes it, that step counts as finished and the tween goes on with the next. | `S:scene/animation/tween.cpp:631` | no |

## Order, together, and again

| # | Spec | Source | Lasse |
|---|---|---|---|
| TWEEN-023 | Steps run one after another. `parallel()` before a step makes it run together with the one before. | `C:Tween.parallel`, `S:scene/animation/tween.cpp:172` | no |
| TWEEN-024 | `set_parallel(true)` makes that the rule for all steps that follow; `chain()` then makes the next one wait. | `C:Tween.set_parallel`, `C:Tween.chain` | no |
| TWEEN-025 | A group of parallel steps is done when its longest one is. | `S:scene/animation/tween.cpp:378` | no |
| TWEEN-026 | Time left over at the end of a step goes to the next one in the same update. A chain of ten steps of 0.1 seconds takes exactly 1 second, whatever the frame rate. | `S:scene/animation/tween.cpp:666`, `S:scene/animation/tween.cpp:382` | no |
| TWEEN-027 | `set_loops(n)` plays the whole tween `n` times; the default is once. Without a number, or with 0, it goes on forever. | `S:scene/animation/tween.h:118`, `C:Tween.set_loops` | no |
| TWEEN-028 | There is no "back and forth": a second step must go back. Each round reads its beginning value anew (TWEEN-014), so a single step to a fixed value moves only in the first round. | `S:scene/animation/tween.cpp:397`, `S:scene/animation/tween.cpp:609` | no |
| TWEEN-029 | An endless loop that takes no time is stopped with an error after two rounds. That check is only in debug builds. | `S:scene/animation/tween.cpp:365`, `S:scene/animation/tween.cpp:406` | no |
| TWEEN-030 | Signals, in this order: the step's own `finished`, then `step_finished(index)` (from 0), then `loop_finished(count)` (from 1) or, after the last round, `finished`. | `S:scene/animation/tween.cpp:385`, `S:scene/animation/tween.cpp:393`, `S:scene/animation/tween.cpp:396` | no |
| TWEEN-031 | An endless tween never gives `finished`. | `C:Tween.finished` | no |

## Easing

| # | Spec | Source | Lasse |
|---|---|---|---|
| TWEEN-032 | The curve has two parts. `set_trans`: linear (default), sine, quad, cubic, quart, quint, expo, circ, elastic, back, bounce or spring. `set_ease`: in, out, in and out (default), or out and in. | `S:scene/animation/tween.h:109`, `S:scene/animation/tween.h:110`, `S:scene/animation/tween.cpp:41` | no |
| TWEEN-033 | "In" starts slowly, "out" ends slowly. For linear it makes no difference. | `C:Tween.EASE_IN`, `S:scene/animation/tween.cpp:42` | no |
| TWEEN-034 | Back and elastic go beyond the end value and come back. | `S:scene/animation/easing_equations.h:383`, `C:Tween.TRANS_BACK` | no |
| TWEEN-035 | Set on the tween, they count for the steps added afterwards; set on a step, only for that one. | `C:Tween.set_trans`, `S:scene/animation/tween.cpp:674` | no |
| TWEEN-036 | `set_custom_interpolator(function)` uses a function of one's own from 0..1 to 0..1, for example a drawn curve. | `C:PropertyTweener.set_custom_interpolator` | no |
| TWEEN-037 | `Tween.interpolate_value(…)` works out one value without a tween. With a time of 0 seconds it gives the end value. | `C:Tween.interpolate_value`, `S:scene/animation/tween.cpp:444` | no |

## Time and pausing

| # | Spec | Source | Lasse |
|---|---|---|---|
| TWEEN-038 | Tweens run after `_process` of all nodes; with `set_process_mode` physics, after `_physics_process`. | `S:scene/main/scene_tree.cpp:650`, `C:Tween.set_process_mode` | no |
| TWEEN-039 | A tween made by another tween's callback begins in the next frame. | `S:scene/main/scene_tree.cpp:837` | no |
| TWEEN-040 | When the game pauses, a bound tween stops if its node does; an unbound one always stops. `set_pause_mode` can change this to always stop or never stop. | `S:scene/animation/tween.cpp:420`, `S:scene/animation/tween.h:108` | no |
| TWEEN-041 | `set_speed_scale` changes the speed of the steps and the waits. 0 or less stands still. | `C:Tween.set_speed_scale`, `S:scene/animation/tween.cpp:370` | no |
| TWEEN-042 | A tween follows the game's speed (`Engine.time_scale`), unless `set_ignore_time_scale` is on. | `C:Tween.set_ignore_time_scale` | no |
| TWEEN-043 | `is_running()` is false when paused or finished. `is_valid()` stays true while paused. | `C:Tween.is_running`, `C:Tween.is_valid` | no |

## Estella's tweens

| # | Spec | Source | Lasse |
|---|---|---|---|
| TWEEN-044 | `to(entity, target, from, to, seconds, options)` always gets its beginning value, and sets it at once when the tween is made, also when there is a delay. | `E:docs/astro/src/content/docs/animation/tweens.mdx:84`, `E:src/esengine/animation/TweenSystem.cpp:140`, `E:src/esengine/animation/TweenSystem.cpp:49` | no |
| TWEEN-045 | Only a fixed list of numbers can be changed this way: position, size, scale, turn, each colour, and the camera's zoom. For others, `value(from, to, seconds, function)`. | `E:docs/astro/src/content/docs/animation/tweens.mdx:31`, `E:docs/astro/src/content/docs/animation/tweens.mdx:42` | no |
| TWEEN-046 | Loops are a setting of each tween: none, restart or back and forth, with a count (0 is forever). Time left over at the end of a round is kept. | `E:docs/astro/src/content/docs/animation/tweens.mdx:51`, `E:src/esengine/animation/TweenSystem.cpp:62` | no |
| TWEEN-047 | `a.then(b)` starts `b` when `a` is done. `parallel` and `sequence` make groups with `onComplete`. | `E:docs/astro/src/content/docs/animation/tweens.mdx:91`, `E:docs/astro/src/content/docs/animation/tweens.mdx:95` | no |
| TWEEN-048 | Between the parts of a `sequence`, time left over is lost: the next part is only made after the update in which the one before ended. | `E:sdk/src/animation/TweenGroup.ts:135`, `E:sdk/src/animation/TweenGroup.ts:142` | no |
| TWEEN-049 | `cancel` leaves the value where it is, and neither `then` nor `onComplete` follows. `cancelAll(entity)` ends all tweens that move that entity. | `E:src/esengine/animation/TweenSystem.cpp:148`, `E:src/esengine/animation/TweenSystem.cpp:155` | no |
| TWEEN-050 | A tween stands still while its object is switched off. If the object is gone, the tween doesn't end either: it waits forever, and a `then` after it never starts. | `E:src/esengine/animation/TweenSystem.cpp:41`, `E:src/esengine/ecs/Registry.hpp:85` | no |
| TWEEN-051 | The curves are the same families, plus smoothstep, step, and a free curve with four numbers as in CSS. Linear is the default. | `E:docs/astro/src/content/docs/animation/tweens.mdx:56` | no |

**Easy to get wrong**
- A "blinking" tween with one step and `set_loops()` moves once and then stands still (TWEEN-028).
- A tween made in every update piles up: each writes the same property (TWEEN-010).
- Appending to a tween that has begun is an error (TWEEN-005); a tween is for one use (TWEEN-006).
- `kill` doesn't jump to the end and doesn't call `finished` (TWEEN-007), so code waiting for `finished` waits forever.

**Godot and Estella differ**
- Godot reads the beginning from the object (TWEEN-014); Estella wants it given (TWEEN-044).
- In Godot one tween is a list of steps and the loop is for the whole list (TWEEN-027); in Estella each value is a tween and has its own loop (TWEEN-046).
- Godot passes leftover time on to the next step (TWEEN-026); an Estella `sequence` doesn't (TWEEN-048).

# BONE: figures made of parts

Short, because it is only needed for figures that aren't drawn frame by frame. Lasse has none of it, except that nodes can be put under each other.

| # | Spec | Source | Lasse |
|---|---|---|---|
| BONE-001 | Cut-out animation needs no bones: the parts are sprites under each other (hip, torso, arm, hand), and turning a parent turns what hangs from it. | `M:tutorials/animation/cutout_animation.rst:80`, `M:tutorials/animation/cutout_animation.rst:113` | partly: nodes follow their parent; nothing animates them |
| BONE-002 | Each part turns around its own origin, so the picture's `offset` puts the shoulder or elbow there. | `M:tutorials/animation/cutout_animation.rst:101` | no |
| BONE-003 | A child is drawn in front of its parent. A far arm goes behind with the z value, "behind parent", or a `RemoteTransform2D` that moves a sprite placed elsewhere in the tree. | `M:tutorials/animation/cutout_animation.rst:119`, `M:tutorials/animation/cutout_animation.rst:136`, `M:tutorials/animation/cutout_animation.rst:354` | no |
| BONE-004 | A `Skeleton2D` holds a tree of `Bone2D` nodes. A `Bone2D` must be under a `Skeleton2D` or another `Bone2D`; otherwise there is a warning. | `C:Skeleton2D`, `S:scene/2d/skeleton_2d.cpp:420` | no |
| BONE-005 | Every bone has a `rest` pose, relative to its parent. `apply_rest()` goes back to it. It has to be set anew after adding or removing bones. | `C:Bone2D.rest`, `M:tutorials/animation/2d_skeletons.rst:152` | no |
| BONE-006 | A bone's length and angle come from its first child bone. A last bone needs them set by hand. | `C:Bone2D.set_autocalculate_length_and_angle`, `M:tutorials/animation/2d_skeletons.rst:129` | no |
| BONE-007 | A `Polygon2D` with a picture bends with the bones: each of its points has a weight for each bone. Several full weights on a point are shared out evenly. | `M:tutorials/animation/2d_skeletons.rst:158`, `M:tutorials/animation/2d_skeletons.rst:187` | no |
| BONE-008 | Smooth bending needs extra points inside the shape, near the joints. | `M:tutorials/animation/2d_skeletons.rst:209` | no |
| BONE-009 | With inverse kinematics you move the hand and the arm follows. `SkeletonModification2DTwoBoneIK` does this for two bones, with a choice of the bending direction. | `C:SkeletonModification2DTwoBoneIK` | no |
| BONE-010 | `SkeletonModification2DLookAt` turns one bone toward a target, if wanted between two angles. | `C:SkeletonModification2DLookAt` | no |
| BONE-011 | These run in a fixed order in a `SkeletonModificationStack2D` (off by default) with a strength from 0 to 1. | `C:SkeletonModificationStack2D.enabled`, `C:SkeletonModificationStack2D.strength` | no |
| BONE-012 | Estella makes a rig from one picture: cut into parts by the see-through areas, draw bones, get a net of points, and weights by distance to be corrected by painting. | `E:docs/astro/src/content/docs/animation/rig-2d.mdx:31`, `E:docs/astro/src/content/docs/animation/rig-2d.mdx:34` | no |
| BONE-013 | A rig is one mesh in one drawing step, with at most 256 bones, and at most 4 for each point. | `E:docs/astro/src/content/docs/animation/rig-2d.mdx:157` | no |
| BONE-014 | Renaming a bone also corrects the animations that move it. Figures with the same bone names can share animations. | `E:docs/astro/src/content/docs/animation/rig-2d.mdx:63`, `E:docs/astro/src/content/docs/animation/rig-2d.mdx:59` | no |
| BONE-015 | `IK2D` works in the game, after the animation: 2 bones by default, up to 32, with a weight that can be animated. | `E:docs/astro/src/content/docs/animation/rig-2d.mdx:87`, `E:docs/astro/src/content/docs/animation/rig-2d.mdx:93` | no |
| BONE-016 | `BoneConstraint2D` limits a turn (−45° to 45° by default), copies a turn or a place, or looks at something. It runs after `IK2D`. | `E:docs/astro/src/content/docs/animation/rig-2d.mdx:101`, `E:docs/astro/src/content/docs/animation/rig-2d.mdx:114` | no |
| BONE-017 | `SpringBone` lets hair, tails and scarves swing behind: stiffness 0.1, drag 0.5, with gravity and wind. | `E:docs/astro/src/content/docs/animation/spring-bones.mdx:22`, `E:docs/astro/src/content/docs/animation/spring-bones.mdx:23` | no |
| BONE-018 | Figures from Spine and DragonBones are played as one object: choose an animation, a skin and a speed, mirror it, and blend between animations over a time. | `E:docs/astro/src/content/docs/animation/spine.mdx:22`, `E:docs/astro/src/content/docs/animation/dragonbones.mdx:53` | no |
| BONE-019 | Spine reports `start`, `interrupt`, `end`, `complete` and the events drawn into the animation. They must be read in the same frame. | `E:docs/astro/src/content/docs/animation/spine.mdx:129`, `E:docs/astro/src/content/docs/animation/spine.mdx:143` | no |
| BONE-020 | `playing` off freezes a figure but shows it; `enabled` off also hides it. | `E:docs/astro/src/content/docs/animation/dragonbones.mdx:124` | partly: `playing` for sprites, and hiding a node |

**Godot and Estella differ**
- The manual of Godot says that the IK chains made in its editor only work there, not in the game (BONE-009 is the newer way). Estella's run in the game (BONE-015).

## Covered

- **Catalogued:** `AnimatedSprite2D`, `SpriteFrames`, `Animation`, `AnimationPlayer`, `AnimationMixer`, `AnimationLibrary`, `AnimationTree`, `AnimationNode`, `AnimationRootNode`, `AnimationNodeAnimation`, `AnimationNodeStateMachine` (with `Playback` and `Transition`), `AnimationNodeBlendSpace1D`, `AnimationNodeBlendSpace2D`, `AnimationNodeBlendTree`, `AnimationNodeBlend2`, `AnimationNodeBlend3`, `AnimationNodeAdd2`, `AnimationNodeOneShot`, `AnimationNodeTransition`, `AnimationNodeTimeScale`, `AnimationNodeTimeSeek`, `AnimationNodeSync`, `Tween`, `Tweener` and its five kinds, `Skeleton2D`, `Bone2D`, `SkeletonModificationStack2D`, `SkeletonModification2DTwoBoneIK`, `SkeletonModification2DLookAt`; the manual's animation and 2D sprite animation pages; Estella's sprite animation, animator (three pages), timeline (four pages), tweens, 2D rigs, spring bones, Spine and DragonBones pages.
- **Left out:** position, rotation, scale and blend shape tracks (3D only); root motion (3D only); `AnimationNodeAdd3`, `AnimationNodeSub2` (variants of the ones above); `AnimationNodeExtension` (native extensions); audio and animation tracks' editor details (editor layout only); compression of animations (for imported 3D); the other `SkeletonModification2D` classes: CCDIK, FABRIK, Jiggle, PhysicalBones, StackHolder (exotic, marked experimental); `AnimatedTexture` (deprecated, works badly); Estella's grip pose, foot planting and avatars (3D only); Spine's culling and licensing (runtime internals); `Polygon2D` (belongs to drawing).
