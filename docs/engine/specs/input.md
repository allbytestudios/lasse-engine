# INPUT: keys, mouse, touch and gamepads

How a game learns what the player does: named actions first, then the way an event travels, then each device.

## Actions

| # | Spec | Source | Lasse |
|---|---|---|---|
| INPUT-001 | An action is a name with any number of keys, mouse buttons, gamepad buttons and stick directions behind it. Scripts ask for `jump`, never for a key. | `M:tutorials/inputs/inputevent.rst:208`, `C:InputMap` | yes |
| INPUT-002 | Actions are made in the project settings (Input Map) or in code with `InputMap.add_action` and `action_add_event`. | `C:InputMap.add_action`, `C:InputMap.action_add_event`, `M:tutorials/inputs/input_examples.rst:157` | partly: in code, when the game starts; no screen in the editor |
| INPUT-003 | New projects already have actions for menus, such as `ui_accept`, `ui_cancel` and `ui_left`. | `M:tutorials/inputs/input_examples.rst:165`, `C:ProjectSettings.input/ui_accept` | partly: walking and using something, in `showGame` |
| INPUT-004 | `Input.is_action_pressed(action)` is true as long as at least one of its keys or buttons is down. | `C:Input.is_action_pressed` | yes: `keys.isDown` |
| INPUT-005 | `Input.is_action_just_pressed(action)` is true only in the frame, or physics step, in which it went down. | `C:Input.is_action_just_pressed` | partly: a `press` event; it can't be asked |
| INPUT-006 | It is also true if the key was let go again in that same frame, so a quick tap is never missed. The key may then not be down any more. | `C:Input.is_action_just_pressed`, `C:ProjectSettings.input_devices/compatibility/legacy_just_pressed_behavior` | partly: `press` comes, but `isDown` misses a tap between two steps |
| INPUT-007 | `Input.is_action_just_released(action)` does the same for letting go. | `C:Input.is_action_just_released` | no: no event or question for letting go |
| INPUT-008 | The "just" questions are answered per frame in `_process` and per step in `_physics_process`. Each place sees a press once. | `S:core/input/input.cpp:411`, `C:Input.is_action_just_pressed` | no |
| INPUT-009 | For the steps, a press belongs to exactly one: the next one. With no step in this frame it waits for it; with several steps only the first gets it. Letting go works the same way. Estella does this too. | `S:core/input/input.cpp:972`, `S:core/input/input.cpp:975`, `S:core/input/input.cpp:980`, `E:docs/astro/src/content/docs/scripting/input/overview.mdx:71`, `E:sdk/src/input/input.ts:148` | no: `press` comes when the browser reports it, outside the steps |
| INPUT-010 | With one key of an action held, pressing a second key of it gives no new "just pressed". The action ends only when all its keys are up. Both engines do this. | `S:core/input/input.cpp:973`, `S:core/input/input.cpp:978`, `S:core/input/input.cpp:1502`, `E:sdk/src/input/inputMap.ts:365` | differs: each key gives its own `press`; the end is the same |
| INPUT-011 | The keys, buttons and sticks of all devices count together: the strongest one gives the strength. | `S:core/input/input.cpp:1499`, `S:core/input/input.cpp:1503` | partly: all of them count, without strengths |
| INPUT-012 | An action can have at most 32 events. One beyond that gives an error when it is used. | `S:core/input/input.h:47`, `S:core/input/input.cpp:951` | differs: no limit |
| INPUT-013 | Asking for an action that doesn't exist gives an error that suggests the closest name, and the answer is "not pressed". | `S:core/input/input.cpp:378`, `S:core/input/input_map.cpp:63` | yes: a wrong name is a type error |
| INPUT-014 | Inside `_input` the event itself is asked (`event.is_action_pressed`), not `Input`: several events can come in one frame, and `Input` gives the same answer for all of them. | `C:Input.is_action_just_pressed`, `C:Input.is_action_just_pressed_by_event` | no |
| INPUT-015 | `get_action_strength` gives 0 to 1. For a stick or trigger it starts at 0 at the edge of the dead zone and reaches 1 at the end. For a key it is 0 or 1. | `S:core/input/input_event.cpp:1144`, `C:Input.get_action_strength` | no |
| INPUT-016 | `get_action_raw_strength` leaves the dead zone out: it gives the stick's own value, also below the edge. | `S:core/input/input_event.cpp:1152`, `C:Input.get_action_raw_strength` | no |
| INPUT-017 | `get_axis(negative, positive)` is one strength minus the other, from −1 to 1. Both pressed gives 0. | `C:Input.get_axis` | partly: `heldDirection`, for walking with keys |
| INPUT-018 | `get_vector(left, right, up, down)` gives a direction with a length of at most 1, so walking diagonally isn't faster. | `S:core/input/input.cpp:566`, `C:Input.get_vector` | partly: `Walk` corrects the diagonal; `heldDirection` doesn't |
| INPUT-019 | It takes the raw values. At or below the dead zone the result is zero. Between there and 1 the length is stretched, so it starts at 0: with a dead zone of 0.2, a stick at 0.6 gives a length of 0.5. | `S:core/input/input.cpp:550`, `S:core/input/input.cpp:564`, `S:core/input/input.cpp:570` | no |
| INPUT-020 | Its dead zone is a circle, not a square: by default the average of the four actions' dead zones. | `S:core/input/input.cpp:555`, `M:tutorials/inputs/controllers_gamepads_joysticks.rst:63` | no |
| INPUT-021 | Every action has a dead zone, 0.2 by default, whether it is made in the settings or in code. The built-in `ui_` actions have 0.5. (The manual still gives 0.5 for all.) | `S:core/input/input_map.h:55`, `S:core/input/input_map.h:57`, `S:core/input/input_map.cpp:43`, `S:core/input/input_map.cpp:320`, `M:tutorials/inputs/controllers_gamepads_joysticks.rst:202` | no |
| INPUT-022 | A stick counts as pressed at the dead zone itself and above it. It must point the way the action asks for; the opposite way counts as not pressed. | `S:core/input/input_event.cpp:1134`, `S:core/input/input_event.cpp:1135` | no |
| INPUT-023 | Extra modifier keys are ignored by default: `Shift+W` also counts for an action with `W`. With `exact_match` it doesn't. | `S:core/input/input_event.cpp:583`, `C:Input.is_action_pressed` | differs: Shift is ignored; a key with Ctrl, Alt or Cmd never counts |
| INPUT-024 | Modifiers aren't looked at when a key is let go. So `Ctrl+S` ends when S goes up, also if Ctrl went up first, and nothing gets stuck. | `S:core/input/input_event.cpp:582` | yes: letting go only looks at the key |
| INPUT-025 | `Input.action_press(action, strength)` presses an action from code, with a strength of 0 to 1. No `_input` event comes of it. `Input.parse_input_event(event)` does send a real event. | `S:core/input/input.cpp:1137`, `C:Input.action_press`, `C:Input.parse_input_event` | no |
| INPUT-026 | It stays pressed until `action_release`, or until a real key of the same action is let go. | `S:core/input/input.cpp:1141`, `S:core/input/input.cpp:965` | no |
| INPUT-027 | `Input` always gives the true state of the keys. It is brought up to date before the event is handed out, so marking the event as handled, for example in a menu, makes no difference to it. | `S:core/input/input.cpp:959`, `S:core/input/input.cpp:987`, `C:Input` | differs: `world.keys` says nothing is pressed while a room changes |
| INPUT-028 | `is_anything_pressed()` is meant for "press any key". | `C:Input.is_anything_pressed` | no |

