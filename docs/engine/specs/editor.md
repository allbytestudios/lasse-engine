# Editor

How the editors of Godot and Estella behave: working with a scene, changing properties, sheets and animations, files, running, code, plugins and settings. How to read a spec is in [README.md](README.md).
Godot's defaults come from the source of its editor; distances in pixels there grow with the scale of the editor's own screen. Estella's editor is closed, so its rows come from its guides.

# Scene dock and viewport (ED)

## The scene tree

| # | Spec | Source | Lasse |
|---|---|---|---|
| ED-001 | A scene has exactly one root node. Everything else is below it. | `M:getting_started/step_by_step/nodes_and_scenes.rst` | yes |
| ED-002 | An empty scene dock offers buttons for the kind of root: 2D scene (`Node2D`), user interface (`Control`), or any other node through a search dialog. | `M:getting_started/step_by_step/nodes_and_scenes.rst` | differs: you make an "object" or a "room" from a sheet, and the root isn't chosen |
| ED-003 | The dialog for a new node filters while you type. The new node becomes the selected one. | `M:getting_started/step_by_step/nodes_and_scenes.rst` | no: there is a fixed list of things to add |
| ED-004 | The dock shows the nodes as a tree. `Ctrl+Up` and `Ctrl+Down` move the chosen nodes one place among their siblings. When one of them is already at the end, none of them moves. | `S:editor/docks/scene_tree_dock.cpp:4811`, `S:editor/docks/scene_tree_dock.cpp:4812`, `S:editor/docks/scene_tree_dock.cpp:862` | no: rooms are shown as a flat list, and order and parents can't be changed |
| ED-005 | Dropping a node on another makes it a child, at the end. Dropping it between two puts it at that place, and just below a node with open children it becomes the first child. | `S:editor/docks/scene_tree_dock.cpp:3581`, `S:editor/docks/scene_tree_dock.cpp:3590`, `S:editor/docks/scene_tree_dock.cpp:3604` | no |
| ED-006 | A node that gets another parent stays where it is seen. With `Shift` while dropping it keeps its own numbers instead, and so jumps along with the new parent. | `S:editor/docks/scene_tree_dock.cpp:3791`, `S:editor/docks/scene_tree_dock.cpp:2520` | no |
| ED-007 | Several nodes that are dragged together keep the order of the tree, whatever the order in which they were chosen. | `S:editor/docks/scene_tree_dock.cpp:2401` | no |
| ED-008 | A node can't be put in itself or in one of its own descendants. Dropping it where it already is makes no step to undo. | `S:editor/docks/scene_tree_dock.cpp:2407`, `S:editor/docks/scene_tree_dock.cpp:2437`, `S:editor/docks/scene_tree_dock.cpp:2428` | no |
| ED-009 | Undoing a move in the tree brings back the parent, the place among the siblings, the name and the position. | `S:editor/docks/scene_tree_dock.cpp:2539`, `S:editor/docks/scene_tree_dock.cpp:2559`, `S:editor/docks/scene_tree_dock.cpp:2567` | no |
| ED-010 | Nodes inside a placed scene can't be rearranged, and nothing can be dragged while the tree is filtered. | `S:editor/scene/scene_tree_editor.cpp:1988`, `S:editor/scene/scene_tree_editor.cpp:1982` | differs: the contents of a placed object aren't shown in the room |
| ED-011 | While something is dragged, a closed branch opens by itself after twice the `dragging_hover_wait_seconds` (0.5), so after one second. | `S:editor/scene/scene_tree_editor.cpp:1373`, `S:editor/settings/editor_settings.cpp:513` | no |
| ED-012 | "Reparent to new node" takes the place of the topmost selected node. With `center_node_on_reparent` on (off by default), the new parent stands at the average position of the selected nodes. | `S:editor/docks/scene_tree_dock.cpp:3130`, `S:editor/docks/scene_tree_dock.cpp:3185`, `S:editor/docks/scene_tree_dock.cpp:3177`, `S:editor/settings/editor_settings.cpp:693` | no |
| ED-013 | Selecting several nodes and one of their descendants counts only the topmost ones for moving, so that a child isn't moved twice (`get_top_selected_nodes`). | `C:EditorSelection.get_top_selected_nodes` | no: one thing is selected at a time |
| ED-014 | `Ctrl+A` adds a child, `Ctrl+D` duplicates, `Del` deletes after a question, `Shift+Del` deletes without one, `Ctrl+Shift+C` copies the node's path. | `S:editor/docks/scene_tree_dock.cpp:4800`, `S:editor/docks/scene_tree_dock.cpp:4813`, `S:editor/docks/scene_tree_dock.cpp:4823`, `S:editor/docks/scene_tree_dock.cpp:4822`, `S:editor/docks/scene_tree_dock.cpp:4818` | partly: `Ctrl+D` for objects in a room and `Del`; deleting never asks, undo brings it back |
| ED-015 | A copy stands directly after the last selected node with the same parent, gets a free name and becomes the selection. The scene's root can't be copied. | `S:editor/docks/scene_tree_dock.cpp:933`, `S:editor/docks/scene_tree_dock.cpp:964`, `S:editor/docks/scene_tree_dock.cpp:962`, `S:editor/docks/scene_tree_dock.cpp:973`, `S:editor/docks/scene_tree_dock.cpp:908` | partly: the copy is selected and gets a free name; it is put a little to the side |
| ED-016 | The question before deleting names the node, or the number of nodes, and says when children go with it. | `S:editor/docks/scene_tree_dock.cpp:1151`, `S:editor/docks/scene_tree_dock.cpp:1149`, `S:editor/docks/scene_tree_dock.cpp:1141` | no: undo brings it back |
| ED-017 | Undoing a deletion puts the node back under the same parent and at the same place among its siblings. | `S:editor/docks/scene_tree_dock.cpp:2870`, `S:editor/docks/scene_tree_dock.cpp:2871` | yes |
| ED-018 | Deleting the root empties the scene. Undo brings back the whole scene. | `S:editor/docks/scene_tree_dock.cpp:2834`, `S:editor/docks/scene_tree_dock.cpp:2835` | no: the root can't be deleted |
| ED-019 | `Ctrl+V` puts copied nodes in the last selected node, or in the root when nothing is selected. `Ctrl+Shift+V` puts them beside it, but not beside the root. A scene can't be pasted into itself. | `S:editor/docks/scene_tree_dock.cpp:4353`, `S:editor/docks/scene_tree_dock.cpp:4358`, `S:editor/docks/scene_tree_dock.cpp:4366`, `S:editor/docks/scene_tree_dock.cpp:4362`, `S:editor/docks/scene_tree_dock.cpp:4348` | no |
| ED-020 | When animation tracks point to a node that you delete, the question has a box to delete those tracks too, also with "Delete (No Confirm)". The setting for this is on by default. Cutting a node always takes its tracks away. | `S:editor/docks/scene_tree_dock.cpp:1131`, `S:editor/docks/scene_tree_dock.cpp:1159`, `S:editor/docks/scene_tree_dock.cpp:2840`, `S:editor/settings/editor_settings.cpp:690` | no: there are no tracks yet |
| ED-021 | Renaming or moving a node also changes the paths in the animation tracks that use it (`autorename_animation_tracks`, on), except in imported tracks. | `S:editor/docks/scene_tree_dock.cpp:2206`, `S:editor/docks/scene_tree_dock.cpp:2287`, `S:editor/docks/scene_tree_dock.cpp:2245`, `S:editor/settings/editor_settings.cpp:1017` | partly: renaming updates doors that lead to it; there are no tracks |
| ED-022 | Node paths in the properties of other nodes change too, also inside lists, dictionaries and built-in resources. Paths in resource files of their own don't. | `S:editor/docks/scene_tree_dock.cpp:2107`, `S:editor/docks/scene_tree_dock.cpp:2113`, `S:editor/docks/scene_tree_dock.cpp:2132`, `S:editor/docks/scene_tree_dock.cpp:2168` | partly: only the doors |
| ED-023 | Batch rename (`Shift+F2`) renames all selected nodes at once. `F2` renames one. | `S:editor/docks/scene_tree_dock.cpp:4797`, `S:editor/docks/scene_tree_dock.cpp:4794` | no |
| ED-024 | The names of new nodes follow a casing setting (default PascalCase), and the number behind a repeated name has no separator by default. | `C:ProjectSettings.editor/naming/node_name_casing`, `C:ProjectSettings.editor/naming/node_name_num_separator` | differs: a repeated name gets `-2`, `-3` and so on |
| ED-025 | A name with forbidden characters is cleaned up, and a message lists those characters. Spaces at both ends are cut off. An empty name becomes the name of the class. | `S:editor/scene/scene_tree_editor.cpp:1523`, `S:editor/scene/scene_tree_editor.cpp:1527`, `S:editor/scene/scene_tree_editor.cpp:1543`, `S:editor/scene/scene_tree_editor.cpp:1560` | partly: an empty or repeated name isn't used |
| ED-026 | A node can be marked "Access as Unique Name" (or by typing `%` in front while renaming). The tree then shows `%`, and scripts in the same scene can find it as `%Name` wherever it is. It doesn't work across scenes. | `M:tutorials/scripting/scene_unique_nodes.rst` | no |
| ED-027 | The root can't have a unique name in its own scene. A unique name that exists already is refused with a message. Taking the mark away asks first (a setting, on). | `S:editor/scene/scene_tree_editor.cpp:1513`, `S:editor/scene/scene_tree_editor.cpp:1577`, `S:editor/settings/editor_settings.cpp:555` | no |
| ED-028 | A node with a wrong setup shows a yellow warning sign. The text is only made again when the node asks for it or the scene is opened again. | `M:tutorials/plugins/running_code_in_the_editor.rst` | partly: a few notes in the panels, such as frames that don't divide evenly |
| ED-029 | With `auto_expand_to_selected` (on), selecting a node in the viewport opens the branches of the tree that hide it. | `C:EditorSettings.docks/scene_tree/auto_expand_to_selected`, `S:editor/settings/editor_settings.cpp:692` | no: the list is flat |
| ED-030 | The filter of the tree hides parents that don't match (`hide_filtered_out_parents`, on). | `C:EditorSettings.docks/scene_tree/hide_filtered_out_parents`, `S:editor/settings/editor_settings.cpp:694` | no |
| ED-031 | Changing the type of a node keeps its name, children, connections, and every value that differs from the default and that the new type also has. | `S:editor/docks/scene_tree_dock.cpp:3251`, `S:editor/docks/scene_tree_dock.cpp:3272`, `S:editor/docks/scene_tree_dock.cpp:3283`, `S:editor/docks/scene_tree_dock.cpp:3295` | no |
| ED-032 | Estella: the outliner has folders that only sort, jumps to a name while you type it, renames with F2, hides an entity in the edit view only, and locks it. | `E:docs/astro/src/content/docs/editor/scenes.mdx` | no |
| ED-033 | Estella: every way to add something (menu, drop, paste, duplicate) goes through the same code and is one step to undo. | `E:docs/astro/src/content/docs/editor/scenes.mdx` | yes: every edit is a function on the project, one step each |

## Scenes inside scenes

| # | Spec | Source | Lasse |
|---|---|---|---|
| ED-034 | A saved scene can be placed in others any number of times. Each place shows as one node with its contents hidden, and gets a name of its own. | `M:getting_started/step_by_step/instancing.rst` | yes |
| ED-035 | Saving the source scene changes all its places. | `M:getting_started/step_by_step/instancing.rst` | yes |
| ED-036 | A property changed at one place beats the source scene there, also after the source changes. The inspector shows an arrow to go back to the source's value. | `M:getting_started/step_by_step/instancing.rst` | partly: name, position and size (and a door's settings) can differ; nothing shows or removes the difference |
| ED-037 | A resource inside a placed scene is shared by all places and can't be edited there until "Make Unique". | `M:getting_started/step_by_step/instancing.rst` | differs: only the scene itself has pictures and shapes; "Edit this object" goes there |
| ED-038 | A new scene can inherit from another one: it starts with its nodes and only keeps its own changes. | `C:EditorInterface.open_scene_from_path` | no |
| ED-039 | "Save branch as scene" needs exactly one node. It can't be the root, a placed scene, or something inside one. The file name on offer is the node's name. | `S:editor/docks/scene_tree_dock.cpp:1192`, `S:editor/docks/scene_tree_dock.cpp:1200`, `S:editor/docks/scene_tree_dock.cpp:1206`, `S:editor/docks/scene_tree_dock.cpp:1212`, `S:editor/docks/scene_tree_dock.cpp:1242` | no: an object is made from a sheet |
| ED-040 | Dropping a scene file from the file dock in the viewport places it as a sibling of the selected node, or a child if the root is selected. | `M:tutorials/2d/introduction_to_2d.rst` | partly: dropping an object in a room places it, always in the room's own group |
| ED-041 | While dropping, `Shift` makes it a child of the selected node, `Alt` a child of the root, `Alt+Shift` asks which type of node to make. | `M:tutorials/2d/introduction_to_2d.rst` | no |
| ED-042 | A picture that is dropped in the viewport becomes a node with the name of the file, at the snapped point under the pointer. The dropped files are one step to undo together. | `S:editor/scene/canvas_item_editor_plugin.cpp:6239`, `S:editor/scene/canvas_item_editor_plugin.cpp:6297`, `S:editor/scene/canvas_item_editor_plugin.cpp:6435` | partly: an object from the list is placed like this; a picture isn't |
| ED-043 | While dragging over the viewport, the picture or scene is shown at 70% opacity. | `S:editor/scene/canvas_item_editor_plugin.cpp:6174` | no: the object only appears after dropping |
| ED-044 | Dropping more than one file on a view without a scene is refused, and so is a scene that would contain itself. | `S:editor/scene/canvas_item_editor_plugin.cpp:6489`, `S:editor/scene/canvas_item_editor_plugin.cpp:6514` | differs: a room only takes objects, so there is no circle |
| ED-045 | Dropping a sound in the viewport makes a sound player there. | `S:editor/scene/canvas_item_editor_plugin.cpp:6305` | no: there are no sounds in the editor |
| ED-046 | A file that is dropped on a node in the tree goes in the property that takes that type. If several do, a menu asks which. | `S:editor/docks/scene_tree_dock.cpp:3680`, `S:editor/docks/scene_tree_dock.cpp:3664` | no |
| ED-047 | A script that is dropped on a node is attached to it. With `Ctrl` a child is made with that script. | `S:editor/docks/scene_tree_dock.cpp:3754`, `S:editor/docks/scene_tree_dock.cpp:3706`, `S:editor/docks/scene_tree_dock.cpp:3721` | no |
| ED-048 | Estella: dropping an image makes a sprite at that point, dropping a prefab makes an instance. | `E:docs/astro/src/content/docs/editor/scenes.mdx` | partly: a picture dropped on the page is imported as a sheet |

## Several scenes open

| # | Spec | Source | Lasse |
|---|---|---|---|
| ED-049 | Each open scene has a tab. `Ctrl+Tab` goes to the next, `Ctrl+Shift+W` closes one, `Ctrl+Shift+T` opens the last closed one again. | `M:tutorials/editor/default_key_mapping.rst` | differs: one project with a list; a browser keeps `Ctrl+Tab` and `Ctrl+Shift+T` for itself |
| ED-050 | With `restore_scenes_on_load` (on), the scenes of last time open again. | `C:EditorSettings.interface/scene_tabs/restore_scenes_on_load`, `S:editor/settings/editor_settings.cpp:631` | partly: the project is opened again, not what was selected |
| ED-051 | Closing a scene through `close_scene` throws away its changes without asking. It gives an error when there is no scene. | `C:EditorInterface.close_scene` | no: nothing is closed |
| ED-052 | `Ctrl+S` saves the scene, `Ctrl+Shift+S` saves it under another name, `Ctrl+Shift+Alt+S` saves all. | `M:tutorials/editor/default_key_mapping.rst` | differs: every change is saved by itself; "Save a copy" downloads one file |
| ED-053 | The editor can save when its window loses the focus (`save_on_focus_loss`, off). | `C:EditorSettings.interface/editor/save_on_focus_loss`, `S:editor/settings/editor_settings.cpp:519` | differs: saves after every change |

## Selecting

| # | Spec | Source | Lasse |
|---|---|---|---|
| ED-054 | In select mode (`Q`) a click selects what is drawn on top: children come before their parent, and the last child first. Hidden nodes don't count. | `S:editor/scene/canvas_item_editor_plugin.cpp:5709`, `S:editor/scene/canvas_item_editor_plugin.cpp:655`, `S:editor/scene/canvas_item_editor_plugin.cpp:667`, `S:editor/scene/canvas_item_editor_plugin.cpp:2529` | yes: the topmost object |
| ED-055 | The `z_index` of nodes isn't looked at by a click, so a click can hit a node that is drawn behind another one. It only sorts the list of ED-063. | `S:editor/scene/canvas_item_editor_plugin.cpp:2529`, `S:editor/scene/canvas_item_editor_plugin.cpp:2418` | differs: the drawing order decides |
| ED-056 | A click on a node that is selected already leaves the whole selection as it is. So several nodes can be dragged by any one of them. | `S:editor/scene/canvas_item_editor_plugin.cpp:812` | differs: one thing is selected at a time |
| ED-057 | A click on something inside a placed scene selects the placed scene, unless its children were made editable. | `S:editor/scene/canvas_item_editor_plugin.cpp:696` | yes: a placed object is selected as a whole |
| ED-058 | Dragging from an empty place draws a box. Only what is completely inside is selected: all four corners, or the origin of a node without a size. | `S:editor/scene/canvas_item_editor_plugin.cpp:2533`, `S:editor/scene/canvas_item_editor_plugin.cpp:781`, `S:editor/scene/canvas_item_editor_plugin.cpp:788` | no: dragging from an empty place moves the view |
| ED-059 | Locked nodes and the children of a grouped node aren't taken by the box. | `S:editor/scene/canvas_item_editor_plugin.cpp:773`, `S:editor/scene/canvas_item_editor_plugin.cpp:758` | no |
| ED-060 | A box of up to 8 pixels counts as a click. The right mouse button cancels a box. | `S:editor/scene/canvas_item_editor_plugin.cpp:73`, `S:editor/scene/canvas_item_editor_plugin.cpp:2512`, `S:editor/scene/canvas_item_editor_plugin.cpp:2622` | no |
| ED-061 | A click on an empty place clears the selection, unless `Shift` is held. | `S:editor/scene/canvas_item_editor_plugin.cpp:2535` | yes, also with `Shift` |
| ED-062 | `Shift` adds to the selection. A `Shift`+click on a selected node takes it out. `Shift`+drag always draws a box, also when it starts on a node. | `S:editor/scene/canvas_item_editor_plugin.cpp:809`, `S:editor/scene/canvas_item_editor_plugin.cpp:801`, `S:editor/scene/canvas_item_editor_plugin.cpp:2533` | no |
| ED-063 | Clicking again doesn't go to what lies behind. For that, `Alt`+right click opens a list of all nodes under the pointer, or a mode of its own does with a left click. With only one node there it is selected at once. | `S:editor/scene/canvas_item_editor_plugin.cpp:2402`, `S:editor/scene/canvas_item_editor_plugin.cpp:2403`, `S:editor/scene/canvas_item_editor_plugin.cpp:2409` | no |
| ED-064 | With `Alt` the list also has locked nodes, marked "Locked", and shows the parts of a group, marked "Grouped". | `S:editor/scene/canvas_item_editor_plugin.cpp:2407`, `S:editor/scene/canvas_item_editor_plugin.cpp:2448`, `S:editor/scene/canvas_item_editor_plugin.cpp:2450` | no |
| ED-065 | A locked node (`Ctrl+L`) can't be selected or moved in the viewport, only in the tree. A click goes to what lies behind it. A padlock is shown, and `Ctrl+Shift+L` or a click on it unlocks. | `M:tutorials/2d/introduction_to_2d.rst`, `S:editor/scene/canvas_item_editor_plugin.cpp:721` | no |
| ED-066 | "Locked" and "grouped" are kept as metadata of the node, so they are saved in the scene for everyone. Setting one is a step to undo. | `S:editor/scene/canvas_item_editor_plugin.cpp:271`, `S:editor/scene/canvas_item_editor_plugin.cpp:704`, `S:editor/scene/canvas_item_editor_plugin.cpp:4900` | no |
| ED-067 | In a grouped node (`Ctrl+G`) a click on any child selects the group's root, and the topmost one when groups are inside each other. `Ctrl+Shift+G` ends that. | `M:tutorials/2d/introduction_to_2d.rst`, `S:editor/scene/canvas_item_editor_plugin.cpp:705` | partly: a placed object is always selected as a whole |
| ED-068 | `Esc` first cancels a drag that is going on, and otherwise clears the selection. Estella does the same. | `S:editor/scene/canvas_item_editor_plugin.cpp:2298`, `S:editor/scene/canvas_item_editor_plugin.cpp:2639`, `E:docs/astro/src/content/docs/editor/viewport.mdx` | partly: a click on nothing clears it; a drag can't be cancelled |
| ED-069 | `selection_changed` is sent when the selection changes, also when a script does it. Adding a node by script doesn't open it in the inspector. | `C:EditorSelection.selection_changed`, `C:EditorSelection.add_node` | no scripts in the editor |

