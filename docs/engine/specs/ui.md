# User interface, text and languages

Screens, menus, buttons and text on top of a game, and text in several languages. How to read this: `README.md`.

Prefixes: `UI` placing, input, focus and looks, `WIDGET` ready-made parts, `TEXT` text and fonts, `LANG` translations.

Godot calls every part of a screen a `Control`. The order of clicks, focus and dragging comes from the source code of the viewport, and the order of signals inside the widgets from the source code of each widget.
Lasse has no user interface inside a game yet: only a label of one line that code can draw, and a way to cover the screen with one colour. Its own editor and studio are web pages.

# UI: placing, input, focus and looks

## Anchors and offsets

| # | Spec | Source | Lasse |
|---|---|---|---|
| UI-001 | Each side of a control has an anchor from 0.0 to 1.0: a place in its parent, where 0 is the left or top edge and 1 the right or bottom. All four are 0.0 by default. | `C:Control.anchor_left`, `C:Control.anchor_right`, `M:tutorials/ui/size_and_anchors.rst` | no |
| UI-002 | Each side also has an offset in pixels from its anchor, 0.0 by default. The side is at `anchor × parent size + offset`. | `C:Control.offset_left`, `M:tutorials/ui/size_and_anchors.rst` | no |
| UI-003 | A control whose parent isn't a control uses the viewport's rectangle for its anchors. | `C:Control.anchor_left` | no |
| UI-004 | With anchors 0 and 1 on opposite sides, a control grows and shrinks with its parent, and the offsets are its margins. | `M:tutorials/ui/size_and_anchors.rst` | no |
| UI-005 | There are 16 presets for the anchors, from `PRESET_TOP_LEFT` (0) to `PRESET_FULL_RECT` (15). `set_anchors_preset` changes the anchors only; `set_anchors_and_offsets_preset` also places the control. | `C:Control.set_anchors_preset`, `C:Control.set_anchors_and_offsets_preset` | no |
| UI-006 | `set_anchor` pushes the opposite anchor along when the two would cross (`push_opposite_anchor` is true by default). With false, the new value stops at the opposite anchor. | `C:Control.set_anchor` | no |
| UI-007 | `set_position` and `set_size` change the offsets. With `keep_offsets` they keep the offsets and change the anchors. | `C:Control.set_position`, `C:Control.set_size` | no |
| UI-008 | `grow_horizontal` and `grow_vertical` say to which side a control grows when its smallest size is larger than its anchors allow: to the end (right, down) by default, to the beginning, or both ways. | `C:Control.grow_horizontal`, `C:Control.grow_vertical` | no |
| UI-009 | A control turns and scales around `pivot_offset` (pixels) plus `pivot_offset_ratio` (a part of its size). Both are 0 by default, so around the top left corner. | `C:Control.pivot_offset`, `C:Control.pivot_offset_ratio` | no |
| UI-010 | `scale` enlarges what is already drawn. It isn't counted in the sharpness of fonts, so text drawn from pictures of letters gets blurred. | `C:Control.scale` | no |
| UI-011 | `get_global_rect` isn't right for a control that is turned: it ignores the rotation. | `C:Control.get_global_rect` | no |
| UI-012 | Controls are placed on whole pixels by default (`gui/common/snap_controls_to_pixels`). | `C:ProjectSettings.gui/common/snap_controls_to_pixels` | no |

## Smallest size

| # | Spec | Source | Lasse |
|---|---|---|---|
| UI-013 | A control is never smaller than the larger of `custom_minimum_size` (default 0, 0) and the smallest size of its contents, for width and height apart. Setting `size` below that gives that smallest size. | `C:Control.size`, `C:Control.custom_minimum_size`, `C:Control.get_combined_minimum_size` | no |
| UI-014 | A script can give its own control a smallest size with `_get_minimum_size`. It isn't called for kinds that work out their own, such as `Label`, `Button` and `PanelContainer`. | `C:Control._get_minimum_size` | no |
| UI-015 | After something changes that `_get_minimum_size` depends on, the script has to call `update_minimum_size`. The kinds that Godot has do it themselves. | `C:Control.update_minimum_size` | no |
| UI-016 | `reset_size` makes a control as small as it can be. | `C:Control.reset_size` | no |
| UI-017 | `minimum_size_changed` is sent when the smallest size changes, and `resized` when the size does. | `C:Control.minimum_size_changed`, `C:Control.resized` | no |

## Containers

| # | Spec | Source | Lasse |
|---|---|---|---|
| UI-018 | A container places its children itself. A position, size or anchor that is set by hand on a child is overwritten the next time it sorts them. | `M:tutorials/ui/gui_containers.rst`, `C:Container` | no |
| UI-019 | A container sorts by itself when something changes. `queue_sort` asks for it, and it then happens later, not at once. Before it comes `pre_sort_children`, after it `sort_children`. | `C:Container.queue_sort`, `C:Container.pre_sort_children`, `C:Container.sort_children` | no |
| UI-020 | A container of your own places its children with `fit_child_in_rect`. | `C:Container.fit_child_in_rect` | no |
| UI-021 | A child of a container gets its scale set back to (1, 1) when the scene starts, so it can be scaled only after a frame. | `C:Control.scale` | no |
| UI-022 | Size flags say what a child does with its room, for each direction: fill it (`SIZE_FILL`, the default), take a share of what is left (`SIZE_EXPAND`), or stay small at the beginning, middle or end. | `C:Control.size_flags_horizontal`, `C:Control.size_flags_vertical` | no |
| UI-023 | Children that expand share the space that is left by `size_flags_stretch_ratio`, 1.0 by default. Next to one with 1, one with 2 gets two thirds. | `C:Control.size_flags_stretch_ratio` | no |
| UI-024 | `HBoxContainer` and `VBoxContainer` put children in a row or a column, 4 px apart, from the beginning. `alignment` can centre them or put them at the end. | `C:BoxContainer.alignment`, `C:BoxContainer.separation` | no |
| UI-025 | `GridContainer` fills its rows from left to right. It has 1 column by default, and 4 px between cells both ways. | `C:GridContainer.columns`, `C:GridContainer.h_separation`, `C:GridContainer.v_separation` | no |
| UI-026 | `FlowContainer` goes on in the next line when the row is full, as words do, with 4 px between. `last_wrap_alignment` places a last line that isn't full, and `reverse_fill` fills from the other side. | `C:FlowContainer.last_wrap_alignment`, `C:FlowContainer.reverse_fill`, `C:FlowContainer.h_separation` | no |
| UI-027 | `MarginContainer` keeps room around its children. All four margins are 0 by default, and are theme values, not properties. | `C:MarginContainer.margin_left` | no |
| UI-028 | `CenterContainer` keeps children at their smallest size, in the middle. With `use_top_left`, their top left corner is in the middle. | `C:CenterContainer.use_top_left` | no |
| UI-029 | `AspectRatioContainer` keeps the shape of its children: `ratio` is width divided by height, 1.0 by default. It fits them inside by default, or follows the width, follows the height, or covers the whole room. | `C:AspectRatioContainer.ratio`, `C:AspectRatioContainer.stretch_mode` | no |
| UI-030 | `PanelContainer` draws a background and keeps its children within the margins of that style box. It blocks the mouse, other containers let it through to their parent. | `C:PanelContainer`, `C:PanelContainer.mouse_filter`, `C:Container.mouse_filter` | no |
| UI-031 | `SplitContainer` has a bar between children that can be dragged, 12 px wide by default. It can be `collapsed`, and tells about dragging with `drag_started`, `dragged` and `drag_ended`. | `C:SplitContainer.separation`, `C:SplitContainer.collapsed`, `C:SplitContainer.dragged` | no |
| UI-032 | `FoldableContainer` folds away its contents with a click on its title or `ui_accept`, and tells `folding_changed`. In a `FoldableGroup` only one is open at a time; unless `allow_folding_all`, one always stays open. | `C:FoldableContainer.folded`, `C:FoldableContainer.folding_changed`, `C:FoldableGroup.allow_folding_all` | no |

## Flex layout (Estella)

| # | Spec | Source | Lasse |
|---|---|---|---|
| UI-033 | Estella places its interface as CSS flexbox does. An element is `Relative` (in the flow) or `Absolute`, with sizes in design pixels, in percent of the parent's same direction, or `auto`. | `E:docs/astro/src/content/docs/ui/layout.mdx` | no |
| UI-034 | Defaults of an element: relative, shown, width and height `auto`, no smallest or largest size, grow 0, shrink 1, margins 0. | `E:docs/astro/src/content/docs/ui/layout.mdx` | no |
| UI-035 | Defaults of what holds elements: a row that doesn't wrap, from the start, stretched the other way, with gap 0 and padding 0. | `E:docs/astro/src/content/docs/ui/layout.mdx` | no |
| UI-036 | An absolute element with opposite sides set and size `auto` is stretched between them. | `E:docs/astro/src/content/docs/ui/layout.mdx` | no |
| UI-037 | An absolute element is centred only if both sides and both margins in that direction are `auto`. | `E:docs/astro/src/content/docs/ui/layout.mdx` | no |
| UI-038 | Display `None` takes an element and everything in it out of the layout, the drawing and the clicks; its neighbours move up. | `E:docs/astro/src/content/docs/ui/layout.mdx`, `E:docs/astro/src/content/docs/ui/masks.mdx` | no |
| UI-039 | Layout overwrites an element's position every frame, so code that moves it has to change its insets. | `E:docs/astro/src/content/docs/ui/layout.mdx` | no |
| UI-040 | Layout runs before the game's update, and again after it for what the game changed. | `E:docs/astro/src/content/docs/ui/layout.mdx` | no |

## The screen it is made for

| # | Spec | Source | Lasse |
|---|---|---|---|
| UI-041 | A `CanvasLayer` draws its contents on a layer of its own, which stays still when the camera moves. Its `layer` is 1 by default; the game world is 0. Setting `follow_viewport_enabled` makes it move along. | `C:CanvasLayer.layer`, `C:CanvasLayer.follow_viewport_enabled` | partly: only a cover of one colour stays still |
| UI-042 | A higher `z_index` never gets something above a higher canvas layer. Two layers with the same number have no fixed order. | `C:CanvasLayer.layer` | no |
| UI-043 | Estella's canvas has a design size, 1920×1080 by default, and `scaleMode` says how it fits another screen: by height (the default), by width, the larger, the smaller, or a mix of the two with `matchWidthOrHeight` (0.5). | `E:docs/astro/src/content/docs/ui/canvas.mdx` | partly: one fixed size, scaled to fit the page's width |
| UI-044 | A `SafeArea` element keeps its contents away from notches and round corners of a phone. | `E:docs/astro/src/content/docs/ui/widgets.mdx` | no |
| UI-045 | In Estella, a canvas under an object in the world is part of the world; a canvas without a parent is the screen. | `E:docs/astro/src/content/docs/ui/canvas.mdx`, `E:docs/astro/src/content/docs/ui/world-ui.mdx` | no |
| UI-046 | `UIWorldAnchor` keeps an element of the screen next to an object in the world, such as a name above a character. `clampToEdges` keeps it on the screen. | `E:docs/astro/src/content/docs/ui/world-ui.mdx` | no |

## Drawing order, hiding and clipping

| # | Spec | Source | Lasse |
|---|---|---|---|
| UI-047 | Later children are drawn on top of earlier ones, and all children on top of their parent. | `E:docs/astro/src/content/docs/ui/canvas.mdx`, `S:scene/main/viewport.cpp:1833` | partly: only for things in the world |
| UI-048 | `z_index` changes what is drawn on top, but not what gets the click: that keeps going by the order in the tree. | `C:Control` | no |
| UI-049 | `clip_contents` (false by default) hides what children draw outside their parent, and also stops clicks there. | `C:Control.clip_contents`, `S:scene/main/viewport.cpp:1832` | no |
| UI-050 | In Estella, clipping is a mask: a straight rectangle by default, or a shape cut from a picture. | `E:docs/astro/src/content/docs/ui/masks.mdx` | no |
| UI-051 | Something with opacity 0 can still be clicked. Something that ignores the pointer is still drawn. | `E:docs/astro/src/content/docs/ui/masks.mdx` | no |
| UI-052 | Estella multiplies opacity down the tree for each part. It doesn't fade a group as one picture, so overlapping parts show through each other. | `E:docs/astro/src/content/docs/ui/layout.mdx` | no |