**Easy to get wrong**
- Moving with `is_action_just_pressed` moves one step only; jumping with `is_action_pressed` jumps again and again (INPUT-004, INPUT-005).
- A menu that handles an event doesn't stop a character that asks `Input` (INPUT-027). The game has to be paused, or the character has to use `_unhandled_input`.
- Two separate strengths joined into a direction are too long diagonally and have a square dead zone (INPUT-018, INPUT-020).
- Checking the dead zone on the stretched value, or stretching twice (INPUT-015, INPUT-019).
- Expecting a "just pressed" for every key, for example when two keys mean "jump" and one is still held (INPUT-010).

## The way of an event

| # | Spec | Source | Lasse |
|---|---|---|---|
| INPUT-029 | An event goes through these, in this order: `_input`; the interface (`_gui_input`); `_shortcut_input`; `_unhandled_key_input`; `_unhandled_input`; objects in the world under the pointer. | `S:scene/main/viewport.cpp:3512`, `S:scene/main/viewport.cpp:3517`, `S:scene/main/viewport.cpp:3562`, `S:scene/main/viewport.cpp:3568`, `S:scene/main/viewport.cpp:3574`, `S:scene/main/viewport.cpp:3585` | no: only a `press` event for keys and a `tap` for the pointer |
| INPUT-030 | In a browser, Godot collects keys and hands them out at the start of the next frame. Clicks and touches go through at once, while the browser's own event is still running. | `S:platform/web/display_server_web.cpp:214`, `S:platform/web/display_server_web.cpp:1463`, `S:platform/web/display_server_web.cpp:302`, `S:platform/web/display_server_web.cpp:770` | differs: `press` and `tap` both come at once |
| INPUT-031 | Each frame first hands out the keys, then what else was collected, such as mouse movement, and only then looks at the gamepads. | `S:platform/web/display_server_web.cpp:1463`, `S:platform/web/display_server_web.cpp:1464`, `S:platform/web/display_server_web.cpp:1468` | no |
| INPUT-032 | A view whose input is switched off hands out nothing at all. | `S:scene/main/viewport.cpp:3469` | no |
| INPUT-033 | `get_viewport().set_input_as_handled()` ends the way at that point. Even the other nodes in the same stage don't get the event any more. | `S:scene/main/scene_tree.cpp:1436`, `C:Viewport.set_input_as_handled` | no: all listeners get every event |
| INPUT-034 | Within a stage the nodes are asked from the bottom of the tree to the top: children before parents, later ones before earlier ones. | `M:tutorials/inputs/inputevent.rst:123`, `S:scene/main/scene_tree.cpp:1435` | no |
| INPUT-035 | Nodes that are paused get no events. | `S:scene/main/scene_tree.cpp:1445` | no |
| INPUT-036 | A node gets events as soon as its script has the function. `set_process_input(false)` and its relatives switch that off. | `C:Node.set_process_input`, `C:Node.set_process_unhandled_input` | no |
| INPUT-037 | Games are advised to use `_unhandled_input`, so that a click on a button isn't also a shot. | `C:Node._unhandled_input` | no |
| INPUT-038 | `_shortcut_input` only gets keys, gamepad buttons and shortcuts. `_unhandled_key_input` only gets keys. | `S:scene/main/viewport.cpp:3560`, `S:scene/main/viewport.cpp:3566` | no |
| INPUT-039 | A click goes to the topmost control at that place. Its `mouse_filter` decides: stop (it ends here), pass (its parent is next, if it wasn't handled), ignore (as if the control weren't there). | `S:scene/main/viewport.cpp:1739`, `C:Control.MOUSE_FILTER_PASS`, `C:Control.MOUSE_FILTER_IGNORE` | no |
| INPUT-040 | Keys go only to the control with the focus, not to its parents. | `M:tutorials/inputs/inputevent.rst:136`, `S:scene/main/viewport.cpp:2290` | no |
| INPUT-041 | The wheel goes on to the parent even with "stop", unless `mouse_force_pass_scroll_events` is off. | `S:scene/main/viewport.cpp:1739`, `C:Control.mouse_force_pass_scroll_events` | no |
| INPUT-042 | The control where the mouse button went down gets everything until it is let go, also outside its edges. The same goes for each finger. | `S:scene/main/viewport.cpp:1916`, `S:scene/main/viewport.cpp:2195`, `S:scene/main/viewport.cpp:2205` | no |
| INPUT-043 | A click with the left button gives the focus to the control, or to its nearest parent that can have it. | `S:scene/main/viewport.cpp:1949` | no |
| INPUT-044 | `Viewport.push_input(event)` sends an event along the whole way by hand. | `C:Viewport.push_input`, `S:scene/main/viewport.cpp:3464` | no |
| INPUT-045 | A `Shortcut` is a list of events that all do the same, such as `Ctrl+S`. A control's shortcut can be limited to when a certain part of the interface has the focus. | `C:Shortcut`, `S:scene/main/scene_tree.cpp:1462` | no |