## Moving, rotating, scaling

| # | Spec | Source | Lasse |
|---|---|---|---|
| ED-070 | In select mode a drag only starts after 8 pixels on the screen, so a shaky click moves nothing. | `S:editor/scene/canvas_item_editor_plugin.cpp:2571` | yes: 3 pixels |
| ED-071 | `Shift` while dragging keeps the move on the axis with the larger distance, measured after snapping. It can change its mind during the drag. | `S:editor/scene/canvas_item_editor_plugin.cpp:2275`, `S:editor/scene/canvas_item_editor_plugin.cpp:2277` | no |
| ED-072 | The right mouse button or `Esc` during a drag puts everything back. | `S:editor/scene/canvas_item_editor_plugin.cpp:2298`, `S:editor/scene/canvas_item_editor_plugin.cpp:2299` | no |
| ED-073 | A child of a container can't be moved, rotated or resized: a warning says that the container decides. Locked nodes in the selection stay behind, also with a warning. | `S:editor/scene/canvas_item_editor_plugin.cpp:278`, `S:editor/scene/canvas_item_editor_plugin.cpp:280`, `S:editor/scene/canvas_item_editor_plugin.cpp:2230` | no containers and no locks |
| ED-074 | `W` moves, `E` rotates and `R` scales. In the move mode a drag works from any place, also beside the node, and starts at once. | `S:editor/scene/canvas_item_editor_plugin.cpp:5720`, `S:editor/scene/canvas_item_editor_plugin.cpp:5729`, `S:editor/scene/canvas_item_editor_plugin.cpp:5738`, `S:editor/scene/canvas_item_editor_plugin.cpp:2188`, `S:editor/scene/canvas_item_editor_plugin.cpp:2200` | no: only moving; size is a number field, and there is no rotation |
| ED-075 | In select mode, `Alt`+drag moves the selection from anywhere, `Ctrl`+drag rotates and `Ctrl+Alt`+drag scales. | `S:editor/scene/canvas_item_editor_plugin.cpp:2188`, `S:editor/scene/canvas_item_editor_plugin.cpp:1569`, `S:editor/scene/canvas_item_editor_plugin.cpp:1986` | no |
| ED-076 | The arrows for one axis are squares of 10 pixels, 25 pixels from the node's origin. They follow the axes of the world, or of the node with `T` (local space). | `S:editor/scene/canvas_item_editor_plugin.cpp:75`, `S:editor/scene/canvas_item_editor_plugin.cpp:2215`, `S:editor/scene/canvas_item_editor_plugin.cpp:2219`, `S:editor/scene/canvas_item_editor_plugin.cpp:5787` | no |
| ED-077 | In select mode, one single node with a size has 8 handles. `Shift` keeps the proportions, `Alt` resizes from the middle, and it never gets smaller than its least size. | `S:editor/scene/canvas_item_editor_plugin.cpp:1815`, `S:editor/scene/canvas_item_editor_plugin.cpp:1882`, `S:editor/scene/canvas_item_editor_plugin.cpp:1883`, `S:editor/scene/canvas_item_editor_plugin.cpp:1889` | partly: rectangles of shapes have 8 handles, without `Shift` and `Alt`; objects have a size in % |
| ED-078 | With `Shift`, scaling changes both axes by the same amount. | `S:editor/scene/canvas_item_editor_plugin.cpp:2082`, `S:editor/scene/canvas_item_editor_plugin.cpp:2099`, `S:editor/scene/canvas_item_editor_plugin.cpp:2118` | yes: there is only one size |
| ED-079 | `Alt+W`, `Alt+E` and `Alt+R` put position, rotation and scale back to their defaults. | `S:editor/scene/canvas_item_editor_plugin.cpp:6066`, `S:editor/scene/canvas_item_editor_plugin.cpp:6067`, `S:editor/scene/canvas_item_editor_plugin.cpp:6068` | no |
| ED-080 | "Editable children" of a placed scene have their properties shown in the warning colour in the inspector. | `C:EditorProperty.draw_warning` | no |
| ED-081 | Dragging a scale handle past the other side makes the scale negative, which mirrors the node. | `M:tutorials/2d/introduction_to_2d.rst` | no |
| ED-082 | Rotation goes around the node's pivot, or its origin when it has none. With several nodes selected, each turns in its place. | `S:editor/scene/canvas_item_editor_plugin.cpp:1590`, `S:editor/scene/canvas_item_editor_plugin.cpp:1592` | partly: a sheet has "feet", which are the origin; no rotation |
| ED-083 | `Shift` with the pivot tool sets a temporary pivot at the pointer. Then all selected nodes turn around that point together. | `S:editor/scene/canvas_item_editor_plugin.cpp:1465`, `S:editor/scene/canvas_item_editor_plugin.cpp:1485`, `S:editor/scene/canvas_item_editor_plugin.cpp:1588` | no |
| ED-084 | `V` in select mode moves the pivot to the pointer. It snaps to the sides, the middle and the anchors of the node, to other nodes, to the grid and to whole pixels. | `S:editor/scene/canvas_item_editor_plugin.cpp:1468`, `S:editor/scene/canvas_item_editor_plugin.cpp:1494` | partly: click the sheet to put the feet there |
| ED-085 | Estella: with several entities selected you can choose the middle of all, the pivot of the main one, or each its own. A child of a selected parent isn't moved twice, and locked ones are left out. | `E:docs/astro/src/content/docs/editor/viewport.mdx` | no |
| ED-086 | The arrow keys move the selection by 1 pixel, in select and move mode. With `Shift` they move by one step of the grid, and the total distance is rounded to that step. | `S:editor/scene/canvas_item_editor_plugin.cpp:2309`, `S:editor/scene/canvas_item_editor_plugin.cpp:2342`, `S:editor/scene/canvas_item_editor_plugin.cpp:2345`, `S:editor/scene/canvas_item_editor_plugin.cpp:2350` | differs: `Shift` moves ten pixels |
| ED-087 | Holding an arrow key is one step to undo, which ends when the key is let go. | `S:editor/scene/canvas_item_editor_plugin.cpp:2311`, `S:editor/scene/canvas_item_editor_plugin.cpp:2386`, `S:editor/scene/canvas_item_editor_plugin.cpp:2388` | yes |
| ED-088 | With `Ctrl` an arrow key moves one selected node along its own turned axes. | `S:editor/scene/canvas_item_editor_plugin.cpp:2364`, `S:editor/scene/canvas_item_editor_plugin.cpp:2366` | no: nothing is turned |
| ED-089 | Estella: the arrow keys move by one grid step, with `Shift` by ten. | `E:docs/astro/src/content/docs/editor/viewport.mdx` | yes: one pixel, with `Shift` ten |
| ED-090 | Estella: `Alt`+drag leaves the original and moves a copy. | `E:docs/astro/src/content/docs/editor/viewport.mdx` | no |
| ED-091 | Estella: align needs at least two entities, equal distances at least three. | `E:docs/astro/src/content/docs/editor/viewport.mdx` | no |
| ED-092 | One drag is one step to undo, however many small moves it had. It holds the whole state of each changed node before and after. | `S:editor/scene/canvas_item_editor_plugin.cpp:942`, `S:editor/scene/canvas_item_editor_plugin.cpp:943`, `E:docs/astro/src/content/docs/editor/viewport.mdx` | yes: a step is a whole earlier project |
| ED-093 | A drag that ends where it began makes no step. | `S:editor/scene/canvas_item_editor_plugin.cpp:928`, `S:editor/scene/canvas_item_editor_plugin.cpp:933` | yes |
| ED-094 | The step says what happened: "Move" with the name and the new position for one node, or with the number of nodes. | `S:editor/scene/canvas_item_editor_plugin.cpp:2913`, `S:editor/scene/canvas_item_editor_plugin.cpp:2920` | partly: undo has no names |

## Snapping and rulers

| # | Spec | Source | Lasse |
|---|---|---|---|
| ED-095 | Smart snap (`Shift+S`) stops at the parent, at the node's own anchors, at sides and middles of nodes, at other nodes and at guides. Each can be switched off, and a line shows what it stops at. | `M:tutorials/2d/introduction_to_2d.rst`, `S:editor/scene/canvas_item_editor_plugin.cpp:5797`, `S:editor/scene/canvas_item_editor_plugin.cpp:5829`, `S:editor/scene/canvas_item_editor_plugin.cpp:5834` | no: a new picture is only put beside one with the same size at the start |
| ED-096 | Holding `Ctrl` turns smart snap round while you drag: on when it was off, and off when it was on. The grid doesn't change. | `S:editor/scene/canvas_item_editor_plugin.cpp:371`, `S:editor/scene/canvas_item_editor_plugin.cpp:469` | no |
| ED-097 | The nearest target wins, for x and y apart. At the same distance the first one counts, in this order: parent, own anchors, own sides, own middle, other nodes, guides, grid. | `S:editor/scene/canvas_item_editor_plugin.cpp:294`, `S:editor/scene/canvas_item_editor_plugin.cpp:381`, `S:editor/scene/canvas_item_editor_plugin.cpp:403`, `S:editor/scene/canvas_item_editor_plugin.cpp:413`, `S:editor/scene/canvas_item_editor_plugin.cpp:423`, `S:editor/scene/canvas_item_editor_plugin.cpp:435`, `S:editor/scene/canvas_item_editor_plugin.cpp:454`, `S:editor/scene/canvas_item_editor_plugin.cpp:469` | no |
| ED-098 | The reach of a target is counted in pixels of the screen, so it covers less of the scene the more you zoom in. | `S:editor/scene/canvas_item_editor_plugin.cpp:292` | no |
| ED-099 | The grid has no such reach: with grid snap on, a node is always on the grid, unless another target is nearer than the grid line. | `S:editor/scene/canvas_item_editor_plugin.cpp:483`, `S:editor/scene/canvas_item_editor_plugin.cpp:294` | yes: always on the grid, and there are no other targets |
| ED-100 | Of the parent, its two sides and its middle count, or its origin when it has no size. Of other nodes, only two corners or the origin count, not the middle. | `S:editor/scene/canvas_item_editor_plugin.cpp:392`, `S:editor/scene/canvas_item_editor_plugin.cpp:393`, `S:editor/scene/canvas_item_editor_plugin.cpp:396`, `S:editor/scene/canvas_item_editor_plugin.cpp:354`, `S:editor/scene/canvas_item_editor_plugin.cpp:358` | no |
| ED-101 | Other nodes only count when they have the same rotation as the node that moves. Guides and the grid only count when it isn't rotated. | `S:editor/scene/canvas_item_editor_plugin.cpp:349`, `S:editor/scene/canvas_item_editor_plugin.cpp:454`, `S:editor/scene/canvas_item_editor_plugin.cpp:469` | no |
| ED-102 | Of several nodes that move together, the top-left corner of the box around them snaps. Of one node its position does. | `S:editor/scene/canvas_item_editor_plugin.cpp:2250`, `S:editor/scene/canvas_item_editor_plugin.cpp:2248` | differs: only one at a time, by its position |
| ED-103 | Grid snap (`Shift+G`) uses a grid with an offset (0), a step for each axis (8 × 8) and a stronger line every 8 steps. | `S:editor/scene/canvas_item_editor_plugin.cpp:5806`, `S:editor/scene/canvas_item_editor_plugin.cpp:5469`, `S:editor/scene/canvas_item_editor_plugin.cpp:5470`, `S:editor/scene/canvas_item_editor_plugin.cpp:5471` | partly: one step for both axes ("Snap to pixels", default 1), no offset and no visible grid |
| ED-104 | Rotation snaps to 15 degrees and scale to 0.1, each switched on apart. Rotation also snaps while smart snap is on. | `S:editor/scene/canvas_item_editor_plugin.cpp:5472`, `S:editor/scene/canvas_item_editor_plugin.cpp:5474`, `S:editor/scene/canvas_item_editor_plugin.cpp:497`, `S:editor/scene/canvas_item_editor_plugin.cpp:5821`, `S:editor/scene/canvas_item_editor_plugin.cpp:5822` | no |
| ED-105 | "Snap relative" starts the grid at the node itself, or at the top-left corner of the selected nodes. So they move in whole steps and keep their distance to the grid. | `S:editor/scene/canvas_item_editor_plugin.cpp:475`, `S:editor/scene/canvas_item_editor_plugin.cpp:477` | differs: the place is always snapped to the grid itself |
| ED-106 | "Pixel snap" rounds the place to whole pixels, after all other snapping, when the node isn't rotated. | `S:editor/scene/canvas_item_editor_plugin.cpp:486`, `S:editor/scene/canvas_item_editor_plugin.cpp:488` | yes: the default |
| ED-107 | In select mode, `Ctrl` is needed for rotating and scaling, and the same key turns their snapping round. So a scale never snaps there, and a rotation snaps just when snapping is off. | `S:editor/scene/canvas_item_editor_plugin.cpp:1569`, `S:editor/scene/canvas_item_editor_plugin.cpp:497`, `S:editor/scene/canvas_item_editor_plugin.cpp:2135` | no |
| ED-108 | `Num *` doubles the grid step, at most 12 times. `Num /` halves it, but not below 1 pixel. Both only work while grid snap or the grid is on. | `S:editor/scene/canvas_item_editor_plugin.cpp:6064`, `S:editor/scene/canvas_item_editor_plugin.cpp:6065`, `S:editor/scene/canvas_item_editor_plugin.cpp:522`, `S:editor/scene/canvas_item_editor_plugin.cpp:525`, `S:editor/scene/canvas_item_editor_plugin.cpp:530` | no |
| ED-109 | The rulers choose their steps by the zoom, so that the lines are about 60 to 100 pixels of the screen apart. With grid snap on they follow the grid, at least 50 pixels apart. | `S:editor/scene/canvas_item_editor_plugin.cpp:3248`, `S:editor/scene/canvas_item_editor_plugin.cpp:3250`, `S:editor/scene/canvas_item_editor_plugin.cpp:3242` | no rulers |
| ED-110 | A guide is dragged out of a ruler: a vertical one from the left ruler, a horizontal one from the top, both at once from the corner. Letting it go on the ruler removes it. `Y` shows or hides them. | `S:editor/scene/canvas_item_editor_plugin.cpp:1235`, `S:editor/scene/canvas_item_editor_plugin.cpp:1252`, `S:editor/scene/canvas_item_editor_plugin.cpp:1218`, `S:editor/scene/canvas_item_editor_plugin.cpp:1306`, `S:editor/scene/canvas_item_editor_plugin.cpp:5924` | no |
| ED-111 | A guide can only be picked up again in a ruler, at most 8 pixels from it: a horizontal one in the left ruler and a vertical one in the top ruler. While dragging it snaps to the grid, to whole pixels and to other nodes. | `S:editor/scene/canvas_item_editor_plugin.cpp:1225`, `S:editor/scene/canvas_item_editor_plugin.cpp:1242`, `S:editor/scene/canvas_item_editor_plugin.cpp:1267` | no |
| ED-112 | Guides are saved in the scene, as metadata of its root, and adding, moving and removing one are steps to undo. "Clear guides" removes all. | `S:editor/scene/canvas_item_editor_plugin.cpp:1184`, `S:editor/scene/canvas_item_editor_plugin.cpp:1288`, `S:editor/scene/canvas_item_editor_plugin.cpp:5943` | no |
| ED-113 | Ruler mode (`M`) shows the distance, the angles and the places of two points. With grid snap on it also counts in grid steps. | `S:editor/scene/canvas_item_editor_plugin.cpp:5775`, `M:tutorials/2d/introduction_to_2d.rst` | no |

## Looking around

| # | Spec | Source | Lasse |
|---|---|---|---|
| ED-114 | The middle mouse button or `Space`+drag moves the view. The wheel zooms. | `M:tutorials/2d/introduction_to_2d.rst` | partly: dragging an empty place moves the view, the wheel zooms; no middle button or `Space` |
| ED-115 | What the wheel does is a setting: zoom (the default) or move the view (`2d_editor_panning_scheme`). With simple panning (off), `Space` moves the view without a button. | `C:EditorSettings.editors/panning/2d_editor_panning_scheme`, `C:EditorSettings.editors/panning/simple_panning`, `S:editor/settings/editor_settings.cpp:995`, `S:editor/settings/editor_settings.cpp:998` | no |
| ED-116 | Zooming keeps the point under the pointer where it is. Estella does the same. | `S:editor/scene/canvas_item_editor_plugin.cpp:4604`, `E:docs/astro/src/content/docs/editor/viewport.mdx` | yes |
| ED-117 | The wheel zooms by a factor (`zoom_speed_factor`, 1.1), and with `Alt` in whole-number steps. A setting turns the two round (`use_integer_zoom_by_default`, off). | `S:editor/scene/canvas_item_editor_plugin.cpp:1444`, `S:editor/scene/canvas_item_editor_plugin.cpp:1447`, `S:editor/settings/editor_settings.cpp:983`, `S:editor/settings/editor_settings.cpp:982` | partly: opens at a whole number that fits, then 20% a step, from 0.1 to 40 times |
| ED-118 | At a whole-number zoom, the view moves to whole pixels, so that small text and lines aren't blurred. | `S:editor/scene/canvas_item_editor_plugin.cpp:4611`, `S:editor/scene/canvas_item_editor_plugin.cpp:4615` | no |
| ED-119 | There are keys for fixed zooms from 3.125% to 1600%, each twice the one before. | `S:editor/scene/canvas_item_editor_plugin.cpp:5625`, `S:editor/scene/canvas_item_editor_plugin.cpp:5640`, `S:editor/scene/canvas_item_editor_plugin.cpp:5652` | no |
| ED-120 | A click on the percentage goes back to 100%. | `M:tutorials/2d/introduction_to_2d.rst` | no: "Show everything" fits the scene |
| ED-121 | `F` centres the selection. `Shift+F` also zooms so that it fills 90% of the view. | `S:editor/scene/canvas_item_editor_plugin.cpp:5941`, `S:editor/scene/canvas_item_editor_plugin.cpp:5942`, `S:editor/scene/canvas_item_editor_plugin.cpp:5204` | no |
| ED-122 | The viewport draws the edges of the game's screen at the base resolution (`viewport_border_color`). | `C:EditorSettings.editors/2d/viewport_border_color` | yes: the camera's frame is drawn |
| ED-123 | Estella: the edit view can show the game as on a chosen device, with black bars and the safe area. | `E:docs/astro/src/content/docs/editor/viewport.mdx` | no |
| ED-124 | The x axis is drawn red and the y axis green, with right and down as positive. | `M:tutorials/2d/introduction_to_2d.rst` | differs: same directions, no axes drawn |

## Copy, undo and shortcuts