## Which control gets the click

| # | Spec | Source | Lasse |
|---|---|---|---|
| UI-053 | `mouse_filter` has three settings. `STOP` (the default) takes the event and ends it. `PASS` takes it and gives it to the parent if it isn't handled. `IGNORE` doesn't take it at all. | `C:Control.mouse_filter` | no |
| UI-054 | The search starts with what is on top: the last control first, and children before their parent. The first one found under the pointer gets the event. | `S:scene/main/viewport.cpp:1796`, `S:scene/main/viewport.cpp:1833` | no |
| UI-055 | A control with `IGNORE` is never found, but its children can be. | `S:scene/main/viewport.cpp:1846` | no |
| UI-056 | Something that is hidden, or has a scale of 0, isn't found, nor is anything in it. | `S:scene/main/viewport.cpp:1820`, `S:scene/main/viewport.cpp:1826` | no |
| UI-057 | The event then goes up from parent to parent until one handles it, one has `STOP`, or one is a top-level control. Each gets the position in its own coordinates. | `S:scene/main/viewport.cpp:1739`, `S:scene/main/viewport.cpp:1755` | no |
| UI-058 | `STOP` doesn't stop the mouse wheel: with `mouse_force_pass_scroll_events` (true by default) that goes on to the parent, so a list scrolls while the pointer is on a button in it. | `C:Control.mouse_force_pass_scroll_events`, `S:scene/main/viewport.cpp:1739` | no |
| UI-059 | For one control, `_has_point` decides whether a place is in it. Without it, that is its rectangle. | `C:Control._has_point` | no |
| UI-060 | The control that got the press also gets all movement and the release, even when the pointer has left it, until every button is up. | `S:scene/main/viewport.cpp:1908`, `S:scene/main/viewport.cpp:1994` | partly: a `tap` on the whole canvas only |
| UI-061 | Each finger belongs to the control it began on, and its movements go there. | `S:scene/main/viewport.cpp:2189`, `S:scene/main/viewport.cpp:2237` | no |
| UI-062 | If a control is hidden or removed while it is pressed, it lets go of the mouse, the focus and the hover. | `S:scene/main/viewport.cpp:2525` | no |
| UI-063 | When a control loses the mouse in another way, it gets a release that never happened, so it doesn't stay pressed. | `S:scene/main/viewport.cpp:2727` | no |
| UI-064 | `mouse_behavior_recursive` switches off the mouse for a control with everything in it. | `C:Control.mouse_behavior_recursive` | no |
| UI-065 | All input comes in this order: `_input`, then controls, `_shortcut_input`, `_unhandled_key_input`, `_unhandled_input`, and last objects in the world. If `_input` handles an event, controls don't get it. | `S:scene/main/viewport.cpp:3510`, `S:scene/main/viewport.cpp:3515` | no |
| UI-066 | A game acts on the world in `_unhandled_input`, so that a click on a button doesn't also shoot. | `M:tutorials/inputs/inputevent.rst` | no |
| UI-067 | In Estella input goes to the editor, then the interface, then the game. `input.isPointerOverUI()` tells a game that the pointer is on the interface. | `E:docs/astro/src/content/docs/ui/interaction.mdx` | no |
| UI-068 | In Estella only elements with `Interactable` get events. `raycastTarget` false lets the pointer through; `blockRaycast` false lets an event go on to what is around it. | `E:docs/astro/src/content/docs/ui/interaction.mdx`, `E:sdk/src/ui/input/interaction.ts:74` | no |
| UI-069 | Estella's `click`, `press`, `release` and `pointer_move` go up to the parents; `hover`, `focus`, `change`, `submit` and dragging don't. `stopPropagation` ends the way up. | `E:docs/astro/src/content/docs/ui/interaction.mdx` | no |
| UI-070 | In Estella a click is a press and a release on the same element, and it comes after `release`. Letting go somewhere else gives a `release` only. | `E:sdk/src/ui/input/pointerBook.ts:186` | partly: the browser's own `click` on the canvas |
| UI-071 | When the browser takes a touch away, for example to scroll the page, Estella sends `press_cancel`, without a click. | `E:docs/astro/src/content/docs/ui/interaction.mdx`, `E:sdk/src/ui/input/pointerBook.ts:194` | no |
| UI-072 | A quick click that begins and ends between two frames still gives `justPressed` for one frame. | `E:sdk/src/ui/input/interaction.ts:329` | no |
| UI-073 | In Estella, a finger only hovers while it is down, and while there is any touch the mouse isn't used. | `E:sdk/src/ui/input/pointerBook.ts:56` | no |

## Hovering

| # | Spec | Source | Lasse |
|---|---|---|---|
| UI-074 | `mouse_entered` and `mouse_exited` also count the children: going from a control to its own child isn't leaving. | `C:Control.mouse_entered`, `C:Control.mouse_exited` | no |
| UI-075 | When the pointer moves, the ones it left hear so first, from the deepest up; then the new ones, from the top down. | `S:scene/main/viewport.cpp:2642` | no |
| UI-076 | A control with `STOP` ends the row of parents that hover together. One with `IGNORE` isn't in it. | `S:scene/main/viewport.cpp:2598` | no |
| UI-077 | Changing `mouse_filter` to `IGNORE` while the pointer is on it gives `mouse_exited`. | `C:Control.mouse_filter` | no |
| UI-078 | The mouse pointer's form comes from `mouse_default_cursor_shape`. If that is the arrow, the parents are asked, until one has another form or `STOP`. | `C:Control.mouse_default_cursor_shape`, `S:scene/main/viewport.cpp:2128` | no |

## Tooltips

| # | Spec | Source | Lasse |
|---|---|---|---|
| UI-079 | A tooltip shows when the pointer has been still for `gui/timers/tooltip_delay_sec`, 0.5 seconds, with no button pressed. Slowing the game down doesn't change that. | `C:ProjectSettings.gui/timers/tooltip_delay_sec`, `S:scene/main/viewport.cpp:2092`, `S:scene/main/viewport.cpp:2119` | no |
| UI-080 | Moving more than 5 px, or to another control, starts the waiting again. | `S:scene/main/viewport.cpp:2110` | no |
| UI-081 | A control without `tooltip_text` shows its parent's, unless it has `STOP`. | `C:Control.tooltip_text`, `S:scene/main/viewport.cpp:1534` | no |
| UI-082 | The tooltip is placed next to the pointer and moves to the other side at the edge of the screen. | `S:scene/main/viewport.cpp:1685` | no |
| UI-083 | `_make_custom_tooltip` can return a control to show instead. It has to be a new one each time, because it is removed afterward. Without one, the normal tooltip shows. | `C:Control._make_custom_tooltip` | no |
| UI-084 | A press closes a tooltip. So does `ui_cancel`, which then does nothing else. | `S:scene/main/viewport.cpp:1986`, `S:scene/main/viewport.cpp:2272` | no |
| UI-085 | Estella's tooltip also shows with keyboard focus (0.5 s) and when a finger is held (0.6 s). Moving the finger more than 8 px cancels it. It is at most 240 px wide. | `E:docs/astro/src/content/docs/ui/widgets.mdx` | no |

## Focus: keys and gamepads

| # | Spec | Source | Lasse |
|---|---|---|---|
| UI-086 | `focus_mode` says how a control can get the focus: not at all (the default for a plain control), by a click, or by clicks, keys and gamepad (`FOCUS_ALL`). Buttons and fields have `FOCUS_ALL`. | `C:Control.focus_mode`, `C:BaseButton.focus_mode` | no |
| UI-087 | One control in a viewport has the focus. The old one loses it before the new one gets it; then the viewport sends `gui_focus_changed` and the control `focus_entered`. | `S:scene/main/viewport.cpp:2709`, `S:scene/main/viewport.cpp:2715` | no |
| UI-088 | `gui_focus_changed` isn't sent when the focus just goes away. | `C:Viewport.gui_focus_changed` | no |
| UI-089 | Nothing has the focus when a screen opens. A menu for keys or a gamepad has to call `grab_focus` on something, best at the end of the frame. | `M:tutorials/ui/gui_navigation.rst`, `C:Control.grab_focus` | no |
| UI-090 | If nothing has the focus and someone presses a direction or Tab, the search starts from the first visible control. | `S:scene/main/viewport.cpp:2298` | no |
| UI-091 | A press on a control gives the focus to it, or to the nearest parent that can have it, before the control gets the press itself. | `S:scene/main/viewport.cpp:1949`, `S:scene/main/viewport.cpp:1978` | no |
| UI-092 | A press beside every control keeps the focus where it is, but doesn't show it any more. | `S:scene/main/viewport.cpp:1918` | no |
| UI-093 | Focus that comes from the mouse or a finger isn't drawn, except where text is typed. The first key press shows it instead of moving it on. | `C:ProjectSettings.gui/common/show_focus_state_on_pointer_event`, `S:scene/main/viewport.cpp:2399` | no |
| UI-094 | A direction goes to the `focus_neighbor` of that side. If none is set, Godot looks for the nearest control that way. | `C:Control.focus_neighbor_left`, `M:tutorials/ui/gui_navigation.rst` | no |
| UI-095 | A neighbour that is set but can't have the focus is passed over: its own neighbour on the same side is tried next. | `S:scene/gui/control.cpp:2655` | no |
| UI-096 | In a `ScrollContainer`, directions skip what is scrolled out of sight, unless `follow_focus` is on. | `S:scene/gui/control.cpp:2692` | no |
| UI-097 | Tab and Shift+Tab go to `focus_next` and `focus_previous`. If they aren't set, Godot goes through the tree. | `C:Control.focus_next`, `C:Control.focus_previous` | no |
| UI-098 | Holding a key goes on moving the focus. An analogue stick moves it once each time it is pushed. | `S:scene/main/viewport.cpp:2315`, `S:scene/main/viewport.cpp:2357` | no |
| UI-099 | The focused control gets the key first. Only a key that it doesn't handle moves the focus. | `S:scene/main/viewport.cpp:2290` | no |
| UI-100 | Hiding the focused control takes the focus away from it. | `S:scene/main/viewport.cpp:2284`, `S:scene/main/viewport.cpp:2525` | no |
| UI-101 | `focus_behavior_recursive` switches off focus for a control with everything in it, such as the menu behind a dialog. | `C:Control.focus_behavior_recursive` | no |
| UI-102 | The focus is drawn as an extra style box on top of the control's own. | `C:Button.focus` | no |
| UI-103 | In Estella, Tab goes through elements by `tabIndex` and starts again after the last. Enter and Space click the focused one, and Escape takes the focus away. | `E:docs/astro/src/content/docs/ui/interaction.mdx`, `E:sdk/src/ui/input/focus.ts:140` | no |
| UI-104 | Estella has no moving of the focus with a gamepad or by direction. | `E:docs/astro/src/content/docs/ui/interaction.mdx` | no |
| UI-105 | An open dialog in Estella keeps Tab inside it. | `E:docs/astro/src/content/docs/ui/interaction.mdx` | no |

## Dragging and dropping