## Clicking on things in the world

| # | Spec | Source | Lasse |
|---|---|---|---|
| INPUT-046 | An `Area2D` or a body with `input_pickable` (on by default) and at least one layer gets `mouse_entered`, `mouse_exited` and `input_event`. | `C:CollisionObject2D.input_pickable`, `C:CollisionObject2D.input_event` | no |
| INPUT-047 | `physics_object_picking` must be on for the view. It is on for the main view and off for others. | `C:ProjectSettings.physics/common/enable_object_picking`, `C:Viewport.physics_object_picking` | no |
| INPUT-048 | By default everything under the pointer gets the event, in no fixed order. `physics_object_picking_sort` puts the frontmost first, and `physics_object_picking_first_only` sends it to one object only. | `C:Viewport.physics_object_picking_sort`, `C:Viewport.physics_object_picking_first_only` | no |
| INPUT-049 | At most 64 objects are found at one place. | `S:scene/main/viewport.cpp:898`, `C:Viewport.physics_object_picking` | no |
| INPUT-050 | Picking is done in the next physics step, not at the moment of the click. | `S:scene/main/scene_tree.cpp:641`, `S:scene/main/viewport.cpp:3585` | no |
| INPUT-051 | Something that moves under a mouse that lies still is noticed: every step makes up a movement of the mouse for it. | `S:scene/main/viewport.cpp:810` | no |
| INPUT-052 | The mouse over a control doesn't count as over the objects behind it. | `S:scene/main/viewport.cpp:795` | no |
| INPUT-053 | Going from one shape to another of the same object gives no new `mouse_entered`; `mouse_shape_entered` does tell. | `C:CollisionObject2D.mouse_entered`, `C:CollisionObject2D.mouse_shape_entered` | no |
| INPUT-054 | When the page or window loses the focus, everything under the mouse gets `mouse_exited`. | `S:scene/main/viewport.cpp:732` | no |

## Keyboard