| # | Spec | Source | Lasse |
|---|---|---|---|
| ED-125 | Each scene has its own undo history. There is one more for the whole project (settings and shared files, number 0) and one for changes in a running game (number -9). | `C:EditorUndoRedoManager.GLOBAL_HISTORY`, `C:EditorUndoRedoManager.REMOTE_HISTORY` | differs: one history for the whole project; in the studio each code file has its own |
| ED-126 | The history of an action is chosen by the first object it changes: a node of the open scene gives that scene's, a built-in resource its scene's, anything else the project's. Adding an object of another history to the same action is an error. | `S:editor/editor_undo_redo_manager.cpp:72`, `S:editor/editor_undo_redo_manager.cpp:81`, `S:editor/editor_undo_redo_manager.cpp:100`, `S:editor/editor_undo_redo_manager.cpp:110` | no: there is one |
| ED-127 | An undo step stores a name, what to do and what to undo. Committing it runs the "do" part at once unless told not to. | `C:UndoRedo.commit_action` | differs: a step is a whole earlier state of the project |
| ED-128 | Undo operations run in the order in which they were added, unless `backward_undo_ops` is on. | `C:UndoRedo.create_action` | differs: nothing to order |
| ED-129 | Steps with the same name can be merged: `MERGE_ENDS` keeps the first undo and the last do, `MERGE_ALL` keeps all of them. The default is not to merge; fields in the inspector use `MERGE_ENDS`. | `C:UndoRedo.MERGE_ENDS`, `C:UndoRedo.MERGE_ALL`, `S:editor/inspector/editor_inspector.cpp:5205` | yes: edits of one field or drag are one step, until the field is left |
| ED-130 | The number of steps is limited by `max_steps`. 0 means no limit, and the oldest go first. | `C:UndoRedo.max_steps` | yes: 200 |
| ED-131 | Changing the selection can be a step that doesn't mark the scene as unsaved (`mark_unsaved = false`). | `C:EditorUndoRedoManager.create_action` | differs: selecting isn't a step |
| ED-132 | A counter goes up with every step, and "unsaved" means that it differs from the count at the last save. | `C:UndoRedo.get_version` | differs: saved after every change |
| ED-133 | Doing something new after undo throws away what could be done again. | `C:UndoRedo.commit_action` | yes |
| ED-134 | Estella: a history panel lists the steps by name, and a click goes to that point in one go. | `E:docs/astro/src/content/docs/editor/history-scatter-health.mdx` | no |
| ED-135 | `Ctrl+Z` undoes and `Ctrl+Shift+Z` does it again. | `M:tutorials/editor/default_key_mapping.rst` | yes, also `Ctrl+Y` |
| ED-136 | The same key can do different things in different tools. The panel with the focus decides. | `M:tutorials/editor/default_key_mapping.rst` | yes |
| ED-137 | All shortcuts can be changed. | `E:docs/astro/src/content/docs/editor/shortcuts.mdx` | no |
| ED-138 | The command palette (`Ctrl+Shift+P`) finds every command by its name. Plugins add commands under a unique key of the form "section/command". | `C:EditorCommandPalette.add_command` | no: planned for the studio |
| ED-139 | Estella: "Go to anything" (`Ctrl+P`) finds files, entities, panels, commands and settings in one box. | `E:docs/astro/src/content/docs/editor/shortcuts.mdx` | no |

## Panels and layout

| # | Spec | Source | Lasse |
|---|---|---|---|
| ED-140 | Docks can be moved, resized and put in tabs. A layout can be saved under a name and brought back, and "Default" restores the first one. | `M:tutorials/editor/customizing_editor.rst` | no: fixed places; the studio has a divider and three views |
| ED-141 | Docks can float in a window of their own, except where only one window is allowed, such as the web. | `M:tutorials/editor/customizing_editor.rst`, `C:EditorInterface.is_multi_window_enabled` | no |
| ED-142 | Distraction-free mode (`Ctrl+Shift+F11`) hides the docks. | `C:EditorInterface.distraction_free_mode` | partly: the studio can hide the files and show only code or game |
| ED-143 | A feature profile hides node types, properties and whole docks, for example for beginners. Scenes that use them still open and run. Profiles can be exported as files. | `C:EditorFeatureProfile`, `M:tutorials/editor/managing_editor_features.rst` | no |
| ED-144 | In a profile a class can be hidden, or shown with a read-only inspector (`set_disable_class_editor`). | `C:EditorFeatureProfile.set_disable_class_editor` | no |
| ED-145 | Touch: holding a finger can count as a right click, two fingers can move and zoom, and handles are twice as large (on by default on a touch screen). Points of polygons are then grabbed within 32 pixels instead of 8. | `S:editor/settings/editor_settings.cpp:614`, `S:editor/settings/editor_settings.cpp:617`, `S:editor/settings/editor_settings.cpp:619`, `S:editor/settings/editor_settings.cpp:1009` | partly: pointer events work with a finger; no gestures and no larger handles |

**Easy to get wrong**

- ED-107: the same handle snaps in one mode and not in another.
- ED-058: a node that sticks out of the box a little isn't selected.
- ED-055: a click takes the wrong one of two that overlap.
- ED-099: with the grid on, other targets seem not to work.
- ED-006: a node jumps, or doesn't, depending on `Shift`.
- ED-126: changing a shared file and a node in one action puts the undo in only one of the two histories.
- ED-037 and ED-035: people think that they change one place and change all, or the other way round.
- ED-065: a locked node looks like a bug to someone who doesn't know the padlock.
- ED-136: browser shortcuts (`Ctrl+W`, `Ctrl+Tab`, `Ctrl+Shift+T`) can't be used by a page in a tab.

**Godot and Estella differ**

- Undo: Godot keeps one history per scene (ED-125), Estella shows one list of steps.
- Pivot: Godot has one pivot tool (ED-082, ED-083), Estella three ways to choose the middle of a selection.
- Arrow keys with `Shift`: Godot takes one step of the grid, Estella ten (ED-086).
- Estella keeps its layout per project, Godot by name.

# Inspector (INSP)

## Showing and finding properties

| # | Spec | Source | Lasse |
|---|---|---|---|
| INSP-001 | Selecting a node shows its properties, grouped by the class they come from. | `M:tutorials/editor/inspector_dock.rst` | differs: a panel made for each kind of thing, with a few fields |
| INSP-002 | The filter ignores case. It finds a name that contains the text, or that has its letters in the same order with gaps: "vsb" finds "Visibility". | `S:editor/inspector/editor_inspector.cpp:78`, `S:editor/inspector/editor_inspector.cpp:84` | no |
| INSP-003 | A property name with slashes makes nested sections. An exported group collects properties with the same prefix and leaves the prefix out of the label. | `C:EditorInspector`, `M:tutorials/scripting/gdscript/gdscript_exports.rst` | no |
| INSP-004 | The menu can open all sections, close all, or open only those with a changed value. | `M:tutorials/editor/inspector_dock.rst` | no |
| INSP-005 | Names can be shown as in code, capitalised, or translated. | `M:tutorials/editor/inspector_dock.rst` | no |
| INSP-006 | Resting the pointer on a name shows its description. The menu opens its documentation. | `M:tutorials/editor/inspector_dock.rst` | partly: some fields have a hint |
| INSP-007 | A property can be made a favourite. It then stands at the top for every object of that class. | `M:tutorials/editor/inspector_dock.rst` | no |
| INSP-008 | Arrows go back and forward through the objects that were inspected before. | `M:tutorials/editor/inspector_dock.rst` | no |
| INSP-009 | Values that change by themselves are read again every 0.2 seconds (`auto_refresh_interval`). | `C:EditorSettings.docks/property_editor/auto_refresh_interval`, `S:editor/settings/editor_settings.cpp:704` | differs: panels show new values after every edit |
| INSP-010 | Estella: a number is kept within its limits, an asset of the wrong type is refused, and a setting that has no effect says why. | `E:docs/astro/src/content/docs/editor/scenes.mdx` | partly: impossible numbers aren't used and are put right when the field is left |
| INSP-011 | Estella: with several images selected, a differing value shows as a dash, and only what you change is saved. | `E:docs/astro/src/content/docs/assets/textures.mdx` | no |

## Changing values