| # | Spec | Source | Lasse |
|---|---|---|---|
| UI-106 | A drag begins when the pointer has moved more than `gui/common/drag_threshold` (10 px) from where it was pressed. | `C:ProjectSettings.gui/common/drag_threshold`, `S:scene/main/viewport.cpp:2027` | no |
| UI-107 | Then `_get_drag_data` is asked of the pressed control and its parents, with the place where the press began. The first that returns something decides what is dragged. | `C:Control._get_drag_data`, `S:scene/main/viewport.cpp:2034` | no |
| UI-108 | It is asked once for each press. A control that gives nothing isn't asked again until the next press. | `S:scene/main/viewport.cpp:2063` | no |
| UI-109 | When a drag begins, and when it ends, every node is told (`NOTIFICATION_DRAG_BEGIN`, `NOTIFICATION_DRAG_END`), so all places to drop can light up. | `C:Node.NOTIFICATION_DRAG_BEGIN`, `S:scene/main/viewport.cpp:2065` | no |
| UI-110 | While moving, `_can_drop_data` is asked of the control under the pointer and then of its parents. The mouse pointer shows whether it can be dropped. | `C:Control._can_drop_data`, `S:scene/main/viewport.cpp:2168` | no |
| UI-111 | On letting go, `_drop_data` is called if `_can_drop_data` agrees. The drop comes before the pressed control gets its release. | `C:Control._drop_data`, `S:scene/main/viewport.cpp:1863`, `S:scene/main/viewport.cpp:1988` | no |
| UI-112 | `set_drag_preview` shows a control at the pointer. It can't have a parent, and it is removed when the drag ends. It never blocks the drop. | `C:Control.set_drag_preview`, `S:scene/main/viewport.cpp:2485`, `S:scene/main/viewport.cpp:1855` | no |
| UI-113 | `ui_cancel`, or pressing the right mouse button, ends a drag without a drop. | `S:scene/main/viewport.cpp:2266`, `S:scene/main/viewport.cpp:1902` | no |
| UI-114 | `is_drag_successful` tells afterward whether something was dropped. | `C:Control.is_drag_successful` | no |
| UI-115 | A drag can also begin from code with `force_drag`. Its data can't be null. | `C:Control.force_drag`, `S:scene/main/viewport.cpp:2469` | no |
| UI-116 | `set_drag_forwarding` lets another object answer the three questions about dragging. | `C:Control.set_drag_forwarding` | no |
| UI-117 | Estella's `Draggable` moves the element itself. It begins at 5 screen pixels, can be locked to one direction, and can be kept between a smallest and largest place. | `E:docs/astro/src/content/docs/ui/interaction.mdx`, `E:sdk/src/ui/input/drag.ts:233` | no |
| UI-118 | In Estella, `drag_start` and the first `drag_move` come in the same frame. `drag_end` also comes when the touch is taken away or the element is switched off. | `E:sdk/src/ui/input/drag.ts:135`, `E:sdk/src/ui/input/drag.ts:292` | no |

## Theme

| # | Spec | Source | Lasse |
|---|---|---|---|
| UI-119 | A `Theme` holds six kinds of values for each kind of control: colours, whole numbers, fonts, font sizes, icons and style boxes. | `M:tutorials/ui/gui_skinning.rst`, `C:Theme` | no |
| UI-120 | A value is looked for in this order: an override on the control itself, the themes of the control and its parents from near to far, the project's theme, and Godot's default theme. | `S:scene/gui/control.cpp:3130`, `S:scene/theme/theme_owner.cpp:234`, `S:scene/theme/theme_db.cpp:276` | no |
| UI-121 | In each theme, the control's variation is tried first, then what that is based on, then its class, then the classes it inherits from. Only then comes the next theme: a near theme that knows just the class wins from a far one that knows the variation. | `S:scene/theme/theme_owner.cpp:236`, `S:scene/resources/theme.cpp:1404` | no |
| UI-122 | What a variation is based on is read from one theme only: the nearest that knows the variation. It isn't put together from several themes. | `S:scene/theme/theme_owner.cpp:201` | no |
| UI-123 | A theme with a default font has an answer for every font, so the search stops there: a font that a farther theme has for buttons is never reached. The same goes for the default font size. | `S:scene/resources/theme.cpp:551`, `S:scene/resources/theme.cpp:1017`, `S:scene/resources/theme.cpp:1023` | no |
| UI-124 | A variation that a theme defines without a font takes the font of its base, and only then the theme's default font. | `S:scene/resources/theme.cpp:1019` | no |
| UI-125 | The way up stops at a parent that isn't a control or a window: themes above it have no effect. | `M:tutorials/ui/gui_skinning.rst` | no |
| UI-126 | An override (`add_theme_color_override` and the like) is only for that control. Its children don't get it, and it doesn't count when code asks for the value of another class. | `M:tutorials/ui/gui_skinning.rst`, `S:scene/gui/control.cpp:3129` | no |
| UI-127 | A type variation is a named look, such as a "danger" button, chosen with `theme_type_variation`. It has everything of its base type that it doesn't change. | `C:Control.theme_type_variation`, `M:tutorials/ui/gui_theme_type_variations.rst` | no |
| UI-128 | A colour that isn't found anywhere is black, and a number is 0, without an error. | `S:scene/theme/theme_owner.cpp:260`, `S:scene/resources/theme.cpp:761`, `S:scene/resources/theme.cpp:858` | no |
| UI-129 | A font size counts only if it is above 0. Otherwise the theme's default size is used, and then Godot's own. | `S:scene/resources/theme.cpp:658` | no |
| UI-130 | A script learns that a look changed from `NOTIFICATION_THEME_CHANGED`. It isn't sent while the control is outside the tree. | `C:Control.NOTIFICATION_THEME_CHANGED` | no |
| UI-131 | `merge_with` copies the values of another theme into this one, over those it has. | `C:Theme.merge_with` | no |
| UI-132 | Estella's theme has 13 colour roles and three text sizes (14, 15 and 20), and is dark by default. The values are copied into an element when it is made. | `E:docs/astro/src/content/docs/ui/theming.mdx` | no |
| UI-133 | `switchTheme` changes elements that were made with a role, and keeps their opacity. An element with a colour of its own stays as it is. | `E:docs/astro/src/content/docs/ui/theming.mdx` | no |

## Style boxes and pictures

| # | Spec | Source | Lasse |
|---|---|---|---|
| UI-134 | `StyleBoxFlat` draws a box with a background, a border, round corners and a shadow, without a picture. | `C:StyleBoxFlat` | no |
| UI-135 | A style box also decides the room around the contents. A `content_margin` of −1, the default, takes it from the box itself, such as the width of the border. | `C:StyleBox.content_margin_left` | no |
| UI-136 | Corners that are too large for the box are made smaller together, in proportion, so they never overlap. | `C:StyleBoxFlat.corner_radius_top_left` | no |
| UI-137 | A round corner is drawn with `corner_detail` pieces, 8 by default and between 1 and 20. With 1 the corner is cut off straight. | `C:StyleBoxFlat.corner_detail`, `S:scene/resources/style_box_flat.cpp:130` | no |
| UI-138 | Inside a border, the corner's radius is the outer one less the border, and never below 0. | `S:scene/resources/style_box_flat.cpp:234` | no |
| UI-139 | Edges are smoothed over `anti_aliasing_size`, 1.0 px by default and between 0.01 and 10. | `C:StyleBoxFlat.anti_aliasing_size`, `S:scene/resources/style_box_flat.cpp:220` | no |
| UI-140 | `expand_margin` draws the box larger than the control, but the part outside can't be clicked. | `C:StyleBoxFlat.expand_margin_left` | no |
| UI-141 | A shadow only shows when `shadow_size` is at least 1. It is 0 by default. | `C:StyleBoxFlat.shadow_size`, `S:scene/resources/style_box_flat.cpp:447` | no |
| UI-142 | `StyleBoxTexture` and `NinePatchRect` cut a picture in nine: corners keep their size, and edges and middle stretch or repeat. All margins are 0 by default, which stretches the whole picture. | `C:StyleBoxTexture.texture_margin_left`, `C:NinePatchRect.patch_margin_left`, `C:NinePatchRect.axis_stretch_horizontal` | no |
| UI-143 | `draw_center` false leaves the middle of a nine-part picture open, for a frame around something. | `C:NinePatchRect.draw_center` | no |
| UI-144 | `TextureRect` can stretch a picture, repeat it, keep its size, centre it, or keep its shape inside or around the box. `expand_mode` says whether the box may be smaller than the picture. | `C:TextureRect.stretch_mode`, `C:TextureRect.expand_mode` | no |
| UI-145 | Estella's pictures can fill the box, fit inside it or cover it. `Filled` shows only a part, as a line or a circle, for cooldowns and health. | `E:docs/astro/src/content/docs/ui/images.mdx` | no |

## Pages, states and values (Estella)

| # | Spec | Source | Lasse |
|---|---|---|---|
| UI-146 | A `UIController` is a named choice of pages, such as "normal" and "selected". A `UIGear` gives one property a value for each page, and can go there gradually. | `E:docs/astro/src/content/docs/ui/controllers.mdx` | no |
| UI-147 | Every element has the built-in states disabled, pressed, hover, focused and normal. If several are true, the first in that order counts. | `E:docs/astro/src/content/docs/ui/controllers.mdx` | no |
| UI-148 | Setting the page that is already there, or one that doesn't exist, does nothing. | `E:docs/astro/src/content/docs/ui/controllers.mdx` | no |
| UI-149 | A signal holds a value and tells its listeners only when it really changes. `bind` puts it in an element at once and stops when the element is removed. | `E:docs/astro/src/content/docs/ui/data-binding.mdx` | no |
| UI-150 | A two-way binding between a value and a widget doesn't go round in circles. | `E:docs/astro/src/content/docs/ui/data-binding.mdx` | no |
| UI-151 | `UIPages` makes a screen the first time it is opened. Closing keeps it or destroys it, as chosen. | `E:docs/astro/src/content/docs/ui/world-ui.mdx` | no |

## What a browser does, and what differs

| # | Spec | Source | Lasse |
|---|---|---|---|
| UI-152 | Estella's text field is drawn in the canvas, but an invisible `<textarea>` of the page takes the typing. The browser then provides the cursor, selection, clipboard, and typing of Chinese or Japanese. | `E:docs/astro/src/content/docs/ui/widgets.mdx`, `E:sdk/src/ui/text/text-input-plugin.ts` | no |
| UI-153 | The list of suggestions for Chinese or Japanese appears at the cursor, because the hidden field is moved there. `change` comes only when a word is finished. | `E:docs/astro/src/content/docs/ui/widgets.mdx` | no |
| UI-154 | Tab, arrows, Enter and Space already do something on a page. Estella stops that only when its interface uses the key itself. | `E:sdk/src/ui/input/focus.ts:48` | no |
| UI-155 | A page allows some things only as the direct result of what a player does. A button in Estella with `userGesture` runs its action in the browser's own event, not in the next frame. | `E:docs/astro/src/content/docs/ui/widgets.mdx`, `E:sdk/src/ui/input/gestureClick.ts` | no |
| UI-156 | On the web, Godot can't show the special keyboard for passwords on a phone. | `C:LineEdit.virtual_keyboard_type` | no |
| UI-157 | On the web, Godot can't use the fonts of the computer; a `SystemFont` falls back to the theme's font. Estella uses the browser's fonts by name. | `M:tutorials/ui/gui_using_fonts.rst`, `E:docs/astro/src/content/docs/ui/text.mdx` | yes: the browser's own font |
| UI-158 | A page can't move the mouse pointer, so `warp_mouse` does nothing on the web. | `C:Control.warp_mouse` | no |
| UI-159 | Estella can bend or shake a whole canvas with an effect. Clicks still land where the elements were placed, not where they appear. | `E:docs/astro/src/content/docs/ui/world-ui.mdx` | no |
| UI-160 | Godot has names and descriptions for screen readers on each control (`accessibility_name`, `accessibility_description`), because it draws everything itself. | `C:Control.accessibility_name`, `C:Control.accessibility_description` | partly: one label for the whole canvas |

**Easy to get wrong**
- A plain control that fills the screen, only there to hold others, swallows every click for the game behind it: `STOP` is the default (UI-053).
- Changing the position of a child in a container works until the next sort (UI-018).
- What is drawn on top through `z_index` isn't what gets the click (UI-048).
- A menu can't be used with a gamepad until something has the focus (UI-089).
- The first key press after a click only shows the focus (UI-093).
- A plain node between two controls cuts off the theme (UI-125).
- Giving a panel a theme with only a default font also takes away the button and label fonts of the project's theme (UI-123).
- The drop comes before the release (UI-111).
- Centring in Estella needs four times `auto` (UI-037).

**Godot and Estella differ**
- Godot places with anchors (UI-001) and containers (UI-018); Estella with the flexbox rules of the web (UI-033).
- Every control in Godot takes clicks unless told otherwise (UI-053); in Estella only what has `Interactable`.
- Godot moves the focus by direction, also with a gamepad (UI-098). Estella only has Tab (UI-103).
- Dragging in Godot carries data to another place (UI-106); in Estella it moves the element.
- Godot looks up a theme while running (UI-120); Estella copies the values when an element is made.

**What a page gives for free, by the same subjects**
- Estella rebuilds in its core what CSS has: flexbox (UI-033), opacity, clipping, `pointer-events`, `tabIndex`. The names and defaults are mostly the same.
- For typing it doesn't rebuild anything and uses the page's own field (UI-152).
- What stays different on a canvas: keys and clicks have to be shared with the page (UI-154, UI-155), effects don't move the clickable places (UI-159), and a screen reader sees one picture unless the engine describes more.