| # | Spec | Source | Lasse |
|---|---|---|---|
| INPUT-055 | A key has a place (`physical_keycode`), a letter in the current layout (`keycode`), and what is printed on it (`key_label`). Games use the place, so WASD stays together on every keyboard. | `C:InputEventKey.physical_keycode`, `C:InputEventKey.keycode`, `C:InputEventKey.key_label` | yes: `KeyboardEvent.code` |
| INPUT-056 | On screen ("press W") the label belongs, not the place. | `C:InputEventKey.key_label` | no |
| INPUT-057 | Shortcuts such as `Ctrl+S` use the letter, not the place. | `C:InputEventKey.keycode`, `C:Input.is_key_pressed` | no |
| INPUT-058 | A key that is held sends repeated events with `echo`: after about half a second, about 20 each second. The system decides this, so a game shouldn't count on it. | `C:InputEventKey.echo` | yes: repeats are ignored |
| INPUT-059 | `event.is_action_pressed(action)` ignores repeats unless `allow_echo` is given. | `C:InputEvent.is_action_pressed` | yes |
| INPUT-060 | `location` tells the left Shift, Alt or Ctrl from the right one. | `C:InputEventKey.location` | partly: the names of keys do (`ShiftLeft`) |
| INPUT-061 | An action can ask for only the left or the right one of such a key. Without that both count. | `S:core/input/input_event.cpp:573` | yes: each has its own code |
| INPUT-062 | `command_or_control_autoremap` makes a shortcut use Cmd on a Mac and Ctrl elsewhere. | `C:InputEventWithModifiers.command_or_control_autoremap` | no |
| INPUT-063 | Text comes from `unicode`, not from keys: accents and other scripts need several keys for one letter. | `C:InputEventKey.unicode` | no |
| INPUT-064 | Many keyboards can't report some sets of three or more keys at once. Default keys should be chosen with that in mind. | `M:tutorials/inputs/input_examples.rst:225` | no |
| INPUT-065 | Arrow keys and the space bar also scroll a page, so a game in a page must stop that for the keys it uses. Estella stops it for certain keys only; Godot stops everything the browser does with a key. | `E:sdk/src/platform/web.ts:246`, `S:platform/web/js/libs/library_godot_input.js:512` | yes: `preventDefault` for its own keys |
| INPUT-066 | Keys typed into a field, on a button or on a link of the page around the game aren't input for the game. Estella checks where the key was typed. Godot only listens on its canvas. | `E:sdk/src/platform/web.ts:241`, `S:platform/web/js/libs/library_godot_input.js:617` | no: the listener on `window` also takes them, so WASD can't be typed in a field beside a running game |
| INPUT-067 | Keys pressed while composing a letter (such as in Japanese) are left alone. | `E:sdk/src/platform/web.ts:243` | no |

## Losing the focus

| # | Spec | Source | Lasse |
|---|---|---|---|
| INPUT-068 | When the page loses the focus, all keys count as let go. Otherwise a character keeps walking: the browser never sends the release. Estella does this for mouse buttons and for a hidden tab too. | `S:platform/web/display_server_web.cpp:837`, `S:core/input/input.cpp:1316`, `E:sdk/src/platform/web.ts:252`, `E:sdk/src/platform/web.ts:261` | yes: for `blur`; a hidden tab isn't looked at separately |
| INPUT-069 | Godot lets go of gamepad buttons, sticks and actions as well. No event is sent, but `is_action_just_released` becomes true. | `S:core/input/input.cpp:1319`, `S:core/input/input.cpp:1324`, `S:core/input/input.cpp:1151` | differs: nothing tells of it |
| INPUT-070 | A key that is still held when the focus comes back presses its action again in Godot, as soon as the keyboard repeats it: `Input` counts repeats too. | `S:core/input/input.cpp:954`, `S:platform/web/display_server_web.cpp:202` | no: it has to be pressed again |
| INPUT-071 | In Estella this letting go is no action: no `released` comes, so a charged shot isn't fired by it. | `E:sdk/src/input/inputMap.ts:366` | yes: there is no event |
| INPUT-072 | `NOTIFICATION_APPLICATION_FOCUS_OUT` tells every node that the game lost the focus. Godot implements it for desktop and mobile, and doesn't name the web. | `C:Node.NOTIFICATION_APPLICATION_FOCUS_OUT` | no |
| INPUT-073 | Estella listens for keys on the whole page, so nobody has to click the game before the keys work. Godot listens on the canvas; a click or touch on it gives it the focus. | `E:sdk/src/platform/web.ts:343`, `S:platform/web/js/libs/library_godot_input.js:617`, `S:platform/web/js/libs/library_godot_input.js:562`, `S:platform/web/js/libs/library_godot_input.js:584` | yes: on `window` |

## Mouse