| # | Spec | Source | Lasse |
|---|---|---|---|
| INSP-012 | A number changes by dragging it sideways or by typing. The dragging speed is a setting, separate for decimal (5) and whole numbers (0.5). | `M:tutorials/editor/inspector_dock.rst`, `S:editor/settings/editor_settings.cpp:560`, `S:editor/settings/editor_settings.cpp:561` | partly: typing only |
| INSP-013 | A decimal number without a step of its own goes in steps of 0.001 (`default_float_step`). | `S:editor/settings/editor_settings.cpp:567` | partly: fields have fixed steps |
| INSP-014 | Values that belong together (such as a scale's x and y) have a chain. When it is closed they change together. | `M:tutorials/editor/inspector_dock.rst` | differs: there is only one size |
| INSP-015 | A value that differs from its default gets an arrow that sets it back. That is a step to undo like any other change. | `S:editor/inspector/editor_inspector.cpp:800`, `S:editor/inspector/editor_inspector.cpp:549`, `S:editor/inspector/editor_inspector.cpp:1130` | no |
| INSP-016 | A value equal to its default isn't saved in the scene. "Pinning" a value keeps it saved, so that a later change of the default doesn't reach it. | `C:EditorProperty.property_pinned` | partly: files leave out most defaults; no pinning |
| INSP-017 | One value can be copied and pasted from the context menu, or with `Ctrl+C` and `Ctrl+V`, and also all properties of an object at once. | `M:tutorials/editor/inspector_dock.rst`, `S:editor/inspector/editor_inspector.cpp:5974`, `S:editor/inspector/editor_inspector.cpp:5975` | no |
| INSP-018 | "Copy property path" (`Ctrl+Shift+C`) gives the name to use in a script or an animation. | `M:tutorials/editor/inspector_dock.rst`, `S:editor/inspector/editor_inspector.cpp:5976` | no |
| INSP-019 | While a value is being dragged, the property editor reports changes as "still changing", so that only the end is a step to undo. | `C:EditorProperty.emit_changed` | yes: one step for each field until it is left |
| INSP-020 | Long lists are shown in pages of 20 (`max_array_dictionary_items_per_page`, 10 to 100). | `C:EditorSettings.interface/inspector/max_array_dictionary_items_per_page`, `S:editor/settings/editor_settings.cpp:558` | no |
| INSP-021 | While an animation is open, each property has a key. A click on it adds a keyframe with the present value (`property_keyed`). | `C:EditorInspector.property_keyed` | no |

## Exported settings

| # | Spec | Source | Lasse |
|---|---|---|---|
| INSP-022 | A script variable that is exported shows in the inspector. Its value is saved with the scene, so the same script can have other values at each node. | `M:tutorials/scripting/gdscript/gdscript_exports.rst` | partly: scripts have settings in the scene file; the editor only shows those of a door |
| INSP-023 | An exported variable needs a fixed starting value or a type. The inspector knows from it which field to show. | `M:tutorials/scripting/gdscript/gdscript_exports.rst` | no |
| INSP-024 | Exported values can be edited although the script doesn't run in the editor. A setter only runs there if the script is a tool. | `M:tutorials/scripting/gdscript/gdscript_exports.rst` | no |
| INSP-025 | A range has a least, a most and a step, and values snap to the step. "Or greater" and "or less" allow typing beyond the ends while the slider stays within them. | `M:tutorials/scripting/gdscript/gdscript_exports.rst` | no |
| INSP-026 | A range can have an exponential slider, a unit behind the number, or show degrees while the script gets radians. | `M:tutorials/scripting/gdscript/gdscript_exports.rst` | no |
| INSP-027 | An enum shows as a list of names. As a number it stores the position, so inserting a name in the middle changes saved scenes, unless each has its own number. | `M:tutorials/scripting/gdscript/gdscript_exports.rst` | no |
| INSP-028 | Flags show as boxes to tick, stored as one number with 1, 2, 4 and so on. | `M:tutorials/scripting/gdscript/gdscript_exports.rst` | no |
| INSP-029 | Text can have one line or several. A file path has a button to choose a file, with a filter for the extension. | `M:tutorials/scripting/gdscript/gdscript_exports.rst` | no |
| INSP-030 | A variable can hold a node of the scene. The inspector only offers nodes of that type, and the saved scene stores its path. | `M:tutorials/scripting/gdscript/gdscript_exports.rst` | partly: a door stores the name of the other door |
| INSP-031 | An exported resource is loaded together with the scene. Export its file path instead to load it later. | `M:tutorials/scripting/gdscript/gdscript_exports.rst` | no |
| INSP-032 | Several files can be dropped on a list of resources at once. | `M:tutorials/scripting/gdscript/gdscript_exports.rst` | no |
| INSP-033 | A variable can be saved with the scene without being shown (`@export_storage`). It is then also copied when the node is duplicated. | `M:tutorials/scripting/gdscript/gdscript_exports.rst` | no |
| INSP-034 | A script can put a button in the inspector that calls a function. It needs a tool script. | `M:tutorials/scripting/gdscript/gdscript_exports.rst` | no |
| INSP-035 | Groups can't be inside groups, but a group can have subgroups. | `M:tutorials/scripting/gdscript/gdscript_exports.rst` | no |

## Shared resources

| # | Spec | Source | Lasse |
|---|---|---|---|
| INSP-036 | A file is loaded once. Everything that uses it has the same copy, so changing it changes it everywhere. | `M:tutorials/scripting/resources.rst` | yes: sheets and animations belong to the project |
| INSP-037 | A resource without a path of its own is saved inside the scene ("built-in"). "Save" turns it into a file that others can use. | `M:tutorials/scripting/resources.rst` | differs: nothing is built-in, all sheets have names |
| INSP-038 | Duplicating a node doesn't copy its resources: both share them. "Make sub-resources unique" copies them. | `M:tutorials/editor/inspector_dock.rst` | yes: a copy of a placed object shows the same object |
| INSP-039 | Dragging a resource lights up the fields that accept it. | `M:tutorials/editor/inspector_dock.rst` | no |
| INSP-040 | A field for a resource offers a list of the types that fit, in the order of its `base_type` list. | `C:EditorResourcePicker.base_type` | partly: a list of sheets |
| INSP-041 | "Show in FileSystem" goes to the file of a resource. | `M:tutorials/editor/inspector_dock.rst` | partly: "Edit this object" opens it |

## Signals

| # | Spec | Source | Lasse |
|---|---|---|---|
| INSP-042 | The signals dock lists the signals of the selected node. A double click opens a dialog to choose the receiving node and method. | `M:getting_started/step_by_step/signals.rst` | no: by choice, connections are only in code |
| INSP-043 | The name offered for the method is `_on_<node>_<signal>`, or `_on_<signal>` when a node listens to itself. Both patterns are settings. | `C:ProjectSettings.editor/naming/default_signal_callback_name`, `C:ProjectSettings.editor/naming/default_signal_callback_to_self_name` | no |
| INSP-044 | The simple dialog only offers nodes with a script and writes the empty method. The advanced one allows any node and built-in methods, extra arguments and options. | `M:getting_started/step_by_step/signals.rst` | no |
| INSP-045 | The dialog refuses an empty method name, a name that isn't a valid identifier, and a method that a node without a script doesn't have. | `S:editor/scene/connections_dialog.cpp:158`, `S:editor/scene/connections_dialog.cpp:164`, `S:editor/scene/connections_dialog.cpp:175` | no |
| INSP-046 | Extra options: "Deferred" sends the signal when there is time, "One shot" only the first time. Arguments at the end can be dropped, or added with fixed values. | `S:editor/scene/connections_dialog.cpp:923`, `S:editor/scene/connections_dialog.cpp:928`, `S:editor/scene/connections_dialog.cpp:893`, `S:editor/scene/connections_dialog.cpp:883` | partly: `once` is started in code; no "deferred" |
| INSP-047 | Connecting and disconnecting are steps to undo. Removing all connections of a signal asks first. | `S:editor/scene/connections_dialog.cpp:1095`, `S:editor/scene/connections_dialog.cpp:1113`, `S:editor/scene/connections_dialog.cpp:1311` | no |
| INSP-048 | A method with a connection from the editor has an icon beside its line. Connections made in code don't show there. | `M:getting_started/step_by_step/signals.rst` | no |

**Easy to get wrong**

- INSP-038 and INSP-036: changing the shape of one copy changes the others.
- INSP-024: a setter with a check seems to be ignored in the editor.
- INSP-016: changing a default in a script changes every scene that never set it.
- INSP-048: half of the connections are invisible from the script.

**Godot and Estella differ**

- Godot takes any value that fits the type and warns at the node (ED-028); Estella limits numbers and refuses wrong assets in the field (INSP-010).

# Sheets, tiles and animations (SHEET)

## Cutting a sheet

| # | Spec | Source | Lasse |
|---|---|---|---|
| SHEET-001 | A new `SpriteFrames` opens its own panel at the bottom, and starts with one empty animation called "default". | `M:tutorials/2d/2d_sprite_animation.rst`, `C:SpriteFrames` | differs: importing a picture opens the sheet first |
| SHEET-002 | "Add frames from a sprite sheet" shows the sheet. You set the number of columns and rows, choose frames by clicking, and add them all with one button. | `M:tutorials/2d/2d_sprite_animation.rst` | yes: columns and rows or the size of a frame, and a first guess |
| SHEET-003 | A new picture opens as 4 columns and 4 rows. A picture of the same size as the last one keeps its numbers. | `S:editor/scene/sprite_frames_editor_plugin.cpp:658`, `S:editor/scene/sprite_frames_editor_plugin.cpp:662` | differs: a guess is made for each picture |
| SHEET-004 | Either the number of columns and rows leads or the size of a frame. The other is worked out from it and rounded down. Offset and separation count in both. | `S:editor/scene/sprite_frames_editor_plugin.cpp:510`, `S:editor/scene/sprite_frames_editor_plugin.cpp:527` | yes: also what is left over is shown |
| SHEET-005 | Columns and rows go from 1 to 128. | `S:editor/scene/sprite_frames_editor_plugin.cpp:2602`, `S:editor/scene/sprite_frames_editor_plugin.cpp:2603` | differs: only the size of the picture limits it |
| SHEET-006 | Changing any of these numbers clears the choice of frames. | `S:editor/scene/sprite_frames_editor_plugin.cpp:535` | no: choosing frames comes after cutting |
| SHEET-007 | "Auto Slice" takes the colour of the top-left pixel as the background. It counts the groups of columns and of rows with anything else in them, and divides the picture evenly by those numbers, without offset or separation. | `S:editor/scene/sprite_frames_editor_plugin.cpp:599`, `S:editor/scene/sprite_frames_editor_plugin.cpp:610`, `S:editor/scene/sprite_frames_editor_plugin.cpp:623`, `S:editor/scene/sprite_frames_editor_plugin.cpp:566` | partly: ours looks for see-through space only, and does find margin and gap |
| SHEET-008 | Colours count as the same when they differ very little, and two fully see-through ones always do. When only one frame is found, it is 4 × 4 again. | `S:editor/scene/sprite_frames_editor_plugin.cpp:581`, `S:editor/scene/sprite_frames_editor_plugin.cpp:588`, `S:editor/scene/sprite_frames_editor_plugin.cpp:628` | no |
| SHEET-009 | A click on a cell chooses it or takes it out. Dragging does that with every cell on the way, each once. `Shift`+click does all from the last one to this one, and `Ctrl+Shift` takes those out. | `S:editor/scene/sprite_frames_editor_plugin.cpp:208`, `S:editor/scene/sprite_frames_editor_plugin.cpp:229`, `S:editor/scene/sprite_frames_editor_plugin.cpp:183`, `S:editor/scene/sprite_frames_editor_plugin.cpp:197` | partly: a click adds one frame to the animation |
| SHEET-010 | Frames are added in the order in which they were chosen. A list offers eight other orders by place, such as left to right and then down. | `S:editor/scene/sprite_frames_editor_plugin.cpp:431`, `S:editor/scene/sprite_frames_editor_plugin.cpp:441` | yes: in the order of clicking |
| SHEET-011 | The space between two frames can't be clicked. | `S:editor/scene/sprite_frames_editor_plugin.cpp:85` | differs: it counts as the frame before it |
| SHEET-012 | The chosen frames go at the end of the animation, each with a length of 1.0, in one step to undo. | `S:editor/scene/sprite_frames_editor_plugin.cpp:306`, `S:editor/scene/sprite_frames_editor_plugin.cpp:307`, `S:editor/scene/sprite_frames_editor_plugin.cpp:291` | yes, one step for each frame |
| SHEET-013 | Estella: a sheet is cut by the width and height of a cell, a margin around, and a space between cells. The space isn't counted after the last cell, and a cell width of 0 means that the image isn't a sheet. | `E:docs/astro/src/content/docs/animation/sprite-animation.mdx`, `E:docs/astro/src/content/docs/assets/textures.mdx` | yes: also margin and gap, with a first guess from the see-through space between frames |
| SHEET-014 | A `Sprite2D` can also show one cell of a sheet itself: `hframes` and `vframes` (both 1 by default) and `frame`, counted from 0, left to right and then down. | `C:Sprite2D.hframes`, `C:Sprite2D.vframes`, `C:Sprite2D.frame` | yes: `sheet` and `cell` of a node |
| SHEET-015 | Estella: cutting a sheet again keeps the cells in the clips. Cells that are now outside the grid are marked red instead of being removed. | `E:docs/astro/src/content/docs/animation/sprite-animation.mdx` | differs: animations keep the same places of the picture, and frames that no longer exist are taken out |
| SHEET-016 | Estella: the dialog for a new tile set warns when the picture doesn't divide evenly into tiles. | `E:docs/astro/src/content/docs/world/tilemaps/tilesets.mdx` | yes, for sheets |
| SHEET-017 | Estella: each frame can have its own anchor, placed with a cross on the picture, shown as a dot and removable. Without one, the clip's own offset counts. | `E:docs/astro/src/content/docs/animation/sprite-animation.mdx` | partly: one point ("feet") for the whole sheet |
| SHEET-018 | Estella: an Aseprite file becomes a sheet and one clip for each tag, with the times of its frames and sharp pixels. Importing it again keeps ids and settings. | `E:docs/astro/src/content/docs/animation/sprite-animation.mdx` | no |
| SHEET-019 | Estella: a sheet and its data file from TexturePacker can be unpacked into frames. | `E:docs/astro/src/content/docs/animation/sprite-animation.mdx` | no |
| SHEET-020 | Images added as single frames are put in natural order, so `walk2` comes before `walk10`. | `E:docs/astro/src/content/docs/animation/sprite-animation.mdx` | no: a frame is always a cell of a sheet |
| SHEET-021 | An `AtlasTexture` is a rectangle of a larger picture (`region`). A width or height of 0 takes the whole one. | `C:AtlasTexture.region` | no: only equal cells |
| SHEET-022 | The region editor draws a new rectangle when you drag beside it, and has 8 handles that are grabbed within 16 pixels. The side across stays in place. | `S:editor/scene/texture/texture_region_editor_plugin.cpp:487`, `S:editor/scene/texture/texture_region_editor_plugin.cpp:359`, `S:editor/scene/texture/texture_region_editor_plugin.cpp:363`, `S:editor/scene/texture/texture_region_editor_plugin.cpp:596` | no |
| SHEET-023 | The region snaps to nothing (the default), to pixels, to a grid (8 × 8) or to parts that it finds by itself ("Auto Slice"). These choices are kept for each project. | `S:editor/scene/texture/texture_region_editor_plugin.cpp:1188`, `S:editor/scene/texture/texture_region_editor_plugin.cpp:1191`, `S:editor/scene/texture/texture_region_editor_plugin.cpp:1172` | no |
| SHEET-024 | "Auto Slice" there puts pixels that touch in one rectangle, wherever they are. A click takes one, and `Ctrl`+click makes the region larger so that both are in it. | `S:editor/scene/texture/texture_region_editor_plugin.cpp:811`, `S:editor/scene/texture/texture_region_editor_plugin.cpp:443`, `S:editor/scene/texture/texture_region_editor_plugin.cpp:457` | no |
| SHEET-025 | The lines for a picture that stretches in nine parts are grabbed within 8 pixels and can't be below 0. The right mouse button or `Esc` cancels a drag. | `S:editor/scene/texture/texture_region_editor_plugin.cpp:417`, `S:editor/scene/texture/texture_region_editor_plugin.cpp:569`, `S:editor/scene/texture/texture_region_editor_plugin.cpp:500` | no |
| SHEET-026 | An `AtlasTexture` can have an empty `margin` around it, and `filter_clip` (off) keeps smoothing from taking colours of the neighbours. | `C:AtlasTexture.margin`, `C:AtlasTexture.filter_clip` | no |
| SHEET-027 | An `AtlasTexture` can't be repeated as tiles in a `TextureRect` or `Sprite2D`. | `C:AtlasTexture` | no |
| SHEET-028 | Estella: the borders of an image that is stretched in nine parts are lines that you drag on the picture. They belong to the image, so every use has them. | `E:docs/astro/src/content/docs/editor/scenes.mdx`, `E:docs/astro/src/content/docs/assets/textures.mdx` | no |

## Animations from frames

| # | Spec | Source | Lasse |
|---|---|---|---|
| SHEET-029 | A frame's length is relative: `duration` is 1.0 by default, and the time in seconds is `duration / (speed of the animation × speed of playing)`. | `C:SpriteFrames.get_frame_duration` | differs: a frame has its own time in milliseconds, or the animation's frames per second |
| SHEET-030 | A length below 0.01 becomes 0.01. | `S:scene/resources/sprite_frames.cpp:39`, `S:scene/resources/sprite_frames.h:35` | differs: the least is 1 ms in the editor |
| SHEET-031 | The speed of an animation is in frames per second, 5 by default, and can't be below 0. | `S:scene/resources/sprite_frames.h:46`, `S:scene/resources/sprite_frames.cpp:144` | differs: 10 by default, at least 0.1 |
| SHEET-032 | In the panel the speed goes from 0 to 120 in steps of 0.01, and the length of a frame from 0.01 to 10. A new length counts for all selected frames. | `S:editor/scene/sprite_frames_editor_plugin.cpp:2203`, `S:editor/scene/sprite_frames_editor_plugin.cpp:2204`, `S:editor/scene/sprite_frames_editor_plugin.cpp:2364`, `S:editor/scene/sprite_frames_editor_plugin.cpp:2365`, `S:editor/scene/sprite_frames_editor_plugin.cpp:1555` | partly: one frame at a time, in milliseconds |
| SHEET-033 | Estella: 12 frames per second and repeating are the defaults of a clip. | `E:docs/astro/src/content/docs/animation/sprite-animation.mdx` | differs: 10, and repeating |
| SHEET-034 | An animation repeats or plays once. Played backwards, it goes on from the end when it reaches the start. | `C:SpriteFrames.set_animation_loop` | yes: also back and forth |
| SHEET-035 | Adding a frame at a place that doesn't exist (or -1) puts it at the end. | `S:scene/resources/sprite_frames.cpp:41` | yes: always at the end, then moved with buttons |
| SHEET-036 | Two animations can't have the same name: adding or renaming to a known name gives an error in code and changes nothing. | `S:scene/resources/sprite_frames.cpp:100`, `S:scene/resources/sprite_frames.cpp:121` | yes: it says so |
| SHEET-037 | The panel doesn't refuse such a name: it puts `_1`, `_2` and so on behind it. `/` becomes `_`, `,` becomes a space, and an empty name becomes "new_animation". | `S:editor/scene/sprite_frames_editor_plugin.cpp:1183`, `S:editor/scene/sprite_frames_editor_plugin.cpp:1184`, `S:editor/scene/sprite_frames_editor_plugin.cpp:1187`, `S:editor/scene/sprite_frames_editor_plugin.cpp:1197` | differs: a taken name is refused with a message |
| SHEET-038 | Renaming an animation also changes it in the nodes of the open scene that show or autoplay it. Other scenes aren't changed. | `S:editor/scene/sprite_frames_editor_plugin.cpp:1222`, `S:editor/scene/sprite_frames_editor_plugin.cpp:1227` | yes: in all objects of the project |
| SHEET-039 | Deleting an animation asks first, and nodes that showed it get the next one. Cutting doesn't ask. | `S:editor/scene/sprite_frames_editor_plugin.cpp:1353`, `S:editor/scene/sprite_frames_editor_plugin.cpp:1302`, `S:editor/scene/sprite_frames_editor_plugin.cpp:1406` | differs: refused while an object uses it |
| SHEET-040 | The list of animations is in alphabetical order, whatever the order in which they were made. | `C:SpriteFrames.get_animation_names` | differs: in the order they were made |
| SHEET-041 | `clear_all` removes everything and leaves one empty animation called "default". | `C:SpriteFrames.clear_all` | differs: an animation has at least one frame, and a set can be empty |
| SHEET-042 | The panel can play the animation without running the scene, forward (`D`) and backward (`A`), from the present frame or with `Shift` from the other end. `S` stops at the present frame, and a second time goes back to the first. | `S:editor/scene/sprite_frames_editor_plugin.cpp:2439`, `S:editor/scene/sprite_frames_editor_plugin.cpp:2435`, `S:editor/scene/sprite_frames_editor_plugin.cpp:2438`, `S:editor/scene/sprite_frames_editor_plugin.cpp:2072`, `S:editor/scene/sprite_frames_editor_plugin.cpp:2074` | partly: not backward; also at half and quarter speed, and one frame at a time |
| SHEET-043 | Frames are moved by dragging them, or with `Ctrl+Left` and `Ctrl+Right`, also several at once. They keep their length. | `S:editor/scene/sprite_frames_editor_plugin.cpp:1939`, `S:editor/scene/sprite_frames_editor_plugin.cpp:2455`, `S:editor/scene/sprite_frames_editor_plugin.cpp:2457`, `S:editor/scene/sprite_frames_editor_plugin.cpp:990` | partly: one at a time, with buttons |
| SHEET-044 | Copied frames go at the end when pasted, with their lengths. | `S:editor/scene/sprite_frames_editor_plugin.cpp:922`, `S:editor/scene/sprite_frames_editor_plugin.cpp:873` | no |
| SHEET-045 | Files that are dropped between two frames are added there, in their order. With `Ctrl` the first one opens as a sheet. | `S:editor/scene/sprite_frames_editor_plugin.cpp:1964`, `S:editor/scene/sprite_frames_editor_plugin.cpp:1961` | no |
| SHEET-046 | An empty frame can be put before or after the selected one (`Alt+Left`, `Alt+Right`), for a moment without a picture. | `S:editor/scene/sprite_frames_editor_plugin.cpp:2451`, `S:editor/scene/sprite_frames_editor_plugin.cpp:2453`, `S:editor/scene/sprite_frames_editor_plugin.cpp:946` | no |
| SHEET-047 | Estella: a frame's length changes by dragging its right edge. | `E:docs/astro/src/content/docs/animation/sprite-animation.mdx` | no: a number |
| SHEET-048 | Estella: a frame can carry named events. Each is sent at most once in an update, also when a long update passes the frame several times. | `E:docs/astro/src/content/docs/animation/sprite-animation.mdx` | no: planned |
| SHEET-049 | The previous and next frames can be shown faintly behind the present one. | `M:tutorials/animation/introduction.rst`, `E:docs/astro/src/content/docs/animation/sprite-animation.mdx` | partly: only the previous frame |
| SHEET-050 | A frame or animation can be mirrored instead of drawn twice. | `C:AnimatedSprite2D.flip_h` | yes: also a whole set of directions at once |

## Tile sets

| # | Spec | Source | Lasse |
|---|---|---|---|
| SHEET-051 | The tile size and shape (square, isometric, half-offset, hexagon) belong to the tile set and are set before a picture is added. | `M:tutorials/2d/using_tilesets.rst` | no tiles at all |
| SHEET-052 | When a sheet is added, the editor offers to make its tiles. Fully see-through cells are skipped. The size of a cell is 16 × 16 by default. | `M:tutorials/2d/using_tilesets.rst`, `C:TileSetAtlasSource.texture_region_size` | no |
| SHEET-053 | Several pictures can be dropped on the list at once. Each becomes a source of its own with the tile size of the set, and each is a step to undo. The question about making tiles then comes for all of them together. | `S:editor/scene/2d/tiles/tile_set_editor.cpp:88`, `S:editor/scene/2d/tiles/tile_set_editor.cpp:120`, `S:editor/scene/2d/tiles/tile_set_editor.cpp:123`, `S:editor/scene/2d/tiles/tile_set_editor.cpp:132` | no |
| SHEET-054 | Changing the margins, the separation or the cell size can remove tiles that no longer fit. `get_tiles_to_be_removed_on_change` tells which, so that undo can bring them back. | `C:TileSetAtlasSource.get_tiles_to_be_removed_on_change` | no |
| SHEET-055 | `use_texture_padding` (on) adds one pixel around each tile, copied from its edge, against thin lines between tiles. | `C:TileSetAtlasSource.use_texture_padding` | no |
| SHEET-056 | A tile only has a shape, a navigation area, a light blocker or custom data after the tile set got a layer for it. | `M:tutorials/2d/using_tilesets.rst` | no |
| SHEET-057 | The polygon editor adds a point by dragging from a line, removes one with a right click, and `F` sets the default rectangle. There are commands to turn and mirror it. | `M:tutorials/2d/using_tilesets.rst` | partly: the same for shapes of objects and rooms, with `Del` to remove a corner; no turning |
| SHEET-058 | Custom data has a name and a type for the whole tile set, and a value for each tile. All placed copies of a tile share it. | `M:tutorials/2d/using_tilesets.rst` | no |
| SHEET-059 | Several tiles can be chosen with `Shift` and changed together. Only the property you change is written to all. | `M:tutorials/2d/using_tilesets.rst` | no |
| SHEET-060 | A property can also be painted over tiles, as with a brush. | `M:tutorials/2d/using_tilesets.rst` | no |
| SHEET-061 | An alternative tile is another version of the same picture (mirrored, another colour, another shape). It starts with nothing of the original. The first version has number 0 and can't be removed. | `M:tutorials/2d/using_tilesets.rst`, `C:TileSetAtlasSource.remove_alternative_tile` | no |
| SHEET-062 | Changing the number of a source or of an alternative breaks the maps that use it. | `M:tutorials/2d/using_tilesets.rst` | no |
| SHEET-063 | Several pictures can be merged into one atlas. Old maps keep working through a table from old to new places. | `M:tutorials/2d/using_tilesets.rst` | no |
| SHEET-064 | A tile can be a whole scene. Each placed one is a node, so it is slower than a drawn tile. | `M:tutorials/2d/using_tilesets.rst` | differs: objects are placed one by one |
| SHEET-065 | A terrain set says which tiles fit beside which: by corners and sides, only corners, or only sides. The "peering bits" of a tile name the terrain on each side; -1 is none. | `M:tutorials/2d/using_tilesets.rst` | no |
| SHEET-066 | Estella: a terrain needs a fixed set of tiles: 16 for edges, 47 for edges and corners, or a grid moved by half a cell for corners. Combinations without a tile are shown in orange in the map. | `E:docs/astro/src/content/docs/world/tilemaps/tilesets.mdx`, `E:docs/astro/src/content/docs/world/tilemaps/painting.mdx` | no |
| SHEET-067 | Estella: a tile's shape is a box, a circle or a polygon of at least three points, with ready-made slopes and halves. It can let characters through from one side. | `E:docs/astro/src/content/docs/world/tilemaps/tilesets.mdx` | no tiles; the core has solid boxes, circles and outlines |
| SHEET-068 | Estella: a tile can have frames with a time in milliseconds each. | `E:docs/astro/src/content/docs/world/tilemaps/tilesets.mdx` | no |

## Painting maps

| # | Spec | Source | Lasse |
|---|---|---|---|
| SHEET-069 | The map editor paints on the selected layer. The others can be greyed out. | `M:tutorials/2d/using_tilemaps.rst` | no |
| SHEET-070 | There are tools to select (`S`), paint (`D`), draw a line (`L`), draw a rectangle (`R`), fill (`B`), pick a tile (`P`) and erase (`E`). The right mouse button erases with any of the drawing tools. | `S:editor/scene/2d/tiles/tile_map_layer_editor.cpp:2194`, `S:editor/scene/2d/tiles/tile_map_layer_editor.cpp:699`, `S:editor/scene/2d/tiles/tiles_editor_plugin.cpp:308`, `S:editor/scene/2d/tiles/tiles_editor_plugin.cpp:309`, `S:editor/scene/2d/tiles/tiles_editor_plugin.cpp:310`, `S:editor/scene/2d/tiles/tiles_editor_plugin.cpp:311`, `S:editor/scene/2d/tiles/tiles_editor_plugin.cpp:312`, `S:editor/scene/2d/tiles/tiles_editor_plugin.cpp:313` | no |
| SHEET-071 | With the paint tool, `Shift` draws a line and `Ctrl+Shift` a rectangle. `Ctrl` alone picks the tile under the pointer, with any drawing tool. | `S:editor/scene/2d/tiles/tile_map_layer_editor.cpp:747`, `S:editor/scene/2d/tiles/tile_map_layer_editor.cpp:751`, `S:editor/scene/2d/tiles/tile_map_layer_editor.cpp:726` | no |
| SHEET-072 | Picking can take a whole rectangle of tiles by dragging. Those are then painted as one block. | `S:editor/scene/2d/tiles/tile_map_layer_editor.cpp:1383`, `S:editor/scene/2d/tiles/tile_map_layer_editor.cpp:1415`, `S:editor/scene/2d/tiles/tile_map_layer_editor.cpp:1417` | no |
| SHEET-073 | Between two places of the pointer, the cells of a straight line are painted, so that a fast stroke has no gaps. | `S:editor/scene/2d/tiles/tile_map_layer_editor.cpp:1086`, `S:editor/scene/2d/tiles/tile_map_layer_editor.cpp:1091` | no |
| SHEET-074 | One stroke of the paint or fill tool is one step to undo. A line or rectangle only appears in the map when the button is let go. | `S:editor/scene/2d/tiles/tile_map_layer_editor.cpp:1423`, `S:editor/scene/2d/tiles/tile_map_layer_editor.cpp:1428`, `S:editor/scene/2d/tiles/tile_map_layer_editor.cpp:1431`, `S:editor/scene/2d/tiles/tile_map_layer_editor.cpp:1440` | no |
| SHEET-075 | Selecting takes the cells of a rectangle that have a tile. `Shift` adds, `Ctrl` turns a cell that is selected already off. Selecting is a step to undo of its own. | `S:editor/scene/2d/tiles/tile_map_layer_editor.cpp:1295`, `S:editor/scene/2d/tiles/tile_map_layer_editor.cpp:1283`, `S:editor/scene/2d/tiles/tile_map_layer_editor.cpp:1291`, `S:editor/scene/2d/tiles/tile_map_layer_editor.cpp:1280` | no |
| SHEET-076 | Dragging selected tiles moves them. They leave empty cells behind and replace what was there, and stay selected. | `S:editor/scene/2d/tiles/tile_map_layer_editor.cpp:713`, `S:editor/scene/2d/tiles/tile_map_layer_editor.cpp:1355`, `S:editor/scene/2d/tiles/tile_map_layer_editor.cpp:1359`, `S:editor/scene/2d/tiles/tile_map_layer_editor.cpp:1376` | no |
| SHEET-077 | `Ctrl+C`, `Ctrl+X` and `Ctrl+V` copy, cut and paste tiles. The pasted block hangs with its middle at the pointer until a click, and `Esc` or the right button cancels it. | `S:editor/scene/2d/tiles/tiles_editor_plugin.cpp:302`, `S:editor/scene/2d/tiles/tiles_editor_plugin.cpp:303`, `S:editor/scene/2d/tiles/tiles_editor_plugin.cpp:304`, `S:editor/scene/2d/tiles/tile_map_layer_editor.cpp:593`, `S:editor/scene/2d/tiles/tile_map_layer_editor.cpp:599`, `S:editor/scene/2d/tiles/tile_map_layer_editor.cpp:705`, `S:editor/scene/2d/tiles/tile_map_layer_editor.cpp:1463` | no |
| SHEET-078 | Fill replaces the connected cells with exactly the same tile, also counting turned versions as different. Without "Contiguous" it replaces them in the whole map. | `S:editor/scene/2d/tiles/tile_map_layer_editor.cpp:1188`, `S:editor/scene/2d/tiles/tile_map_layer_editor.cpp:1190`, `S:editor/scene/2d/tiles/tile_map_layer_editor.cpp:1230` | no |
| SHEET-079 | Filling empty cells stays within the rectangle around all painted tiles, so it can't run on for ever. | `S:editor/scene/2d/tiles/tile_map_layer_editor.cpp:1176`, `S:editor/scene/2d/tiles/tile_map_layer_editor.cpp:1191` | no |
| SHEET-080 | Several tiles chosen together are painted as one block, and repeat in lines, rectangles and fills. | `M:tutorials/2d/using_tilemaps.rst` | no |
| SHEET-081 | While painting with a block, the copies fit together from where the stroke began. In a rectangle they start at the corner where the drag began. | `S:editor/scene/2d/tiles/tile_map_layer_editor.cpp:1085`, `S:editor/scene/2d/tiles/tile_map_layer_editor.cpp:1088`, `S:editor/scene/2d/tiles/tile_map_layer_editor.cpp:1122` | no |
| SHEET-082 | "Place random tile" chooses among the selected ones for each cell, by the `probability` of each tile. "Scattering" (from 0) adds a chance of nothing: at 1 that is as large as all tiles together. | `S:editor/scene/2d/tiles/tile_map_layer_editor.cpp:1024`, `S:editor/scene/2d/tiles/tile_map_layer_editor.cpp:1030`, `S:editor/scene/2d/tiles/tile_map_layer_editor.cpp:2335` | no |
| SHEET-083 | Estella: the chance of a tile depends on its weight (1 by default, 0 never). | `E:docs/astro/src/content/docs/world/tilemaps/painting.mdx` | no |
| SHEET-084 | A piece of a map can be kept as a pattern with the tile set and placed again. It is made by dragging selected tiles to the list of patterns, which leaves the map as it was. | `S:editor/scene/2d/tiles/tile_map_layer_editor.cpp:1308`, `S:editor/scene/2d/tiles/tile_map_layer_editor.cpp:1311`, `S:editor/scene/2d/tiles/tile_map_layer_editor.cpp:1319` | no |
| SHEET-085 | Terrain painting has two ways: "connect" joins with all neighbours, "path" only with the cells of the same stroke. | `M:tutorials/2d/using_tilemaps.rst`, `S:editor/scene/2d/tiles/tile_map_layer_editor.cpp:2617`, `S:editor/scene/2d/tiles/tile_map_layer_editor.cpp:2619` | no |
| SHEET-086 | Neighbours outside the stroke are only replaced when they need another pattern. For each pattern one of the fitting tiles is chosen at random. | `S:editor/scene/2d/tiles/tile_map_layer_editor.cpp:2595`, `S:editor/scene/2d/tiles/tile_map_layer_editor.cpp:2596`, `S:editor/scene/2d/tiles/tile_map_layer_editor.cpp:2579` | no |
| SHEET-087 | A cell whose tile no longer exists shows a placeholder in the editor and nothing in the game. Its data is kept until you remove it. | `M:tutorials/2d/using_tilemaps.rst` | no |
| SHEET-088 | Estella: replacing one tile by another first shows and counts the places. It is refused if the layer changed in between. | `E:docs/astro/src/content/docs/world/tilemaps/painting.mdx` | no |
| SHEET-089 | `Z` turns the chosen tiles left and `X` right, `C` mirrors them sideways and `V` up and down. A block turns as a whole: the tiles change places and each is turned too. | `S:editor/scene/2d/tiles/tile_map_layer_editor.cpp:2279`, `S:editor/scene/2d/tiles/tile_map_layer_editor.cpp:2287`, `S:editor/scene/2d/tiles/tile_map_layer_editor.cpp:2295`, `S:editor/scene/2d/tiles/tile_map_layer_editor.cpp:2303`, `S:editor/scene/2d/tiles/tile_map_layer_editor.cpp:1498`, `S:editor/scene/2d/tiles/tile_map_layer_editor.cpp:1509` | no |

## Drawing shapes

| # | Spec | Source | Lasse |
|---|---|---|---|
| SHEET-090 | A point is grabbed when the pointer is within `point_grab_radius` (8) pixels of the screen. While a point moves, the old outline stays visible in grey (a setting, on). | `S:editor/scene/2d/abstract_polygon_2d_editor.cpp:837`, `S:editor/scene/2d/abstract_polygon_2d_editor.cpp:381`, `S:editor/scene/2d/abstract_polygon_2d_editor.cpp:696`, `S:editor/settings/editor_settings.cpp:1009`, `S:editor/settings/editor_settings.cpp:1010` | partly: corners win from the places between them; no old outline |
| SHEET-091 | An empty polygon starts in the mode for drawing: each click adds a point. A click on the first point or `Enter` closes it, from 3 points on. | `S:editor/scene/2d/abstract_polygon_2d_editor.cpp:773`, `S:editor/scene/2d/abstract_polygon_2d_editor.cpp:371`, `S:editor/scene/2d/abstract_polygon_2d_editor.cpp:477`, `S:editor/scene/2d/abstract_polygon_2d_editor.cpp:619`, `S:editor/scene/2d/abstract_polygon_2d_editor.cpp:274` | no: a rectangle or circle is turned into an outline, which you then change |
| SHEET-092 | `Esc` or the right mouse button throws away the polygon that is being drawn. `Backspace` takes away one point. | `S:editor/scene/2d/abstract_polygon_2d_editor.cpp:492`, `S:editor/scene/2d/abstract_polygon_2d_editor.cpp:621`, `S:editor/scene/2d/abstract_polygon_2d_editor.cpp:602` | no |
| SHEET-093 | Drawing a polygon is one step to undo, however many points it has. | `S:editor/scene/2d/abstract_polygon_2d_editor.cpp:276` | no |
| SHEET-094 | A press on a line puts a point there, and dragging goes on with that point. Adding it is a step to undo, and moving it another. | `S:editor/scene/2d/abstract_polygon_2d_editor.cpp:393`, `S:editor/scene/2d/abstract_polygon_2d_editor.cpp:411`, `S:editor/scene/2d/abstract_polygon_2d_editor.cpp:425` | differs: small circles in the middle of each line do that, as one step |
| SHEET-095 | Near a corner no point is put in: the place has to be more than twice the grabbing distance away from it. | `S:editor/scene/2d/abstract_polygon_2d_editor.cpp:852`, `S:editor/scene/2d/abstract_polygon_2d_editor.cpp:873` | differs: the corner is taken first |
| SHEET-096 | The right mouse button or `Del` removes a point. Of a polygon with 3 points it removes all. | `S:editor/scene/2d/abstract_polygon_2d_editor.cpp:434`, `S:editor/scene/2d/abstract_polygon_2d_editor.cpp:602`, `S:editor/scene/2d/abstract_polygon_2d_editor.cpp:796` | differs: only `Del`, and the last three corners stay |
| SHEET-097 | `Shift` keeps a dragged point on one axis, seen from where it was. Points snap like nodes do. | `S:editor/scene/2d/abstract_polygon_2d_editor.cpp:554`, `S:editor/scene/2d/abstract_polygon_2d_editor.cpp:371` | no |
| SHEET-098 | Letting a point go where it was makes no step. | `S:editor/scene/2d/abstract_polygon_2d_editor.cpp:420` | yes |
| SHEET-099 | The point under the pointer shows its number, and a line shows a plus where a point would come. | `S:editor/scene/2d/abstract_polygon_2d_editor.cpp:742`, `S:editor/scene/2d/abstract_polygon_2d_editor.cpp:752` | no: the circles are always shown |
| SHEET-100 | A handle moves the origin of the node without moving the picture: the points move the other way. A button puts it in the middle of the shape. | `S:editor/scene/2d/abstract_polygon_2d_editor.cpp:190`, `S:editor/scene/2d/abstract_polygon_2d_editor.cpp:498` | no |
| SHEET-101 | A press with `Ctrl`, `Alt`, `Shift` or `Meta` isn't for the polygon but for the viewport. | `S:editor/scene/2d/abstract_polygon_2d_editor.cpp:377` | no: such keys do nothing |
| SHEET-102 | A circle has one handle, for the radius. A rectangle has 8, a capsule 2 (radius and height), a line 2, and a shape of points one for each. | `S:editor/scene/2d/physics/collision_shape_2d_editor_plugin.cpp:538`, `S:editor/scene/2d/physics/collision_shape_2d_editor_plugin.cpp:596`, `S:editor/scene/2d/physics/collision_shape_2d_editor_plugin.cpp:523`, `S:editor/scene/2d/physics/collision_shape_2d_editor_plugin.cpp:608`, `S:editor/scene/2d/physics/collision_shape_2d_editor_plugin.cpp:550` | partly: circle, rectangle and outline; capsules started |
| SHEET-103 | Dragging a side or corner of a rectangle keeps the side across in place: size and position change together. With `Alt` it grows from the middle, which can be switched during the drag. | `S:editor/scene/2d/physics/collision_shape_2d_editor_plugin.cpp:214`, `S:editor/scene/2d/physics/collision_shape_2d_editor_plugin.cpp:211`, `S:editor/scene/2d/physics/collision_shape_2d_editor_plugin.cpp:446` | partly: the side across stays; no `Alt` |
| SHEET-104 | Dragging a side past the other one gives a positive size. | `S:editor/scene/2d/physics/collision_shape_2d_editor_plugin.cpp:215` | differs: it stops at 1 pixel |
| SHEET-105 | The height of a capsule changes at both ends together: it is twice the distance to the middle. | `S:editor/scene/2d/physics/collision_shape_2d_editor_plugin.cpp:144` | no capsules in the editor |
| SHEET-106 | Dragging a handle is one step to undo, with size and place together. Without a move there is none, and the right mouse button cancels it. | `S:editor/scene/2d/physics/collision_shape_2d_editor_plugin.cpp:240`, `S:editor/scene/2d/physics/collision_shape_2d_editor_plugin.cpp:394`, `S:editor/scene/2d/physics/collision_shape_2d_editor_plugin.cpp:406` | partly: can't be cancelled |
| SHEET-107 | When the window loses the focus during a drag, the change made so far is kept. | `S:editor/scene/2d/physics/collision_shape_2d_editor_plugin.cpp:641` | no |
| SHEET-108 | Estella: a shape's handles show when the entity is selected, and dragging one changes the component's numbers. | `E:docs/astro/src/content/docs/editor/viewport.mdx` | yes |
| SHEET-109 | Estella: friction, bounce, "sensor" and one-way are set beside the shape. | `E:docs/astro/src/content/docs/world/tilemaps/tilesets.mdx` | partly: solid or area |
| SHEET-110 | A sprite can be turned into a collision polygon that follows its visible part. The settings are how much to simplify (2, from 0.01 to 10), to shrink (0 to 10 pixels) and to grow (2, 0 to 10 pixels). | `S:editor/scene/2d/sprite_2d_editor_plugin.cpp:191`, `S:editor/scene/2d/sprite_2d_editor_plugin.cpp:683`, `S:editor/scene/2d/sprite_2d_editor_plugin.cpp:686`, `S:editor/scene/2d/sprite_2d_editor_plugin.cpp:693`, `S:editor/scene/2d/sprite_2d_editor_plugin.cpp:704` | partly: the first guess is a box or a circle around the visible part |
| SHEET-111 | The polygon is put beside the sprite, or in it when the sprite is the root. Each loose part becomes a node and a step to undo of its own. Sprites inside another scene can't be converted. | `S:editor/scene/2d/sprite_2d_editor_plugin.cpp:397`, `S:editor/scene/2d/sprite_2d_editor_plugin.cpp:400`, `S:editor/scene/2d/sprite_2d_editor_plugin.cpp:140` | differs: the shape is part of the object |

## Animating properties

| # | Spec | Source | Lasse |
|---|---|---|---|
| SHEET-112 | An animation is a list of tracks. A property track has the path to a node and one of its properties, and keys with a time and a value. | `M:tutorials/animation/introduction.rst` | no: only frames of sheets |
| SHEET-113 | The path of a track can be changed with a double click, for example after a node was moved. | `M:tutorials/animation/animation_track_types.rst` | no |
| SHEET-114 | A new animation is 1 second long. Keys are added with the key in the inspector or, for place, rotation and scale, with a button above the viewport. | `M:tutorials/animation/introduction.rst` | no |
| SHEET-115 | The first key of a property asks whether to make a track. `Shift` skips the question. With the setting `confirm_insert_track` (on) switched off, `Shift` brings the question back. | `S:editor/animation/animation_track_editor.cpp:4421`, `S:editor/animation/animation_track_editor.cpp:4427`, `S:editor/settings/editor_settings.cpp:1018` | no |
| SHEET-116 | That question also offers a key in the animation `RESET` (on) and a curve track (off). The latter only for numbers, places and colours. | `S:editor/animation/animation_track_editor.cpp:4437`, `S:editor/animation/animation_track_editor.cpp:4438`, `S:editor/animation/animation_track_editor.cpp:4403`, `S:editor/settings/editor_settings.cpp:1020`, `S:editor/settings/editor_settings.cpp:1019` | no |
| SHEET-117 | A track with a key at that time gets a key 0.0001 seconds later when you insert one there from the menu. | `S:editor/animation/animation_track_editor.cpp:5935`, `S:editor/animation/animation_track_editor.cpp:5936`, `S:editor/animation/animation_track_editor.cpp:69` | no |
| SHEET-118 | Moved keys snap to steps of the animation. `Ctrl` turns snapping round, and `Shift` makes the steps four times smaller. | `S:editor/animation/animation_track_editor.cpp:7868`, `S:editor/animation/animation_track_editor.cpp:7871`, `S:editor/animation/animation_track_editor.cpp:5111` | no |
| SHEET-119 | Time is shown in seconds or in frames per second. In seconds the step is changed to the nearest whole number of frames per second (`default_fps_compatibility`, on). | `S:editor/animation/animation_track_editor.cpp:7850`, `S:editor/animation/animation_track_editor.cpp:7855`, `S:editor/animation/animation_track_editor.cpp:7857`, `S:editor/settings/editor_settings.cpp:1015`, `S:editor/settings/editor_settings.cpp:1016` | no |
| SHEET-120 | Moving keys replaces other keys at the new times. Undo brings those back. It is one step for all selected keys. | `S:editor/animation/animation_track_editor.cpp:6294`, `S:editor/animation/animation_track_editor.cpp:6324`, `S:editor/animation/animation_track_editor.cpp:6271` | no |
| SHEET-121 | A click selects one key, and `Ctrl` or `Shift` adds or takes out. Of keys that overlap, the nearest one is taken. A click on one of several selected keys only selects it alone when the button is let go without a drag. | `S:editor/animation/animation_track_editor.cpp:3236`, `S:editor/animation/animation_track_editor.cpp:3439`, `S:editor/animation/animation_track_editor.cpp:3472`, `S:editor/animation/animation_track_editor.cpp:3329` | no |
| SHEET-122 | A box from an empty place selects keys in several tracks. The right mouse button cancels a move. | `S:editor/animation/animation_track_editor.cpp:6393`, `S:editor/animation/animation_track_editor.cpp:3338` | no |
| SHEET-123 | Copied keys are pasted at the time line, starting at the selected track, with the same distances. All of them have to fit their tracks, or nothing is pasted. | `S:editor/animation/animation_track_editor.cpp:6741`, `S:editor/animation/animation_track_editor.cpp:6749`, `S:editor/animation/animation_track_editor.cpp:6711`, `S:editor/animation/animation_track_editor.cpp:6732` | no |
| SHEET-124 | `Ctrl+D` copies the selected keys to the time line at once, and the copies become the selection. Values are changed when they go from a plain to a curve track. | `S:editor/animation/animation_track_editor.cpp:8354`, `S:editor/animation/animation_track_editor.cpp:6593`, `S:editor/animation/animation_track_editor.cpp:6638`, `S:editor/animation/animation_track_editor.cpp:6616` | no |
| SHEET-125 | `[` moves the selected keys so that the first one is at the time line, `]` so that the last one is. | `S:editor/animation/animation_track_editor.cpp:8360`, `S:editor/animation/animation_track_editor.cpp:8361` | no |
| SHEET-126 | `Ctrl+Right` and `Ctrl+Left` go one step, `Shift+Alt+D` and `Shift+Alt+A` to the next or previous key. `Alt`+wheel goes by steps too, and with `Shift` by quarter steps. | `S:editor/animation/animation_track_editor.cpp:8366`, `S:editor/animation/animation_track_editor.cpp:8367`, `S:editor/animation/animation_track_editor.cpp:8369`, `S:editor/animation/animation_track_editor.cpp:8370`, `S:editor/animation/animation_track_editor.cpp:1925`, `S:editor/animation/animation_track_editor.cpp:6905` | no |
| SHEET-127 | The end of the animation can be dragged in the time line. Keys after it stay and aren't played. The loop button goes from none to repeat to back and forth. | `S:editor/animation/animation_track_editor.cpp:1940`, `S:editor/animation/animation_track_editor.cpp:2003`, `S:editor/animation/animation_track_editor.cpp:1391`, `S:editor/animation/animation_track_editor.cpp:1394`, `S:editor/animation/animation_track_editor.cpp:1397` | no |
| SHEET-128 | A track changes its value continuously, only at its keys ("discrete"), or starts from the present value ("capture"). | `M:tutorials/animation/introduction.rst` | no |
| SHEET-129 | Between keys the value jumps to the nearest, goes in a straight line, or along a cubic curve. Angles have two kinds of their own that take the short way round. | `M:tutorials/animation/animation_track_types.rst` | no |
| SHEET-130 | In a repeating animation without a key at the end, the value goes back to the first key during the last part ("wrap"). With "clamp" it stays at the last key and then jumps to the first. | `M:tutorials/animation/introduction.rst` | no |
| SHEET-131 | The animation `RESET` holds the starting pose. With `reset_on_save` (on) the scene is saved in that pose, while the editor goes on showing the present one. | `C:AnimationMixer.reset_on_save`, `M:tutorials/animation/introduction.rst` | no |
| SHEET-132 | A track can call functions with arguments. They aren't called in the editor's preview. | `M:tutorials/animation/animation_track_types.rst` | no |
| SHEET-133 | A track with sounds shows the waveform. A sound is added by dropping the file. | `M:tutorials/animation/animation_track_types.rst` | no |
| SHEET-134 | A track can play the animations of another player, with a stop key. It can't point to itself. | `M:tutorials/animation/animation_track_types.rst` | no |
| SHEET-135 | A curve track has handles on both sides of a key: free, straight, balanced or mirrored. | `M:tutorials/animation/animation_track_types.rst` | no |
| SHEET-136 | Markers with unique names mark times. Two markers chosen with `Shift` play only the part between them. | `M:tutorials/animation/introduction.rst` | no |
| SHEET-137 | Estella: in record mode a change in the scene makes a key, but only for properties that already have a track. Recording also changes the values in the scene; looking at the preview doesn't. | `E:docs/astro/src/content/docs/animation/timeline/sequencer.mdx` | no |
| SHEET-138 | Estella: tracks can be muted and locked. A muted one is also silent in the game. | `E:docs/astro/src/content/docs/animation/timeline/sequencer.mdx` | no |
| SHEET-139 | Estella: keys can be chosen with a box, copied, and pasted at the playhead. `S` splits a clip there, and `Ctrl`+wheel zooms around the pointer. | `E:docs/astro/src/content/docs/animation/timeline/sequencer.mdx` | no |
| SHEET-140 | Estella: a sequence can be saved as a video or as pictures at 24, 30 or 60 frames per second. | `E:docs/astro/src/content/docs/animation/timeline/sequencer.mdx` | no |

## Curves and gradients

| # | Spec | Source | Lasse |
|---|---|---|---|
| SHEET-141 | A `Curve` has points from 0 to 1 by default, both across and up. Between points it can go beyond the least and most, because of its slopes. | `C:Curve.min_value`, `C:Curve.max_value`, `C:Curve.set_point_left_tangent` | no |
| SHEET-142 | A curve is read from a table of 100 values (`bake_resolution`) when `sample_baked` is used. | `C:Curve.bake_resolution` | no |
| SHEET-143 | Points that are closer than 0.00001 count as one when duplicates are cleaned. | `C:Curve.clean_dupes` | no |
| SHEET-144 | A click on an empty place adds a point, which moves along until you let go. Before that it isn't a step to undo. | `S:editor/scene/curve_editor_plugin.cpp:238`, `S:editor/scene/curve_editor_plugin.cpp:248`, `S:editor/scene/curve_editor_plugin.cpp:271` | no |
| SHEET-145 | `Del`, the right or the middle mouse button removes a point. During a move the right button puts it back instead. | `S:editor/scene/curve_editor_plugin.cpp:159`, `S:editor/scene/curve_editor_plugin.cpp:185`, `S:editor/scene/curve_editor_plugin.cpp:186` | no |
| SHEET-146 | `Ctrl` snaps a point to a tenth of each axis (2 to 100 parts). `Shift` keeps one axis, and `Alt` keeps it between its neighbours. Without `Alt` it can be dragged past them. | `S:editor/scene/curve_editor_plugin.cpp:291`, `S:editor/scene/curve_editor_plugin.cpp:297`, `S:editor/scene/curve_editor_plugin.cpp:307`, `S:editor/scene/curve_editor_plugin.cpp:316`, `S:editor/scene/curve_editor_plugin.cpp:948`, `S:editor/scene/curve_editor_plugin.cpp:956` | no |
| SHEET-147 | A slope is changed with a handle beside the selected point. The other side moves along, unless `Shift` is held or that side is straight. A right click makes one side straight. | `S:editor/scene/curve_editor_plugin.cpp:337`, `S:editor/scene/curve_editor_plugin.cpp:341`, `S:editor/scene/curve_editor_plugin.cpp:342`, `S:editor/scene/curve_editor_plugin.cpp:196` | no |
| SHEET-148 | Ready-made curves: constant, linear, ease in, ease out and smooth. Choosing one is a step to undo. | `S:editor/scene/curve_editor_plugin.cpp:376`, `S:editor/scene/curve_editor_plugin.cpp:383`, `S:editor/scene/curve_editor_plugin.cpp:390`, `S:editor/scene/curve_editor_plugin.cpp:395`, `S:editor/scene/curve_editor_plugin.cpp:400`, `S:editor/scene/curve_editor_plugin.cpp:410` | no |
| SHEET-149 | A `Gradient` starts with two points, black at 0 and white at 1. It is linear, constant or cubic, and outside its points it has the colour of the nearest one. | `C:Gradient.interpolation_mode`, `C:Gradient.sample` | no |
| SHEET-150 | A click in the bar adds a colour with the colour that was there. `Alt`+click on a point copies it. A double click or the square at the end opens the colours. | `S:editor/scene/gradient_editor_plugin.cpp:329`, `S:editor/scene/gradient_editor_plugin.cpp:331`, `S:editor/scene/gradient_editor_plugin.cpp:334`, `S:editor/scene/gradient_editor_plugin.cpp:294`, `S:editor/scene/gradient_editor_plugin.cpp:288` | no |
| SHEET-151 | `Ctrl` snaps a point to a tenth of the bar (2 to 100 parts), and `Shift` puts it right beside its neighbour for a hard edge. | `S:editor/scene/gradient_editor_plugin.cpp:258`, `S:editor/scene/gradient_editor_plugin.cpp:384`, `S:editor/scene/gradient_editor_plugin.cpp:404`, `S:editor/scene/gradient_editor_plugin.cpp:597`, `S:editor/scene/gradient_editor_plugin.cpp:605` | no |
| SHEET-152 | The last point can't be removed. `Del`, the right or the middle mouse button removes the others. | `S:editor/scene/gradient_editor_plugin.cpp:127`, `S:editor/scene/gradient_editor_plugin.cpp:242`, `S:editor/scene/gradient_editor_plugin.cpp:261` | no |
| SHEET-153 | Several changes of one colour are one step to undo. "Reverse" turns the whole gradient round. | `S:editor/scene/gradient_editor_plugin.cpp:182`, `S:editor/scene/gradient_editor_plugin.cpp:192` | no |

**Easy to get wrong**

- SHEET-054 and SHEET-062: changing a number in the tile set quietly destroys maps.
- SHEET-087: a hole in the game that the editor does show.
- SHEET-130: a walk that slides back in its last frame.
- SHEET-131: without it, a scene is saved in whatever pose the preview stopped.
- SHEET-029: a frame's length changes with the speed of the animation.
- SHEET-141: a curve "from 0 to 1" gives 1.05 in the middle.
- SHEET-007: a sheet with another colour in its first pixel is cut wrongly.
- SHEET-010: frames chosen from right to left play backward.
- SHEET-038: other scenes keep the old name.
- SHEET-120: a key that is dropped on another one replaces it.

**Godot and Estella differ**

- Frames: Godot's length is relative (SHEET-029), Estella's and ours are times.
- Terrain: Godot reads the neighbours from marks on each tile (SHEET-065), Estella needs a complete set in a fixed order.
- Cutting again: Estella keeps cells and marks them (SHEET-015); Godot takes tiles away (SHEET-054).
- Taken names of animations: Godot's panel makes a new one (SHEET-037); ours refuses.

# Files and importing (FILES)

## The project on disk

| # | Spec | Source | Lasse |
|---|---|---|---|
| FILES-001 | A folder with a file `project.godot` is a project. The file may be empty, and only settings that differ from the default are written in it. | `M:tutorials/io/data_paths.rst`, `C:ProjectSettings` | differs: one JSON file, or one record in the browser |
| FILES-002 | Paths start with `res://` and always use `/`. Large and small letters count in an exported game, also when the computer where it was made ignores them, so lower-case names are advised. | `M:tutorials/scripting/filesystem.rst`, `M:tutorials/io/data_paths.rst` | differs: names, not paths; large and small letters always count |
| FILES-003 | Files of the project can only be read in an exported game. What the player saves goes to `user://`, which in a browser is a file system in IndexedDB. | `M:tutorials/io/data_paths.rst` | differs: `world.memory` keeps things while playing; saving a game is still to do |
| FILES-004 | Scenes and resources are text files (`.tscn`, `.tres`), so that changes can be compared. On export they become binary by default. | `C:ProjectSettings.editor/export/convert_text_resources_to_binary` | yes: JSON; the pictures are inside the saved file, which makes comparing hard |
| FILES-005 | Saving a text resource of more than 500 KiB gives a warning. | `C:EditorSettings.filesystem/on_save/warn_on_saving_large_text_resources` | no |
| FILES-006 | Estella: a project is `project.esproject`, and each asset has a file `.meta` beside it with its id and import settings. | `E:docs/astro/src/content/docs/editor/overview.mdx` | differs: all in one file |
| FILES-007 | Estella: settings of the editor on one computer (open scene, places of panels) are in a file that isn't shared. | `E:docs/astro/src/content/docs/editor/overview.mdx` | yes: such choices aren't in the project; they aren't kept either |

## The file dock

| # | Spec | Source | Lasse |
|---|---|---|---|
| FILES-008 | Moving or renaming a file in the dock changes all references to it. Moving it outside the editor breaks them. | `S:editor/docks/filesystem_dock.cpp:1640`, `M:tutorials/scripting/filesystem.rst` | partly: renaming sheets, sets, animations and objects changes the references; references inside code aren't known |
| FILES-009 | The order: open scenes that use the file are saved, the file moves with its `.import` and `.uid`, and the files that use it are rewritten. Then the settings, autoloads, favourites and folder colours follow, and the open scenes are loaded again. | `S:editor/docks/filesystem_dock.cpp:2105`, `S:editor/docks/filesystem_dock.cpp:1514`, `S:editor/docks/filesystem_dock.cpp:1521`, `S:editor/docks/filesystem_dock.cpp:1640`, `S:editor/docks/filesystem_dock.cpp:1666`, `S:editor/docks/filesystem_dock.cpp:1681`, `S:editor/docks/filesystem_dock.cpp:1733`, `S:editor/docks/filesystem_dock.cpp:1691`, `S:editor/docks/filesystem_dock.cpp:1655` | partly: one change of the project; code isn't changed |
| FILES-010 | Moving and renaming files is no step to undo. | `S:editor/docks/filesystem_dock.cpp:1875`, `S:editor/docks/filesystem_dock.cpp:1891` | yes, it is one |
| FILES-011 | A new name is refused when it is empty, has `/`, `\` or `:`, starts with a dot, exists already, or has an extension that the editor doesn't know. | `S:editor/docks/filesystem_dock.cpp:1820`, `S:editor/docks/filesystem_dock.cpp:1823`, `S:editor/docks/filesystem_dock.cpp:1826`, `S:editor/docks/filesystem_dock.cpp:1862`, `S:editor/docks/filesystem_dock.cpp:1830` | partly: an empty or taken name |
| FILES-012 | `F2` renames and selects the name without its extension. | `S:editor/docks/filesystem_dock.cpp:4291`, `S:editor/docks/filesystem_dock.cpp:2553` | no |
| FILES-013 | When files are moved to a folder with the same names, a dialog offers to overwrite or to rename. Renamed ones get " (2)", " (3)" and so on. | `S:editor/docks/filesystem_dock.cpp:1985`, `S:editor/docks/filesystem_dock.cpp:1991`, `S:editor/docks/filesystem_dock.cpp:1704`, `S:editor/docks/filesystem_dock.cpp:1714` | differs: an imported sheet with a known name gets `-2` |
| FILES-014 | Dragging files asks before it moves them, and with `Ctrl` it copies. A folder can't go in itself. | `S:editor/docks/filesystem_dock.cpp:3208`, `S:editor/docks/filesystem_dock.cpp:3204`, `S:editor/docks/filesystem_dock.cpp:1494` | no folders |
| FILES-015 | Dropping a node on a folder saves it as a scene there. | `S:editor/docks/filesystem_dock.cpp:3229`, `S:editor/docks/filesystem_dock.cpp:3237` | no |
| FILES-016 | The search finds names with all words that you type, in any order, without looking at capitals. | `S:editor/docks/filesystem_dock.cpp:2843`, `S:editor/docks/filesystem_dock.cpp:2845` | no |
| FILES-017 | Deleting a file first lists what depends on it. | `M:tutorials/scripting/filesystem.rst` | differs: refused while something uses it, and it says what |
| FILES-018 | Estella: deleting first lists what uses the file, then moves it to the computer's bin. Undo brings it back. | `E:docs/astro/src/content/docs/editor/content-browser.mdx` | yes: undo |
| FILES-019 | Estella: "Find usages" also looks in the scene that isn't saved yet. | `E:docs/astro/src/content/docs/editor/content-browser.mdx` | partly: only when deleting |
| FILES-020 | Folders can be shown with their files in one tree, or in a split view with previews. The size of the previews is a setting. | `C:EditorSettings.docks/filesystem/thumbnail_size` | no: a list by kind, without previews or folders |
| FILES-021 | Previews are made in the background, one after another. The one who asked gets nothing (null) when a preview fails. | `C:EditorResourcePreview.queue_resource_preview` | no |
| FILES-022 | `Ctrl+Shift+C` in the dock copies the path of a file, and `Ctrl+Alt+Shift+C` its id. | `S:editor/docks/filesystem_dock.cpp:4281`, `S:editor/docks/filesystem_dock.cpp:4283` | no |
| FILES-023 | Quick open finds files by letters with gaps, forgives two wrong letters and shows at most 100 results by default. | `C:EditorSettings.filesystem/quick_open_dialog/max_fuzzy_misses`, `S:editor/settings/editor_settings.cpp:674`, `S:editor/settings/editor_settings.cpp:670` | no |
| FILES-024 | Dropping a file on a script with `Ctrl` writes a line that loads it, by its id or by its path (a setting). `Ctrl+Shift` does the other one. | `C:EditorSettings.text_editor/behavior/files/drop_preload_resources_as_uid` | no |
| FILES-025 | Files with unknown extensions are hidden, unless their extension is in a setting. By default that shows `txt`, `md`, `json`, `yaml` and some more. | `C:EditorSettings.docks/filesystem/other_file_extensions`, `S:editor/settings/editor_settings.cpp:700` | no |

## Ids that survive a rename

| # | Spec | Source | Lasse |
|---|---|---|---|
| FILES-026 | Every resource has an id, written as `uid://…`. References with an id keep working after a rename or move. | `C:ResourceUID` | no: references are names, and renaming changes them all |
| FILES-027 | A saved reference has both the id and the path. The path is used when the id is unknown. | `C:ResourceLoader.get_dependencies` | no |
| FILES-028 | An id is random and must not exist yet. One can also be made from the path, which always gives the same. | `C:ResourceUID.create_id`, `C:ResourceUID.create_id_for_path` | no |
| FILES-029 | Estella: assets are always referred to by their UUID. | `E:docs/astro/src/content/docs/editor/overview.mdx` | no |

## Importing

| # | Spec | Source | Lasse |
|---|---|---|---|
| FILES-030 | A new file in the project is imported by itself. The original stays as it is, and the result goes to `.godot/imported/`. | `M:tutorials/assets_pipeline/import_process.rst` | differs: a picture is taken into the project as it is |
| FILES-031 | The settings of an import are in a file `<name>.import` beside the source. It belongs in version control; the folder `.godot` doesn't. | `M:tutorials/assets_pipeline/import_process.rst` | differs: a sheet's settings are in the project |
| FILES-032 | A changed source file is imported again with the same settings. The change is noticed by its MD5 checksum. | `M:tutorials/assets_pipeline/import_process.rst` | no: replacing a picture means importing it as another sheet |
| FILES-033 | Lost results are made again when the project is opened (`reimport_missing_imported_files`, on). | `C:ProjectSettings.editor/import/reimport_missing_imported_files` | no: there are no results to lose |
| FILES-034 | A changed import setting only counts after "Reimport". Choosing another file first throws the change away. | `M:tutorials/assets_pipeline/import_process.rst` | differs: every change shows at once |
| FILES-035 | With several files selected, only the settings that you tick are changed for all. | `M:tutorials/assets_pipeline/import_process.rst` | no |
| FILES-036 | Settings can be kept as a preset or as the default for a type, also for the whole project. | `M:tutorials/assets_pipeline/import_process.rst` | no |
| FILES-037 | A file can be imported as "Keep file" (exported as it is) or "Skip file" (not in the project). | `M:tutorials/assets_pipeline/import_process.rst` | no |
| FILES-038 | Reading the source of an imported file directly works in the editor and fails in an exported game, because only the result is exported. | `M:tutorials/assets_pipeline/import_process.rst` | no |
| FILES-039 | While files are imported, the editor waits. It says before (`resources_reimporting`) and after (`resources_reimported`) which ones. Scanning again in between isn't allowed. | `C:EditorFileSystem.reimport_files`, `C:EditorFileSystem.resources_reimporting` | no |
| FILES-040 | Imports use several threads by default. | `C:ProjectSettings.editor/import/use_multiple_threads` | differs: pictures are decoded by the browser, all at once |

## Import settings of pictures

| # | Spec | Source | Lasse |
|---|---|---|---|
| FILES-041 | PNG, JPEG, WebP, SVG, BMP, TGA, DDS and KTX can be imported. Text in an SVG only shows when it was turned into paths. | `M:tutorials/assets_pipeline/importing_images.rst` | partly: PNG, JPEG and WebP |
| FILES-042 | Pictures are kept "lossless" by default (WebP or PNG inside). "Lossy" (quality 0.7) makes the file smaller, not the memory. "VRAM compressed" is advised against for 2D. | `M:tutorials/assets_pipeline/importing_images.rst`, `C:ResourceImporterTexture.compress/lossy_quality` | differs: the file is kept as it is |
| FILES-043 | `fix_alpha_border` (on) gives see-through pixels the colour of their neighbours, against dark edges when the picture is smoothed. | `C:ResourceImporterTexture.process/fix_alpha_border` | no |
| FILES-044 | Estella does the same as "Alpha is transparency" (on), but only when it makes the build. | `E:docs/astro/src/content/docs/assets/textures.mdx` | no |
| FILES-045 | `size_limit` makes a picture smaller while importing, measured along its longer side. 0 is no limit. | `C:ResourceImporterTexture.process/size_limit` | no: pictures above 8,192 pixels are refused |
| FILES-046 | An SVG is turned into pixels at its own size times `svg/scale` (1.0). Enlarging it later makes it blurred. | `C:ResourceImporterTexture.svg/scale` | partly: `assets` does the same with a scale; the editor doesn't take SVG |
| FILES-047 | Smooth or sharp pixels aren't an import setting: it is a property of the node, and the project has a default (linear). | `C:CanvasItem.texture_filter`, `C:ProjectSettings.rendering/textures/canvas_textures/default_texture_filter` | differs: a setting of the sheet, guessed from the height of a frame |
| FILES-048 | Pictures can be imported into one shared atlas. They are packed as rectangles or as meshes, and see-through borders are cut off by default. | `C:ResourceImporterTextureAtlas.import_mode`, `C:ResourceImporterTextureAtlas.trim_alpha_border_from_region` | no |
| FILES-049 | The atlas gets a width of at most 2,048 by default. | `C:ProjectSettings.editor/import/atlas_max_width` | no |
| FILES-050 | Estella: import settings can differ for each target, such as a smaller picture on the web. | `E:docs/astro/src/content/docs/assets/textures.mdx` | no |

## Import settings of sounds and fonts

| # | Spec | Source | Lasse |
|---|---|---|---|
| FILES-051 | WAV is for short sounds that are played often: little processor work, large files. Ogg Vorbis is for music and MP3 for phones and the web, where the processor is slower. | `M:tutorials/assets_pipeline/importing_audio_samples.rst` | no sounds in the editor; `audio` plays samples and files |
| FILES-052 | A second of sound takes 88 KB as WAV (16 bit, 44 kHz, mono), 17 KB as Quite OK Audio and 12 KB as Ogg Vorbis (96 kb/s, stereo). | `M:tutorials/assets_pipeline/importing_audio_samples.rst` | no |
| FILES-053 | WAV is stored as Quite OK Audio by default. It can be made mono (half the size) or get fewer samples a second. | `C:ResourceImporterWAV.compress/mode`, `C:ResourceImporterWAV.force/mono` | no |
| FILES-054 | "Trim" (off) takes away silence below -50 dB at both ends and adds a fade of 500 samples against clicks. | `M:tutorials/assets_pipeline/importing_audio_samples.rst` | no |
| FILES-055 | A WAV can hold loop points, which are followed by default. Ogg and MP3 only have a place to start the loop from, in seconds. | `M:tutorials/assets_pipeline/importing_audio_samples.rst` | no |
| FILES-056 | Fonts can be TTF, OTF, WOFF or WOFF2. Using the system's fonts for missing letters doesn't work on the web. | `C:ResourceImporterDynamicFont.allow_system_fallback` | differs: text is drawn with the page's fonts |

## Version control

| # | Spec | Source | Lasse |
|---|---|---|---|
| FILES-057 | `.godot/` and `*.translation` stay out of version control. A new project gets a `.gitignore` and a `.gitattributes` with LF line ends. | `M:tutorials/best_practices/version_control_systems.rst` | no: the project is in the browser |
| FILES-058 | With a plugin for Git, a dock can add files, commit, show changes and change branch. | `C:EditorVCSInterface`, `M:tutorials/best_practices/version_control_systems.rst` | no |
| FILES-059 | When an open script is changed by another program, it is loaded again when the editor gets the focus, and undo brings back the old text. With the setting off, the editor asks instead. | `C:EditorSettings.text_editor/behavior/files/auto_reload_scripts_on_external_change` | no: in two tabs, the last change wins |

**Easy to get wrong**

- FILES-008: renaming in the file manager of the computer.
- FILES-010: everything else in the editor can be undone.
- FILES-034: settings that seem to be forgotten.
- FILES-038: works in the editor, fails in the exported game. The same goes for FILES-002.
- FILES-046: an SVG isn't sharp at every size.

**Godot and Estella differ**

- Ids: Godot has the path as a second way (FILES-026), Estella only uses the id.
- Deleting: Godot and Estella list the users and then delete, and we refuse (FILES-017).
- Smoothing is part of the node in Godot (FILES-047) and of the picture in Estella and here.

# Running and debugging (RUN)

## Starting the game

| # | Spec | Source | Lasse |
|---|---|---|---|
| RUN-001 | `F5` runs the project, `F6` the open scene, `F8` stops. The first time, `F5` asks which scene is the main one. | `M:getting_started/step_by_step/nodes_and_scenes.rst` | partly: "Play" runs a room; the studio runs the game with `Ctrl+Enter`; there is no main room to set |
| RUN-002 | A scene must have been saved before it can run. With `save_before_running`, all scenes and scripts are saved first. | `M:getting_started/step_by_step/nodes_and_scenes.rst`, `C:EditorSettings.run/auto_save/save_before_running` | differs: what is on the screen runs, saved or not |
| RUN-003 | A plugin can stop the start. When one says no in `_build`, the game doesn't run and the plugins after it aren't asked. | `C:EditorPlugin._build` | partly: a syntax error stops the studio's run |
| RUN-004 | The game runs inside the editor, in the Game screen. What you change there is gone when the game stops. | `M:getting_started/introduction/first_look_at_the_editor.rst` | yes: on the page, in a dialog or beside the code |
| RUN-005 | In the web editor the game takes the place of the editor. Two tabs at the top switch between them. | `M:tutorials/editor/using_the_web_editor.rst` | differs: it runs next to the code, or in a dialog over the editor |
| RUN-006 | Estella: the game runs in a realm of its own with a copy of the scene, so it can't change the scene that is being edited. | `E:docs/astro/src/content/docs/editor/play.mdx`, `E:docs/astro/src/content/docs/editor/overview.mdx` | yes: a new world each time |
| RUN-007 | Opening someone else's project can run its code in the editor (tool scripts and plugins). In Estella the abilities that a plugin names aren't a sandbox. | `E:docs/astro/src/content/docs/extending/editor-plugins.mdx`, `M:tutorials/plugins/running_code_in_the_editor.rst` | differs: the studio runs code in a sandboxed frame; the room editor only runs its own scripts, on the page |
| RUN-008 | Estella: `F5` starts and `Esc` stops, `F6` pauses, `Shift+F5` starts again, and `F11` makes it fill the screen. | `E:docs/astro/src/content/docs/editor/play.mdx` | partly: the dialog closes with `Esc` |
| RUN-009 | Several copies can run at the same time, each with its own arguments and feature tags, for example to test a game for two players. | `M:tutorials/scripting/debug/overview_of_debugging_tools.rst` | no |
| RUN-010 | Estella: a phone in the same network can show the game through a QR code. The address has a secret part. | `E:docs/astro/src/content/docs/editor/play.mdx` | no |
| RUN-011 | Estella: when the code doesn't build, the last version that did is kept. | `E:docs/astro/src/content/docs/editor/play.mdx` | partly: the game in the studio stays as it was |

## Looking into the running game

| # | Spec | Source | Lasse |
|---|---|---|---|
| RUN-012 | While the game runs, the scene dock can switch between the tree in the editor and the one in the game, with the nodes that scripts made. | `M:tutorials/scripting/debug/overview_of_debugging_tools.rst` | no: planned |
| RUN-013 | The tree of the game is read again every second by default, also when the editor isn't in front, and the values of the chosen node every 0.2 seconds. With thousands of nodes this makes the game stutter. | `C:EditorSettings.debugger/remote_scene_tree_refresh_interval`, `C:EditorSettings.debugger/auto_switch_to_remote_scene_tree`, `S:editor/settings/editor_settings.cpp:1112`, `S:editor/settings/editor_settings.cpp:1113` | no |
| RUN-014 | With "Synchronize scene changes", an edit in the editor also changes the running game. "Synchronize script changes" does that with saved scripts. | `M:tutorials/scripting/debug/overview_of_debugging_tools.rst` | no |
| RUN-015 | Values changed in the running game aren't saved in the scene. | `M:getting_started/introduction/first_look_at_the_editor.rst` | no values can be changed |
| RUN-016 | Estella: after stopping, it offers to keep the values that you changed while playing, as one step to undo. Things that were made while playing can't be kept. | `E:docs/astro/src/content/docs/editor/play.mdx` | no |
| RUN-017 | Estella: while playing you can change values but not add, remove or move entities in the tree. | `E:docs/astro/src/content/docs/editor/play.mdx` | no |
| RUN-018 | Nodes can be chosen by clicking in the running game, and the game can be paused. | `C:EditorFeatureProfile.FEATURE_GAME`, `M:getting_started/introduction/first_look_at_the_editor.rst` | partly: the studio pauses at a breakpoint |
| RUN-019 | Estella: new code goes into the running game without losing its state, as long as the fields of the components are the same. `start` runs again. Otherwise the game starts again. | `E:docs/astro/src/content/docs/scripting/script-modules.mdx`, `E:docs/astro/src/content/docs/core-concepts/app/lifecycle.mdx` | no |

## Drawing what can't be seen

| # | Spec | Source | Lasse |
|---|---|---|---|
| RUN-020 | "Visible collision shapes" draws the shapes while the game runs. There is the same for paths, navigation and redrawn parts. | `M:tutorials/scripting/debug/overview_of_debugging_tools.rst` | yes: the shapes, with a switch; the others don't exist here |
| RUN-021 | At most 10,000 contact points are drawn. | `C:ProjectSettings.debug/shapes/collision/max_contacts_displayed` | differs: no contact points are drawn |
| RUN-022 | A redrawn part flashes for 1 second. | `C:ProjectSettings.debug/canvas_items/debug_redraw_time` | no |

## Breakpoints and stepping

| # | Spec | Source | Lasse |
|---|---|---|---|
| RUN-023 | A click beside a line sets a breakpoint. It stays after a restart of the editor. | `M:tutorials/scripting/debug/debugger_panel.rst` | partly: also with `F9`, and it moves along with its line; not kept after a reload |
| RUN-024 | At a breakpoint the game stops, and the panel shows the call stack and the variables of the chosen function: local, of the object, and global. | `M:tutorials/scripting/debug/debugger_panel.rst` | differs: the game goes on being recorded until the function ends, then freezes and shows the recording, which can also be stepped backward |
| RUN-025 | `F10` goes to the next line, `F11` into a function, and `F12` goes on. | `M:tutorials/editor/default_key_mapping.rst`, `M:tutorials/scripting/debug/debugger_panel.rst` | yes: also "step out", and stepping backward; `F8` goes on |
| RUN-026 | "Skip breakpoints" goes on without stopping, and keeps them. "Break" stops a running game at once. | `M:tutorials/scripting/debug/debugger_panel.rst` | no |
| RUN-027 | While stopped, an expression can be worked out with the variables of the chosen function. | `M:tutorials/scripting/debug/debugger_panel.rst` | partly: pointing at a variable shows its value; no expressions and no changes |
| RUN-028 | Code that runs in the editor itself (tool scripts) can't be debugged. | `M:tutorials/scripting/debug/debugger_panel.rst` | no tool scripts |
| RUN-029 | The web editor has no debugger, no profiler and no remote tree. | `M:tutorials/editor/using_the_web_editor.rst` | differs: ours has a debugger |

## Errors and output

| # | Spec | Source | Lasse |
|---|---|---|---|
| RUN-030 | Errors and warnings of the game are collected in a tab, with the call stack where there is one. | `M:tutorials/scripting/debug/debugger_panel.rst` | partly: in the console, with a link to file and line |
| RUN-031 | The output panel has messages, errors, warnings and messages of the editor, each with a switch, and a filter for the text. | `M:tutorials/scripting/debug/output_panel.rst` | partly: one list of text and errors |
| RUN-032 | The output is emptied when the game starts (`always_clear_output_on_play`, on). It keeps at most 10,000 lines. | `C:EditorSettings.run/output/always_clear_output_on_play`, `S:editor/settings/editor_settings.cpp:1079`, `S:editor/settings/editor_settings.cpp:1081` | partly: emptied, and only the last 500 lines are kept |
| RUN-033 | The debugger drops what goes over 32,768 letters, 400 errors or 400 warnings in a second, so that a loop that prints doesn't block the editor. | `C:ProjectSettings.network/limits/debugger/max_chars_per_second`, `C:ProjectSettings.network/limits/debugger/max_errors_per_second` | partly: the console keeps the last 500 lines |
| RUN-034 | `push_error` reports an error without stopping. `print_verbose` only shows with the setting for extra messages. | `M:tutorials/scripting/debug/output_panel.rst` | partly: only `console.log` |
| RUN-035 | Log files are off by default, except in desktop games. | `C:ProjectSettings.debug/file_logging/enable_file_logging` | no: there is nowhere to write |
| RUN-036 | An error in a released game has no call stack, unless `always_track_call_stacks` is on. | `C:ProjectSettings.debug/settings/gdscript/always_track_call_stacks` | no |
| RUN-037 | Estella: an error in a plugin or system names the one that threw it. One that keeps failing is switched off. | `E:docs/astro/src/content/docs/extending/editor-plugins.mdx` | no plugins |

## Profiler

| # | Spec | Source | Lasse |
|---|---|---|---|
| RUN-038 | The profiler only measures after "Start", because measuring makes the game slower. "Autostart" isn't kept until the next session. | `M:tutorials/scripting/debug/the_profiler.rst` | no: speed is measured outside the editor |
| RUN-039 | It shows the time of each frame, of physics and of each function, as milliseconds, an average or a share. A function counts with or without the functions that it calls. | `M:tutorials/scripting/debug/the_profiler.rst` | no |
| RUN-040 | A click in the graph pauses the game and shows that frame. The last 3,600 frames are kept, a minute at 60 per second. | `M:tutorials/scripting/debug/the_profiler.rst`, `C:EditorSettings.debugger/profiler_frame_history_size` | no |
| RUN-041 | Monitors draw numbers over time, such as frames per second, memory, nodes and draw calls. They are recorded even while the tab is closed. | `M:tutorials/scripting/debug/debugger_panel.rst`, `C:Performance` | no |
| RUN-042 | A game can add its own monitor with a name such as `Game/Enemies`. Its function is asked once per second and gives a number of 0 or more. | `M:tutorials/scripting/debug/custom_performance_monitors.rst`, `C:Performance.add_custom_monitor` | no |
| RUN-043 | A list shows how much video memory each texture takes. | `M:tutorials/scripting/debug/debugger_panel.rst` | no |
| RUN-044 | A snapshot of all objects can be compared with a later one, to find objects that were never freed and nodes without a parent. | `M:tutorials/scripting/debug/objectdb_profiler.rst` | no |
| RUN-045 | Estella: a capture of one frame lists every draw call with the reason why it couldn't join the one before, and can draw the frame up to that point. | `E:docs/astro/src/content/docs/performance/frame-debugger.mdx` | no |

**Easy to get wrong**

- RUN-014 and RUN-016: changes in the running game are lost, while changes in the editor's scene do reach the game.
- RUN-024: with record and replay, the drawn picture is of a moment after the breakpoint.
- RUN-012: people edit the wrong one of the two trees.
- RUN-042: polled once a second, so a short peak is missed.

**Godot and Estella differ**

- Godot throws away what you changed while playing; Estella offers to keep it (RUN-016).
- Godot sends changes to a running game over the debugger (RUN-014); Estella runs the game in the editor and swaps the code (RUN-019).
- Neither web page can stop a function halfway. Godot's web editor leaves the debugger out (RUN-029), ours records (RUN-024).

# Code editor (CODE)

## Files and tabs

| # | Spec | Source | Lasse |
|---|---|---|---|
| CODE-001 | Open scripts are in a list on the left. A `*` marks the ones that aren't saved, and typing `*` in the filter shows only those. | `M:tutorials/editor/script_editor.rst` | partly: a tree of files and tabs; nothing is ever unsaved |
| CODE-002 | Scripts in the list can be dragged into another order. A middle click closes one, and "Reopen closed script" brings it back. | `M:tutorials/editor/script_editor.rst` | no |
| CODE-003 | "Close all" asks about scripts that aren't saved. | `M:tutorials/editor/script_editor.rst` | no: nothing can be lost |
| CODE-004 | Below the list are the functions of the open script, in their order or by name. A click goes there. | `M:tutorials/editor/script_editor.rst` | partly: a list of the functions to write, with their state |
| CODE-005 | Back and forward go through the places where you were. Inside a file, only a jump of more than 10 lines counts. | `M:tutorials/editor/script_editor.rst` | no |
| CODE-006 | The scripts of last time open again (on), with their place in the text. | `C:EditorSettings.text_editor/behavior/files/restore_scripts_on_load`, `S:editor/settings/editor_settings.cpp:817` | partly: the text is kept, not the open tabs |
| CODE-007 | Scripts can be saved every so many seconds. 0, the default, switches it off. | `C:EditorSettings.text_editor/behavior/files/autosave_interval_secs`, `S:editor/settings/editor_settings.cpp:816` | yes: after every change |

## Typing

| # | Spec | Source | Lasse |
|---|---|---|---|
| CODE-008 | `Alt`+click adds a cursor, and `Ctrl+D` selects the next place with the same text. | `M:tutorials/editor/script_editor.rst`, `M:tutorials/editor/default_key_mapping.rst` | partly: yes for `Ctrl+D`; more cursors with the editor's standard keys |
| CODE-009 | `Alt+Up` and `Alt+Down` move the line, `Ctrl+Shift+K` deletes it, `Ctrl+K` makes it a comment. | `M:tutorials/editor/default_key_mapping.rst` | partly: moving and deleting; comment is `Ctrl+/` |
| CODE-010 | A bracket or quote is closed by itself, and deleted together with its partner. | `C:EditorSettings.text_editor/completion/auto_brace_complete` | yes |
| CODE-011 | `Enter` keeps the indentation and adds a level after the start of a block. Tabs (the default) or spaces is a setting, 4 wide. | `C:EditorSettings.text_editor/behavior/indent/auto_indent`, `S:editor/settings/editor_settings.cpp:808`, `S:editor/settings/editor_settings.cpp:809` | partly: no setting |
| CODE-012 | Blocks can be folded, also regions that you name in a comment. | `M:tutorials/editor/script_editor.rst` | partly: blocks |
| CODE-013 | Two thin lines show where a line gets long: a soft one at column 80 and a hard one at 100. | `S:editor/settings/editor_settings.cpp:768`, `S:editor/settings/editor_settings.cpp:769` | no: long lines wrap |
| CODE-014 | A line can have a bookmark, and there are keys to go to the next one. | `M:tutorials/editor/script_editor.rst` | no |
| CODE-015 | Spaces at the end of lines can be removed while saving (off). Empty lines at the end of the file are removed (on). | `S:editor/settings/editor_settings.cpp:814`, `S:editor/settings/editor_settings.cpp:815` | no |
| CODE-016 | A small overview of the file is drawn beside the scroll bar. | `C:EditorSettings.text_editor/appearance/minimap/show_minimap` | no |
| CODE-017 | The code of each file has its own undo, apart from the scene. | `M:tutorials/editor/script_editor.rst` | yes |

## Finding

| # | Spec | Source | Lasse |
|---|---|---|---|
| CODE-018 | `Ctrl+F` finds and `Ctrl+R` replaces, with switches for capitals and whole words, also only in the selection. | `M:tutorials/editor/script_editor.rst` | partly: the standard search of the editor, with `Ctrl+F` |
| CODE-019 | `Ctrl+Shift+F` looks in all files with the extensions that you tick. Replacing in all files can't be undone. | `M:tutorials/editor/script_editor.rst` | no |
| CODE-020 | `Ctrl+G` goes to a line. | `M:tutorials/editor/default_key_mapping.rst` | yes, with another key (`Ctrl+Alt+G`) |
| CODE-021 | `Ctrl`+click on a name goes to where it is made, or to its documentation. | `M:tutorials/editor/script_editor.rst` | yes: also `F12`, and `Shift+F12` for all places where it is used; not for properties |
| CODE-022 | `F1` searches the documentation of the engine, which is part of the editor. | `M:tutorials/editor/default_key_mapping.rst` | partly: `F1` explains the word at the cursor |

## Help while typing

| # | Spec | Source | Lasse |
|---|---|---|---|
| CODE-023 | Suggestions come after 0.3 seconds, or at once with `Ctrl+Space`. They know the types of variables, the nodes of the scene and the paths of files. | `S:editor/settings/editor_settings.cpp:844`, `S:editor/settings/editor_settings.cpp:846`, `C:EditorSettings.text_editor/completion/code_complete_delay` | partly: after a dot, from the code itself and without types |
| CODE-024 | The code is checked for mistakes 1.5 seconds after typing. While there is a mistake in it, already after 0.5 seconds. | `S:editor/settings/editor_settings.cpp:840`, `S:editor/settings/editor_settings.cpp:841` | yes: after 0.7 seconds, syntax only |
| CODE-025 | The number of errors and warnings stands at the bottom, and a click lists them. | `M:tutorials/editor/script_editor.rst` | partly: one error at a time |
| CODE-026 | Each kind of warning can be ignored, shown, or treated as an error, with other rules for some folders. Add-ons are ignored by default. | `C:ProjectSettings.debug/gdscript/warnings/directory_rules` | differs: by choice there are no warnings, only errors |
| CODE-027 | Line numbers get another colour where all types are known. | `C:EditorSettings.text_editor/appearance/gutters/highlight_type_safe_lines` | no |
| CODE-028 | Pointing at a name shows its description. | `C:EditorSettings.text_editor/behavior/documentation/enable_tooltips` | partly: its value while paused, and an explanation with a right click |
| CODE-029 | Signs beside the lines show functions that replace one of the parent class, and functions connected to a signal. | `C:EditorSettings.text_editor/appearance/gutters/show_info_gutter` | no |
| CODE-030 | Selected code can be worked out and replaced by its result (`Ctrl+Shift+E`). | `M:tutorials/editor/default_key_mapping.rst` | no |

## New scripts

| # | Spec | Source | Lasse |
|---|---|---|---|
| CODE-031 | A new script starts from a template. Own templates are in `script_templates/<type of node>/`, and the first lines give a name and description. Words such as `_CLASS_`, `_BASE_` and `_TS_` are filled in. | `M:tutorials/scripting/creating_script_templates.rst`, `C:ProjectSettings.editor/script/templates_search_path` | no: scripts can't be made in the editor yet |
| CODE-032 | Estella: "New script" makes the file and adds the line that loads it. | `E:docs/astro/src/content/docs/editor/content-browser.mdx` | no |
| CODE-033 | Estella: packages from npm can be used and are put in the build. Parts of Node make the build fail. | `E:docs/astro/src/content/docs/scripting/script-modules.mdx` | no |

**Easy to get wrong**

- CODE-019: there is no way back from replacing in all files.
- CODE-017: undo in the code doesn't undo a change in the scene that belongs to it.
- CODE-005: a short jump inside a file isn't remembered.

# Extending the editor (PLUG)

## Code that runs in the editor

| # | Spec | Source | Lasse |
|---|---|---|---|
| PLUG-001 | A script marked `@tool` also runs while editing. `Engine.is_editor_hint()` tells the two apart. | `M:tutorials/plugins/running_code_in_the_editor.rst` | no |
| PLUG-002 | What a tool script changes in the scene is really changed and saved, and undo doesn't know about it. | `M:tutorials/plugins/running_code_in_the_editor.rst` | no |
| PLUG-003 | A script that builds on a tool script isn't one itself. Scripts of other nodes don't run either, so their functions can't be called. | `M:tutorials/plugins/running_code_in_the_editor.rst` | no |
| PLUG-004 | A node that a script adds only shows in the tree and is only saved after its `owner` is set to the root of the scene. | `M:tutorials/plugins/running_code_in_the_editor.rst` | no |
| PLUG-005 | An `EditorScript` runs once, from the script menu or the command palette, for example to change many nodes. It has no undo. | `M:tutorials/plugins/running_code_in_the_editor.rst`, `C:EditorScript` | no |
| PLUG-006 | A project that makes the editor crash can be opened in recovery mode: without tool scripts, plugins and open scenes. | `M:tutorials/editor/project_manager.rst` | no |

## Plugins

| # | Spec | Source | Lasse |
|---|---|---|---|
| PLUG-007 | A plugin is a folder `addons/<name>/` with a `plugin.cfg` (name, description, author, version, script) and a tool script based on `EditorPlugin`. | `M:tutorials/plugins/editor/making_plugins.rst` | no |
| PLUG-008 | A plugin is switched on and off in the project settings, without starting the editor again. Which ones are on belongs to the project. | `M:tutorials/plugins/editor/making_plugins.rst`, `M:tutorials/plugins/editor/installing_plugins.rst` | no |
| PLUG-009 | A plugin adds its parts in `_enter_tree` and has to take each of them away in `_exit_tree`. | `M:tutorials/plugins/editor/making_plugins.rst` | no |
| PLUG-010 | Estella: everything that a plugin registers gives back a way to remove it, and is removed by itself when the plugin is switched off. | `E:docs/astro/src/content/docs/extending/contribution-points.mdx` | no |
| PLUG-011 | Estella: a plugin only runs after you trust it, for each version and folder. The abilities that it names are for information and don't hold it back. | `E:docs/astro/src/content/docs/extending/editor-plugins.mdx` | no |
| PLUG-012 | Estella: a plugin says which version of the editor it needs. If that doesn't fit, it isn't loaded at all. `^0.97` doesn't include 0.98. | `E:docs/astro/src/content/docs/extending/editor-plugins.mdx` | no |
| PLUG-013 | Estella: installing a plugin doesn't run any of its code. | `E:docs/astro/src/content/docs/extending/editor-plugins.mdx` | no |

## What a plugin can add

| # | Spec | Source | Lasse |
|---|---|---|---|
| PLUG-014 | A plugin says for which objects it is meant (`_handles`). When such an object is selected it gets it (`_edit`) and is shown (`_make_visible`). | `C:EditorPlugin._handles`, `C:EditorPlugin._edit`, `C:EditorPlugin._make_visible` | no |
| PLUG-015 | In the 2D viewport it gets the mouse and keys first. If its function gives `true`, the editor doesn't use them. | `C:EditorPlugin._forward_canvas_gui_input` | no |
| PLUG-016 | It can draw over the viewport. That only happens when it asks for it with `update_overlays`. | `C:EditorPlugin._forward_canvas_draw_over_viewport`, `C:EditorPlugin.update_overlays` | no |
| PLUG-017 | A plugin for the inspector can add something before the properties, at a group, at each property and after them, in that order. If it gives `true` for a property, the built-in field isn't shown. | `C:EditorInspectorPlugin._parse_property`, `C:EditorInspectorPlugin._can_handle` | no |
| PLUG-018 | It can add docks, a screen beside 2D and Script, menu items, commands, and items in the menus of files, nodes and scripts. | `C:EditorPlugin.add_tool_menu_item`, `C:EditorPlugin.add_context_menu_plugin`, `M:tutorials/plugins/editor/making_main_screen_plugins.rst` | no |
| PLUG-019 | A type that a plugin adds shows in the dialog for new nodes with its own icon. It is a known type with a script on it, not a real class. | `M:tutorials/plugins/editor/making_plugins.rst` | no |
| PLUG-020 | An import plugin has a unique name, extensions, a priority (1.0), presets and options that can be shown or hidden. Of several for one extension, the highest priority is the default. | `C:EditorImportPlugin._get_priority`, `M:tutorials/plugins/editor/import_plugins.rst` | no |
| PLUG-021 | A plugin can report that it has unsaved changes, and keep its own state for each scene. | `C:EditorPlugin._get_unsaved_status`, `C:EditorPlugin._get_state` | no |
| PLUG-022 | A plugin makes its changes undoable by using the editor's `EditorUndoRedoManager`. | `C:EditorPlugin.get_undo_redo` | partly: all edits are plain functions, ready for this |
| PLUG-023 | Estella: changes made in one `transact` are one step to undo. | `E:docs/astro/src/content/docs/extending/contribution-points.mdx` | no |
| PLUG-024 | Short messages can be shown in the corner as information, warning or error. | `C:EditorToaster.push_toast` | partly: one line of text at the bottom |

## Assistants that work in the editor

| # | Spec | Source | Lasse |
|---|---|---|---|
| PLUG-025 | Estella: a program can control the editor over MCP, with more than 180 tools. It can only read, until you allow changes. | `E:docs/astro/src/content/docs/agents/mcp.mdx` | no: planned (`docs/engine/AI.md`) |
| PLUG-026 | Each call is one step to undo, and a list of operations is done completely or not at all. | `E:docs/astro/src/content/docs/agents/mcp.mdx` | no |
| PLUG-027 | A name that fits more than one thing is refused instead of guessed. | `E:docs/astro/src/content/docs/agents/mcp.mdx` | no |

**Easy to get wrong**

- PLUG-002: a small mistake in a tool script empties the scene.
- PLUG-004: the nodes are in the viewport, but not in the saved file.
- PLUG-009: a forgotten button stays after the plugin is gone.

**Godot and Estella differ**

- Cleaning up is the plugin's work in Godot (PLUG-009) and the editor's in Estella (PLUG-010).
- Godot runs a plugin with full rights once it is on; Estella asks for trust first (PLUG-011).

# Settings, templates and exporting (SET)

## Project settings

| # | Spec | Source | Lasse |
|---|---|---|---|
| SET-001 | The settings are a list with sections and a filter. Rare ones only show with "Advanced settings", and a changed one has an arrow back to its default. | `M:tutorials/editor/project_settings.rst` | no |
| SET-002 | Many settings are only read when the game starts. Changing them by script has no effect: there are functions for that in other classes. | `M:tutorials/editor/project_settings.rst`, `C:ProjectSettings` | no |
| SET-003 | A setting can have another value for some builds, such as `.web`, `.mobile` or `.debug`. | `C:ProjectSettings`, `C:ProjectSettings.rendering/renderer/rendering_method.web` | no |
| SET-004 | A plugin or game can add settings of its own, with a type, a hint and a default. | `C:ProjectSettings.add_property_info`, `C:ProjectSettings.set_initial_value` | no |
| SET-005 | Without `application/run/main_scene` the project can't start. The default is empty. | `C:ProjectSettings.application/run/main_scene` | no: a room is chosen when playing |
| SET-006 | The screen is 1152 × 648 by default. | `C:ProjectSettings.display/window/size/viewport_width`, `C:ProjectSettings.display/window/size/viewport_height` | differs: 640 × 360 in the room editor, free in code |
| SET-007 | By default nothing is enlarged when the window is larger (`disabled`). `canvas_items` enlarges what is drawn and stays sharp, `viewport` enlarges the finished picture. | `C:ProjectSettings.display/window/stretch/mode` | differs: the canvas is made smaller to fit the page and never larger than asked |
| SET-008 | The proportions are kept by default (`keep`), with bars beside the picture. `integer` only allows whole-number sizes. | `C:ProjectSettings.display/window/stretch/aspect`, `C:ProjectSettings.display/window/stretch/scale_mode` | partly: the proportions are kept, without bars |
| SET-009 | The back button of a phone or browser ends the game by default (`quit_on_go_back`). | `C:ProjectSettings.application/config/quit_on_go_back` | no |
| SET-010 | A picture is shown while the game starts: PNG only, on a dark grey (0.14). It can have a least time in milliseconds (0). | `C:ProjectSettings.application/boot_splash/image`, `C:ProjectSettings.application/boot_splash/minimum_display_time` | no |
| SET-011 | Renaming a game also changes the folder of its saved data, so that players lose their progress. | `C:ProjectSettings.application/config/name` | no |
| SET-012 | Estella: there are two sets of settings, for the editor on this computer and for the project. Only values that differ are saved, so better defaults reach old projects. | `E:docs/astro/src/content/docs/editor/settings.mdx` | partly: only a few settings, in the scene or sheet |
| SET-013 | Estella: there are 32 layers for sorting and 16 for collisions, with names. | `E:docs/astro/src/content/docs/editor/settings.mdx` | partly: named layers in the project file; no panel for them |

## Projects and templates

| # | Spec | Source | Lasse |
|---|---|---|---|
| SET-014 | A list shows all projects with their icon, tags and last change. New ones start in an empty folder, with a choice of renderer. | `M:tutorials/editor/project_manager.rst` | no: one project at a time; "New" replaces it, and undo brings it back |
| SET-015 | A project can be made from a ZIP file. | `M:tutorials/editor/project_manager.rst` | partly: from one JSON file |
| SET-016 | Demos and templates come from an online library that you have to allow first. | `M:tutorials/editor/project_manager.rst` | no |
| SET-017 | Estella: a new project starts from a small starter or a complete example. | `E:docs/astro/src/content/docs/editor/overview.mdx` | no |
| SET-018 | Estella: project health lists what will stop a build, what is doubtful and what couldn't be checked, with a button to repair some of it. | `E:docs/astro/src/content/docs/editor/history-scatter-health.mdx` | no |

## An editor in the browser

| # | Spec | Source | Lasse |
|---|---|---|---|
| SET-019 | The web editor of Godot keeps projects in IndexedDB. A project outside `/home/web_user/` is lost when the page closes. | `M:tutorials/editor/using_the_web_editor.rst` | yes: IndexedDB; the page says so |
| SET-020 | It doesn't warn about unsaved changes when the tab closes. | `M:tutorials/editor/using_the_web_editor.rst` | differs: saved after every change; closing during a save isn't guarded |
| SET-021 | It needs `SharedArrayBuffer`, so the page has to be sent with special headers. | `M:tutorials/editor/using_the_web_editor.rst` | differs: not needed; WASM has to be allowed (`'wasm-unsafe-eval'`) |
| SET-022 | It takes 10 to 20 seconds to start, up to a minute on slow computers. | `M:tutorials/editor/using_the_web_editor.rst` | differs: a normal page |
| SET-023 | It can't export a game: you download the project as a ZIP and export it with the desktop editor. | `M:tutorials/editor/using_the_web_editor.rst` | no: there is no export yet either |
| SET-024 | It has no external code editor, and phones work badly. | `M:tutorials/editor/using_the_web_editor.rst` | no |

## Exporting for the web

| # | Spec | Source | Lasse |
|---|---|---|---|
| SET-025 | A web game always uses the "Compatibility" renderer, which is WebGL 2. WebGPU isn't supported. | `M:tutorials/export/exporting_for_web.rst`, `C:ProjectSettings.rendering/renderer/rendering_method.web` | differs: PixiJS with WebGL |
| SET-026 | An export takes all resources, the chosen scenes with what they need, the chosen files, or all but the chosen ones. Filters add or leave out other files. | `C:EditorExportPreset.get_export_filter`, `C:EditorExportPreset.get_include_filter` | no |
| SET-027 | Estella: only what the scenes can reach goes in the build. Full paths in scripts are found; a name built inside one folder (`assets/sfx/${name}.wav`) takes the whole folder and gives a warning. Other names made in code are missed, which only shows in the build. Folders can be marked "always include". | `E:docs/astro/src/content/docs/assets/overview.mdx`, `E:docs/astro/src/content/docs/publishing/overview.mdx` | no |
| SET-028 | Scripts are exported as text, as tokens or as compressed tokens. | `C:EditorExportPreset.get_script_export_mode` | no |
| SET-029 | An export is an `.html` page, a `.js` file that starts the engine, the engine as `.wasm`, the game as `.pck`, and a `.png` to show while loading. The other files have to keep the names of the export. | `M:tutorials/export/exporting_for_web.rst` | no |
| SET-030 | The `.wasm` file has to be sent as `application/wasm`, or the browser can't start it in the fastest way. Compressed with gzip it is about a quarter of its size. | `M:tutorials/export/exporting_for_web.rst` | differs: the WASM is inside the code |
| SET-031 | The page is made again with every export, so changes in it are lost. For a page of your own there is a setting for a template, and one for lines that go in the `<head>`. | `M:tutorials/export/exporting_for_web.rst` | no |
| SET-032 | An export uses one thread by default. With threads, the server has to send two headers (`Cross-Origin-Opener-Policy: same-origin` and `Cross-Origin-Embedder-Policy: require-corp`), and without them the game doesn't run. | `M:tutorials/export/exporting_for_web.rst` | yes: one thread, no headers |
| SET-033 | As an installable app (a setting), the game works without a connection after the first visit, and a service worker adds those two headers itself. An "offline page" can be shown when the browser has thrown the files away. | `M:tutorials/export/exporting_for_web.rst` | no |
| SET-034 | That service worker can go on showing an older game at the same address. | `M:tutorials/export/exporting_for_web.rst` | no service worker |
| SET-035 | The picture follows the size of the browser window by default. It can also follow the project's settings, or stay fixed. | `M:tutorials/export/exporting_for_web.rst` | differs: it fits the page and is never larger than asked |
| SET-036 | A game stops while its tab is in the background. A window that only isn't in front goes on. | `M:tutorials/export/exporting_for_web.rst` | partly: the browser stops it; the game isn't told |
| SET-037 | Full screen and catching the pointer only work in reaction to a key or click, inside the function that gets the event. Sound may need a first click too. | `M:tutorials/export/exporting_for_web.rst` | partly: sound waits for the first click or key |
| SET-038 | Sounds are played by the browser itself by default ("Sample"), with little delay but without effects, reverb or sounds made while playing. "Stream" can do those, with more delay when the export has one thread. | `M:tutorials/export/exporting_for_web.rst` | differs: Web Audio, with sounds that are made in code too |
| SET-039 | Gamepads, the clipboard and the microphone need a page with HTTPS (or `localhost`). A gamepad is only seen after one of its buttons was pressed. | `M:tutorials/export/exporting_for_web.rst` | yes: the browser does this |
| SET-040 | Saved games need IndexedDB. In a private window they are lost, and in a frame on another site the player has to allow cookies of others. | `M:tutorials/export/exporting_for_web.rst` | no saved games yet |
| SET-041 | A web game can only use HTTP requests, WebSocket as a client, and WebRTC. | `M:tutorials/export/exporting_for_web.rst` | differs: code can use what the browser has |
| SET-042 | A game can call JavaScript of its page, and the page can call the game. A function for the page only works as long as the game keeps a reference to it, and it gets all its arguments as one list. | `M:tutorials/platform/web/javascript_bridge.rst`, `C:JavaScriptBridge.create_callback`, `C:JavaScriptBridge.get_interface` | yes: it is JavaScript |
| SET-043 | Text can be run as JavaScript. Numbers come back as decimals, also texts, yes/no and bytes; anything else is null. By default its variables don't become global. | `M:tutorials/platform/web/javascript_bridge.rst`, `C:JavaScriptBridge.eval` | yes: it is JavaScript |
| SET-044 | A file can be offered as a download. A browser may refuse that when it isn't in reaction to a click. | `C:JavaScriptBridge.download_buffer` | yes: "Save a copy" |
| SET-045 | An installed web game can notice a new version. Updating loads the page again in all its tabs. | `C:JavaScriptBridge.pwa_needs_update`, `C:JavaScriptBridge.pwa_update` | no |
| SET-046 | Estella: a build has to come from a web server. Opening the file itself doesn't work, because WASM can't be loaded that way. | `E:docs/astro/src/content/docs/publishing/overview.mdx` | partly: ours carries its WASM inside the code |
| SET-047 | Estella: a build is for development (readable) or for release (made small). Source maps are a separate choice. | `E:docs/astro/src/content/docs/publishing/overview.mdx` | no |
| SET-048 | Estella: a game can be one HTML file with everything inside, for advertisements. | `E:docs/astro/src/content/docs/publishing/playable-ads.mdx` | no |
| SET-049 | Estella: for game sites there are ready-made connections. Poki has to answer within 10 seconds, and otherwise the game starts without it. | `E:docs/astro/src/content/docs/publishing/web-portals.mdx` | no |
| SET-050 | Estella: a phone held the wrong way can show "Rotate your device" instead of the game (off by default). | `E:docs/astro/src/content/docs/publishing/overview.mdx` | no |
| SET-051 | Estella: a web build only allows addresses of its own site, unless others are listed. | `E:docs/astro/src/content/docs/editor/settings.mdx`, `E:docs/astro/src/content/docs/publishing/hot-update.mdx` | yes: a project can't have pictures from other addresses |
| SET-052 | Estella: assets can be replaced after release. The new list is only used when every file has arrived and has the right checksum; otherwise the old one stays. | `E:docs/astro/src/content/docs/publishing/hot-update.mdx` | no |

**Easy to get wrong**

- SET-027: works in the editor and misses files in the build. Godot has the same with FILES-038.
- SET-002: a setting changed by script that does nothing.
- SET-011: a new title loses all saved games.
- SET-020: a browser may also throw away IndexedDB when it needs space.

**Godot and Estella differ**

- What is exported: Godot takes everything by default (SET-026), Estella only what is reachable (SET-027).

## Covered

**Catalogued:** `EditorSettings` (2D, inspector, docks, code, run, debugger), `ProjectSettings` (application, display, editor, debug, import), `EditorInterface`, `EditorSelection`, `EditorUndoRedoManager`, `UndoRedo`, `EditorCommandPalette`, `EditorFeatureProfile`, `EditorInspector`, `EditorInspectorPlugin`, `EditorProperty`, `EditorResourcePicker`, `EditorResourcePreview`, `EditorFileSystem`, `EditorImportPlugin`, `EditorPlugin`, `EditorScript`, `EditorToaster`, `EditorVCSInterface`, `EditorExportPreset`, `ResourceImporterTexture`, `ResourceImporterTextureAtlas`, `ResourceImporterWAV`, `ResourceImporterDynamicFont`, `ResourceUID`, `ResourceLoader` (ids), `SpriteFrames`, `AtlasTexture`, `TileSetAtlasSource` (editor side), `Curve`, `Gradient`, `Performance` (list), `JavaScriptBridge`; manual: `tutorials/editor`, `tutorials/assets_pipeline` (2D), `tutorials/plugins`, `tutorials/scripting/debug`, `tutorials/scripting/gdscript/gdscript_exports.rst`, `tutorials/export/exporting_for_web.rst`, `tutorials/platform/web`, `tutorials/animation` (editor), `tutorials/2d` (editor), `getting_started`; Estella: `editor`, `extending`, `agents`, `animation` (editor), `world/tilemaps` (editor), `publishing` (web).

**Left out:** 3D viewport and importers (3D); `EditorExportPlatform*` for desktop, Android and Apple (not for a browser); `EditorExportPlugin` (mostly other platforms); external editors, command line and engine building (not in a browser); `EditorDebuggerPlugin` and `EditorDebuggerSession` (exotic, read only briefly); visual shader plugins (belong to shaders); movie writer (exotic); C#, GDExtension (not for a browser). Skeletons and bones in the 2D editor (a subject of their own).

**From the source of Godot's editor:** the 2D viewport, polygons, collision shapes, `SpriteFrames`, regions of a texture, the scene and file docks, undo, painting with tiles, the track editor, curves, gradients, connecting signals, and the defaults of settings. Read only in part: the inspector, terrains, the look of tracks (`animation_track_editor_plugins.cpp`) and the dialog for settings. Not in the download, so from the manual only: making tiles from a sheet and their polygons, curve tracks, the question before a file is deleted, the code editor, the debugger, and the header files. So the reach of smart snap in pixels, the lowest and highest zoom, and the sizes of the points in the curve editor aren't given.

**Still from manual pages that call themselves outdated:** keys of the whole editor and the code editor (ED-049, ED-052, ED-135, ED-136, RUN-025, CODE-008, CODE-009, CODE-020, CODE-022, CODE-030), feature profiles (ED-143) and the web editor (RUN-005, RUN-029, SET-019 to SET-022, SET-023 and the row after it) and import plugins (PLUG-020). Several keys in that manual were wrong for the viewport and the scene dock, so check these before using them.