# WIDGET: ready-made parts

## Buttons

| # | Spec | Source | Lasse |
|---|---|---|---|
| WIDGET-001 | A button tells `pressed` when it is let go (`ACTION_MODE_BUTTON_RELEASE`, the default). With `ACTION_MODE_BUTTON_PRESS` it does so when it goes down. | `C:BaseButton.action_mode`, `C:BaseButton.pressed` | no |
| WIDGET-002 | The order of a click is `button_down`, then on release `pressed`, then `button_up`. So `pressed` comes before `button_up`. | `S:scene/gui/base_button.cpp:212`, `S:scene/gui/base_button.cpp:235`, `S:scene/gui/base_button.cpp:245` | no |
| WIDGET-003 | Moving off the button and letting go there gives only `button_up`. Coming back while still holding makes it a press again. | `S:scene/gui/base_button.cpp:216`, `S:scene/gui/base_button.cpp:76` | no |
| WIDGET-004 | Enter, Space or the gamepad (`ui_accept`) does the same as the mouse. A held key doesn't press again. | `S:scene/gui/base_button.cpp:65` | no |
| WIDGET-005 | A press is given up, without `pressed`, when the button loses the focus, is disabled or hidden, or when dragging or scrolling with a finger begins. | `S:scene/gui/base_button.cpp:163`, `S:scene/gui/base_button.cpp:268`, `S:scene/gui/base_button.cpp:151`, `S:scene/gui/base_button.cpp:186` | no |
| WIDGET-006 | With `toggle_mode` a button stays down until the next click. A click sends `toggled` with the new state, and then `pressed`. | `C:BaseButton.toggle_mode`, `S:scene/gui/base_button.cpp:229` | no |
| WIDGET-007 | Turning `toggle_mode` off while the button is down lets it up and sends `toggled`. | `S:scene/gui/base_button.cpp:363` | no |
| WIDGET-008 | Setting `button_pressed` from code sends `toggled`, but never `pressed`, and only if it really changes. Without `toggle_mode` it does nothing. `set_pressed_no_signal` is silent. | `S:scene/gui/base_button.cpp:288`, `S:scene/gui/base_button.cpp:298`, `S:scene/gui/base_button.cpp:302` | no |
| WIDGET-009 | In a `ButtonGroup` only one button can be down. Pressing it again doesn't let it up, unless `allow_unpress`. | `C:ButtonGroup.allow_unpress`, `S:scene/gui/base_button.cpp:43` | no |
| WIDGET-010 | The order of a click in a group is: `toggled` (false) from the old button, `pressed` from the group with the new button, `toggled` (true) from the new button, `pressed` from the new button. | `S:scene/gui/base_button.cpp:225`, `S:scene/gui/base_button.cpp:227`, `S:scene/gui/base_button.cpp:229` | no |
| WIDGET-011 | Clicking the button that is already down sends the group's `pressed`, `toggled` (true) and `pressed` again, though nothing changes. | `S:scene/gui/base_button.cpp:43`, `S:scene/gui/base_button.cpp:224` | no |
| WIDGET-012 | `set_pressed_no_signal` doesn't let up the others in the group, so two can be down at once. | `S:scene/gui/base_button.cpp:301` | no |
| WIDGET-013 | A disabled button can't be clicked or toggled by the player. Disabling it while it is held gives `button_up`; one that was toggled down stays down. | `S:scene/gui/base_button.cpp:60`, `S:scene/gui/base_button.cpp:265`, `S:scene/gui/base_button.cpp:272` | no |
| WIDGET-014 | `keep_pressed_outside` only changes how it looks while the pointer is dragged off it. Letting go there still isn't a press. | `C:BaseButton.keep_pressed_outside` | no |
| WIDGET-015 | Only the left mouse button works by default; `button_mask` can add others. | `C:BaseButton.button_mask` | no |
| WIDGET-016 | A `shortcut` presses the button from anywhere, if it is visible and enabled. It sends `pressed` (and `toggled`), but no `button_down` or `button_up`. | `C:BaseButton.shortcut`, `S:scene/gui/base_button.cpp:438` | no |
| WIDGET-017 | The button lights up briefly after its shortcut, 0.2 s by default. | `C:BaseButton.shortcut_feedback`, `C:ProjectSettings.gui/timers/button_shortcut_feedback_highlight_time` | no |
| WIDGET-018 | `Button` works with the mouse and with the mouse that Godot makes out of one finger. So two buttons can't be held at once on a phone; `TouchScreenButton` is for that. | `C:Button`, `C:TouchScreenButton` | no: the whole canvas gives one `tap` |
| WIDGET-019 | `TouchScreenButton` is a node in the world, not a control. It can press an input action by name. With `passby_press`, a finger that slides onto it presses it, and sliding off lets go. | `C:TouchScreenButton.action`, `C:TouchScreenButton.passby_press` | no |
| WIDGET-020 | `TouchScreenButton` can hide on devices without a touch screen (`visibility_mode`); by default it always shows. | `C:TouchScreenButton.visibility_mode` | no |
| WIDGET-021 | `Button` has text and an `icon`, 4 px apart. Text that is too long makes it wider, unless `clip_text`, `text_overrun_behavior` or `autowrap_mode` says otherwise. | `C:Button.icon`, `C:Button.h_separation`, `C:Button.clip_text` | no |
| WIDGET-022 | `TextureButton` has a picture for each state. If the pressed one is missing it uses the hover picture, and then the normal one. | `C:TextureButton.texture_pressed`, `C:TextureButton.texture_hover` | no |
| WIDGET-023 | `TextureButton` can take clicks only in the white parts of a black and white picture (`texture_click_mask`), for buttons that aren't rectangles. | `C:TextureButton.texture_click_mask` | no |
| WIDGET-024 | `CheckBox` and `CheckButton` are buttons that toggle. In a group a `CheckBox` looks like a radio button. | `C:CheckBox`, `C:CheckButton` | no |
| WIDGET-025 | `LinkButton` looks like a link, and opens its `uri` when it is pressed. | `C:LinkButton.uri` | no |
| WIDGET-026 | Estella's button goes gradually to the look of a new state in `fadeDuration` seconds. That is 0 by default: at once. | `E:docs/astro/src/content/docs/ui/widgets.mdx` | no |
| WIDGET-027 | Estella's toggle calls `onChange` also when code changes it with `setValue`. | `E:docs/astro/src/content/docs/ui/widgets.mdx` | no |
| WIDGET-028 | Estella has a stick and buttons for a touch screen: the stick has a radius of 50 px and ignores the first 15 %. They act as normal input, and several fingers work at once. | `E:docs/astro/src/content/docs/ui/widgets.mdx` | no |

## Sliders, bars and numbers

| # | Spec | Source | Lasse |
|---|---|---|---|
| WIDGET-029 | Everything with a value between two limits is a `Range`: `min_value` 0, `max_value` 100, `step` 0.01 and `value` 0 by default. Values outside are brought back to the limit. | `C:Range.min_value`, `C:Range.max_value`, `C:Range.step` | no |
| WIDGET-030 | `allow_greater` and `allow_lesser` (both false) let the value go past the limits. | `C:Range.allow_greater`, `C:Range.allow_lesser` | no |
| WIDGET-031 | A value is rounded to the nearest step, counted from `min_value`. `rounded` makes it a whole number as well. After that it is kept within the limits. | `S:scene/gui/range.cpp:180`, `C:Range.step`, `C:Range.rounded` | no |
| WIDGET-032 | The highest value is `max_value` minus `page`. Below that `min_value` wins, if the two contradict each other. | `S:scene/gui/range.cpp:190` | no |
| WIDGET-033 | `value_changed` is sent when code changes the value too, but only if it really is another value. `set_value_no_signal` changes it silently. | `S:scene/gui/range.cpp:166`, `C:Range.set_value_no_signal` | no |
| WIDGET-034 | A range outside the tree doesn't send `value_changed`. | `S:scene/gui/range.cpp:130` | no |
| WIDGET-035 | Changing `min_value`, `max_value` or `page` fits the value in again, so it can send `value_changed`, and then `changed`. A minimum above the maximum moves the maximum up with it. | `S:scene/gui/range.cpp:209`, `S:scene/gui/range.cpp:215` | no |
| WIDGET-036 | Changing `step` sends `changed`, but leaves the value as it is until it is set again. | `S:scene/gui/range.cpp:241` | no |
| WIDGET-037 | `share` connects several ranges, so that they always have the same value and limits. Each of them sends `value_changed`. | `C:Range.share`, `S:scene/gui/range.cpp:130` | no |
| WIDGET-038 | `exp_edit` makes the value grow faster toward the end, for volume or prices. It only works if `min_value` is 0 or more. | `S:scene/gui/range.cpp:289`, `C:Range.exp_edit` | no |
| WIDGET-039 | Sliders have a step of 1 by default. The mouse wheel moves them by one step and gives them the focus, unless `scrollable` is false. | `C:Slider.step`, `S:scene/gui/slider.cpp:90` | no |
| WIDGET-040 | Arrow keys move a slider by `custom_step`, or by `step` if that isn't set. A horizontal one only uses left and right, so up and down go on to the next control. Home and End go to the limits. | `S:scene/gui/slider.cpp:134`, `S:scene/gui/slider.cpp:166`, `S:scene/gui/slider.cpp:190` | no |
| WIDGET-041 | With `editable` false a slider takes no input at all, but code can still change it. | `S:scene/gui/slider.cpp:49` | no |
| WIDGET-042 | A press anywhere on a slider moves it there at once. `drag_started` comes first and then `value_changed`, also if the value stays the same. | `S:scene/gui/slider.cpp:67`, `S:scene/gui/slider.cpp:83` | no |
| WIDGET-043 | Letting go sends `drag_ended`, with whether the value is another one than at the start. | `S:scene/gui/slider.cpp:87` | no |
| WIDGET-044 | Keys and the wheel send no `drag_started` or `drag_ended`, only `value_changed`. | `S:scene/gui/slider.cpp:95`, `S:scene/gui/slider.cpp:147` | no |
| WIDGET-045 | `SpinBox` is a field for a number with arrows. It works out a sum such as `2+3`, and can show text before or after the number. | `C:SpinBox`, `S:scene/gui/spin_box.cpp:147`, `C:SpinBox.prefix`, `C:SpinBox.suffix` | no |
| WIDGET-046 | What is typed in a `SpinBox` counts when editing ends: with Enter, and also when the focus goes away. Something that isn't a number, or an empty field, brings the old value back. | `S:scene/gui/spin_box.cpp:369`, `S:scene/gui/spin_box.cpp:156`, `S:scene/gui/spin_box.cpp:372` | no |
| WIDGET-047 | With `update_on_text_changed` a `SpinBox` takes the value at each letter. A number that isn't finished, such as `3.`, waits. | `S:scene/gui/spin_box.cpp:123`, `S:scene/gui/spin_box.cpp:127` | no |
| WIDGET-048 | Holding an arrow of a `SpinBox` repeats after 0.6 s, every 0.075 s. A right click on an arrow goes to the limit. The wheel only works while the field is being edited. | `S:scene/gui/spin_box.cpp:289`, `S:scene/gui/spin_box.cpp:208`, `S:scene/gui/spin_box.cpp:299`, `S:scene/gui/spin_box.cpp:303` | no |
| WIDGET-049 | `ProgressBar` shows the percentage by default. It fills to the end, the beginning, down or up. `indeterminate` shows that something is going on, without saying how far it is. | `C:ProgressBar.show_percentage`, `C:ProgressBar.fill_mode`, `C:ProgressBar.indeterminate` | no |
| WIDGET-050 | `TextureProgressBar` fills pictures: straight in four ways, from the middle in two, or round in three. A round one begins at `radial_initial_angle` 0 and covers `radial_fill_degrees` 360. | `C:TextureProgressBar.fill_mode`, `C:TextureProgressBar.radial_initial_angle`, `C:TextureProgressBar.radial_fill_degrees` | no |
| WIDGET-051 | Estella's slider goes from 0 to 1 without steps by default. A key moves it by one step, or by 1 % without steps; Home and End go to the limits. | `E:docs/astro/src/content/docs/ui/widgets.mdx` | no |
| WIDGET-052 | Estella's `UIMeter` is a health bar that leaves a trace: after a drop, the old value stays for 0.25 s and then goes down in 0.6 s. Another drop begins the waiting again. | `E:docs/astro/src/content/docs/ui/widgets.mdx` | no |