| # | Spec | Source | Lasse |
|---|---|---|---|
| INPUT-074 | `InputEventMouseButton` comes when a button goes down and when it goes up, with `position`, `button_index` and `double_click`. | `C:InputEventMouseButton.double_click`, `C:InputEventMouseButton.button_index` | partly: `tap`, for a whole click with the main button |
| INPUT-075 | In a browser Godot counts a second click as double within 400 ms and 5 pixels of the first, with the same button. A third click starts anew. | `S:platform/web/display_server_web.cpp:268`, `S:platform/web/display_server_web.cpp:267`, `S:platform/web/display_server_web.cpp:270` | no |
| INPUT-076 | The wheel counts as buttons (up, down, left, right). Each turn is a press and a release at once. `factor` tells how far it was turned, where the system says so. | `S:platform/web/display_server_web.cpp:711`, `M:tutorials/inputs/input_examples.rst:289`, `C:InputEventMouseButton.factor` | no |
| INPUT-077 | A browser gives the wheel in pixels, lines or pages. Estella makes pixels of it: 16 for a line, the window's height for a page. Godot's `factor` is 0.03 per pixel, 0.3 per line and 1 per page. | `E:sdk/src/platform/web.ts:319`, `E:sdk/src/platform/web.ts:39`, `S:platform/web/display_server_web.cpp:674` | no |
| INPUT-078 | When the wheel turns both ways at once, Godot takes only up and down. | `S:platform/web/display_server_web.cpp:691` | no |
| INPUT-079 | `InputEventMouseMotion` has `position`, `relative` (since the last event) and `velocity`. It can also come without the mouse having moved. | `C:InputEventMouseMotion.relative`, `C:InputEventMouseMotion` | no |
| INPUT-080 | Movements in one frame are joined into one event (`use_accumulated_input`, on by default), as long as the held buttons and Shift, Ctrl and Alt stay the same. For drawing lines that is switched off. | `S:core/input/input.cpp:1263`, `S:core/input/input_event.cpp:1037`, `S:core/input/input_event.cpp:1041`, `C:Input.use_accumulated_input` | no |
| INPUT-081 | Any other event goes in the same row, so a click between two movements stays between them. | `S:core/input/input.cpp:1264`, `S:core/input/input.cpp:1284` | no |
| INPUT-082 | `Input.get_last_mouse_velocity()` is worked out only every 0.1 seconds. After 3 seconds without movement it starts again from 0. | `S:core/input/input.cpp:274`, `S:core/input/input.cpp:238`, `C:Input.get_last_mouse_velocity` | no |
| INPUT-083 | While a button is held, movement and release also count outside the game, so a drag doesn't get stuck. In both engines the press must have been on the game. | `E:sdk/src/platform/web.ts:273`, `E:sdk/src/platform/web.ts:346`, `S:platform/web/display_server_web.cpp:324`, `S:platform/web/display_server_web.cpp:292`, `S:platform/web/js/libs/library_godot_input.js:569` | no |
| INPUT-084 | The mouse can be visible, hidden, captured (hidden and kept in place), or kept inside the window. | `C:Input.mouse_mode` | no |
| INPUT-085 | In a browser, capturing the mouse and going fullscreen must be asked for within a click or key press of the player. Hiding the pointer needs none. | `E:docs/astro/src/content/docs/scripting/input/device.mdx:53`, `E:docs/astro/src/content/docs/scripting/input/device.mdx:67` | no |
| INPUT-086 | In Godot this has to happen inside `_input` or `_unhandled_input`. Asking `Input` in the next frame is too late. | `M:tutorials/export/exporting_for_web.rst:265` | no |
| INPUT-087 | While captured, `position` is the middle of the view, so `relative` or `screen_relative` is used. | `M:tutorials/inputs/mouse_and_input_coordinates.rst:72` | no |
| INPUT-088 | The pointer can be a picture with a `hotspot`. In a browser it is at most 128×128, and above 32×32 it only shows while it lies fully inside the page. | `C:Input.set_custom_mouse_cursor` | no |
| INPUT-089 | A pointer drawn by the game itself lags at least one frame behind. | `M:tutorials/inputs/custom_mouse_cursor.rst:15` | no |
| INPUT-090 | A browser doesn't let a game move the mouse: `warp_mouse` does nothing there. | `C:Input.warp_mouse` | no |

## Places on the screen

| # | Spec | Source | Lasse |
|---|---|---|---|
| INPUT-091 | The `position` of an event in `_input` is in the view's own pixels, whatever size the game is shown at. | `C:InputEventMouse.position`, `M:tutorials/inputs/mouse_and_input_coordinates.rst:23` | yes: `tap` |
| INPUT-092 | That isn't yet a place in the world: the camera is not counted in. `get_global_mouse_position()` does count it in. | `C:CanvasItem.get_global_mouse_position`, `C:InputEventMouse.position` | no: `tap` doesn't know the camera |
| INPUT-093 | `make_input_local(event)` gives the event as seen from one node, with its place, turn and scale. | `C:CanvasItem.make_input_local` | no |
| INPUT-094 | In `_gui_input` the position is measured from the control's corner. | `C:InputEventMouse.position` | no |
| INPUT-095 | Estella keeps the pointer's place in the world ready (`worldMouseX`), and `isPointerOverUI()` tells whether a control is in between. | `E:docs/astro/src/content/docs/scripting/input/overview.mdx:46`, `E:docs/astro/src/content/docs/scripting/input/overview.mdx:66` | no |

## Touch

| # | Spec | Source | Lasse |
|---|---|---|---|
| INPUT-096 | `InputEventScreenTouch` comes when a finger goes down and up, `InputEventScreenDrag` when it moves. `index` tells the fingers apart. | `C:InputEventScreenTouch.index`, `C:InputEventScreenDrag.index` | no: only a tap |
| INPUT-097 | Touch also gives mouse events by default (`emulate_mouse_from_touch`), so a game made for the mouse works on a phone. Only one finger does this: the first one, until it is lifted. | `S:core/input/input.cpp:849`, `S:core/input/input.cpp:852`, `C:ProjectSettings.input_devices/pointing/emulate_mouse_from_touch` | yes: `tap` covers both |
| INPUT-098 | `emulate_touch_from_mouse` (off by default) does the opposite, for testing, with the left button only. | `S:core/input/input.cpp:791`, `C:ProjectSettings.input_devices/pointing/emulate_touch_from_mouse` | no |
| INPUT-099 | Whoever listens to both gets one touch twice: first the made-up mouse event, then the touch. The made-up one has the device number `DEVICE_ID_EMULATION`. | `S:core/input/input.cpp:884`, `S:core/input/input.cpp:987`, `C:InputEvent.DEVICE_ID_EMULATION` | no |
| INPUT-100 | When the game gets the focus again while that made-up button is still down, Godot lets it go. | `S:scene/main/scene_tree.cpp:897`, `S:core/input/input.cpp:1171` | no |
| INPUT-101 | A touch can be cancelled by the system (`canceled`). It ends, but it isn't a tap. In a browser Godot doesn't pass this on: the touch just ends, like any other. | `C:InputEventScreenTouch.canceled`, `E:docs/astro/src/content/docs/scripting/input/overview.mdx:99`, `S:platform/web/js/libs/library_godot_input.js:602` | yes: the browser then sends no click |
| INPUT-102 | The page must not scroll or zoom while a finger is on the game. Estella stops this for all touches on its canvas. | `E:sdk/src/platform/web.ts:301`, `E:sdk/src/platform/web.ts:358` | no: a drag over the game scrolls the page |
| INPUT-103 | `TouchScreenButton` is a button in the game world for an action. Several can be held at once. It can be set to show on touch screens only, and to react to a finger that slides over it. | `C:TouchScreenButton.action`, `C:TouchScreenButton.visibility_mode`, `C:TouchScreenButton.passby_press` | no |
| INPUT-104 | Estella recognises a tap (under 0.3 seconds and 10 pixels), a long press (0.5 seconds), a swipe (50 pixels at 200 per second) and a pinch. | `E:docs/astro/src/content/docs/scripting/input/overview.mdx:125`, `E:sdk/src/input/gesture.ts:8` | no |
| INPUT-105 | Estella's `VirtualJoystick` stays in place or appears under the finger. Radius 50 pixels, dead zone 0.15. Its strength grows evenly from the edge of the dead zone to 1 at the rim. | `E:docs/astro/src/content/docs/ui/widgets.mdx:533`, `E:sdk/src/ui/behavior/virtual-controls.ts:45` | no |
| INPUT-106 | On-screen controls feed the same actions as keys, so the game's code doesn't change. | `E:docs/astro/src/content/docs/scripting/input/input-map.mdx:61` | no |
| INPUT-107 | `setMultiTouch(false)` lets only the first finger count, until it is lifted. | `E:docs/astro/src/content/docs/scripting/input/overview.mdx:145` | no |
| INPUT-108 | `Input.vibrate_handheld(milliseconds)` works in some browsers only, not in Safari or Firefox for Android, and the strength can't be set. Elsewhere it does nothing. | `C:Input.vibrate_handheld`, `S:platform/web/js/libs/library_godot_input.js:738` | no |

## Gamepads