## Typing

| # | Spec | Source | Lasse |
|---|---|---|---|
| WIDGET-053 | A `LineEdit` that has the focus isn't always being typed in. Focus by a click, Tab or code begins editing. Focus by an arrow key doesn't, so a menu can pass over it. | `S:scene/gui/line_edit.cpp:1667` | no |
| WIDGET-054 | Enter on a field that isn't being edited begins editing, and submits nothing. | `S:scene/gui/line_edit.cpp:668` | no |
| WIDGET-055 | `editing_toggled` tells when the player or the focus begins or ends editing. Calling `edit()` on a field that already has the focus, or `unedit()`, sends nothing. | `S:scene/gui/line_edit.cpp:1669`, `S:scene/gui/line_edit.cpp:1676`, `S:scene/gui/line_edit.cpp:50` | no |
| WIDGET-056 | Enter sends `text_submitted` and then ends editing, unless `keep_editing_on_text_submit`. | `S:scene/gui/line_edit.cpp:919`, `C:LineEdit.keep_editing_on_text_submit` | no |
| WIDGET-057 | Escape (`ui_cancel`) or losing the focus ends editing without `text_submitted`. What was typed stays in the field. | `S:scene/gui/line_edit.cpp:934`, `S:scene/gui/line_edit.cpp:1673` | no |
| WIDGET-058 | Setting `text` from code sends no `text_changed`, and puts the cursor at the beginning. Neither does `insert_text_at_caret`. | `S:scene/gui/line_edit.cpp:2118`, `S:scene/gui/line_edit.cpp:2126`, `S:scene/gui/line_edit.cpp:2408` | no |
| WIDGET-059 | `clear()` does send `text_changed` from code, if there was any text. `delete_text` does so at the end of the frame. | `S:scene/gui/line_edit.cpp:2231`, `S:scene/gui/line_edit.cpp:2104` | no |
| WIDGET-060 | Pasting takes out new lines and tabs. | `S:scene/gui/line_edit.cpp:1752` | no |
| WIDGET-061 | `max_length` 0 means no limit. What doesn't fit is cut off and told with `text_change_rejected`. | `C:LineEdit.max_length`, `C:LineEdit.text_change_rejected` | no |
| WIDGET-062 | `insert_text_at_caret` puts in as much as still fits in `max_length`. The rest goes with `text_change_rejected`. The class reference says that nothing is put in; the code does otherwise. | `S:scene/gui/line_edit.cpp:2412`, `C:LineEdit.insert_text_at_caret` | no |
| WIDGET-063 | `secret` shows "•" for each character. `secret_character` can change that. | `C:LineEdit.secret`, `C:LineEdit.secret_character` | no |
| WIDGET-064 | `placeholder_text` shows while the field is empty. It is never the field's value. | `C:LineEdit.placeholder_text` | no |
| WIDGET-065 | `virtual_keyboard_type` asks a phone for a keyboard that fits: text, number, e-mail address, and so on. | `C:LineEdit.virtual_keyboard_type` | no |
| WIDGET-066 | The cursor doesn't blink by default. With `caret_blink` it does so every 0.65 s. | `C:LineEdit.caret_blink`, `C:LineEdit.caret_blink_interval` | no |
| WIDGET-067 | `TextEdit` is for several lines. Lines aren't wrapped by default, and it can undo 1024 steps. | `C:TextEdit.wrap_mode`, `C:ProjectSettings.gui/common/text_edit_undo_stack_max_size` | no |
| WIDGET-068 | In `TextEdit`, `text_set` is sent when code replaces the text or clears it, and no `text_changed` then. | `S:scene/gui/text_edit.cpp:4006`, `S:scene/gui/text_edit.cpp:3938`, `S:scene/gui/text_edit.cpp:9065` | no |
| WIDGET-069 | `text_changed` of `TextEdit` comes at the end of the frame, once for all edits in it. | `S:scene/gui/text_edit.cpp:9070` | no |
| WIDGET-070 | Estella's text field can allow only digits, decimal numbers or phone numbers, for what is typed and for what is pasted. | `E:docs/astro/src/content/docs/ui/widgets.mdx` | no |
| WIDGET-071 | Enter sends Estella's field if it has one line. With several lines it makes a new one, and long lines aren't wrapped. | `E:docs/astro/src/content/docs/ui/widgets.mdx` | no |

## Scrolling

| # | Spec | Source | Lasse |
|---|---|---|---|
| WIDGET-072 | `ScrollContainer` shows a part of a large child. For each direction, the bar appears when needed (the default), always, or never, or scrolling is off. | `C:ScrollContainer.horizontal_scroll_mode`, `C:ScrollContainer.vertical_scroll_mode` | no |
| WIDGET-073 | `follow_focus` scrolls to a control that gets the focus. It is off by default. Then Tab can move the focus out of sight, and arrow keys can't reach what is out of sight. | `C:ScrollContainer.follow_focus`, `S:scene/gui/control.cpp:2692` | no |
| WIDGET-074 | The wheel scrolls up and down, and sideways with Shift or if nothing can scroll up and down. | `S:scene/gui/scroll_container.cpp:149` | no |
| WIDGET-075 | At the end of the contents the wheel goes on to the `ScrollContainer` around it, because an event is only used up if something moved. | `S:scene/gui/scroll_container.cpp:188` | no |
| WIDGET-076 | `ensure_control_visible` scrolls just enough to show a control. For one that was added in the same frame it has to wait a frame. | `C:ScrollContainer.ensure_control_visible` | no |
| WIDGET-077 | Setting the scroll place in `_ready` has no effect: the size isn't known yet. It has to wait to the end of the frame. | `C:ScrollContainer.scroll_vertical` | no |
| WIDGET-078 | `scroll_started` and `scroll_ended` are only for scrolling with a finger, not for the wheel, the bar or keys. On the web they only come when `emulate_touch_from_mouse` is on. | `C:ScrollContainer.scroll_started`, `C:ScrollContainer.scroll_ended` | no |
| WIDGET-079 | `scroll_ended` comes when the glide has stopped, not when the finger lets go, or when a new touch stops it. | `S:scene/gui/scroll_container.cpp:220`, `S:scene/gui/scroll_container.cpp:204` | no |
| WIDGET-080 | A button under the finger isn't pressed when the finger turns out to scroll. | `S:scene/gui/scroll_container.cpp:240`, `S:scene/gui/base_button.cpp:152` | no |
| WIDGET-081 | `scroll_deadzone` is how far a finger has to move before it scrolls, 0 by default. | `C:ScrollContainer.scroll_deadzone` | no |
| WIDGET-082 | A click on a `ScrollBar` beside its grabber moves one page. The wheel, the arrows at its ends and keys move it less. | `S:scene/gui/scroll_bar.cpp:126`, `S:scene/gui/scroll_bar.cpp:84`, `S:scene/gui/scroll_bar.cpp:112` | no |
| WIDGET-083 | A `ScrollBar` sends `scrolling` when the player moves it, in any way. Setting its value from code only sends `value_changed`. | `S:scene/gui/scroll_bar.cpp:554`, `S:scene/gui/scroll_bar.cpp:190` | no |
| WIDGET-084 | Estella's scrolling glides on after a finger lets go: after 1 second 13.5 % of the speed is left. It stops at the end of the contents; bouncing is off by default. | `E:docs/astro/src/content/docs/ui/lists.mdx` | no |
| WIDGET-085 | Estella's `createListView` only makes the rows that can be seen, plus 2 on each side, and uses them again for other items. `bind` has to set everything in a row each time. | `E:docs/astro/src/content/docs/ui/lists.mdx` | no |
| WIDGET-086 | Rows can be in a line or a grid, or each have its own height. `scrollToIndex` stops at the ends. | `E:docs/astro/src/content/docs/ui/lists.mdx` | no |

## Lists and trees

| # | Spec | Source | Lasse |
|---|---|---|---|
| WIDGET-087 | `ItemList` lets one item be chosen by default, or several, or lets each click switch an item. | `C:ItemList.select_mode` | no |
| WIDGET-088 | Choosing an item from code with `select` sends no signal. | `C:ItemList.select` | no |
| WIDGET-089 | A click in an `ItemList` sends `item_selected`, then `item_clicked`, and with a double click `item_activated` as the last. | `S:scene/gui/item_list.cpp:840`, `S:scene/gui/item_list.cpp:846`, `S:scene/gui/item_list.cpp:849` | no |
| WIDGET-090 | Clicking the chosen item again sends only `item_clicked`, unless `allow_reselect`. | `S:scene/gui/item_list.cpp:836`, `C:ItemList.allow_reselect` | no |
| WIDGET-091 | A disabled item sends nothing when it is clicked. A click beside all items sends `empty_clicked`. | `S:scene/gui/item_list.cpp:783`, `S:scene/gui/item_list.cpp:860` | no |
| WIDGET-092 | With one choice, arrow keys choose at once and send `item_selected` for every item on the way. Items that can't be chosen are skipped. Enter sends `item_activated`. | `S:scene/gui/item_list.cpp:963`, `S:scene/gui/item_list.cpp:956`, `S:scene/gui/item_list.cpp:1117` | no |
| WIDGET-093 | With several choices, `multi_selected` is sent for each item instead of `item_selected`. Arrow keys then only move the cursor, and Space switches the item. | `S:scene/gui/item_list.cpp:808`, `S:scene/gui/item_list.cpp:965`, `S:scene/gui/item_list.cpp:1107` | no |
| WIDGET-094 | Clicking one of several chosen items waits for the release before it drops the others, so that they can be dragged together. | `S:scene/gui/item_list.cpp:820`, `S:scene/gui/item_list.cpp:757` | no |
| WIDGET-095 | Typing letters goes to the item that starts with them. The letters are forgotten after 2 seconds. | `C:ItemList.allow_search`, `C:ProjectSettings.gui/timers/incremental_search_max_interval_msec` | no |
| WIDGET-096 | `get_item_at_position` gives the closest item, also for a place beside all of them, unless `exact` is true. | `C:ItemList.get_item_at_position` | no |
| WIDGET-097 | `Tree` has one root item, which `hide_root` can hide. Items have columns, which can hold text, a checkbox, a number, an icon or a drawing of your own. | `C:Tree.hide_root`, `C:TreeItem.set_cell_mode` | no |
| WIDGET-098 | `item_collapsed` is also sent when an item is unfolded, and when code folds it. | `C:Tree.item_collapsed`, `S:scene/gui/tree.cpp:754` | no |
| WIDGET-099 | A click in a `Tree` with one choice sends `cell_selected` and then `item_selected`. With whole rows (`SELECT_ROW`) only `item_selected`, once for the row. | `S:scene/gui/tree.cpp:3000`, `S:scene/gui/tree.cpp:3004`, `S:scene/gui/tree.cpp:2979` | no |
| WIDGET-100 | When dropping in a tree, `get_drop_section_at_position` says between, on or above and below which item: −1, 0 or 1, and −100 for nowhere. | `C:Tree.get_drop_section_at_position` | no |
| WIDGET-101 | Dragging over a folded item unfolds it after 0.5 s. | `C:Tree.enable_drag_unfolding`, `C:Tree.dragging_unfold_wait_msec` | no |
| WIDGET-102 | Dropping in Estella's tree only asks the game to move the item. Two items with the same id, or an item inside itself, are refused. | `E:docs/astro/src/content/docs/ui/widgets.mdx` | no |

## Tabs