| # | Spec | Source | Lasse |
|---|---|---|---|
| INPUT-109 | In a browser, gamepads work less well than elsewhere, and differently in each browser. | `M:tutorials/inputs/controllers_gamepads_joysticks.rst:380` | no |
| INPUT-110 | A browser doesn't show a gamepad to the page until one of its buttons is pressed. | `M:tutorials/export/exporting_for_web.rst:335` | no |
| INPUT-111 | Its buttons may be mixed up, depending on browser, system and gamepad. The browser gives too little information to correct that. | `M:tutorials/export/exporting_for_web.rst:335` | no |
| INPUT-112 | A browser sends no events for a gamepad's buttons: the page has to look in every frame and compare with the one before. | `E:sdk/src/input/input.ts:390`, `E:sdk/src/platform/web.ts:398` | yes |
| INPUT-113 | Looking is slow. Without a gamepad Estella looks only once in 60 frames, and at once when the browser reports one. Godot doesn't look at all until one is reported. | `E:sdk/src/platform/web.ts:381`, `E:sdk/src/platform/web.ts:74`, `S:platform/web/display_server_web.cpp:1466` | yes: it looks once the browser tells of one |
| INPUT-114 | Godot sends an event for a gamepad button only when it changes, though it looks in every frame. | `S:core/input/input.cpp:1338` | no |
| INPUT-115 | In a browser Godot reads at most 16 buttons and 10 axes of a gamepad. | `S:platform/web/js/libs/library_godot_input.js:681`, `S:platform/web/js/libs/library_godot_input.js:687` | no |
| INPUT-116 | A browser calls the two triggers buttons 6 and 7. Godot makes axes of them, but only for a gamepad with the standard layout. | `S:platform/web/display_server_web.cpp:983`, `S:platform/web/display_server_web.cpp:985` | no |
| INPUT-117 | A page inside another one can be refused access to gamepads. That must not stop the game: it counts as "no gamepads". | `E:sdk/src/platform/web.ts:400`, `S:platform/web/js/libs/library_godot_input.js:192` | yes |
| INPUT-118 | Buttons are named by their place (bottom, right, left, top), as makers print different letters on them. | `E:sdk/src/input/input.ts:30` | no |
| INPUT-119 | `InputEventJoypadButton` and `InputEventJoypadMotion` tell of each button and each axis (−1 to 1) by itself. `device` is the gamepad's number. | `C:InputEventJoypadMotion.axis_value`, `C:InputEventJoypadButton.button_index` | no |
| INPUT-120 | A stick never rests exactly at 0; 0.062 is normal. Without a dead zone the character creeps. | `M:tutorials/inputs/controllers_gamepads_joysticks.rst:187` | yes: a stick counts from 0.5, and until it is below 0.4 |
| INPUT-121 | Estella cuts each axis below 0.15 to 0. What is above isn't stretched, so the value jumps from 0 to 0.15. | `E:sdk/src/input/input.ts:489`, `E:sdk/src/input/input.ts:396` | no |
| INPUT-122 | A trigger counts as pressed from 0.5. | `E:sdk/src/input/input.ts:394` | no |
| INPUT-123 | A held button on a gamepad sends no repeats. A menu that goes on scrolling has to do that itself. | `M:tutorials/inputs/controllers_gamepads_joysticks.rst:211` | no |
| INPUT-124 | `joy_connection_changed(device, connected)` tells when one is plugged in or out. A game should pause when the player's gamepad goes away. | `C:Input.joy_connection_changed` | no |
| INPUT-125 | When a gamepad goes away, everything it held is let go, but `is_action_just_released` doesn't become true. | `S:core/input/input.cpp:637`, `S:core/input/input.cpp:638` | no |
| INPUT-126 | A gamepad that comes back starts without a history, so a held button counts as newly pressed. | `E:sdk/src/input/input.ts:531` | no |
| INPUT-127 | Gamepads also work while another window has the focus. A game has to ignore them then. | `M:tutorials/inputs/controllers_gamepads_joysticks.rst:225` | yes: they only count while the page has the focus |
| INPUT-128 | `start_joy_vibration(device, weak, strong, seconds)` shakes the gamepad; 0 seconds goes on without end. Players should be able to switch it off. | `C:Input.start_joy_vibration`, `M:tutorials/inputs/controllers_gamepads_joysticks.rst:169` | no |

## Changing the keys

| # | Spec | Source | Lasse |
|---|---|---|---|
| INPUT-129 | While playing, `InputMap.action_erase_events` and `action_add_event` change what an action listens to. Changes aren't saved: the game does that itself. | `C:InputMap.action_erase_events`, `M:tutorials/inputs/inputevent.rst:259` | no: the keys are fixed when the game starts |
| INPUT-130 | Taking away the events of an action that is held lets go of it first. | `S:core/input/input_map.cpp:232` | no |
| INPUT-131 | Adding the same event twice changes nothing. | `S:core/input/input_map.cpp:202` | no |
| INPUT-132 | `InputMap.load_from_project_settings()` goes back to the default keys. | `C:InputMap.load_from_project_settings` | no |
| INPUT-133 | Estella has it built in: `rebind(action)` waits for the next key or gamepad button and takes it, `save` and `load` keep it. | `E:docs/astro/src/content/docs/scripting/input/input-map.mdx:106`, `E:docs/astro/src/content/docs/scripting/input/input-map.mdx:116` | no |
| INPUT-134 | While waiting, mouse buttons don't count unless asked for, or the click on "change" would be taken itself. Sticks are never taken. | `E:docs/astro/src/content/docs/scripting/input/input-map.mdx:122` | no |
| INPUT-135 | `cancelListen()` ends the waiting with nothing changed. Starting again also ends the one before. | `E:sdk/src/input/inputMap.ts:454`, `E:sdk/src/input/inputMap.ts:444` | no |
| INPUT-136 | Saved keys for an action that no longer exists are skipped when loading. | `E:sdk/src/input/inputMap.ts:425` | no |
| INPUT-137 | Nothing warns when one key is used for two actions; both then react. | `E:sdk/src/input/inputMap.ts:448`, `C:InputMap.event_is_action` | yes: both react |

## Estella's actions and steps

| # | Spec | Source | Lasse |
|---|---|---|---|
| INPUT-138 | An action is a button (the strongest of its keys counts), an axis (they are added up, −1 to 1) or a direction (added up, length at most 1). | `E:docs/astro/src/content/docs/scripting/input/input-map.mdx:44` | partly: buttons, by `isDown` |
| INPUT-139 | An action is "down" from a strength of 0.5. | `E:docs/astro/src/content/docs/scripting/input/input-map.mdx:37`, `E:sdk/src/input/inputMap.ts:156` | no |
| INPUT-140 | This isn't so for gamepad buttons, which are looked at per frame. | `E:docs/astro/src/content/docs/scripting/input/overview.mdx:85` | no |
| INPUT-141 | Remembering a press for a short time (a jump just before landing) is done for animation states, with a `buffer` on a trigger. For the rest a game keeps its own timer, in both engines. | `E:docs/astro/src/content/docs/animation/animator-events.mdx:106` | no |
| INPUT-142 | Raw events pass three stages: editor, interface, game. Each can take an event, which then doesn't exist for those after it, also not for "is this key held". | `E:docs/astro/src/content/docs/scripting/input/routing.mdx:9`, `E:docs/astro/src/content/docs/scripting/input/routing.mdx:15` | no |
| INPUT-143 | A release that the interface takes ends the hold without giving the game a `released`. | `E:sdk/src/input/input.ts:698` | no |
| INPUT-144 | The place of the pointer is always kept up to date, also when the interface takes the movement. | `E:sdk/src/input/input.ts:708` | no |
| INPUT-145 | Phones can be asked for motion (tilting), with permission within a tap and only over HTTPS. Units: m/s² and radians per second. | `E:docs/astro/src/content/docs/scripting/input/device.mdx:41`, `E:docs/astro/src/content/docs/scripting/input/device.mdx:53` | no |
| INPUT-146 | `keepScreenOn(true)` keeps the screen on, also needed for gamepad games, since a gamepad doesn't count as activity for the system. | `E:docs/astro/src/content/docs/scripting/input/device.mdx:55`, `M:tutorials/inputs/controllers_gamepads_joysticks.rst:274` | no |

**Easy to get wrong**
- Listening to events for things that go on (walking), or asking for state for things that happen once (opening a chest) (INPUT-004, INPUT-005).
- Building "just pressed" per frame and reading it in a fixed step: at 30 frames per second a press then counts twice, at 144 it is missed. Both engines count it for the steps separately (INPUT-009).
- Keys that stay held after switching tabs (INPUT-068).
- A click on a button that also makes the character walk (INPUT-037, INPUT-039).
- A control over the whole screen, such as an invisible background, with `mouse_filter` stop: no click reaches the world (INPUT-039).
- Using the pointer's place as a place in the world as soon as there is a camera (INPUT-092).

**Godot and Estella differ**
- In Godot scripts are called with events, and can also ask. In Estella scripts only ask; there are no events for them.
- When the interface takes a key, Godot's `Input` still reports it as held (INPUT-027); in Estella it isn't (INPUT-142).
- Godot has the dead zone at each action (INPUT-021) and stretches what is above it (INPUT-015). Estella has one for all gamepads and doesn't stretch (INPUT-121).
- Losing the focus with a key held: Godot's action counts as just released (INPUT-069), Estella's doesn't (INPUT-071).
- Keys on a web page: Godot needs its canvas to have the focus, Estella doesn't (INPUT-073).
- Godot's stick to the right and key D are two events of `move_right`. In Estella one action holds the whole direction (INPUT-138).
- In Estella up is +y, also for sticks (E:docs/scripting/input/input-map.mdx, line 60). In Godot, as in Lasse, y grows downward.

## Covered

- **Catalogued:** `Input`, `InputMap`, `InputEvent`, `InputEventAction`, `InputEventKey`, `InputEventWithModifiers`, `InputEventMouse`, `InputEventMouseButton`, `InputEventMouseMotion`, `InputEventScreenTouch`, `InputEventScreenDrag`, `InputEventJoypadButton`, `InputEventJoypadMotion`, `Shortcut`, `TouchScreenButton`; the input parts of `Viewport`, `Node`, `CollisionObject2D`, `CanvasItem`, `Control` and `ProjectSettings`; the manual's pages on events, examples, coordinates, gamepads, the mouse pointer and (its input parts) exporting for the web; Estella's four input pages, its virtual joystick and button, and the code behind them; Godot's code for `Input`, `InputMap` and `InputEvent`, the order of events in `Viewport`, and its keyboard, mouse, touch and gamepad code for browsers.
- **Left out:** `InputEventMIDI` (music devices); `InputEventShortcut` (sent by the editor); `InputEventGesture`, `InputEventMagnifyGesture`, `InputEventPanGesture` (Android and macOS); pen pressure and tilt (exotic); accelerometer, gyroscope, magnetometer in Godot (not on the web); gamepad mappings and lights (native platforms); the manual's page on quitting (desktop and phones); focus between controls and drag and drop (belong to the interface).