| # | Spec | Source | Lasse |
|---|---|---|---|
| WIDGET-103 | `TabContainer` shows one child at a time, with the name of the child as the title. −1 means that no tab is chosen. | `C:TabContainer.current_tab`, `C:TabContainer.set_tab_title` | no |
| WIDGET-104 | Clicking another tab sends `tab_selected`, `tab_changed` and `tab_clicked`, in this order. Clicking the open tab sends only `tab_selected` and `tab_clicked`. | `S:scene/gui/tab_bar.cpp:815`, `S:scene/gui/tab_bar.cpp:824`, `S:scene/gui/tab_bar.cpp:302`, `S:scene/gui/tab_bar.cpp:810` | no |
| WIDGET-105 | Setting `current_tab` from code sends `tab_selected` and `tab_changed` too. There is no silent way. | `S:scene/gui/tab_bar.cpp:795` | no |
| WIDGET-106 | A tab opens on the press, or on the release with `switch_on_release`. A disabled tab can't be clicked. | `S:scene/gui/tab_bar.cpp:226`, `S:scene/gui/tab_bar.cpp:295` | no |
| WIDGET-107 | Left and right open the next tab that can be opened, at once. | `S:scene/gui/tab_bar.cpp:318` | no |
| WIDGET-108 | −1 as the tab is an error, unless `deselect_enabled` or no tab can be opened. | `S:scene/gui/tab_bar.cpp:796` | no |
| WIDGET-109 | Removing the open tab opens another one and sends `tab_changed`, without `tab_selected`. The one just before it opens; if that is disabled or hidden, the nearest one after it that can be opened, and else one further back. | `S:scene/gui/tab_bar.cpp:1368`, `S:scene/gui/tab_bar.cpp:1383`, `S:scene/gui/tab_bar.cpp:1391`, `S:scene/gui/tab_bar.cpp:1418` | no |
| WIDGET-110 | Showing a hidden child of a `TabContainer` opens its tab, and hiding the open one opens another. | `S:scene/gui/tab_container.cpp:618`, `S:scene/gui/tab_container.cpp:600` | no |
| WIDGET-111 | Its smallest size counts all tabs' contents with `use_hidden_tabs_for_min_size`; by default only the visible one, so the size can jump. | `C:TabContainer.use_hidden_tabs_for_min_size` | no |
| WIDGET-112 | The close button of a tab only sends `tab_close_pressed`, on the release. The game has to remove the tab. With `close_with_middle_mouse` the middle button does the same, on the press. | `S:scene/gui/tab_bar.cpp:211`, `S:scene/gui/tab_bar.cpp:220` | no |
| WIDGET-113 | Holding something that is dragged over a tab for 0.5 s opens that tab. | `C:TabBar.switch_on_drag_hover`, `C:TabBar.hover_switch_wait_msec` | no |
| WIDGET-114 | In Estella, arrows go from tab to tab, round at the ends, and open it at once (`selectOnFocus`). | `E:docs/astro/src/content/docs/ui/widgets.mdx` | no |

## Menus and choices

| # | Spec | Source | Lasse |
|---|---|---|---|
| WIDGET-115 | `OptionButton` opens on the press. Its first item that can be chosen is chosen by itself, without a signal. | `C:OptionButton.action_mode`, `S:scene/gui/option_button.cpp:213` | no |
| WIDGET-116 | `item_selected` is sent only when the player chooses, not when code calls `select`. Choosing the same item again sends nothing, unless `allow_reselect`. | `S:scene/gui/option_button.cpp:427`, `S:scene/gui/option_button.cpp:442`, `S:scene/gui/option_button.cpp:403` | no |
| WIDGET-117 | It is as wide as its longest item by default. | `C:OptionButton.fit_to_longest_item` | no |
| WIDGET-118 | Items have an index, which changes when items are moved, and an id, which doesn't. Without an id, the index is used. | `C:PopupMenu.add_item`, `C:PopupMenu.id_pressed`, `C:PopupMenu.index_pressed` | no |
| WIDGET-119 | An item with a check mark doesn't change by itself. The game does that when it hears `id_pressed`. | `C:PopupMenu.add_check_item` | no |
| WIDGET-120 | A line between items counts as an item, so it has an index. | `C:PopupMenu.add_separator` | no |
| WIDGET-121 | A submenu opens 0.2 s after the pointer comes on its item. | `C:PopupMenu.submenu_popup_delay` | no |
| WIDGET-122 | A menu closes when an item is chosen, also one with a check mark; `hide_on_checkable_item_selection` can keep it open. | `C:PopupMenu.hide_on_item_selection`, `C:PopupMenu.hide_on_checkable_item_selection` | no |
| WIDGET-123 | Choosing from a menu hides it first. So the order is `popup_hide`, `id_pressed`, `index_pressed`. | `S:scene/gui/popup_menu.cpp:2887`, `S:scene/gui/popup_menu.cpp:2890` | no |
| WIDGET-124 | Up and Down in a menu go round at the ends and skip lines and disabled items. Left closes a submenu and Right opens one. | `S:scene/gui/popup_menu.cpp:497`, `S:scene/gui/popup_menu.cpp:525`, `S:scene/gui/popup_menu.cpp:588`, `S:scene/gui/popup_menu.cpp:598` | no |
| WIDGET-125 | Letting go within 0.4 s after a menu opened under the pointer doesn't choose anything. So one can click, or hold and let go on an item. | `S:scene/gui/popup_menu.cpp:685` | no |
| WIDGET-126 | Estella's dropdown shows at most 8 rows of 32 px, and opens upward if there is no room below. Up and Down change the choice at once, without opening it. | `E:docs/astro/src/content/docs/ui/widgets.mdx` | no |

## Dialogs

| # | Spec | Source | Lasse |
|---|---|---|---|
| WIDGET-127 | A `Popup` is hidden until `popup()`. `about_to_popup` is sent just before it appears. | `C:Popup`, `C:Window.about_to_popup` | no |
| WIDGET-128 | A click outside closes a popup, unless it is `exclusive`. So does Escape, and the game's window losing the focus. | `C:Window.exclusive`, `S:scene/gui/popup.cpp:121`, `S:scene/gui/popup.cpp:41`, `S:scene/gui/popup.cpp:110` | no |
| WIDGET-129 | A popup that closes this way is hidden at the end of the frame. `popup_hide` is sent whenever it is hidden, also by code. | `S:scene/gui/popup.cpp:135`, `S:scene/gui/popup.cpp:88` | no |
| WIDGET-130 | A popup is moved to stay inside its parent, and made smaller if it is larger than that. | `S:scene/gui/popup.cpp:156` | no |
| WIDGET-131 | While an exclusive window is open, the one behind it gets no input. A window can have one exclusive child at a time; a second is an error. | `C:Window.exclusive`, `S:scene/main/window.cpp:1068` | no |
| WIDGET-132 | `popup_centered_ratio` makes it 0.8 of the parent by default, and `popup_centered_clamped` at most 0.75 of it. | `C:Window.popup_centered_ratio`, `C:Window.popup_centered_clamped` | no |
| WIDGET-133 | `AcceptDialog` has an OK button, which has the focus when the dialog opens. Escape and the close button send `canceled`. | `C:AcceptDialog.canceled`, `S:scene/gui/dialogs.cpp:62`, `S:scene/gui/dialogs.cpp:40` | no |
| WIDGET-134 | With OK the dialog is hidden first and then sends `confirmed`. With Cancel it is the other way round: `canceled` first, hidden at the end of the frame. | `S:scene/gui/dialogs.cpp:135`, `S:scene/gui/dialogs.cpp:152` | no |
| WIDGET-135 | With `dialog_hide_on_ok` false the dialog stays open after OK, so that the game can check what was typed. | `C:AcceptDialog.dialog_hide_on_ok`, `S:scene/gui/dialogs.cpp:135` | no |
| WIDGET-136 | Extra buttons send `custom_action` with their name, and don't close the dialog. | `C:AcceptDialog.add_button`, `C:AcceptDialog.custom_action` | no |
| WIDGET-137 | `register_text_enter` makes Enter in a field press OK. If the OK button is disabled, Enter does nothing. | `C:AcceptDialog.register_text_enter`, `S:scene/gui/dialogs.cpp:122` | no |
| WIDGET-138 | `ConfirmationDialog` adds a Cancel button. Its place next to OK follows the habit of the system. | `C:ConfirmationDialog`, `C:ProjectSettings.gui/common/swap_cancel_ok` | no |
| WIDGET-139 | Estella's dialog is 400×300 px and starts hidden. Escape or a click on the background closes it. If a dropdown in it is open, the first Escape closes only that. | `E:docs/astro/src/content/docs/ui/widgets.mdx` | no |

## Others

| # | Spec | Source | Lasse |
|---|---|---|---|
| WIDGET-140 | `ColorPicker` sends `color_changed` while the pointer moves; with `deferred_mode` only when it is let go. | `C:ColorPicker.color_changed`, `C:ColorPicker.deferred_mode` | no |
| WIDGET-141 | `ColorRect` fills its box with one colour, white by default. | `C:ColorRect.color` | partly: over the whole screen only |
| WIDGET-142 | `VideoStreamPlayer` shows a film as a control, as large as the film unless `expand`. It doesn't start or repeat by itself by default, and sends `finished`. | `C:VideoStreamPlayer.expand`, `C:VideoStreamPlayer.autoplay`, `C:VideoStreamPlayer.finished` | no |
| WIDGET-143 | `SubViewportContainer` shows another view in a control. With `stretch` that view gets the control's size, divided by `stretch_shrink`. | `C:SubViewportContainer.stretch`, `C:SubViewportContainer.stretch_shrink` | no |

**Easy to get wrong**
- Some values tell about changes from code (WIDGET-008, WIDGET-033, WIDGET-105, WIDGET-059), others don't (WIDGET-058, `select` of a list). A listener that sets the value again can go round in circles with the first kind.
- `pressed` isn't the last signal of a click: `button_up` comes after it (WIDGET-002).
- In a button group, the old button's `toggled` comes before the new one's (WIDGET-010), and clicking the same one again tells everything once more (WIDGET-011).
- What is typed in a `LineEdit` isn't submitted when the player clicks elsewhere (WIDGET-057); in a `SpinBox` it is (WIDGET-046).
- When `id_pressed` or `confirmed` comes, the menu or dialog is already hidden (WIDGET-123, WIDGET-134).
- Saving a setting on every `value_changed` of a slider saves dozens of times. `drag_ended` comes once (WIDGET-043), but not for keys and the wheel (WIDGET-044).
- Two normal buttons can't be held at once with two fingers (WIDGET-018).
- An item with a check mark stays as it was unless the game changes it (WIDGET-119).
- A second exclusive dialog on top of the first has to be a child of the first (WIDGET-131).

**Godot and Estella differ**
- Estella's long lists only make the visible rows (WIDGET-085). For Godot's `ScrollContainer` the class reference mentions nothing like it: every child exists.
- Estella has parts made for games: the bar that leaves a trace (WIDGET-052), a stick for touch.
- Godot's `LineEdit` separates focus from editing (WIDGET-053), so a menu with a gamepad can pass over a field.

# TEXT: text and fonts

## A label

| # | Spec | Source | Lasse |
|---|---|---|---|
| TEXT-001 | `Label` shows plain text: left, centre, right or filled out, and at the top, middle, bottom or filled out. | `C:Label.horizontal_alignment`, `C:Label.vertical_alignment` | partly: always centred on its place |
| TEXT-002 | A label lets clicks through (`IGNORE`), so text on a button doesn't block it. | `C:Label.mouse_filter` | yes: it takes no input |
| TEXT-003 | A label is as large as its text, unless it wraps or cuts the text off. | `C:Label.autowrap_mode`, `C:Label.clip_text` | partly: no box |
| TEXT-004 | Lines have 3 px between them by default. | `C:Label.line_spacing` | no |
| TEXT-005 | `lines_skipped` hides lines at the start and `max_lines_visible` those after a number (−1: all). | `C:Label.lines_skipped`, `C:Label.max_lines_visible` | no |
| TEXT-006 | `uppercase` shows capitals without changing `text`. | `C:Label.uppercase` | no |
| TEXT-007 | `LabelSettings` holds a look (font, size, colour, outline, shadow) for several labels. It goes before the theme. | `C:Label.label_settings`, `C:LabelSettings` | partly: size and colour of each label |
| TEXT-008 | Outlines and shadows are drawn behind the letters. The default outline is 0 px, and a shadow only shows when its colour isn't transparent. | `C:Label.outline_size`, `C:Label.font_shadow_color` | no |
| TEXT-009 | Estella's text is 24 px, white, at the top left, and wraps, by default. A text that is made with `buildText` is 14 px, centred, and doesn't wrap. | `E:docs/astro/src/content/docs/ui/text.mdx` | partly: size and colour |
| TEXT-010 | In Estella, text without a box is placed around its own place: `Center` puts its middle there. For names above characters. | `E:docs/astro/src/content/docs/ui/text.mdx` | yes: always the middle |
| TEXT-011 | `tabularNumbers` makes all digits equally wide, so that a timer doesn't shake. | `E:docs/astro/src/content/docs/ui/text.mdx` | no |
| TEXT-012 | `measureText` tells how large a text will be before it is made, with the same wrapping. | `E:docs/astro/src/content/docs/ui/text.mdx` | no |

## Wrapping and cutting off

| # | Spec | Source | Lasse |
|---|---|---|---|
| TEXT-013 | `autowrap_mode` is off for a `Label`. It can wrap anywhere, between words, or between words and inside a word that is too long for a line (`AUTOWRAP_WORD_SMART`). | `C:Label.autowrap_mode`, `C:TextServer.AUTOWRAP_WORD_SMART` | no |
| TEXT-014 | A label that wraps changes its height by itself when its width changes, so that all text shows. | `C:Label.autowrap_mode` | no |
| TEXT-015 | `text_overrun_behavior` cuts off what doesn't fit: at a character or a word, with or without "…". `ellipsis_char` can be something else. | `C:Label.text_overrun_behavior`, `C:Label.ellipsis_char` | no |
| TEXT-016 | The normal "…" only appears if there is room for more than 6 characters. `OVERRUN_TRIM_ELLIPSIS_FORCE` always shows it. | `C:TextServer.OVERRUN_TRIM_ELLIPSIS`, `C:TextServer.OVERRUN_TRIM_ELLIPSIS_FORCE` | no |
| TEXT-017 | In Estella, text that is too large sticks out (the default), is cut off, ends with "…", gets smaller, or makes the box higher. | `E:docs/astro/src/content/docs/ui/text.mdx` | no |
| TEXT-018 | Making it smaller goes by a whole pixel at a time until it fits, and not below 1 px. | `E:docs/astro/src/content/docs/ui/text.mdx` | no |
| TEXT-019 | Estella wraps at spaces and leaves out spaces at the end of a line. It breaks a word only if that is wider than the box. | `E:sdk/src/ui/text/layout.ts:281` | no |
| TEXT-020 | "…" never cuts a character in half, and spaces before it are removed. | `E:sdk/src/ui/text/layout.ts:204` | no |

## Text that appears letter by letter

| # | Spec | Source | Lasse |
|---|---|---|---|
| TEXT-021 | `visible_characters` shows only the first so many characters; −1 shows all. `visible_ratio` is the same from 0.0 to 1.0. Changing one changes the other. | `C:Label.visible_characters`, `C:Label.visible_ratio`, `C:RichTextLabel.visible_characters` | no |
| TEXT-022 | By default the text is cut off before it is laid out, so a word can jump to the next line while it appears. `VC_CHARS_AFTER_SHAPING` lays out everything first. | `C:Label.visible_characters_behavior`, `C:TextServer.VC_CHARS_BEFORE_SHAPING`, `C:TextServer.VC_CHARS_AFTER_SHAPING` | no |
| TEXT-023 | The size of the content counts all text, also what isn't visible yet. | `C:RichTextLabel.get_content_height` | no |
| TEXT-024 | `scroll_following_visible_characters` scrolls along with the letters. It is off by default. | `C:RichTextLabel.scroll_following_visible_characters` | no |
| TEXT-025 | `get_total_character_count` of a label doesn't count spaces and new lines. | `C:Label.get_total_character_count` | no |
| TEXT-026 | For the speed there is nothing ready made: a script or a tween raises the number. Estella's `Text` has no property for it at all. | `C:Label.visible_characters`, `E:docs/astro/src/content/docs/ui/text.mdx` | no |

## Text with several looks

| # | Spec | Source | Lasse |
|---|---|---|---|
| TEXT-027 | `RichTextLabel` reads tags in square brackets, but only with `bbcode_enabled`, which is off by default. It wraps by itself. | `C:RichTextLabel.bbcode_enabled`, `C:RichTextLabel.autowrap_mode` | no |
| TEXT-028 | Tags have to be closed in the opposite order. `[b][i]text[/b][/i]` isn't supported. | `M:tutorials/ui/bbcode_in_richtextlabel.rst` | no |
| TEXT-029 | A tag that Godot doesn't know stays in the text as it was written. | `M:tutorials/ui/bbcode_in_richtextlabel.rst` | no |
| TEXT-030 | Text from players can hold tags. Write `[lb]` for each `[` in it, or add it with `add_text`. | `M:tutorials/ui/bbcode_in_richtextlabel.rst`, `C:RichTextLabel.add_text` | no |
| TEXT-031 | Tags change letters (`b`, `i`, `u`, `s`, `code`, `font`, `font_size`, `color`, `bgcolor`, outlines), place text (`center`, `right`, `indent`, `ul`, `ol`, `table`) and add things (`img`, `url`, `hint`, `hr`). | `M:tutorials/ui/bbcode_in_richtextlabel.rst` | no |
| TEXT-032 | Without a bold or italic font, Godot makes the letters thicker or slants them itself. | `M:tutorials/ui/bbcode_in_richtextlabel.rst` | no |
| TEXT-033 | `[url]` only tells the game: `meta_clicked` with what was in the tag. It opens nothing by itself. The mouse gives `meta_hover_started` and `meta_hover_ended`. | `C:RichTextLabel.meta_clicked`, `C:RichTextLabel.meta_hover_started` | no |
| TEXT-034 | `[img]` puts a picture in the line, with a size, a colour, and a place against the letters. | `M:tutorials/ui/bbcode_in_richtextlabel.rst` | no |
| TEXT-035 | Setting `text` reads everything again. `append_text` only adds, but can't close a tag from an earlier call. | `C:RichTextLabel.append_text`, `C:RichTextLabel.text` | no |
| TEXT-036 | `fit_content` makes the label as high as its text. It is off by default; then the text scrolls. | `C:RichTextLabel.fit_content`, `C:RichTextLabel.scroll_active` | no |
| TEXT-037 | `scroll_following` stays at the bottom when text is added, for a chat or a log. | `C:RichTextLabel.scroll_following` | no |
| TEXT-038 | Text can't be selected by default (`selection_enabled`). | `C:RichTextLabel.selection_enabled` | no |
| TEXT-039 | `threaded` prepares long text in the background and sends `finished`. | `C:RichTextLabel.threaded`, `C:RichTextLabel.finished` | no |
| TEXT-040 | Moving effects: `wave` (50 high, 5 fast), `tornado` (radius 10), `shake` (20 times a second, strength 5), `rainbow`, `pulse` and `fade`. They stop when the game is paused. | `M:tutorials/ui/bbcode_in_richtextlabel.rst` | no |
| TEXT-041 | A `RichTextEffect` is an effect of your own. For each letter it gets the time and its number, and can change its place, colour, turn and whether it shows. | `C:RichTextEffect`, `C:CharFXTransform.offset`, `C:CharFXTransform.elapsed_time` | no |
| TEXT-042 | Estella uses tags with angle brackets: `b`, `i`, `color`, `size` and `font size`, `br` and `img`. They are off until `richText` is true. | `E:docs/astro/src/content/docs/ui/text.mdx` | no |
| TEXT-043 | In Estella a closing tag closes the last one that was opened, whichever it was. A closing tag too many does nothing. | `E:sdk/src/ui/text/rich-text-parser.ts:133` | no |
| TEXT-044 | Tags that Estella knows but can't draw (`u`, `s`, `outline`, `on`) are left out, and their text stays. | `E:sdk/src/ui/text/rich-text-parser.ts:139` | no |

## Fonts

| # | Spec | Source | Lasse |
|---|---|---|---|
| TEXT-045 | Without a font of your own, text uses Open Sans SemiBold at 16 px. | `M:tutorials/ui/gui_using_fonts.rst` | differs: the font of the system, bold |
| TEXT-046 | Fonts can be TTF, OTF, WOFF, WOFF2, or pictures of letters: BMFont, or a picture with letters in a grid. | `M:tutorials/ui/gui_using_fonts.rst` | no |
| TEXT-047 | A pixel font needs no smoothing, places on whole pixels, and a size that is a whole number of times its own. Otherwise it gets blurred. | `M:tutorials/ui/gui_using_fonts.rst` | no |
| TEXT-048 | If a font misses a letter, its fallbacks are tried in order. If none has it, a box with the number of the character shows. | `C:Font.fallbacks`, `M:tutorials/ui/gui_using_fonts.rst` | partly: the browser finds another font |
| TEXT-049 | Letters are normally drawn for each size apart, and blur when enlarged. An MSDF font stays sharp at every size, but very small text looks worse. | `M:tutorials/ui/gui_using_fonts.rst` | partly: drawn at twice the size or more |
| TEXT-050 | An outline of an MSDF font can be at most half of its pixel range: 8 px with the default 16. | `M:tutorials/ui/gui_using_fonts.rst` | no |
| TEXT-051 | A letter is drawn the first time it is needed, which can cause a small delay. It can be prepared while loading. | `M:tutorials/ui/gui_using_fonts.rst` | no |
| TEXT-052 | `FontVariation` changes a font without another file: weight, slant, and extra space between letters, words and lines. | `C:FontVariation.variation_embolden`, `C:FontVariation.spacing_glyph` | no |
| TEXT-053 | A variable font has all weights in one file. | `M:tutorials/ui/gui_using_fonts.rst`, `E:docs/astro/src/content/docs/ui/text.mdx` | no |
| TEXT-054 | Emoji work from fonts with pictures or SVG, not from fonts of the kind COLR. | `M:tutorials/ui/gui_using_fonts.rst` | partly: the browser's own emoji |
| TEXT-055 | The width of a text isn't the sum of its letters' widths: some pairs stand closer together. | `C:Font.get_string_size` | no |
| TEXT-056 | Estella draws letters as pictures while they are at their own size (within 2 %), and as shapes with a sharp edge while they are scaled. 0.4 s after the scale is back at 1 it returns to pictures. | `E:docs/astro/src/content/docs/ui/text.mdx` | no |
| TEXT-057 | Letters of 128 px and larger on the screen are always drawn as shapes. A picture of a letter is at most 512 px. | `E:docs/astro/src/content/docs/ui/text.mdx` | no |
| TEXT-058 | A font by name that isn't on the computer is silently replaced by another. A font that comes with the game goes before a name. | `E:docs/astro/src/content/docs/ui/text.mdx` | no |
| TEXT-059 | `preloadGlyphs` prepares letters in advance, for at most 4 ms each frame. A page of 1024×1024 letters takes 4 MB. | `E:docs/astro/src/content/docs/ui/text.mdx` | no |
| TEXT-060 | Estella places letters by their own width only: no closer pairs, no joined letters. | `E:sdk/src/ui/text/layout.ts:87`, `E:sdk/src/ui/text/bitmap-font.ts:57` | no |

## Right to left

| # | Spec | Source | Lasse |
|---|---|---|---|
| TEXT-061 | `text_direction` sets which way text runs: automatic, from left to right, from right to left, or as its parent. | `C:Label.text_direction`, `C:Control.TEXT_DIRECTION_AUTO` | no |
| TEXT-062 | The whole interface is mirrored for a language that is written from right to left: anchors and containers go the other way. That happens by itself only if a translation for that language is loaded. | `C:Control.layout_direction`, `C:Control.LAYOUT_DIRECTION_APPLICATION_LOCALE` | no |
| TEXT-063 | `is_layout_rtl` tells whether a control is mirrored. Something that always goes the same way, such as a clock, sets `layout_direction` itself. | `C:Control.is_layout_rtl`, `C:Control.layout_direction` | no |
| TEXT-064 | File paths and web addresses need `structured_text_bidi_override`, or their parts change places. | `C:Label.structured_text_bidi_override` | no |
| TEXT-065 | With Godot's simple text server (`TextServerFallback`) the interface is never mirrored. | `C:Control.LAYOUT_DIRECTION_APPLICATION_LOCALE` | no |
| TEXT-066 | Estella's guides and its text layout have nothing for text from right to left. | `E:docs/astro/src/content/docs/assets/localization.mdx`, `E:sdk/src/ui/text/layout.ts:87` | no |

**Easy to get wrong**
- Words jump to the next line while they appear, unless the layout is done first (TEXT-022).
- What a player types can break or fake the look of a text with tags (TEXT-030).
- `[url]` does nothing until the game listens (TEXT-033).
- A theme colour on a label with `LabelSettings` has no effect (TEXT-007).
- A pixel font at one and a half times its size is blurred or uneven (TEXT-047).

**Godot and Estella differ**
- Estella chooses the way of drawing by itself (TEXT-056); in Godot MSDF is a choice for each font (TEXT-049).
- Godot has letter by letter (TEXT-021), moving letters, links and tables; Estella's rich text has only looks and pictures.
- Godot can show text from right to left and mirror the whole interface (TEXT-062); Estella doesn't.

# LANG: translations

## Finding a text

| # | Spec | Source | Lasse |
|---|---|---|---|
| LANG-001 | `tr(key)` gives the text in the current language. If there is none, the key itself comes back. | `C:Object.tr`, `C:TranslationServer.translate` | no |
| LANG-002 | Controls translate their text themselves: a `Label` with a key as its text shows the translation. | `C:Node.auto_translate_mode`, `C:ProjectSettings.internationalization/rendering/root_node_auto_translate` | no |
| LANG-003 | `auto_translate_mode` off keeps the text as it is, for names of players. It counts for everything inside too, unless that says otherwise. | `C:Node.auto_translate_mode` | no |
| LANG-004 | A `context` separates the same word with two meanings, such as "Close" for a door and "close" for near. A control can't give a context for its own text; code has to use `tr`. | `C:Object.tr`, `C:Translation.add_message`, `M:tutorials/i18n/localization_using_spreadsheets.rst` | no |
| LANG-005 | If the chosen language has no translation for a key, the fallback language is used, "en" by default. | `C:ProjectSettings.internationalization/locale/fallback`, `S:core/string/translation_domain.cpp:361` | no |
| LANG-006 | `set_locale` changes the language while the game runs. It writes the name in the standard way: `en-US` becomes `en_US`. Setting the same language again does nothing, and an empty name is an error. | `C:TranslationServer.set_locale`, `S:core/string/translation_server.cpp:483` | no |
| LANG-007 | Without an exact match the closest one is used. `compare_locales` gives 10 for the same and 0 for another language. The same language gives 5, plus or minus 1 for each of script, country and variant that both have. | `C:TranslationServer.compare_locales`, `S:core/string/translation_server.cpp:340`, `S:core/string/translation_server.cpp:350` | no |
| LANG-008 | So `en_US` also serves a player with `en_GB`, if there is nothing closer. | `S:core/string/translation_server.cpp:362`, `S:core/string/translation_domain.cpp:223` | no |
| LANG-009 | This is decided for each key: if the closest translation doesn't have it, the next one is used, before the fallback language. | `S:core/string/translation_domain.cpp:225` | no |
| LANG-010 | After a change of language, every node gets `NOTIFICATION_TRANSLATION_CHANGED`. Text that code has put together must be made again then. | `C:Node.NOTIFICATION_TRANSLATION_CHANGED` | no |
| LANG-011 | Digits are shown as the language writes them, unless `localize_numeral_system` is false. | `C:Control.localize_numeral_system`, `C:TranslationServer.format_number` | no |
| LANG-012 | A `TranslationDomain` is a set of translations of its own. A part of the game can use another one than the rest. | `C:TranslationDomain`, `C:Node.set_translation_domain` | no |
| LANG-013 | Estella looks in the current language, then in the fallback ("en"), and then gives back the key. | `E:sdk/src/i18n/Localization.ts:108` | no |
| LANG-014 | `{name}` in a text is replaced by a value. One that isn't given stays as it is written. | `E:sdk/src/i18n/Localization.ts:36` | no |
| LANG-015 | A label with an `i18nKey` looks up its text every frame, so another language, or a table that loads later, shows by itself. Text that code writes there is lost. | `E:docs/astro/src/content/docs/assets/localization.mdx` | no |
| LANG-016 | Pictures and sounds can have another version for each language, chosen by a table in the project. Fonts can't; for those there are fallback fonts. | `M:tutorials/i18n/internationalizing_games.rst` | no |
| LANG-017 | The language of the player's system is used only if there is a table for it and the game hasn't chosen one. | `E:docs/astro/src/content/docs/assets/localization.mdx`, `E:sdk/src/i18n/Localization.ts:146` | no |
| LANG-018 | If there is no exact match, Estella takes a table with the same main language: `en-GB` finds `en`. Otherwise none. | `E:sdk/src/i18n/Localization.ts:170` | no |

## Plurals

| # | Spec | Source | Lasse |
|---|---|---|---|
| LANG-019 | `tr_n(one, many, n)` chooses the form for a number. The rules come from the language, because some have more than two forms. | `C:Object.tr_n`, `S:core/string/translation.cpp:215` | no |
| LANG-020 | Without a translation, `tr_n` gives the first text for exactly 1 and the second for everything else. | `S:core/string/translation_domain.cpp:384` | no |
| LANG-021 | Plurals are for whole numbers from 0. A negative number is an error. | `S:core/string/translation.cpp:184`, `M:tutorials/i18n/internationalizing_games.rst` | no |
| LANG-022 | A language that misses one of its forms gives an error when a number needs it. | `S:core/string/translation.cpp:191` | no |
| LANG-023 | `plural_rules_override` replaces a language's rules. If it is empty or wrong, the normal rules count, and then those of English. | `C:Translation.plural_rules_override` | no |
| LANG-024 | Plurals work in gettext files (PO), and since Godot 4.6 also in CSV tables with a `?plural` column. The other forms go in the rows below, with an empty key. | `M:tutorials/i18n/localization_using_spreadsheets.rst`, `C:ResourceImporterCSVTranslation` | no |
| LANG-025 | A row `?pluralrule` in a CSV table gives a language its own rule. | `M:tutorials/i18n/localization_using_spreadsheets.rst` | no |
| LANG-026 | Controls don't translate texts with plural forms by themselves; code has to call `tr_n`. | `M:tutorials/i18n/localization_using_spreadsheets.rst` | no |
| LANG-027 | Estella has six forms: `zero`, `one`, `two`, `few`, `many` and `other`. A form that is missing becomes `other`, which every text must have. | `E:docs/astro/src/content/docs/assets/localization.mdx`, `E:sdk/src/i18n/Localization.ts:50` | no |
| LANG-028 | The number comes from `count`, and is 0 if that isn't given. A `zero` form is used for 0 in every language. | `E:sdk/src/i18n/Localization.ts:129`, `E:sdk/src/i18n/Localization.ts:48` | no |
| LANG-029 | Only the rule for English is built in: `one` for 1, otherwise `other`. The game adds others with `setPluralSelector`. | `E:docs/astro/src/content/docs/assets/localization.mdx`, `E:sdk/src/i18n/Localization.ts:34` | no |
| LANG-030 | If the text comes from the fallback language, the rule of that language chooses the form. | `E:sdk/src/i18n/Localization.ts:130` | no |

## Files and tools

| # | Spec | Source | Lasse |
|---|---|---|---|
| LANG-031 | In a CSV table the first column holds the keys and the first row the languages. Columns that start with `_` are ignored, for notes. | `C:ResourceImporterCSVTranslation` | no |
| LANG-032 | A CSV table must be UTF-8 without a byte order mark. Keys are different if their capitals are. | `M:tutorials/i18n/localization_using_spreadsheets.rst` | no |
| LANG-033 | A `?context` column in a CSV table tells equal keys apart. | `M:tutorials/i18n/localization_using_spreadsheets.rst` | no |
| LANG-034 | In a CSV table, `\n` in a translation becomes a new line by default, but not in a key. | `C:ResourceImporterCSVTranslation.unescape_translations`, `C:ResourceImporterCSVTranslation.unescape_keys` | no |
| LANG-035 | Estella has one JSON file for each language. A mistake is reported with the file and the key. | `E:docs/astro/src/content/docs/assets/localization.mdx`, `E:sdk/src/i18n/Localization.ts:180` | no |
| LANG-036 | If two tables have the same key, the one that is loaded later counts. | `E:docs/astro/src/content/docs/assets/localization.mdx` | no |
| LANG-037 | Estella's editor shows all languages next to each other, marks what isn't translated, and reads and writes Excel, CSV and XLIFF. | `E:docs/astro/src/content/docs/assets/localization.mdx` | no |
| LANG-038 | A pretend language shows what isn't translated and what doesn't fit: letters with accents, and brackets around each text. Godot can also make it longer (0 % by default), pretend that it goes from right to left, or show only `*`. | `C:TranslationDomain.pseudolocalization_enabled`, `C:TranslationDomain.pseudolocalization_expansion_ratio`, `C:TranslationDomain.pseudolocalization_override_enabled` | no |
| LANG-039 | In Godot, the pretend language leaves `%s` and the like alone, and isn't used for texts from `tr_n`. | `S:core/string/translation_domain.cpp:100`, `C:ProjectSettings.internationalization/pseudolocalization/skip_placeholders`, `S:core/string/translation_domain.cpp:365`, `S:core/string/translation_domain.cpp:383` | no |
| LANG-040 | Estella's pretend language makes texts 35 % longer by default, and leaves `{name}` and tags alone. | `E:sdk/src/i18n/pseudo-localization.ts:15` | no |
| LANG-041 | A `placeholderI18nKey` translates the hint in an empty field. | `E:docs/astro/src/content/docs/assets/localization.mdx` | no |

**Easy to get wrong**
- A player named "Play" gets a translated name, because controls translate their text themselves (LANG-002).
- `Translation` in Godot's class reference still says that only PO files have plurals. That is out of date: the manual and the CSV importer describe how to write them (LANG-024).
- A label with a plural key shows no plural by itself (LANG-026).
- In Estella, Russian or Polish plurals are wrong until the game adds a rule (LANG-029).

**Godot and Estella differ**
- Godot uses the normal text as a key if one wants; Estella has names for texts, and values in them by name.
- Godot takes a neighbouring variant (`en_US` for `en_GB`, LANG-008); Estella only the same main language without a region.
- Estella doesn't use the browser's `Intl`, so that the result is the same everywhere.

## Covered

**From Godot:** `Control`, `Container`, `BoxContainer` (and H, V), `GridContainer`, `FlowContainer`, `MarginContainer`, `CenterContainer`, `AspectRatioContainer`, `PanelContainer`, `SplitContainer`, `FoldableContainer`, `FoldableGroup`, `ScrollContainer`, `ScrollBar`, `TabContainer`, `TabBar`, `SubViewportContainer`, `BaseButton`, `Button`, `ButtonGroup`, `TouchScreenButton`, `CheckBox`, `CheckButton`, `LinkButton`, `OptionButton`, `TextureButton`, `Range`, `Slider`, `SpinBox`, `ProgressBar`, `TextureProgressBar`, `LineEdit`, `TextEdit`, `ItemList`, `Tree`, `TreeItem`, `Popup`, `PopupMenu`, `Window` (as a popup), `AcceptDialog`, `ConfirmationDialog`, `ColorPicker`, `ColorRect`, `TextureRect`, `NinePatchRect`, `VideoStreamPlayer`, `CanvasLayer`, `Label`, `LabelSettings`, `RichTextLabel`, `RichTextEffect`, `CharFXTransform`, `Font`, `FontVariation`, `SystemFont`, `TextServer` (choices only), `Theme`, `StyleBox`, `StyleBoxFlat`, `StyleBoxTexture`, `Translation`, `TranslationServer`, `TranslationDomain`, the CSV importer; the manual's `tutorials/ui` and `tutorials/i18n` (without the gettext guide); the source code of the widgets in `scene/gui` for the order of their signals and for keys, `scene/theme` (how a value is found) and `core/string` (translations). **From Estella:** all guides in `ui`, `assets/localization`, and `sdk/src/ui` (input, text) and `sdk/src/i18n`.

**Left out:** `CodeEdit` (for a code editor), `GraphEdit` and `GraphNode` (for tools), `EditorInspector`, `FileSystemDock`, `ScriptEditor` and other editor classes (Godot's own editor), `FileDialog` (files of the computer), `MenuBar` (desktop menus), `Separator`, `Panel`, `ReferenceRect`, `StyleBoxLine`, `StyleBoxEmpty` (small, nothing surprising), `MenuButton`, `ColorPickerButton` (button plus known popup), `TextLine`, `TextParagraph`, `FontFile` (for drawing by hand), Estella's UI debugger (a tool).

**Not in our sources:** the source code of the text server (how letters are shaped and lines are broken). **Not checked in the code:** the specs of `ColorPicker`, `TextureProgressBar` and `RichTextLabel` come from the class reference only.
