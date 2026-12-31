# Nodes, scenes, signals, time, resources, saving and scripts

How a game is put together and in which order things happen. `README.md` in this folder explains the columns and the sources.

Estella has no nodes: it has entities (numbers), components (plain data on them) and systems (functions that run over them). "Entity" and "node" are used here for the same role, and only the behaviour is catalogued.
What we couldn't find in the sources is listed at the end.

## The node tree: adding and removing

| # | Spec | Source | Lasse |
|---|---|---|---|
| NODE-001 | `add_child` puts a node last among the children of its parent. A parent that is in the tree brings the new node into the tree at once, during the call. | `C:Node.add_child`, `S:scene/main/node.cpp:1699` | yes: a node is made inside its parent |
| NODE-002 | A node can't be added to itself, and a node that already has a parent can't be added to another one. Both print an error and change nothing. | `S:scene/main/node.cpp:1704`, `S:scene/main/node.cpp:1705` | differs: `add` moves a node that has a parent; itself is refused |
| NODE-003 | A node can't be added to one of its own descendants. Godot checks this in debug builds only. | `S:scene/main/node.cpp:1707` | yes: always refused with an error |
| NODE-004 | While a parent is busy with its children (setting up, or walking over them), adding, removing and moving its children fails with an error. The error suggests a deferred call. So `_ready` of a child can't add a sibling directly while the parent is still being set up. | `S:scene/main/node.cpp:1709`, `S:scene/main/node.cpp:1738` | no: always allowed; new scripts start with the next update |
| NODE-005 | `remove_child` takes a node out of the tree but does not delete it. It keeps its children and state, and can be added again. | `C:Node.remove_child`, `S:scene/main/node.cpp:1735` | no: `remove` is final |
| NODE-006 | Removing a node that isn't a child of this parent is an error and changes nothing. | `S:scene/main/node.cpp:1739` | differs: a node removes itself, so it can't happen |
| NODE-007 | `add_sibling` puts a node directly after this one, under the same parent. A node without a parent can't get siblings. | `C:Node.add_sibling`, `S:scene/main/node.cpp:1723` | partly: `add(child, before)` puts it before a chosen one |
| NODE-008 | `move_child` changes the place among siblings. A negative index counts from the end, the same index does nothing, and an index outside the range is an error. | `C:Node.move_child`, `S:scene/main/node.cpp:497` | partly: by node, not by index |
| NODE-009 | `child_order_changed` is emitted by the parent after a child is added, moved or removed. | `C:Node.child_order_changed`, `S:scene/main/node.cpp:1696` | no |
| NODE-010 | `reparent` moves a node to another parent. It is a removal and an addition, so the exit and enter steps run for the whole branch, but `_ready` does not run again. | `C:Node.reparent`, `S:scene/main/node.cpp:2042` | partly: `add` moves it, without any steps for scripts |
| NODE-011 | `reparent` has `keep_global_transform`, default true: a 2D node stays where it is on the screen. False keeps its local position instead. | `C:Node.reparent`, `S:scene/2d/node_2d.cpp:144` | differs: always keeps the local position |
| NODE-012 | Reparenting to the parent it already has does nothing. A node without a parent can't be reparented. | `S:scene/main/node.cpp:2042` | differs: adding again moves it to the end |
| NODE-013 | `get_parent` gives null for a node without a parent. `get_index` gives the place among its siblings, `get_child_count` the number of children. | `C:Node.get_parent`, `C:Node.get_index`, `C:Node.get_child_count` | partly: `parent` and `children`, no index |
| NODE-014 | `get_child(index)` accepts negative numbers, counted from the end. Outside the range it prints an error and gives null. | `C:Node.get_child`, `S:scene/main/node.cpp:1835` | partly: `children` is a list to read |
| NODE-015 | A child can be added as internal (`INTERNAL_MODE_FRONT` or `INTERNAL_MODE_BACK`, default off). `get_children` leaves it out unless asked, and it always stays before or after the ordinary children. | `C:Node.InternalMode`, `C:Node.get_children` | no |
| NODE-016 | `replace_by` puts another node in the same place. Children and lasting signal connections move to it, `replacing_by` is emitted, and the old node is not deleted. | `C:Node.replace_by`, `S:scene/main/node.cpp:3209` | no |
| NODE-017 | `duplicate` copies a node with its children. By default it copies signals, groups and scripts too, and makes instances of scenes again. The copy has no parent. | `C:Node.duplicate`, `C:Node.DuplicateFlags` | no |
| NODE-018 | A duplicate gets only the properties that would be saved. Other script variables get their first value again. | `C:Node.duplicate`, `S:scene/main/node.cpp:2796` | no |
| NODE-019 | A property that points to a node inside the copied branch points to the copy in the duplicate. A pointer to a node outside keeps its target. | `S:scene/main/node.cpp:3106` | no |
| NODE-020 | A duplicate copies only connections with the flag `CONNECT_PERSIST`, which are those made in the editor. Connections made in code are not copied. | `S:scene/main/node.cpp:3152` | no |
| NODE-021 | `is_ancestor_of` looks at all levels. `is_greater_than` says whether a node comes later in the tree. | `C:Node.is_ancestor_of`, `C:Node.is_greater_than` | no |
| NODE-022 | In Estella, `setParent` always keeps the local position, so a child jumps with its new parent. `detachPreservingWorldTransform` detaches while staying in place. | `E:docs/core-concepts/transforms.mdx`, `E:sdk/src/ecs/entityUtils.ts:111` | partly: no helper to stay in place |
| NODE-023 | In Estella, a parent that is invalid, is being destroyed, or is a descendant is refused: nothing changes, and `trySetParent` gives false. `setParent` doesn't say that it failed. | `E:sdk/src/ecs/world.ts:1147`, `E:docs/core-concepts/transforms.mdx` | differs: throws an error |
| NODE-024 | In Estella, setting the parent that an entity already has leaves its place among the siblings alone. | `E:sdk/src/ecs/world.ts:1156` | differs: it moves to the end |

**Easy to get wrong**
- Adding children to your own parent in `_ready` fails while the parent is still being set up (NODE-004). It works a frame later, which makes the mistake hard to see.
- A removed node that nobody adds again or frees stays in memory (NODE-005).

**Godot and Estella differ**
- Moving to another parent keeps the place on the screen in Godot (NODE-011) and the local position in Estella (NODE-022).

## Names and finding nodes

| # | Spec | Source | Lasse |
|---|---|---|---|
| NODE-025 | Names are unique among siblings. A second node with the same name gets a number: `Coin` becomes `Coin2`, then `Coin3`. | `C:Node.name`, `S:scene/main/node.cpp:1593` | partly: a clash is refused in scene files, not checked in code |
| NODE-026 | A node without a name gets a generated one that starts with `@`. With `force_readable_name` (default false) it is named after its type instead. | `C:Node.add_child`, `S:scene/main/node.cpp:1515` | differs: a node may stay without a name |
| NODE-027 | Names can't be empty. The signs `.` `:` `@` `/` `"` `%` are replaced with an underscore. | `C:Node.name`, `S:scene/main/node.cpp:1432` | partly: empty and `/` are refused |
| NODE-028 | Changing the name of a node in the tree emits `renamed`, and everything below it is told that its path changed. | `C:Node.renamed`, `S:scene/main/node.cpp:1430` | no |
| NODE-029 | `get_node` takes a path with `/`. `..` is the parent, `.` the node itself, and a path that begins with `/root` starts at the top. | `C:Node.get_node`, `S:scene/main/node.cpp:1892` | partly: only downward from a node |
| NODE-030 | A path that leads nowhere prints an error and gives null. `get_node_or_null` gives null without an error, and `has_node` only answers yes or no. | `C:Node.get_node_or_null`, `C:Node.has_node`, `S:scene/main/node.cpp:1954` | differs: throws, with the names that do exist |
| NODE-031 | A path from the top works only for a node that is in the tree. | `S:scene/main/node.cpp:1898` | no: no such paths |
| NODE-032 | `find_child` searches by name, with `*` for any text and `?` for one character. Capitals matter. It looks through all levels by default, and gives the first match. | `C:Node.find_child`, `S:scene/main/node.cpp:1977` | no |
| NODE-033 | `find_child` and `find_children` skip nodes without an owner by default (`owned` true). Nodes made in code have none, so they aren't found. | `C:Node.find_child`, `C:Node.find_children` | no |
| NODE-034 | `find_children` can also filter by type, and then finds types that extend it. `find_parent` searches upward by name. | `C:Node.find_children`, `C:Node.find_parent` | partly: `find` checks the kind it finds |
| NODE-035 | In Estella, names need not be unique. A descendant is found by a path of names such as `a/b/c`, and `findEntityByName` searches the whole world. | `E:sdk/src/ecs/childPath.ts:5`, `E:docs/world/scenes.mdx` | partly: only a path |
| NODE-036 | In Estella's event rows, a target name is searched near first: the entity and what is in it, then the same for each parent, then the whole world. Two copies of one prefab therefore don't find each other's parts. | `E:sdk/src/eventBinding.ts:76` | no |

**Easy to get wrong**
- `get_node` fails in a node that is not in the tree yet when the path begins at the top (NODE-031).
- `find_child` doesn't find what your own code added, unless `owned` is false (NODE-033).

## Lifecycle: entering, ready, leaving, freeing

| # | Spec | Source | Lasse |
|---|---|---|---|
| NODE-037 | Entering the tree goes from parent to children. For each node: it joins its groups, then `_enter_tree` runs, then `tree_entered` is emitted, then the tree emits `node_added`, then the parent emits `child_entered_tree`, and only then come its children. | `S:scene/main/node.cpp:335`, `S:scene/main/node.cpp:356`, `S:scene/main/node.cpp:358`, `S:scene/main/node.cpp:360`, `S:scene/main/node.cpp:365` | no: scripts only have `ready` |
| NODE-038 | `_ready` goes from children to parent. A node can rely on all its children being ready. | `C:Node._ready`, `S:scene/main/node.cpp:317` | yes |
| NODE-039 | Siblings get ready in tree order, from first to last. | `S:scene/main/node.cpp:317` | yes |
| NODE-040 | The signal `ready` is emitted directly after `_ready` of the same node. | `C:Node.ready`, `S:scene/main/node.cpp:328` | no |
| NODE-041 | `_ready` runs once in the life of a node, also when it leaves the tree and comes back. `_enter_tree` runs each time. | `C:Node._ready`, `S:scene/main/node.cpp:326` | yes: nodes can't come back |
| NODE-042 | `request_ready` makes `_ready` run again at the next time that the node enters the tree. It counts for that node only, not for its children. | `C:Node.request_ready`, `S:scene/main/node.cpp:3567` | no |
| NODE-043 | Adding a node to a parent that is already ready runs `_ready` of the new branch before `add_child` returns. | `S:scene/main/node.cpp:3378` | differs: `ready` runs at the start of the next update |
| NODE-044 | Adding a node to a parent that isn't ready yet makes it wait: it becomes ready along with that parent. | `S:scene/main/node.cpp:3362` | differs: always the next update |
| NODE-045 | `is_node_ready` says whether `_ready` has run. `is_inside_tree` says whether the node is in the tree now. | `C:Node.is_node_ready`, `C:Node.is_inside_tree` | partly: `removed` |
| NODE-046 | Leaving the tree goes from children to parent, with the last child first. For each node: `_exit_tree` runs, then `tree_exiting` is emitted, then the tree emits `node_removed`, then the parent emits `child_exiting_tree`, and then the node leaves its groups. | `S:scene/main/node.cpp:404`, `S:scene/main/node.cpp:421`, `S:scene/main/node.cpp:423`, `S:scene/main/node.cpp:427`, `S:scene/main/node.cpp:433` | partly: children first, but from first to last, and only `removed` |
| NODE-047 | `tree_exited` comes after the whole branch has left. At that moment the node is no longer in the tree. | `C:Node.tree_exited`, `S:scene/main/node.cpp:385` | no |
| NODE-048 | During `_exit_tree` and `tree_exiting`, the node is still in the tree and can reach its parent and other nodes. | `C:Node.tree_exiting`, `S:scene/main/node.cpp:421` | partly: `removed` can still reach the parent, but the children are already gone |
| NODE-049 | `queue_free` deletes a node with its children at the end of the current frame. Until then it keeps working: it is still in the tree, still gets `_process`, and still gets signals. | `C:Node.queue_free`, `S:scene/main/scene_tree.cpp:1600` | no: `remove` works at once |
| NODE-050 | Calling `queue_free` more than once for the same node is safe. | `C:Node.queue_free`, `S:scene/main/scene_tree.cpp:1600` | yes: a second `remove` does nothing |
| NODE-051 | Queued deletions happen at the end of every fixed step as well as every frame, after the deferred calls of `_process` and after timers and tweens. Calls that timers or tweens deferred come after them (SIG-059). | `S:scene/main/scene_tree.cpp:647`, `S:scene/main/scene_tree.cpp:655`, `S:scene/main/scene_tree.cpp:711`, `S:scene/main/scene_tree.cpp:724`, `S:main/main.cpp:4933` | no |
| NODE-052 | `is_queued_for_deletion` says whether a node is waiting to be deleted. | `C:Object.is_queued_for_deletion` | no |
| NODE-053 | `free` deletes a node and its children at once. Every variable that still points to it becomes invalid, and using one is an error. `is_instance_valid` checks this. | `C:Object.free` | differs: the object stays, `removed` is true and numbers read 0 |
| NODE-054 | A node may be removed or freed while its own signal or loop is running, but `queue_free` is the safe way. Using a node after `free` is an error. | `C:Node.queue_free`, `C:Object.free` | partly: it can't crash, but the rest of the listener goes on with a removed node |
| NODE-055 | A node outside the tree that is never freed leaks. `print_orphan_nodes` lists such nodes, in debug builds only. | `C:Node.print_orphan_nodes` | yes: every node has a parent, so there are none |
| NODE-056 | Freeing a parent frees its children, the last child first. | `S:scene/main/node.cpp:276` | yes: children first, from first to last |
| NODE-057 | `propagate_call` calls a method on a node and everything below it, children first unless `parent_first` is true. Nodes without the method are skipped. | `C:Node.propagate_call`, `S:scene/main/node.cpp:2607` | no |
| NODE-058 | In Estella, `start` of a behaviour runs in the same pass as its first `update`, just before it. Another entity's `start` may therefore not have run yet when this one updates. | `E:sdk/src/behavior.ts:128` | differs: all `ready` calls come before all `update` calls |
| NODE-059 | In Estella, `destroy` runs when the behaviour is removed or its entity is gone. It runs once, in the next pass of that behaviour, after the entity is already deleted. | `E:sdk/src/behavior.ts:136` | differs: `removed` runs at once |
| NODE-060 | In that `destroy`, the behaviour's own data is still there as it was after the last update, but other data of the entity can't be read any more. | `E:sdk/src/behavior.ts:142` | partly: numbers of a removed node read 0 |
| NODE-061 | In Estella, an entity that is switched off no longer appears to its behaviour. So switching it off runs `destroy`, and switching it on again runs `start` again. | `E:sdk/src/behavior.ts:138`, `E:sdk/src/ecs/world.ts:815` | no: nodes can't be switched off |
| NODE-062 | In Estella, making and deleting entities directly while going through a list of them throws an error. Commands collect the changes and carry them out when the system returns. | `E:sdk/src/ecs/world.ts:574`, `E:sdk/src/ecs/commands.ts:326` | differs: allowed, and lists are copied first |
| NODE-063 | Those commands run in this order: all new entities first, then the other changes in the order in which they were asked. A change to an entity that is gone is skipped with a warning. | `E:sdk/src/ecs/commands.ts:326`, `E:sdk/src/ecs/commands.ts:354` | no |
| NODE-064 | In Estella, deleting an entity deletes everything below it, children before parents. The list of what goes is fixed before the first listener is told. | `E:sdk/src/ecs/world.ts:567`, `E:sdk/src/ecs/world.ts:596` | partly: everything below goes too, but the list isn't fixed first |

**Easy to get wrong**
- Setting up in `_enter_tree` is too early for children, which don't have their turn yet (NODE-037, NODE-038).
- A node that is queued for deletion still collides, still emits and still counts in groups for the rest of the frame (NODE-049). A bullet can hit two things.
- `_ready` doesn't run again after `remove_child` and `add_child` (NODE-041).

**Godot and Estella differ**
- Godot starts a branch fully before it takes part (NODE-038); Estella starts each entity directly before its first update (NODE-058).
- Godot's `_exit_tree` still sees the node in the tree (NODE-048); Estella's `destroy` comes after the fact (NODE-059).

## Updating: order, priority and pausing

| # | Spec | Source | Lasse |
|---|---|---|---|
| NODE-065 | `_process(delta)` runs every frame, `_physics_process(delta)` every fixed tick. `delta` is in seconds. Writing one of these functions turns it on just before `_ready`. | `C:Node._process`, `C:Node._physics_process`, `S:scene/main/node.cpp:250` | partly: only a fixed `update` |
| NODE-066 | `set_process(false)` turns off `_process` for this node only, not for its children. `set_physics_process` does the same for the other one. | `C:Node.set_process`, `C:Node.set_physics_process` | no |
| NODE-067 | Only nodes in the tree are updated. | `C:Node._process`, `S:scene/main/scene_tree.cpp:1188` | yes |
| NODE-068 | Nodes are updated in tree order: a parent before its children, siblings from first to last. | `C:Node.process_priority`, `S:scene/main/scene_tree.cpp:1162` | differs: in the order in which scripts were attached, so children before their parent |
| NODE-069 | `process_priority` (default 0) goes before tree order. A lower number runs earlier. `process_physics_priority` (default 0) is separate. | `C:Node.process_priority`, `C:Node.process_physics_priority` | no |
| NODE-070 | A change of priority during an update counts from the next pass, because the pass goes over a copy of the list. | `S:scene/main/scene_tree.cpp:1175` | no |
| NODE-071 | A node added during a pass is not updated in that pass. | `S:scene/main/scene_tree.cpp:1175` | yes: from the next update |
| NODE-072 | A node removed during a pass, before its turn, is skipped. | `S:scene/main/scene_tree.cpp:1182` | yes |
| NODE-073 | `process_mode` says when a node works: `INHERIT` (default, like its parent), `PAUSABLE` (not while paused), `WHEN_PAUSED` (only while paused), `ALWAYS`, or `DISABLED` (never). | `C:Node.ProcessMode`, `S:scene/main/node.cpp:901` | no |
| NODE-074 | When no parent sets another mode, `INHERIT` means `PAUSABLE`. | `C:Node.process_mode`, `S:scene/main/node.cpp:901` | no |
| NODE-075 | The mode covers `_process`, `_physics_process` and all input functions. It counts for children that inherit, not for children with their own mode. | `C:Node.process_mode`, `S:scene/main/node.cpp:663` | no |
| NODE-076 | `SceneTree.paused` (default false) pauses the whole game. Nodes stop according to their mode, and 2D physics stops for everyone, also for nodes with `ALWAYS`. | `C:SceneTree.paused`, `S:scene/main/scene_tree.cpp:1100`, `M:tutorials/scripting/pausing_games.rst` | no |
| NODE-077 | Signals still work while paused, and functions of a paused node can still be called. | `M:tutorials/scripting/pausing_games.rst` | no |
| NODE-078 | Animations, sounds and particles of a paused node stop, and go on from the same place afterwards. | `M:tutorials/scripting/pausing_games.rst` | no |
| NODE-079 | Nodes are told when they are paused and when they go on (`NOTIFICATION_PAUSED`, `NOTIFICATION_UNPAUSED`), parents first. Setting `paused` to the value it has does nothing. | `C:Node.NOTIFICATION_PAUSED`, `C:Node.NOTIFICATION_UNPAUSED`, `S:scene/main/scene_tree.cpp:1100` | no |
| NODE-080 | `can_process` says whether a node works at this moment, given its mode and the pause. It is false outside the tree. | `C:Node.can_process`, `S:scene/main/node.cpp:901` | no |
| NODE-081 | Estella has named phases in a fixed order: `First`, the fixed steps, `PreUpdate`, `Update`, `PostUpdate`, `Last`. Within a phase, systems run in the order in which they were registered. | `E:sdk/src/app/app.ts:1635`, `E:docs/core-concepts/systems.mdx` | partly: scripts, animations, areas, camera, always in that order |
| NODE-082 | In Estella, a system can ask to run before or after another one by name. A name that doesn't exist is ignored. A circle of such wishes throws an error that lists the circle. | `E:sdk/src/app/app.ts:1782`, `E:sdk/src/app/app.ts:1848` | no |
| NODE-083 | Estella can list pairs of systems that touch the same data while nothing says which goes first. | `E:sdk/src/app/app.ts:1810` | no |
| NODE-084 | In Estella, a pause sets `delta` to 0 and skips the fixed steps. Only systems marked `runWhenPaused`, and all systems in `Last`, still run. | `E:sdk/src/app/app.ts:1628`, `E:sdk/src/app/app.ts:1997` | no |
| NODE-085 | In Estella, a paused game can be moved on by exactly one frame. | `E:sdk/src/app/app.ts:907` | partly: the studio's debugger steps through a recording |
| NODE-086 | In Estella, switching an entity off also stops everything below it. A child that was off by itself stays off when the parent comes back on. | `E:sdk/src/ecs/entityUtils.ts:89` | no |

**Easy to get wrong**
- In a pause menu, the menu itself needs `WHEN_PAUSED` or `ALWAYS`, or nobody can close it (NODE-073).
- A node with `ALWAYS` still has no physics while the game is paused (NODE-076).
- A parent is updated before its children (NODE-068) but gets ready after them (NODE-038).

## Position, rotation and scale

| # | Spec | Source | Lasse |
|---|---|---|---|
| NODE-087 | A `Node2D` has a position (default 0, 0), rotation (default 0, in radians), scale (default 1, 1) and skew (default 0). They are relative to its parent. `y` goes down. | `C:Node2D.position`, `C:Node2D.rotation`, `C:Node2D.scale`, `C:Node2D.skew` | partly: position, and one number for scale |
| NODE-088 | `global_position`, `global_rotation` and `global_scale` give the place in the world, and can be set too. The local values are then worked out from the parent. | `C:Node2D.global_position`, `S:scene/2d/node_2d.cpp:294` | partly: `worldPosition` can be set, `worldScale` only read |
| NODE-089 | A plain `Node` between two `Node2D` nodes breaks the chain: the lower one no longer moves with the upper one. | `M:tutorials/best_practices/scene_organization.rst` | yes: it can't happen, every node has a place |
| NODE-090 | `top_level` (default false) lets a 2D node ignore the position, rotation and scale of its parent while it stays its child. | `C:CanvasItem.top_level` | no |
| NODE-091 | A scale of 0 is stored as a very small number, because 0 can lead to errors in physics and drawing. | `S:scene/2d/node_2d.cpp:194` | differs: 0 is allowed |
| NODE-092 | A negative `scale.x` can't be told apart from a turn of 180 degrees with a negative `scale.y`, and may read back like that. | `C:Node2D.scale` | differs: scale can't be negative |
| NODE-093 | `translate` moves in the space of the parent. `move_local_x` and `move_local_y` move along the node's own turned axes, and leave out its scale unless asked. | `C:Node2D.translate`, `C:Node2D.move_local_x`, `S:scene/2d/node_2d.cpp:269` | partly: change `position` |
| NODE-094 | `look_at` turns the node so that its right side (positive x) points at a place in the world. `get_angle_to` gives the turn that is needed. | `C:Node2D.look_at`, `C:Node2D.get_angle_to`, `S:scene/2d/node_2d.cpp:410` | no: no rotation |
| NODE-095 | `to_local` and `to_global` translate a place between the node's own space and the world. | `C:Node2D.to_local`, `C:Node2D.to_global` | no |
| NODE-096 | Hiding a node hides everything below it, but `visible` of the children keeps its own value. `is_visible_in_tree` takes the parents into account. Hidden nodes still run. | `C:CanvasItem.visible`, `C:CanvasItem.is_visible_in_tree`, `M:tutorials/scripting/change_scenes_manually.rst` | partly: `visible`, without asking about the parents |
| NODE-097 | A node can ask to be told when its place changed (`set_notify_transform`, default off). These messages are collected and sent at fixed moments, not at every change. | `C:CanvasItem.set_notify_transform`, `S:scene/main/scene_tree.cpp:193` | no |
| NODE-098 | `RemoteTransform2D` gives its own place to another node somewhere else in the tree. Position, rotation and scale can each be left out (default all on), in world terms by default. | `C:RemoteTransform2D.remote_path`, `C:RemoteTransform2D.update_position`, `C:RemoteTransform2D.use_global_coordinates` | no |
| NODE-099 | `Marker2D` is a place without a picture. The editor draws a cross for it (`gizmo_extents`, default 10), the game nothing. | `C:Marker2D`, `C:Marker2D.gizmo_extents` | partly: a plain node does this, without a cross |
| NODE-100 | In Estella, places in the world are worked out once a frame, and writing to them has no effect. After moving a parent, the world place of a child is old until then. | `E:docs/core-concepts/transforms.mdx` | differs: always up to date |
| NODE-101 | In Estella, `y` goes up in the world and down on the screen. A positive angle turns against the clock. | `E:docs/core-concepts/transforms.mdx` | differs: `y` goes down everywhere |
| NODE-102 | Estella can place many entities in one call from a list of numbers (`setPoses2D`). For 1,000 entities at the speed of a phone its guide measured under 1 ms, against 15 ms or more one by one. | `E:docs/core-concepts/transforms.mdx` | no |
| NODE-103 | Estella has a `Velocity` component that moves an entity by a fixed speed per second without a script. Only an enabled dynamic body is skipped (EST-002; the guide says every body). | `E:docs/scripting/timers.mdx`, `E:sdk/src/velocity.ts:27` | no |

**Easy to get wrong**
- Code uses radians while Godot's editor shows degrees (NODE-087).
- Stretching a parent in one direction and turning its child gives a slanted child (NODE-087, E:docs/core-concepts/transforms.mdx).

**Godot and Estella differ**
- `y` points down in Godot and up in Estella (NODE-087, NODE-101).
## Scenes from files, and scenes inside scenes

| # | Spec | Source | Lasse |
|---|---|---|---|
| SCENE-001 | A `PackedScene` is a tree saved as a file. `instantiate` makes new nodes from it each time. They are not in the tree until they are added. | `C:PackedScene`, `C:PackedScene.instantiate` | yes: `world.add`, straight into a parent |
| SCENE-002 | A scene has exactly one top node. | `C:PackedScene`, `M:getting_started/step_by_step/instancing.rst` | yes |
| SCENE-003 | Scenes can hold instances of other scenes, to any depth. | `M:getting_started/step_by_step/instancing.rst`, `S:scene/resources/packed_scene.cpp:264` | yes: a scene that holds itself is refused |
| SCENE-004 | An instance keeps only what differs from its scene. A property changed on the instance keeps its value when the scene changes, and all other properties follow the scene. | `M:getting_started/step_by_step/instancing.rst` | partly: only on the top node of the inner scene |
| SCENE-005 | Nodes inside an instance can be changed too, when "editable children" is on for that instance. | `C:Node.set_editable_instance`, `C:Node.is_editable_instance` | no |
| SCENE-006 | An inherited scene starts from another scene and adds nodes or changes properties. Its top node is an instance of the first scene. | `S:scene/resources/packed_scene.cpp:227` | no |
| SCENE-007 | While building, each node is made in the order of the file. It gets its properties first, then its groups, then its parent. | `S:scene/resources/packed_scene.cpp:363`, `S:scene/resources/packed_scene.cpp:507`, `S:scene/resources/packed_scene.cpp:541` | partly: it gets its parent first |
| SCENE-008 | Properties that point to other nodes are filled in after all nodes exist, so a node may point to one further down in the file. | `S:scene/resources/packed_scene.cpp:595` | no: no such properties |
| SCENE-009 | Signal connections are made last. Setting properties while building therefore never reaches a listener from the scene file. | `S:scene/resources/packed_scene.cpp:649` | no: no connections in files |
| SCENE-010 | For a script variable, the first value is set without calling its setter, then `_init` runs, then the value from the scene is set through the setter. | `M:tutorials/best_practices/godot_notifications.rst` | differs: settings are fields, set before `ready` |
| SCENE-011 | A node of an unknown type becomes a plain node of the nearest kind, with a warning. The scene still loads. | `S:scene/resources/packed_scene.cpp:333` | differs: refused, with the place in the file |
| SCENE-012 | When the inner scene no longer has a node that was changed, the change is ignored with a warning. | `S:scene/resources/packed_scene.cpp:280` | differs: an unknown property or setting is refused |
| SCENE-013 | When the parent of a node is gone from the inner scene, the node is kept and put under the top node. | `S:scene/resources/packed_scene.cpp:561` | no: can't add nodes to an inner scene |
| SCENE-014 | Lists and dictionaries from the file are copied for each instance. Resources are shared (see RES-001). | `S:scene/resources/packed_scene.cpp:448` | no: a list in a script's setting is the same list for every copy of the scene, and the one in the project data |
| SCENE-015 | `pack` saves a node and those below it whose `owner` is that node. A node added in code has no owner and is left out. | `C:PackedScene.pack`, `C:Node.owner` | no: a running game can't be saved as a scene |
| SCENE-016 | `owner` has to be a node above it. When a node moves out from under its owner, the owner is cleared. | `C:Node.owner`, `S:scene/main/node.cpp:2271`, `S:scene/main/node.cpp:385` | no |
| SCENE-017 | An instance can be a placeholder that loads nothing until `create_instance` is called. The real one gets the same name, place and changed values. | `C:InstancePlaceholder.create_instance`, `S:scene/main/instance_placeholder.cpp:73` | no |
| SCENE-018 | `can_instantiate` is false for an empty scene, and `instantiate` then gives null with an error. | `C:PackedScene.can_instantiate`, `S:scene/resources/packed_scene.cpp:171` | differs: throws |
| SCENE-019 | In Estella, a change on an instance names the entity inside the prefab by a fixed id, the component and the field. It can also rename, hide, move, add or remove parts. | `E:docs/world/prefabs.mdx`, `E:sdk/src/prefab/override.ts:43` | partly: see SCENE-004 |
| SCENE-020 | In a scene file, a change to a part that the prefab no longer has does nothing and gives a warning. When spawning from code, the same mistake throws an error that lists the parts. | `E:sdk/src/scene/scene.ts:503`, `E:sdk/src/prefab/prefabServer.ts:161` | differs: always refused |
| SCENE-021 | In Estella, an instance whose prefab file is gone is left out with a warning, and the rest of the scene loads. | `E:sdk/src/scene/scene.ts:484` | differs: the scene is refused |
| SCENE-022 | Estella refuses a prefab that contains itself, and more than 10 levels of prefabs in prefabs. | `E:sdk/src/prefab/flatten.ts:210`, `E:sdk/src/prefab/types.ts:28` | partly: itself is refused, there is no limit on levels |
| SCENE-023 | A prefab variant inherits from a base prefab and holds only its changes. | `E:docs/world/prefabs.mdx`, `E:sdk/src/prefab/flatten.ts:429` | no |
| SCENE-024 | The editor can write the changes of one instance back into the prefab ("Apply"), drop them ("Revert"), or cut the link ("Unpack"). Apply first shows a list of what will change. | `E:docs/world/prefabs.mdx` | no |
| SCENE-025 | Making an instance waits for its files. `prepare` loads a prefab and everything it uses beforehand, after which `spawn` works at once. A spawn after `release` throws. | `E:sdk/src/prefab/prefabServer.ts:110`, `E:sdk/src/prefab/prefabServer.ts:121` | yes: everything is loaded at the start, so `add` works at once |
| SCENE-026 | In Estella, a spawned prefab belongs to the scene that is active when it lands, and goes away with it. `scene: false` keeps it out of every scene. | `E:sdk/src/prefab/prefabServer.ts:100`, `E:docs/world/prefabs.mdx` | partly: it goes with its parent |
| SCENE-027 | A "virtual" instance makes only its top entity at first. The rest is made when it is opened, for example a page of a menu. | `E:docs/world/prefabs.mdx` | no |
| SCENE-028 | Estella refuses to load a scene with two equal ids, a circle of parents or a malformed record, and says which. | `E:sdk/src/scene/scene.ts:631`, `E:sdk/src/scene/sceneFormat.ts:156` | yes: equal names, and errors with their place |
| SCENE-029 | Smaller faults don't stop Estella: an unknown component is skipped, a wrong field gets its default, and a missing parent leaves the entity at the top. Each gives a warning. | `E:sdk/src/scene/scene.ts:1070`, `E:sdk/src/scene/scene.ts:1101`, `E:sdk/src/scene/scene.ts:629` | differs: every fault is refused |
| SCENE-030 | An Estella scene file has a version (now 4). Older files are upgraded while loading, in a copy. A newer file than the engine knows is refused with an explanation. | `E:sdk/src/scene/sceneFormat.ts:17`, `E:sdk/src/scene/sceneFormat.ts:37`, `E:sdk/src/scene/scene.ts:552` | partly: the project file has a version, scenes don't, and nothing is upgraded |
| SCENE-031 | When building a scene fails halfway, Estella removes everything that it had already made. | `E:sdk/src/scene/scene.ts:852` | yes |
| SCENE-032 | A scene that arrives over several frames stays switched off until it is complete, so nobody sees half of it. | `E:docs/world/streaming.mdx`, `E:sdk/src/scene/scene.ts:776` | yes: a scene is built in one go |

**Easy to get wrong**
- Nodes made in code aren't saved with a scene until they get an `owner` (SCENE-015).
- Changing a property on an instance once cuts it loose from later changes in the scene, also when the value is changed back by hand instead of reverted (SCENE-004).

**Godot and Estella differ**
- Both try to load as much as possible of a damaged scene (SCENE-011, SCENE-012, SCENE-029). Lasse refuses instead. For a file in an editor, losing work is worse than an error; a player is better off with a scene that mostly works.

## Changing scenes

| # | Spec | Source | Lasse |
|---|---|---|---|
| SCENE-033 | `change_scene_to_file` and `change_scene_to_packed` replace the current scene. The old one leaves the tree during the call. The new one is added at the end of the frame, after which the old one has been freed. | `C:SceneTree.change_scene_to_packed`, `C:SceneTree.change_scene_to_file`, `S:scene/main/scene_tree.cpp:1713`, `S:scene/main/scene_tree.cpp:1647` | differs: the old one stays until the screen is dark, and both exist for a moment |
| SCENE-034 | Between those moments `current_scene` is null and `get_tree()` gives null inside the old scene. | `C:SceneTree.current_scene`, `C:SceneTree.change_scene_to_packed` | yes: there is always a room |
| SCENE-035 | `scene_changed` is emitted after the new scene is in the tree. That is the first moment at which its nodes can be reached. | `C:SceneTree.scene_changed`, `S:scene/main/scene_tree.cpp:1669` | yes: `room` |
| SCENE-036 | When the file can't be loaded or built, an error code comes back (`ERR_CANT_OPEN`, `ERR_CANT_CREATE`) and the old scene stays. | `C:SceneTree.change_scene_to_file`, `S:scene/main/scene_tree.cpp:1677` | yes: the old room stays and the error is thrown |
| SCENE-037 | A second change in the same frame wins. The scene of the first one is thrown away. | `S:scene/main/scene_tree.cpp:1701` | differs: the first one wins |
| SCENE-038 | Changing to nothing is refused (`ERR_INVALID_PARAMETER`). `unload_current_scene` is the way to have no scene. | `C:SceneTree.unload_current_scene`, `S:scene/main/scene_tree.cpp:1696` | yes: an unknown name is refused at once |
| SCENE-039 | `reload_current_scene` starts the current scene again from its file. Without a current scene it gives `ERR_UNCONFIGURED`. | `C:SceneTree.reload_current_scene`, `S:scene/main/scene_tree.cpp:1721` | partly: `go` to the same room, with the fade |
| SCENE-040 | Loading a scene stops the game until it is done. Loading in the background avoids that (see RES-015). | `M:tutorials/scripting/scene_tree.rst` | differs: everything is already loaded |
| SCENE-041 | Instead of deleting the old scene it can be hidden, or taken out of the tree and kept. Hidden keeps running and uses time and memory. Taken out only uses memory. | `M:tutorials/scripting/change_scenes_manually.rst` | no |
| SCENE-042 | Godot has no fade between scenes of its own. | `C:SceneTree.change_scene_to_packed` | yes: Lasse fades, 0.25 s each way |
| SCENE-043 | In Estella, the old scene keeps running while the files of the new one are loaded and checked. Only then is the old one cleaned up and the new one made. | `E:docs/world/scenes.mdx`, `E:sdk/src/scene/sceneManager.ts:534` | partly: the check comes first, but the game stands still |
| SCENE-044 | When loading fails before that moment, the old scene goes on as if nothing happened. After it, there is no way back. | `E:docs/world/scenes.mdx`, `E:sdk/src/scene/sceneManager.ts:784` | partly: also in the old room, but after the screen went dark |
| SCENE-045 | A second `switchTo` while one is busy is ignored, with a warning. | `E:sdk/src/scene/sceneManager.ts:507` | yes: ignored, without a warning |
| SCENE-046 | `switchTo` with the scene that is already active does nothing. `reload` is for starting over. | `E:docs/world/scenes.mdx` | differs: `go` to the same room makes it again |
| SCENE-047 | A fade takes 0.3 s by default: half to go dark, half to come back. While loading takes longer, the screen stays dark. | `E:sdk/src/defaults.ts:132`, `E:sdk/src/scene/SceneTransitionController.ts:85` | yes: 0.25 s for each half |
| SCENE-048 | While the screen fades, the game goes on running. In Lasse it stands still. | `E:sdk/src/scene/scenePlugin.ts:79` | differs: the game stands still |
| SCENE-049 | Estella's fade counts scaled game time. In a paused game `delta` is 0, so a fade that starts from a pause menu never ends. | `E:sdk/src/scene/scenePlugin.ts:26`, `E:sdk/src/app/app.ts:1997` | yes: there is no pause to get stuck in; keep in mind when there is |
| SCENE-050 | `loadAdditive` puts a scene on top of the others, such as a pause menu. Each scene can be unloaded by itself. | `E:docs/world/scenes.mdx` | partly: `add` a scene as a node and remove it |
| SCENE-051 | A scene can be paused (its own systems stop) or asleep (also hidden). Waking gives everything the state it had, so a picture that was hidden stays hidden. | `E:sdk/src/scene/sceneManager.ts:1172`, `E:sdk/src/scene/sceneManager.ts:1188`, `E:sdk/src/scene/sceneManager.ts:1236` | no |
| SCENE-052 | `setPersistent` lets an entity survive a scene change. Its children don't come along unless they are marked too. | `E:docs/world/scenes.mdx` | differs: the player is made again from its file |
| SCENE-053 | A surviving entity loses the systems that its scene had registered. Only systems of the whole game go on working for it. | `E:docs/world/scenes.mdx` | no |
| SCENE-054 | Loading a scene reports how many files are done out of how many. | `E:docs/world/scenes.mdx`, `E:sdk/src/scene/scene.ts:133` | no |
| SCENE-055 | A load that is overtaken, for example by an unload, ends with `SceneLoadCancelled`. That is not a fault, so handle it separately. | `E:docs/world/scenes.mdx` | no: nothing loads in the background |

**Easy to get wrong**
- Code after `change_scene_to_file` still runs, in a node that has already left the tree (SCENE-033, SCENE-034).
- The manual says that the old scene is deleted immediately (M:tutorials/scripting/change_scenes_manually.rst). The source removes it at once but frees it at the end of the frame (SCENE-033).

**Godot and Estella differ**
- With two changes at once, the last one wins in Godot (SCENE-037) and the first one in Estella (SCENE-045).

## Unique names, groups and autoloads

| # | Spec | Source | Lasse |
|---|---|---|---|
| SCENE-056 | A node can be marked as unique in its scene. `%Name` then finds it from anywhere in the same scene, wherever it is moved. | `C:Node.unique_name_in_owner`, `M:tutorials/scripting/scene_unique_nodes.rst` | no |
| SCENE-057 | `%Name` doesn't look inside other scenes or up into the scene around it. A path can go through: `Hand/Sword/%Hilt`. | `M:tutorials/scripting/scene_unique_nodes.rst`, `S:scene/main/node.cpp:1930` | no |
| SCENE-058 | Two nodes in one scene can't claim the same unique name. The second one gets a warning and loses the mark. | `S:scene/main/node.cpp:2222` | no |
| SCENE-059 | A node can be in any number of groups, each with a name. A group exists as soon as a node is in it. | `C:Node.add_to_group`, `M:tutorials/scripting/groups.rst` | no |
| SCENE-060 | Joining a group twice does nothing. An empty name is refused. | `S:scene/main/node.cpp:2446` | no |
| SCENE-061 | `get_nodes_in_group` gives the nodes in tree order, and an empty list for an unknown group. Only nodes in the tree count. | `C:SceneTree.get_nodes_in_group`, `S:scene/main/scene_tree.cpp:1529` | no |
| SCENE-062 | `call_group` calls a function on every member, at once and in tree order. Members without that function are skipped silently. | `C:SceneTree.call_group`, `S:scene/main/scene_tree.cpp:350` | no |
| SCENE-063 | A member that is removed during such a call is skipped. A member that joins during it waits for the next call. | `S:scene/main/scene_tree.cpp:350` | no |
| SCENE-064 | With flags, the call can go in reverse order, wait until the end of the frame, or be made only once however often it was asked for in that frame. | `C:SceneTree.GroupCallFlags`, `S:scene/main/scene_tree.cpp:365` | no |
| SCENE-065 | `set_group` sets a property on every member. `get_first_node_in_group` gives one member, or null. | `C:SceneTree.set_group`, `C:SceneTree.get_first_node_in_group` | no |
| SCENE-066 | A group joined in code isn't saved with the scene, unless `persistent` is true (default false). | `C:Node.add_to_group` | no |
| SCENE-067 | An autoload is a scene or script that is loaded before the first scene and stays when scenes change. It is a child of `/root`, and is made in the order of the list. | `M:tutorials/scripting/singletons_autoload.rst` | no: `world.memory` is what stays |
| SCENE-068 | Autoloads are ordinary nodes. Nothing stops a game from making a second one of the same kind. | `M:tutorials/scripting/singletons_autoload.rst` | no |
| SCENE-069 | Freeing an autoload while the game runs crashes the game. | `M:tutorials/scripting/singletons_autoload.rst` | no |
| SCENE-070 | Estella keeps one value for the whole game as a "resource". When nobody has set it, the first use makes it from a copy of its default. | `E:docs/core-concepts/plugins-resources.mdx` | partly: `world.memory` holds anything, without a type or default |
| SCENE-071 | A default that is an object of a class isn't copied. Two games on one page, such as the editor's two views, then share it. | `E:docs/core-concepts/plugins-resources.mdx` | yes: `memory` belongs to one world |

**Easy to get wrong**
- `call_group` with a spelling mistake in the function name does nothing and says nothing (SCENE-062).

## Large worlds in pieces (Estella)

| # | Spec | Source | Lasse |
|---|---|---|---|
| SCENE-072 | `SceneStreaming` loads scenes around a point and unloads them further away. The distance to unload is at least the distance to load, so walking along a border doesn't load and unload all the time. | `E:sdk/src/scene/sceneStreaming.ts:35`, `E:sdk/src/scene/sceneStreaming.ts:108` | no |
| SCENE-073 | The distance is measured to the edge of a piece, not to its middle. | `E:sdk/src/scene/sceneStreaming.ts:52` | no |
| SCENE-074 | A piece that is loading isn't asked for again. When the player has left before it arrives, it is let go. | `E:sdk/src/scene/sceneStreaming.ts:204`, `E:sdk/src/scene/sceneStreaming.ts:239` | no |
| SCENE-075 | When a piece fails to load, it is tried again after a pause of 5 s by default, if it is still wanted. | `E:sdk/src/scene/sceneStreaming.ts:236`, `E:sdk/src/defaults.ts:53` | no |
| SCENE-076 | Pieces out of range are unloaded, or with `policy: 'sleep'` hidden and kept in memory. | `E:sdk/src/scene/sceneStreaming.ts:62` | no |
| SCENE-077 | `StreamedWorld` cuts one large scene into square pieces when the game is exported (1000 units each by default). An object goes whole into the piece where its top entity is. | `E:docs/world/streaming.mdx` | no |
| SCENE-078 | By default a piece is made ready from 3000 units, brought in from 2000, and let go beyond 3000. With several players or cameras, a piece stays while any of them needs it. | `E:docs/world/streaming.mdx`, `E:sdk/src/residency/cells.ts:182` | no |
| SCENE-079 | A piece that is unloaded forgets everything: a wounded enemy comes back healthy. | `E:docs/world/streaming.mdx` | yes: rooms are made again from their file |
| SCENE-080 | `RememberState` keeps the state of an entity while its piece is away. An entity that was destroyed while its piece was there stays gone. | `E:docs/world/streaming.mdx`, `E:sdk/src/residency/worldMemory.ts:231` | partly: a script does it by hand, with `world.memory` and `script.key` |
| SCENE-081 | Entities that were made while playing are not remembered, because the file has no id for them. | `E:docs/world/streaming.mdx` | yes: the same |
| SCENE-082 | Bringing in a piece is spread over frames, 8 ms of each frame by default. A player who is about to reach a missing piece pauses the game until it is there, unless the policy says otherwise. | `E:docs/world/streaming.mdx` | no |

## Signals: listening and telling

| # | Spec | Source | Lasse |
|---|---|---|---|
| SIG-001 | `connect` adds a listener to a signal of one object. Listener and sender don't need to know each other beyond that. | `C:Signal.connect`, `M:getting_started/step_by_step/signals.rst` | yes: `on` |
| SIG-002 | Connecting the same function of the same object twice is an error (`ERR_INVALID_PARAMETER`). It stays connected once, with the flags of the first time. | `C:Object.connect`, `S:core/object/object.cpp:1650` | differs: ignored silently, also once |
| SIG-003 | Extra arguments from `bind` don't count in that comparison. The same function with other bound arguments is still "already connected". | `S:core/object/object.cpp:1644`, `S:core/object/object.cpp:1645` | differs: every closure is a different function |
| SIG-004 | `disconnect` removes a listener. Removing one that isn't connected is an error and changes nothing. `is_connected` checks it first. | `C:Object.disconnect`, `C:Signal.is_connected`, `S:core/object/object.cpp:1733` | differs: `on` gives a function that removes; calling it twice is fine |
| SIG-005 | Connecting to a signal that doesn't exist, or connecting a function whose object is gone, is an error (`ERR_INVALID_PARAMETER`). | `S:core/object/object.cpp:1638`, `S:core/object/object.cpp:1615` | differs: TypeScript checks the name of the signal |
| SIG-006 | When the object that listens is freed, all its connections to other objects go away by themselves, however often they were counted (SIG-010). | `S:core/object/object.cpp:2445`, `S:core/object/object.cpp:2450` | no: a listener on another node stays, until that other node is removed |
| SIG-007 | `CONNECT_ONE_SHOT` makes a connection for one time only. See SIG-047 for the moment at which it goes. | `C:Object.ConnectFlags` | started: `once` |
| SIG-008 | `CONNECT_DEFERRED` stores the call and makes it when the frame is idle, usually at its end, instead of during `emit`. | `C:Object.ConnectFlags` | no |
| SIG-009 | `CONNECT_PERSIST` saves the connection in the scene file. Connections made in the editor have it. A nameless function can't be saved. | `C:Object.ConnectFlags` | no: connections are made in code only |
| SIG-010 | `CONNECT_REFERENCE_COUNTED` allows the same connection several times. There is still one connection with a counter: one `emit` calls the function once. It is gone when it was disconnected as many times. | `C:Object.ConnectFlags`, `S:core/object/object.cpp:1647`, `S:core/object/object.cpp:1739` | no |
| SIG-011 | Only the flags of the new call matter here. A counted connection to a function that was connected without that flag succeeds and counts as the first, so a single `disconnect` removes both. | `S:core/object/object.cpp:1646`, `S:core/object/object.cpp:1666`, `S:core/object/object.cpp:1738` | no |
| SIG-012 | `CONNECT_APPEND_SOURCE_OBJECT` adds the sender as an extra argument after those of the signal. | `C:Object.ConnectFlags` | no: use a closure |
| SIG-013 | These flags can be combined, for example deferred and one-shot. | `C:Object.connect`, `C:Object.ConnectFlags` | no |
| SIG-014 | `emit` triggers every function that is connected. They are called immediately, except those that are deferred. | `C:Signal.emit`, `C:Object.ConnectFlags` | yes |
| SIG-015 | Emitting a signal that doesn't exist gives `ERR_UNAVAILABLE`. A signal that exists but that nobody has connected to can give the same value, so it doesn't prove a mistake. | `C:Object.emit_signal`, `S:core/object/object.cpp:1296`, `S:core/object/object.cpp:1299` | differs: TypeScript catches it while writing; nothing is returned |
| SIG-016 | When a listener can't take the arguments, an error is printed for that listener. The others are still called, and `emit_signal` gives `ERR_METHOD_NOT_FOUND`. | `S:core/object/object.cpp:1392`, `S:core/object/object.cpp:1406`, `S:core/object/object.cpp:1407` | differs: TypeScript catches it while writing |
| SIG-017 | A signal can carry any number of arguments. They are described where the signal is declared. | `M:getting_started/step_by_step/signals.rst` | differs: exactly one value, which can be an object |
| SIG-018 | `bind` gives a listener extra arguments, which come after those of the signal. `unbind(n)` drops the last `n` arguments. | `C:Callable.bind`, `C:Callable.unbind` | no: use a closure |
| SIG-019 | `set_block_signals(true)` stops an object from emitting anything until it is turned back. `emit_signal` then gives `ERR_CANT_ACQUIRE_RESOURCE`. What it would have sent is lost, not kept for later. | `C:Object.set_block_signals`, `S:core/object/object.cpp:1275`, `S:core/object/object.cpp:1276` | no |
| SIG-020 | A signal can be added to one object while the game runs (`add_user_signal`), and only those can be removed again. | `C:Object.add_user_signal`, `C:Object.remove_user_signal` | no |
| SIG-021 | `has_connections` says whether anybody listens. `get_connections` lists who. | `C:Signal.has_connections`, `C:Signal.get_connections` | no |
| SIG-022 | A function stored as a value (`Callable`) can outlive its object. `is_valid` says whether it can still be called. | `C:Callable.is_valid` | no |
| SIG-023 | Code can wait for a signal and then go on where it was, for example until a timer ends or one frame has passed (`process_frame`). | `C:SceneTree.create_timer`, `C:SceneTree.process_frame` | no: a listener only, no promise |
| SIG-024 | Signals are named after what has happened, in the past tense, such as `health_depleted`. | `M:getting_started/step_by_step/signals.rst` | differs: short names such as `enter`, `leave` and `end` |
| SIG-025 | The advice: a parent calls functions of its children, a child tells its parent by signal, and siblings are connected by their parent. | `M:tutorials/best_practices/scene_organization.rst` | yes: the same is possible |
| SIG-026 | A node that makes bullets doesn't add them to itself, or they would move along with it. It emits a signal with what to make, and the level adds it. | `M:tutorials/scripting/instancing_with_signals.rst` | yes: a script can add to `world.root` |
| SIG-027 | A `Timer` that is stopped by code emits nothing. | `C:Timer.stop`, `S:scene/main/timer.cpp:128` | no timers |
| SIG-028 | Estella calls listeners in the order in which they were added, over a copy of the list. One that is added during `emit` waits for the next time. One that is removed during it is still called this time. | `E:sdk/src/ecs/emitter.ts:47` | yes: exactly the same |
| SIG-029 | In Estella, adding the same function twice counts once, silently. | `E:sdk/src/ecs/emitter.ts:33` | yes |
| SIG-030 | An error in a listener of an entity event is logged, and the other listeners are still called. | `E:sdk/src/ecs/entityEvents.ts:277` | no: the error stops the other listeners and the rest of the update |
| SIG-031 | Estella's small general emitter does not do that: an error there stops the rest. | `E:sdk/src/ecs/emitter.ts:51` | yes: the same |
| SIG-032 | When a listener emits the same event on the same entity again, that inner event reaches no listeners. This prevents an endless loop. | `E:sdk/src/ecs/entityEvents.ts:264` | no: it would loop until the browser gives an error |
| SIG-033 | A listener can also hear one kind of event from every entity. Listeners of the entity itself go first. | `E:sdk/src/ecs/entityEvents.ts:122`, `E:sdk/src/ecs/entityEvents.ts:291` | no |
| SIG-034 | Entity events can go up from an entity to its parents. A listener can stop that. | `E:sdk/src/ecs/entityEvents.ts:219`, `E:docs/scripting/events.mdx` | no |
| SIG-035 | When an entity is deleted, its listeners are removed by themselves. | `E:sdk/src/ecs/entityEvents.ts:329` | yes |
| SIG-036 | Besides direct events, Estella has queued ones. What is sent in one frame can be read in the next frame only, by any number of readers. | `E:sdk/src/ecs/event.ts:36`, `E:sdk/src/ecs/event.ts:112` | no |
| SIG-037 | Those queues turn over once per frame, not per fixed step. A reader in the fixed step misses events in a frame without a step, and sees them twice in a frame with two. | `E:sdk/src/app/app.ts:1622`, `E:sdk/src/ecs/event.ts:289` | no: keep in mind for anything that is queued |
| SIG-038 | Estella can connect events without code: a list on an entity says at which event which action runs on which entity, and it is saved in the scene. | `E:docs/scripting/events.mdx`, `E:sdk/src/eventBinding.ts:182` | no |
| SIG-039 | Such a row can have a condition, can run only once, and can be switched off without deleting it. "Once" counts until the scene is loaded again. | `E:docs/scripting/events.mdx`, `E:sdk/src/eventBinding.ts:182` | no |
| SIG-040 | In the source, "once" is used up before the condition is checked. A row whose condition says no the first time therefore never runs. | `E:sdk/src/eventBinding.ts:185`, `E:sdk/src/eventBinding.ts:163` | no: worth a test if we make this |
| SIG-041 | A row with an unknown action or target gives a warning and does nothing. | `E:sdk/src/eventBinding.ts:142`, `E:sdk/src/eventBinding.ts:148` | no |
| SIG-042 | An action is a function with a name that a game registers. Its inputs are described, so the editor can show fields for them. | `E:docs/scripting/events.mdx` | no |

**Easy to get wrong**
- A listener runs in the middle of the function that emits (SIG-014). Changing the tree there can surprise that function, which is why Godot has deferred calls (SIG-054).
- A script that listens to a node outside its own scene, and is then removed, is still called in Lasse (SIG-006).

**Godot and Estella differ**
- Connecting twice is an error in Godot (SIG-002) and harmless in Estella (SIG-029).
- One bad listener doesn't stop the others for Estella's entity events (SIG-030).

## Signals: what happens during `emit`

| # | Spec | Source | Lasse |
|---|---|---|---|
| SIG-043 | The listeners of a signal are called one by one, in the order in which they were connected. There are no priorities. Deferred ones are only put in the queue at their turn. | `S:core/object/object.cpp:1309`, `S:core/object/object.cpp:1346`, `S:core/object/object.cpp:1383`, `S:core/object/object.h:638`, `S:core/templates/hash_map.h:48` | yes: the same |
| SIG-044 | `emit` first copies the list of listeners and then calls that copy. A listener that is connected during `emit` is not called until the next time. | `S:core/object/object.cpp:1307`, `S:core/object/object.cpp:1310`, `S:core/object/object.cpp:1346` | yes |
| SIG-045 | A listener that is disconnected during `emit`, before its turn, is still called this time. | `S:core/object/object.cpp:1307`, `S:core/object/object.cpp:1310`, `S:core/object/object.cpp:1350` | yes: the same |
| SIG-046 | A listener whose object is freed during `emit`, before its turn, is skipped without an error. One whose node was only taken out of the tree is still called. | `S:core/object/object.cpp:1350`, `S:core/object/object.cpp:1351`, `S:core/variant/callable.cpp:156` | differs: listeners on another node are still called after their own node is removed |
| SIG-047 | All one-shot connections are removed before the first listener is called, not after each call. When a listener emits the same signal again, one-shot listeners aren't called a second time. It can also connect itself again right away. | `S:core/object/object.cpp:1317`, `S:core/object/object.cpp:1318`, `S:core/object/object.cpp:1327` | started: each `once` is removed just before its own call, so an inner `emit` can call later ones first |
| SIG-048 | A connection that is one-shot and counted loses one count per `emit`. Connected twice, it is called at two emits. | `S:core/object/object.cpp:1327`, `S:core/object/object.cpp:1738`, `S:core/object/object.cpp:1739` | no |
| SIG-049 | A connection that is one-shot and deferred is removed at `emit`, although the call itself comes later. | `S:core/object/object.cpp:1326`, `S:core/object/object.cpp:1383` | no |
| SIG-050 | When a listener emits the same signal, all listeners get the inner one first. Then the outer one goes on with the listeners that are left. Nothing stops an endless loop. | `S:core/object/object.cpp:1346`, `S:core/object/object.cpp:1389` | yes: the same |
| SIG-051 | Freeing the sender with `free` from one of its own listeners prints an error and may crash. The advice in the message is `queue_free` or a deferred connection. | `S:core/object/object.cpp:2421`, `S:core/object/object.cpp:2423` | differs: can't crash, and the listeners that are left are still called |
| SIG-052 | A sender that is counted by reference, such as a resource, is kept alive until its `emit` is over, also when the last reference goes away meanwhile. | `S:core/object/object.cpp:1334`, `S:core/object/object.cpp:1339`, `S:core/object/object.cpp:1426` | yes: the browser keeps it |
| SIG-053 | When the sender is freed, all connections to its signals are gone, without a message to the listeners. | `S:core/object/object.cpp:2428`, `S:core/object/object.cpp:2441` | yes: `remove` clears the listeners of a node |

**Easy to get wrong**
- Disconnecting in a listener doesn't protect the listeners that come after it in the same `emit` (SIG-045). They have to check the state themselves.
- Reading the result of `emit_signal` as "somebody heard it" (SIG-015).

**Godot and Estella differ**
- Both call a copy of the list (SIG-044, SIG-028). Godot also skips a listener whose object was freed (SIG-046); Estella's emitter doesn't know which object a listener belongs to.
- Estella ignores an event that is emitted again from its own listener (SIG-032); Godot lets it happen (SIG-050).

## Signals: deferred calls

| # | Spec | Source | Lasse |
|---|---|---|---|
| SIG-054 | `call_deferred` puts a call in a queue, to be made when the frame is idle. Calls are made in the order in which they were added. | `C:Object.call_deferred`, `S:core/object/object.cpp:753`, `S:core/object/message_queue.cpp:245` | no |
| SIG-055 | `call_deferred`, `set_deferred` and deferred connections share one queue, and so keep their order among each other. | `S:core/object/message_queue.cpp:112`, `S:core/object/message_queue.cpp:163`, `S:core/object/object.cpp:1384`, `S:core/object/object.cpp:2084` | no |
| SIG-056 | Calls that are added while the queue is being emptied are made in the same round. | `C:Object.call_deferred`, `S:core/object/message_queue.cpp:245`, `S:core/object/message_queue.cpp:248` | no |
| SIG-057 | The queue is emptied several times per frame. In a fixed step: after all `_physics_process`, and again after the bodies were moved. In a frame: after the signal `process_frame`, after all `_process`, and once more just before drawing. | `S:scene/main/scene_tree.cpp:647`, `S:main/main.cpp:4912`, `S:scene/main/scene_tree.cpp:704`, `S:scene/main/scene_tree.cpp:711`, `S:main/main.cpp:4933` | no |
| SIG-058 | A call that is deferred in `_process` is therefore made in the same frame, before timers, tweens and drawing. | `S:scene/main/scene_tree.cpp:711`, `S:scene/main/scene_tree.cpp:718`, `S:main/main.cpp:4961` | no |
| SIG-059 | A call that is deferred by the function of a timer or tween is made after the queued deletions of that frame. When its object was among them, the call is dropped. | `S:scene/main/scene_tree.cpp:718`, `S:scene/main/scene_tree.cpp:724`, `S:main/main.cpp:4933`, `S:core/object/message_queue.cpp:266` | no |
| SIG-060 | The arguments are stored at the moment of `call_deferred`. A variable that changes afterwards doesn't change them. | `S:core/object/message_queue.cpp:126` | no |
| SIG-061 | When the object is freed before its deferred call or `set_deferred`, nothing happens and no error is printed. | `S:core/object/message_queue.cpp:260`, `S:core/object/message_queue.cpp:266`, `S:core/object/message_queue.cpp:277` | no |
| SIG-062 | A deferred call to a function that doesn't exist, or with wrong arguments, prints an error only when it is made. The place where it was asked for is not in that message. | `S:core/object/message_queue.cpp:221`, `S:core/object/message_queue.cpp:222` | no |
| SIG-063 | `set_deferred` sets a property when the queue is emptied. Reading it before that gives the old value. When it is set several times, the last one wins, because all are done in order. | `C:Object.set_deferred`, `S:core/object/object.cpp:2084`, `S:core/object/message_queue.cpp:279` | no |
| SIG-064 | `set_deferred` on a property that doesn't exist gives no error, not even later. | `S:core/object/message_queue.cpp:279` | no |
| SIG-065 | A function that always defers itself again keeps the round going. The game stands still until the queue is full (32 MB by default). Then that call is refused with an error. | `C:Object.call_deferred`, `S:core/object/message_queue.cpp:96`, `S:core/object/message_queue.cpp:100`, `C:ProjectSettings.memory/limits/message_queue/max_size_mb` | no |
| SIG-066 | To wait for the next frame, `call_deferred` is the wrong tool. The class reference says to wait for `process_frame` or `physics_frame`. | `C:Object.call_deferred` | no |

**Easy to get wrong**
- "Deferred" means later in this frame, not in the next one (SIG-058, SIG-066).
- Deferred calls fail silently when their object is gone (SIG-061), and `set_deferred` also when the name is wrong (SIG-064).

## Time: the game loop

| # | Spec | Source | Lasse |
|---|---|---|---|
| TIME-001 | Physics runs at a fixed rate, 60 times per second by default (`physics_ticks_per_second`), whatever the frame rate is. | `C:Engine.physics_ticks_per_second` | yes: 60 |
| TIME-002 | `_process` runs once per drawn frame. Its `delta` differs from frame to frame. | `C:Node._process`, `M:tutorials/scripting/idle_and_physics_processing.rst` | no: only fixed steps, then one drawing |
| TIME-003 | In one frame, the fixed step runs zero, one or more times, before `_process`. | `C:Engine.max_physics_steps_per_frame`, `M:tutorials/scripting/idle_and_physics_processing.rst` | yes: steps, then drawing |
| TIME-004 | At most 8 fixed steps run in one frame (`max_physics_steps_per_frame`). Below 7.5 frames per second the game therefore slows down instead of getting further behind. | `C:Engine.max_physics_steps_per_frame`, `S:main/main.cpp:4824`, `S:main/main.cpp:4826` | partly: a gap counts for at most 0.25 s, so at most 15 steps |
| TIME-005 | The steps above that limit are thrown away. They aren't made up for in later frames. | `S:main/main_timer_sync.cpp:392`, `S:main/main.cpp:4825`, `S:main/main.cpp:4826` | yes: the rest above 0.25 s is dropped |
| TIME-006 | The same time is taken off the `delta` of `_process`. After a long hang, `_process` gets about 0.133 s (8 steps, at most one step more or less), not the real time. | `S:main/main.cpp:4825`, `S:main/main.cpp:4930` | partly: no `_process`, but the same idea with 0.25 s |
| TIME-007 | The number of steps in a frame is the time that was saved up, divided by the length of a step, rounded down. What is left counts for the next frame. | `S:main/main_timer_sync.cpp:337`, `S:main/main_timer_sync.cpp:338`, `S:main/main_timer_sync.cpp:392` | yes |
| TIME-008 | A step rate or step limit of 0 or less is refused with an error. A negative `physics_jitter_fix` or `max_fps` becomes 0. | `S:core/config/engine.cpp:48`, `S:core/config/engine.cpp:62`, `S:core/config/engine.cpp:76`, `S:core/config/engine.cpp:87` | no: the rate isn't checked |
| TIME-009 | The order in a fixed step: messages of the previous movement, the signal `physics_frame`, all `_physics_process`, deferred calls, timers that count in physics, tweens, queued deletions. Only then the bodies are moved, and deferred calls are made again. | `S:main/main.cpp:4865`, `S:scene/main/scene_tree.cpp:638`, `S:scene/main/scene_tree.cpp:644`, `S:scene/main/scene_tree.cpp:647`, `S:scene/main/scene_tree.cpp:649`, `S:scene/main/scene_tree.cpp:650`, `S:scene/main/scene_tree.cpp:655`, `S:main/main.cpp:4909`, `S:main/main.cpp:4912` | partly: scripts, then animations, then areas, then the camera |
| TIME-010 | The order in a frame, after its fixed steps: the signal `process_frame`, deferred calls, all `_process`, deferred calls, the change of scene, timers, tweens, queued deletions, deferred calls, and then drawing. | `S:main/main.cpp:4930`, `S:scene/main/scene_tree.cpp:702`, `S:scene/main/scene_tree.cpp:704`, `S:scene/main/scene_tree.cpp:708`, `S:scene/main/scene_tree.cpp:711`, `S:scene/main/scene_tree.cpp:714`, `S:scene/main/scene_tree.cpp:718`, `S:scene/main/scene_tree.cpp:719`, `S:scene/main/scene_tree.cpp:724`, `S:main/main.cpp:4933`, `S:main/main.cpp:4961` | partly: fixed steps, then drawing |
| TIME-011 | On the web, keys and gamepads that came in since the last frame are handed out first, before the fixed steps. | `S:platform/web/display_server_web.cpp:1463`, `S:platform/web/display_server_web.cpp:1464`, `S:platform/web/os_web.cpp:91`, `S:platform/web/os_web.cpp:93` | differs: a key counts from the moment that the browser reports it, between frames |
| TIME-012 | `process_frame` and `physics_frame` are emitted before the nodes are updated. | `C:SceneTree.process_frame`, `C:SceneTree.physics_frame` | no |
| TIME-013 | `time_scale` (default 1) makes the game slower or faster. It multiplies the `delta` of `_process`, `_physics_process` and the physics. It doesn't change sound, or the number of fixed steps per real second. | `C:Engine.time_scale`, `S:main/main.cpp:4869`, `S:main/main.cpp:4909`, `S:main/main.cpp:4930` | no |
| TIME-014 | With `time_scale` 0, fixed steps and frames still run, with a `delta` of 0. The class reference advises to stay above 0. A negative value isn't refused. | `C:Engine.time_scale`, `S:main/main.cpp:4838`, `S:main/main.cpp:4869`, `S:core/config/engine.cpp:131` | no |
| TIME-015 | `time_scale` is read once at the start of a frame. A change works from the next frame on, also for fixed steps that are still to come in this one. | `S:main/main.cpp:4804`, `S:main/main.cpp:4869`, `S:main/main.cpp:4930` | no |
| TIME-016 | `max_fps` limits how often is drawn. 0, the default, means no limit. On the web, frames of the browser that come too early are skipped. | `C:Engine.max_fps`, `S:platform/web/web_main.cpp:93` | no: as fast as the browser asks |
| TIME-017 | Physics interpolation (default off) draws objects between their last two physics places. Movement then looks smooth when the screen and the physics have different rates. | `C:SceneTree.physics_interpolation`, `M:tutorials/physics/interpolation/using_physics_interpolation.rst` | no: on a screen of 144 Hz, movement goes in steps of 1/60 s |
| TIME-018 | After jumping to another place, `reset_physics_interpolation` is needed. Otherwise the object is seen gliding there in one tick. | `C:Node.reset_physics_interpolation` | no |
| TIME-019 | Interpolation can be switched on or off for each node, and children follow their parent by default. | `C:Node.physics_interpolation_mode` | no |
| TIME-020 | `get_physics_interpolation_fraction` says how far the drawn moment is between two ticks, from 0 to 1. | `C:Engine.get_physics_interpolation_fraction` | no |
| TIME-021 | `physics_jitter_fix` (default 0.5) lets the clock of the game differ from the real one by at most that part of a step, so that each frame gets about as many steps as the ones before: not 0 and then 2, but 1 and 1. With interpolation of your own it should be 0. | `C:Engine.physics_jitter_fix`, `S:main/main_timer_sync.cpp:369`, `S:main/main_timer_sync.cpp:442`, `S:main/main_timer_sync.cpp:443` | no: only a tolerance for rounding |
| TIME-022 | `delta_smoothing` (default on) rounds the time of a frame to whole refreshes of the screen, once the frame rate has been steady for a few seconds. Times above 1 s are left alone. It needs V-Sync, which the web version always reports as on. It doesn't work in the editor. | `C:ProjectSettings.application/run/delta_smoothing`, `S:main/main_timer_sync.cpp:241`, `S:main/main_timer_sync.cpp:247`, `S:platform/web/display_server_web.cpp:1459`, `S:main/main_timer_sync.cpp:253`, `S:main/main_timer_sync.cpp:275`, `S:main/main_timer_sync.cpp:293` | no |
| TIME-023 | Counters give the number of frames drawn, and of `_process` and physics ticks, since the start. | `C:Engine.get_frames_drawn`, `C:Engine.get_process_frames`, `C:Engine.get_physics_frames` | no |
| TIME-024 | `Time.get_ticks_msec` gives the milliseconds since the engine started. | `C:Time.get_ticks_msec` | no: `performance.now()` in the browser |
| TIME-025 | The browser stops the game while its tab isn't the active one. `_process` and `_physics_process` don't run until the player comes back. | `M:tutorials/export/exporting_for_web.rst:250` | yes: the browser gives no frames |
| TIME-026 | A window that is visible but doesn't have the focus goes on. | `M:tutorials/export/exporting_for_web.rst:256` | yes |
| TIME-027 | When the player comes back, the whole absence is one long frame. The game then moves on by at most 8 steps (TIME-004), and `delta` stays small (TIME-006). | `S:main/main_timer_sync.cpp:491`, `S:main/main.cpp:4824`, `S:main/main.cpp:4825` | yes: at most 0.25 s |
| TIME-028 | Timers and tweens that ignore `time_scale` do get that whole time, because the real time is kept before the limit is applied. One of 60 s can end at once when the tab comes back. | `S:main/main.cpp:4810`, `S:main/main.cpp:4825`, `S:scene/main/scene_tree.cpp:785`, `S:scene/main/scene_tree.cpp:800`, `S:scene/main/scene_tree.cpp:833`, `S:scene/main/timer.cpp:54` | no |
| TIME-029 | Godot's focus messages for the whole application work on desktop and phones, not on the web. The window does get one on the web when the focus comes or goes. | `C:Node.NOTIFICATION_APPLICATION_FOCUS_IN`, `C:Node.NOTIFICATION_APPLICATION_FOCUS_OUT`, `S:platform/web/display_server_web.cpp:1174`, `S:platform/web/display_server_web.cpp:1175` | no |
| TIME-030 | When the window loses the focus on the web, all pressed keys and buttons count as released. Otherwise a player would keep walking. | `S:platform/web/display_server_web.cpp:837`, `S:platform/web/display_server_web.cpp:1170` | yes: for keys |
| TIME-031 | Estella has fixed steps of 1/60 s and then one variable update per frame. Both are changeable. | `E:sdk/src/app/app.ts:234`, `E:sdk/src/app/app.ts:1648` | partly: no variable update |
| TIME-032 | Estella counts at most 0.25 s for a frame and runs at most 8 fixed steps in it. | `E:sdk/src/app/app.ts:236`, `E:sdk/src/app/app.ts:237` | partly: the same 0.25 s, no limit on steps |
| TIME-033 | Estella also stops catching up when the fixed steps of a frame have taken 8 ms. | `E:sdk/src/app/app.ts:240`, `E:sdk/src/app/app.ts:1660` | no: steps that are too slow make the next frame worse, up to 15 steps |
| TIME-034 | What is still left after those limits is thrown away, so the game slows down for a moment and never has to catch up. | `E:sdk/src/app/app.ts:1662` | yes: the rest above 0.25 s is dropped |
| TIME-035 | `fixedAlpha` says how far the frame is into the next fixed step, for smooth drawing by hand. | `E:sdk/src/app/app.ts:1666` | no |
| TIME-036 | `Time.scale` (default 1) works on `delta`, on fixed steps and on the game clock. With 0, everything stands still. A negative number counts as 0. `unscaledDelta` stays real. | `E:sdk/src/app/app.ts:1993`, `E:sdk/src/app/app.ts:1638` | no |
| TIME-037 | A hidden tab gets no frames from the browser, so the game stops by itself. When it comes back, at most the limit for one frame is counted. | `E:docs/core-concepts/app/app-api.mdx`, `E:sdk/src/app/app.ts:1464` | yes: at most 0.25 s |
| TIME-038 | When the tab is hidden, Estella also pauses the game (`autoPause`, default true), and goes on when it is back. A pause that the game itself had set stays. | `E:sdk/src/ecs/lifecycle.ts:121`, `E:docs/core-concepts/app/lifecycle.mdx` | no |
| TIME-039 | A page that opens in a hidden tab gets no message about that, so it has to check at the start. | `E:sdk/src/ecs/lifecycle.ts:142` | no |
| TIME-040 | A game can listen to `hide`, `show`, `pause` and `resume`, for example to save. Losing the focus of the window has no event and doesn't pause. | `E:docs/core-concepts/app/lifecycle.mdx`, `E:sdk/src/ecs/lifecycle.ts:68` | no |
| TIME-041 | A game can choose to go on in a hidden tab (default off). It then runs on a timer. | `E:sdk/src/app/app.ts:931` | no |
| TIME-042 | The limit on frames keeps a rhythm instead of waiting a fixed time after each frame. Otherwise 30 frames on a screen of 60 Hz become 24. | `E:sdk/src/app/app.ts:1445` | no |
| TIME-043 | With a seed, a run gives the same random numbers each time. A generator can be split, so that one part of the game doesn't change the numbers of another. | `E:docs/scripting/math.mdx`, `E:docs/core-concepts/app/overview.mdx` | no |

**Easy to get wrong**
- Movement without `* delta` depends on the frame rate (TIME-002).
- Fixed steps alone aren't smooth on fast screens (TIME-017, TIME-035).
- Sound goes on at normal speed in slow motion (TIME-013).
- Something that was deleted with `queue_free` in a timer is gone before the deferred calls of that same timer (SIG-059).
- Waiting for real time and coming back from another tab (TIME-028).

**Godot and Estella differ**
- With slow motion, Godot keeps the number of fixed steps and makes `delta` smaller (TIME-013); Estella keeps the size of the step and runs fewer (TIME-036). With 0, Godot goes on with a `delta` of 0 (TIME-014) and Estella runs no steps.
- After a long gap Godot allows 8 steps, about 0.133 s (TIME-004). Estella has the same 8 steps, but its variable update may get up to 0.25 s (TIME-032).
- When the tab is hidden, Estella pauses the game and tells it (TIME-038); Godot only stands still (TIME-025).

## Time: timers

| # | Spec | Source | Lasse |
|---|---|---|---|
| TIME-044 | `Timer` is a node that counts down and emits `timeout`. `wait_time` is in seconds, default 1. By default it starts over each time (`one_shot` false) and doesn't start by itself (`autostart` false). | `C:Timer.wait_time`, `C:Timer.one_shot`, `C:Timer.autostart`, `C:Timer.timeout` | no: count `dt` in a script |
| TIME-045 | `start` begins again from the full time, also when it was already counting. `start(3)` changes `wait_time` to 3 for good. | `C:Timer.start`, `S:scene/main/timer.cpp:119` | no |
| TIME-046 | A timer outside the tree can't be started; that is an error. With `autostart`, it starts when it gets ready. | `S:scene/main/timer.cpp:119`, `S:scene/main/timer.cpp:37` | no |
| TIME-047 | A repeating timer adds `wait_time` to what is left, instead of setting it. A bit too late once is therefore made up for, and the rhythm holds. | `S:scene/main/timer.cpp:61` | no |
| TIME-048 | A timer emits at most once per frame. With a very short `wait_time` it falls behind. Below 0.05 s the editor warns. | `S:scene/main/timer.cpp:66`, `S:scene/main/timer.cpp:204` | no |
| TIME-049 | A one-shot timer has already stopped when `timeout` is emitted, so the listener can start it again. | `S:scene/main/timer.cpp:63`, `S:scene/main/timer.cpp:66` | no |
| TIME-050 | `time_left` is what remains, and 0 when it is stopped. `is_stopped` says whether it is stopped. | `C:Timer.time_left`, `C:Timer.is_stopped` | no |
| TIME-051 | `stop` ends it without `timeout`. | `C:Timer.stop`, `S:scene/main/timer.cpp:128` | no |
| TIME-052 | `paused` holds it without losing the time that is left. It stays paused when `start` is called. | `C:Timer.paused`, `S:scene/main/timer.cpp:134` | no |
| TIME-053 | Changing `wait_time` while it counts works from the next round. 0 or less is refused. | `C:Timer.wait_time`, `S:scene/main/timer.cpp:93` | no |
| TIME-054 | A timer counts per frame by default, or per fixed step (`process_callback`). It follows the pause of its node, and slow motion unless `ignore_time_scale` is true. | `C:Timer.process_callback`, `C:Timer.ignore_time_scale` | no |
| TIME-055 | A timer that counts in fixed steps and also ignores `time_scale` takes off the time of the whole frame at each step. It is too fast when a frame has two steps, and too slow when the screen is faster than the physics. | `S:scene/main/timer.cpp:74`, `S:scene/main/timer.cpp:75`, `S:scene/main/scene_tree.cpp:785`, `S:scene/main/scene_tree.cpp:800` | no: worth a test when we make timers |
| TIME-056 | `get_tree().create_timer(2)` counts once without a node, and emits `timeout`. | `C:SceneTree.create_timer`, `C:SceneTreeTimer.timeout` | no |
| TIME-057 | Such a timer goes on while the game is paused, unless `process_always` is set to false. | `C:SceneTree.create_timer` | no |
| TIME-058 | These timers are counted after all nodes in the frame. A timer that is made while they are being counted waits for the next round. | `C:SceneTree.create_timer`, `S:scene/main/scene_tree.cpp:782` | no |
| TIME-059 | They belong to the tree, not to a node, and go on when the node that made them is gone. A connection to a freed node goes away by itself. | `S:scene/main/scene_tree.cpp:782`, `C:Object.connect` | no |
| TIME-060 | Estella has `delay(seconds, function)` and `interval(seconds, function, times)`. 0 times means for ever. Both give a handle to pause, resume, reset or cancel. | `E:docs/scripting/timers.mdx`, `E:sdk/src/ecs/timer.ts:91` | no |
| TIME-061 | They count game time, so they stand still in a pause, unlike `setTimeout`. | `E:docs/scripting/timers.mdx`, `E:sdk/src/ecs/timer.ts:223` | no |
| TIME-062 | They also fire at most once per frame and keep the rest for the next round. | `E:sdk/src/ecs/timer.ts:186`, `E:sdk/src/ecs/timer.ts:199` | no |
| TIME-063 | A timer made by a timer's function first counts in the next frame, so a delay of 0 that repeats itself can't hang the game. | `E:sdk/src/ecs/timer.ts:176` | no |
| TIME-064 | An error in a timer's function is logged, and the other timers go on. | `E:sdk/src/ecs/timer.ts:188` | no |
| TIME-065 | Calling `reset` on a repeating timer from its own function makes the next round too long: the time is set to 0 and after that one round is subtracted. | `E:sdk/src/ecs/timer.ts:148`, `E:sdk/src/ecs/timer.ts:199` | no: worth a test when we make timers |
| TIME-066 | They don't belong to an entity. A timer goes on when the entity that it is about is deleted, so its function has to check. | `E:sdk/src/ecs/timer.ts:86` | no |

**Easy to get wrong**
- After `await` for a timer, the node may be gone or the scene may have changed (TIME-059).
- `create_timer` ignores the pause by default (TIME-057) while the node `Timer` follows it (TIME-054).

**Godot and Estella differ**
- Godot has a timer that is a node, and so stops with its node; Estella's timers never belong to an entity (TIME-044, TIME-066).
## Resources and loading

| # | Spec | Source | Lasse |
|---|---|---|---|
| RES-001 | A `Resource` (picture, sound, animation, own data) is loaded once per path. Everyone who loads it gets the same object. | `C:Resource`, `M:tutorials/scripting/resources.rst` | yes: pictures and sounds by name |
| RES-002 | Because it is shared, changing a resource changes it for everybody who uses it. | `M:tutorials/scripting/resources.rst`, `M:getting_started/step_by_step/instancing.rst` | yes: sheets and animations can't be changed while playing |
| RES-003 | A resource stays in memory while something uses it, and is freed when nothing does. Loading it again after that reads the file again. | `C:RefCounted`, `C:Resource` | no: everything stays until the page closes |
| RES-004 | Resources that point to each other in a circle are never freed. A weak reference (`WeakRef`) breaks the circle. | `C:RefCounted`, `C:WeakRef` | yes: the browser cleans up circles |
| RES-005 | With `resource_local_to_scene` (default false), each instance of a scene gets its own copy. Nodes in the same instance still share it. | `C:Resource.resource_local_to_scene`, `S:scene/resources/packed_scene.cpp:701` | no |
| RES-006 | Switching that on after the instance was made has no effect on it. | `C:Resource.resource_local_to_scene` | no |
| RES-007 | `duplicate` copies a resource, but shares the resources in it. `duplicate(true)` also copies those that are part of the same file, not those with their own file. | `C:Resource.duplicate` | no |
| RES-008 | `duplicate_deep` can copy everything, also what has its own file. A resource that is used twice in it is copied once. | `C:Resource.duplicate_deep`, `C:Resource.DeepDuplicateMode` | no |
| RES-009 | A resource emits `changed` when a property changes, so that users can follow. For a resource of your own, you have to emit it yourself. | `C:Resource.changed`, `C:Resource.emit_changed` | no |
| RES-010 | Data of your own, such as the numbers of an enemy, can be a resource too. It is edited like a node and several scenes can use it. | `M:tutorials/scripting/resources.rst` | no: settings belong to a script on a node |
| RES-011 | A resource is saved in its own file, or inside the scene that uses it. Inside a scene it can't be used by others. | `M:tutorials/scripting/resources.rst` | partly: sheets and animations are in the project file |
| RES-012 | `load` waits until the file is there, and the game stands still. | `C:ResourceLoader.load`, `M:tutorials/scripting/resources.rst` | yes: everything is loaded before the game starts |
| RES-013 | When no file is at the path, `load` prints an error and gives nothing back. | `C:ResourceLoader.load` | differs: an unknown name throws |
| RES-014 | `load` can be told to skip the stored copy, or to replace it. By default it uses the stored one. | `C:ResourceLoader.CacheMode` | no |
| RES-015 | `load_threaded_request` starts loading in the background, and `load_threaded_get` gives the result. | `C:ResourceLoader.load_threaded_request`, `M:tutorials/io/background_loading.rst` | no |
| RES-016 | `load_threaded_get_status` says: not asked for, busy, failed or ready, with progress from 0 to 1. | `C:ResourceLoader.load_threaded_get_status`, `C:ResourceLoader.ThreadLoadStatus` | no |
| RES-017 | Asking for the result before it is ready waits for the rest, and the game stands still after all. | `C:ResourceLoader.load_threaded_get`, `M:tutorials/io/background_loading.rst` | no |
| RES-018 | A resource in an exported property is loaded along with the scene. To load it later, store its path instead. | `M:tutorials/scripting/resources.rst` | no: everything is loaded at the start |
| RES-019 | When a file that a resource needs is missing, loading fails by default. It can be told to go on without. | `C:ResourceLoader.set_abort_on_missing_resources` | yes: fails |
| RES-020 | A web export uses one thread by default, and then Godot's pool of worker threads has one thread as well. Loading "in the background" has no thread of its own there. | `M:tutorials/export/exporting_for_web.rst:41`, `M:tutorials/export/exporting_for_web.rst:49`, `S:platform/web/os_web.cpp:160`, `C:ProjectSettings.threading/worker_pool/max_threads` | no |
| RES-021 | With threads, the server has to send two headers that shut the page off from other sites (`Cross-Origin-Opener-Policy` and `Cross-Origin-Embedder-Policy`). Without them, or a service worker that adds them, the game doesn't start. That also rules out adverts and services of others on the page. | `M:tutorials/export/exporting_for_web.rst:38`, `M:tutorials/export/exporting_for_web.rst:39`, `M:tutorials/export/exporting_for_web.rst:362`, `M:tutorials/export/exporting_for_web.rst:371` | no: no threads, so no such headers |
| RES-022 | A web export has the whole game in one `.pck` file next to the engine's `.wasm`. Compressing them on the server is advised: the `.wasm` gets about four times smaller with gzip. | `M:tutorials/export/exporting_for_web.rst:384`, `M:tutorials/export/exporting_for_web.rst:400` | no: there is no export yet |
| RES-023 | Exported as an app for the browser (PWA), a game that was loaded once can start without a connection. The browser may throw that copy away when space is short or the game isn't used for a while. | `M:tutorials/export/exporting_for_web.rst:196`, `M:tutorials/export/exporting_for_web.rst:202` | no |
| RES-024 | `ResourcePreloader` is a node that keeps a list of resources by name, loaded along with its scene. | `C:ResourcePreloader`, `C:ResourcePreloader.get_resource` | partly: the asset library does this for the whole game |
| RES-025 | In the editor, a node or resource of an unknown type keeps its data, so that saving doesn't lose it. | `C:MissingNode`, `C:MissingResource` | differs: refused, so nothing is lost but nothing opens either |
| RES-026 | In Estella each `load` counts as one user and needs one `release`. Scenes do this for what they use. The last one to let go frees it. | `E:docs/assets/memory.mdx` | no |
| RES-027 | What nobody uses any more stays in memory for a while: 64 MB of pictures and 32 MB of sound by default. The one that was used longest ago goes first. Going back to a scene then needs no new download. | `E:docs/assets/memory.mdx`, `E:sdk/src/defaults.ts:72`, `E:sdk/src/defaults.ts:77` | no |
| RES-028 | When two ask for the same file at the same time, there is one download and both get it. | `E:sdk/src/asset/AsyncCache.ts:58` | no |
| RES-029 | A load that takes longer than 30 s is given up. | `E:sdk/src/defaults.ts:52`, `E:sdk/src/asset/AsyncCache.ts:88` | no |
| RES-030 | After a failure, asking again within 5 s gives the same error without a new download. | `E:sdk/src/defaults.ts:53`, `E:sdk/src/asset/AsyncCache.ts:52` | no |
| RES-031 | A missing picture doesn't stop a scene: it loads without it, and the game is told once which files are missing. `abortOnMissingAssets` (default false) makes it fail instead. | `E:docs/world/scenes.mdx`, `E:sdk/src/scene/scene.ts:983` | differs: the game doesn't start |
| RES-032 | `preload` loads a list, reports how many are done, and gives back which failed. At most 6 are loaded at the same time by default. | `E:docs/assets/overview.mdx`, `E:sdk/src/defaults.ts:33` | partly: loads all, without progress |
| RES-033 | Files can be in groups or have labels, and be loaded and let go together, for example per level. | `E:docs/assets/overview.mdx` | no |
| RES-034 | Scenes point to files by a fixed id instead of a path, so moving or renaming a file breaks nothing. Code uses the path. | `E:docs/assets/overview.mdx` | no: by name |
| RES-035 | An export only takes files that can be reached from a scene or from a full path in the code. A path that is put together from pieces isn't seen, so the file is missing in the exported game but not in the editor. | `E:docs/assets/overview.mdx` | no: pictures are in the project file, so all go along |
| RES-036 | Exported files are named after their content. A browser can keep them for ever, and a changed file gets a new name. | `E:docs/assets/overview.mdx` | no |
| RES-037 | A browser can take the graphics memory away. Estella then loads or draws everything again by itself, and tells the game which of the pictures that it had made itself are lost. | `E:docs/assets/memory.mdx` | no: nothing of our own; what PixiJS does here is not tested |
| RES-038 | A `.json` file can be loaded as data. Its shape isn't checked against the type in the code. | `E:docs/assets/overview.mdx` | no |

**Easy to get wrong**
- Changing the material or shape of one enemy changes all of them (RES-002). Make it local to the scene (RES-005) or duplicate it (RES-007).
- `duplicate` doesn't copy what is inside, and `duplicate(true)` still shares what has its own file (RES-007).

**Godot and Estella differ**
- Godot frees a resource with its last user (RES-003); Estella keeps it for a while in case it is needed again (RES-027).

## Saving

| # | Spec | Source | Lasse |
|---|---|---|---|
| SAVE-001 | Godot has no saved games of its own. The manual shows a way: put the nodes to save in a group, and let each give its values as a dictionary, which becomes one line of JSON. | `M:tutorials/io/saving_games.rst` | no: only `world.memory`, which is lost when the page closes |
| SAVE-002 | To load, that way first deletes the saved kind of nodes from the scene, then makes each again from its scene file, gives it its parent, and sets the values. Without the deletion, everything is there twice. | `M:tutorials/io/saving_games.rst` | no |
| SAVE-003 | Saved nodes inside other saved nodes make this harder, because the parent has to exist first. It has to be done in steps. | `M:tutorials/io/saving_games.rst` | no |
| SAVE-004 | A node that wasn't made from a scene file can't be made again that way and is skipped, with a message. So is a line that isn't valid JSON. | `M:tutorials/io/saving_games.rst` | no |
| SAVE-005 | JSON doesn't know a vector or a colour, and every number comes back as a decimal number. Such values have to be written in parts. | `C:JSON`, `M:tutorials/io/saving_games.rst` | differs: in TypeScript there is one kind of number |
| SAVE-006 | `JSON.parse` gives an error code, with the line and message to ask for afterwards. `JSON.parse_string` gives null when the text is wrong. | `C:JSON.parse`, `C:JSON.get_error_line`, `C:JSON.get_error_message`, `C:JSON.parse_string` | differs: the browser's own JSON throws |
| SAVE-007 | `JSON.stringify` puts keys in alphabetical order by default. | `C:JSON.stringify` | no |
| SAVE-008 | `store_var` and `get_var` save any value, also vectors. Whole objects are off by default, because a file from someone else could then run code. | `C:FileAccess.store_var`, `C:FileAccess.get_var` | no |
| SAVE-009 | Games save in `user://`. The project itself (`res://`) can't be written to in an exported game. | `M:tutorials/io/data_paths.rst` | no |
| SAVE-010 | On the web, `user://` is stored in the browser's IndexedDB. It is read once when the game starts. After that the game works with a copy in memory. | `M:tutorials/io/data_paths.rst`, `S:platform/web/js/libs/library_godot_os.js:157`, `S:platform/web/js/libs/library_godot_os.js:160` | no: the editor stores projects there, not games |
| SAVE-011 | Closing a file that was written to doesn't save it in the browser yet. That starts at the next frame and ends some time later. When the tab is closed before that, the save can be lost. | `S:platform/web/os_web.cpp:85`, `S:platform/web/os_web.cpp:88`, `S:platform/web/os_web.cpp:233`, `S:platform/web/os_web.cpp:242` | no |
| SAVE-012 | Only one such copy runs at a time. What is written meanwhile goes along with the next one. | `S:platform/web/os_web.cpp:85`, `S:platform/web/os_web.cpp:86`, `S:platform/web/os_web.cpp:79` | no |
| SAVE-013 | When the browser refuses to store it, only a line in the browser's console says so. The game itself isn't told. | `S:platform/web/js/libs/library_godot_os.js:200`, `S:platform/web/os_web.cpp:78`, `S:platform/web/os_web.cpp:88` | no |
| SAVE-014 | `JavaScriptBridge.force_fs_sync` asks for that copy when nothing was written through `FileAccess`. It doesn't copy at once either: it also waits for the next frame. | `C:JavaScriptBridge.force_fs_sync`, `S:platform/web/os_web.cpp:269`, `S:platform/web/os_web.cpp:85` | no |
| SAVE-015 | `OS.is_userfs_persistent` is true when the browser's storage could be opened at the start. It can be true although saves will be gone next time. | `C:OS.is_userfs_persistent`, `S:platform/web/os_web.cpp:315`, `S:platform/web/js/libs/library_godot_os.js:166`, `M:tutorials/export/exporting_for_web.rst:243` | no |
| SAVE-016 | Saves don't last in a private window, or when the player blocks cookies. For a game inside an `iframe` of another site, cookies of third parties have to be allowed too. | `M:tutorials/export/exporting_for_web.rst:238` | no: holds for anything we store too |
| SAVE-017 | A game in the browser can offer a file to download, but a browser may block that when the player didn't click for it. | `C:JavaScriptBridge.download_buffer` | partly: the editor, not a game |
| SAVE-018 | `ConfigFile` stores settings in sections with keys. Asking for a missing key without giving a default is an error. Setting a key to null removes it. | `C:ConfigFile.get_value`, `C:ConfigFile.set_value` | no |
| SAVE-019 | Written text reaches the file when the file is closed, or with `flush`. | `C:FileAccess.flush`, `C:FileAccess.close` | no |
| SAVE-020 | A game can load pictures (PNG, JPG, WebP, SVG), sounds (Ogg Vorbis, MP3, WAV) and fonts that weren't part of the project, for example from the player. | `M:tutorials/io/runtime_file_loading_and_saving.rst` | partly: the editor takes pictures from the user |
| SAVE-021 | Estella has saved games: `save('slot1', data)` and `load('slot1')`. Each holds a version, the data and the time. An empty slot gives null. | `E:sdk/src/scene/saveGame.ts:73`, `E:sdk/src/scene/saveGame.ts:85` | no |
| SAVE-022 | When the shape of a save changes, a function per version brings old saves up to date, one step at a time. | `E:sdk/src/scene/saveGame.ts:21`, `E:docs/scripting/save.mdx` | no: other versions of a project are refused |
| SAVE-023 | A save that is newer than the game, or a missing step, throws an error. | `E:sdk/src/scene/saveGame.ts:27`, `E:sdk/src/scene/saveGame.ts:33` | yes: for project files |
| SAVE-024 | A save that isn't valid JSON gives null, the same as an empty slot, with a warning in the console. A game can't tell the player that the save is damaged. | `E:sdk/src/scene/saveGame.ts:85`, `E:sdk/src/util/storage.ts:44` | no |
| SAVE-025 | In a browser, saves go into `localStorage`. All keys start with `esengine:`, and saves with `save:` after that. Two games on one site need their own prefix, or they overwrite each other. | `E:sdk/src/util/storage.ts:6`, `E:sdk/src/platform/web.ts:447`, `E:sdk/src/scene/saveGame.ts:70` | no: the studio's own drafts have a key per game |
| SAVE-026 | When the browser refuses a write, for example because the storage is full, its error reaches the game. Nothing in between catches it. | `E:sdk/src/platform/web.ts:447`, `E:sdk/src/scene/saveGame.ts:73` | no |
| SAVE-027 | `saveAsync` waits until the write is confirmed, for places that save over the network. | `E:docs/scripting/save.mdx`, `E:sdk/src/scene/saveGame.ts:78` | no |
| SAVE-028 | For simple choices, such as muted or the volume, there are separate functions with a default for each type. | `E:docs/scripting/save.mdx`, `E:sdk/src/util/storage.ts:23` | no |
| SAVE-029 | Estella can also write the whole running game as a scene file and load it again. What a system makes by itself is left out. | `E:docs/world/scenes.mdx` | no |
| SAVE-030 | The memory of a large world (see SCENE-080) can be put in a save. It has a version of its own, and another version is refused. | `E:docs/world/streaming.mdx`, `E:sdk/src/residency/worldMemory.ts:127`, `E:sdk/src/residency/worldMemory.ts:137` | partly: `world.memory` is a list of names and values that a game could save |

**Easy to get wrong**
- Loading a game without first removing what the scene already holds doubles everything (SAVE-002).
- Saving when the page closes is too late, because the copy to the browser starts a frame later (SAVE-011).
- A browser may not keep saves (SAVE-015, SAVE-016) or may refuse them (SAVE-026). A game has to check, or the player finds out next time.

**Godot and Estella differ**
- Godot shows a way to do it and has nothing for old versions of a save (SAVE-001). Estella has slots, versions and upgrades (SAVE-021, SAVE-022).

## Scripts on nodes

| # | Spec | Source | Lasse |
|---|---|---|---|
| SCRIPT-001 | An object has at most one script. More behaviour comes from more nodes, or from extending. | `C:Object.set_script` | differs: any number of scripts on a node, each kind once |
| SCRIPT-002 | Giving a node another script while it runs loses the variables of the old script. Properties of the node itself stay. | `C:Object.set_script` | no: scripts can't be changed while running |
| SCRIPT-003 | A script extends one type of node, which `get_instance_base_type` gives. | `C:Script.get_instance_base_type` | partly: TypeScript knows for which kind a script is, a scene file isn't checked |
| SCRIPT-004 | An Estella behaviour is a component with data plus `start`, `update` and `destroy`. An entity can have any number of different ones, and code can add and remove them while running. | `E:docs/scripting/overview.mdx`, `E:sdk/src/behavior.ts:87` | partly: attached in the scene file only |
| SCRIPT-005 | The object that such a function gets is used again for the next entity. Keeping it for later gives the data of another entity. | `E:docs/scripting/overview.mdx`, `E:sdk/src/behavior.ts:100` | yes: each script has its own `node` |
| SCRIPT-006 | Built-in data that is read this way is a copy. Changing it does nothing until it is written back. | `E:docs/scripting/overview.mdx` | yes: setting `node.x` works directly |
| SCRIPT-007 | A behaviour runs once per frame by default, and can choose the fixed step instead. | `E:docs/scripting/overview.mdx`, `E:sdk/src/behavior.ts:89` | differs: always the fixed step |

**Easy to get wrong**
- In Estella, `update` can run in one frame for some entities before others have had their `start` (NODE-058).

## Settings of a script in the editor

| # | Spec | Source | Lasse |
|---|---|---|---|
| SCRIPT-008 | A variable can be exported. The editor then shows it, and its value is saved with the scene, separately for each node. | `M:tutorials/scripting/gdscript/gdscript_exports.rst` | yes: every field with a number, text, yes/no or list is a setting |
| SCRIPT-009 | While the object is being made (`_init`) an exported variable still has its default. In `_ready` it has the value from the scene. | `M:tutorials/best_practices/godot_notifications.rst` | yes: the same for the constructor and `ready` |
| SCRIPT-010 | Only values that differ from the default are saved. When the default changes, nodes that never had their own value follow. | `S:scene/resources/packed_scene.cpp:979`, `S:scene/resources/packed_scene.cpp:982` | yes: the file only holds what was set |
| SCRIPT-011 | A number can have a lowest and highest value and a step. The slider can be told to accept values beyond them when typed. | `M:tutorials/scripting/gdscript/gdscript_exports.rst` | no |
| SCRIPT-012 | A number can show a unit, such as `px`, and an angle can be shown in degrees while the script gets radians. | `M:tutorials/scripting/gdscript/gdscript_exports.rst` | no |
| SCRIPT-013 | A setting can be a choice from a list, stored as a number or as text. | `M:tutorials/scripting/gdscript/gdscript_exports.rst` | no |
| SCRIPT-014 | A setting can be a row of boxes to tick, stored as one number with a bit for each. | `M:tutorials/scripting/gdscript/gdscript_exports.rst` | no |
| SCRIPT-015 | A text can be shown as a large field, or as a file or folder to choose, limited to a kind of file. | `M:tutorials/scripting/gdscript/gdscript_exports.rst` | no |
| SCRIPT-016 | A setting can be another node or a resource, limited to certain types. In the script it is the node itself, not its name. | `M:tutorials/scripting/gdscript/gdscript_exports.rst` | no: a name, which the script looks up |
| SCRIPT-017 | A list can have a type for its items, so that the editor shows the right field for each. | `M:tutorials/scripting/gdscript/gdscript_exports.rst` | partly: what is inside a list isn't checked |
| SCRIPT-018 | Settings can be put under headings (category, group, subgroup). Groups can't be put in groups, only subgroups in groups. | `M:tutorials/scripting/gdscript/gdscript_exports.rst` | no |
| SCRIPT-019 | A value can be saved with the scene without being shown (`@export_storage`). | `M:tutorials/scripting/gdscript/gdscript_exports.rst` | no |
| SCRIPT-020 | A script that runs in the editor can show a button that calls one of its functions. | `M:tutorials/scripting/gdscript/gdscript_exports.rst` | no |
| SCRIPT-021 | Estella has the same for behaviours: lowest, highest, step, slider, unit, choices, tick boxes, label, explanation, heading, and a fold for advanced ones. | `E:docs/core-concepts/components.mdx` | no |
| SCRIPT-022 | Without that, the kind of field follows from the default: number, yes/no, text, two numbers for a vector, a colour picker for a colour. | `E:docs/core-concepts/components.mdx` | partly: the kind is known, there is no vector or colour |
| SCRIPT-023 | When a scene has a setting that the script no longer has, or of the wrong type, Estella drops it with a warning and uses the default. | `E:sdk/src/scene/scene.ts:1098`, `E:sdk/src/scene/scene.ts:1101` | differs: refused, with the place and what was expected |
| SCRIPT-024 | A component can be marked so that it is never saved, for values that only matter while playing. | `E:docs/core-concepts/components.mdx` | no: every simple field counts as a setting, also one that is only for the script itself |

**Easy to get wrong**
- Renaming a behaviour in Estella loses its data, because data is kept by name (SCRIPT-038). Renaming a setting in Lasse makes every scene that uses it refuse to open.
- A list as a setting in Lasse is shared by all copies of the scene (SCENE-014).

## Scripts in the editor, reloading and errors

| # | Spec | Source | Lasse |
|---|---|---|---|
| SCRIPT-025 | Scripts don't run in the editor unless they are marked with `@tool`. `Engine.is_editor_hint()` tells such a script where it is. | `M:tutorials/plugins/running_code_in_the_editor.rst`, `C:Engine.is_editor_hint` | no: scripts never run in the editor |
| SCRIPT-026 | A tool script can't call functions or read variables of a script that isn't one. | `M:tutorials/plugins/running_code_in_the_editor.rst` | no |
| SCRIPT-027 | What a tool script changes in the scene is saved with it, and can't be undone. | `M:tutorials/plugins/running_code_in_the_editor.rst` | no |
| SCRIPT-028 | A node can warn in the editor about how it is set up, for example that it needs a shape. | `C:Node._get_configuration_warnings`, `C:Node.update_configuration_warnings` | differs: a fault is an error that stops the scene |
| SCRIPT-029 | Godot can send changes in scripts and scenes from the editor to the running game, each with its own switch. | `M:tutorials/scripting/debug/overview_of_debugging_tools.rst` | no |
| SCRIPT-030 | Changing the source of a script does nothing until `reload` is called. It gives an error code, and can be asked to keep the state (`keep_state`, default false). | `C:Script.reload`, `C:Script.source_code` | no |
| SCRIPT-031 | The editor can show the nodes of the running game, and change their values. | `M:tutorials/scripting/debug/overview_of_debugging_tools.rst` | no |
| SCRIPT-032 | The script editor has breakpoints, step over, step into and continue. Breakpoints are kept when the editor closes. | `M:tutorials/scripting/debug/overview_of_debugging_tools.rst` | yes: in the studio, also backward; not for games made in the editor |
| SCRIPT-033 | Estella's editor finds behaviours by running one file of the project that names them all (`src/components.ts`). It runs apart from the engine and may only declare things. | `E:docs/scripting/script-modules.mdx` | no: scripts are given in code; the editor only knows its own |
| SCRIPT-034 | A behaviour that isn't in that file works in the game but not in the editor. Its data in a scene is kept and shown as unknown. | `E:docs/scripting/script-modules.mdx` | no |
| SCRIPT-035 | Projects can use packages from npm. One that needs Node's own modules fails while building, with an explanation. | `E:docs/scripting/script-modules.mdx` | no |
| SCRIPT-036 | When code changes during play, Estella replaces only the functions and the game goes on where it was. That works while no data changed its shape and no system was added, removed or renamed. Otherwise everything starts again. | `E:docs/scripting/script-modules.mdx`, `E:sdk/src/app/app.ts:570` | no |
| SCRIPT-037 | After any such change, `start` runs again for everything that exists. It must be able to run twice. | `E:docs/scripting/script-modules.mdx`, `E:sdk/src/behavior.ts:91` | no |
| SCRIPT-038 | Names are what counts: a behaviour with a new name is a new behaviour, and the data of the old one is gone. | `E:docs/scripting/script-modules.mdx` | yes: scene files hold scripts by name |
| SCRIPT-039 | In Estella, an error in one system is logged, and the rest of the frame goes on. Entities that come later in the same system miss their turn. | `E:sdk/src/app/app.ts:1945`, `E:sdk/src/app/app.ts:1980` | no: an error in a script skips the rest of that update, every time it happens |
| SCRIPT-040 | A game can decide for each error to go on or to stop the rest of that frame. | `E:sdk/src/app/app.ts:888`, `E:sdk/src/app/app.ts:1987` | no |

**Easy to get wrong**
- A mistake in a tool script can damage the scene that is open, without undo (SCRIPT-027).
- Listeners that are added in `start` are there twice after a hot reload, unless `start` removes the old ones first (SCRIPT-037).

## Scripts and the page around the game

| # | Spec | Source | Lasse |
|---|---|---|---|
| SCRIPT-041 | `JavaScriptBridge.get_interface("name")` gives an object of the page, such as `console`. Its functions and properties can be used as if it were an object of Godot. `create_object` makes a new one. | `C:JavaScriptBridge.get_interface`, `C:JavaScriptBridge.create_object`, `M:tutorials/platform/web/javascript_bridge.rst:21`, `M:tutorials/platform/web/javascript_bridge.rst:34` | yes: scripts are JavaScript themselves |
| SCRIPT-042 | Numbers, text and yes/no are converted. Everything else, also lists and functions, stays an object of JavaScript. | `M:tutorials/platform/web/javascript_bridge.rst:57` | yes: nothing to convert |
| SCRIPT-043 | For the page to call a function of the game, it has to be wrapped with `create_callback`. The game has to keep the result, or the function is never called. | `C:JavaScriptBridge.create_callback`, `M:tutorials/platform/web/javascript_bridge.rst:68` | yes: a plain function will do |
| SCRIPT-044 | Such a function has to take exactly one argument, a list with everything that JavaScript passed. Otherwise it isn't called. | `C:JavaScriptBridge.create_callback`, `M:tutorials/platform/web/javascript_bridge.rst:98` | yes: ordinary arguments |
| SCRIPT-045 | `eval` runs a text as JavaScript and gives back its last value if that is a number, yes/no, text or binary data, and null for anything else. By default its variables don't end up in the page. | `C:JavaScriptBridge.eval`, `M:tutorials/platform/web/javascript_bridge.rst:205`, `M:tutorials/platform/web/javascript_bridge.rst:228`, `M:tutorials/platform/web/javascript_bridge.rst:264` | no: not needed |

## Covered

**Catalogued:** `Node`, `Node2D`, `Marker2D`, `RemoteTransform2D`, the parts of `CanvasItem` on visibility and `top_level`, `SceneTree`, `SceneTreeTimer`, `PackedScene`, `InstancePlaceholder`, `Object`, `Signal`, `Callable`, `Engine`, `Time`, `Timer`, `Resource`, `RefCounted`, `WeakRef`, `ResourceLoader`, `ResourcePreloader`, `MissingNode`, `MissingResource`, `FileAccess`, `ConfigFile`, `JSON`, `Script`, `JavaScriptBridge`, `OS` as far as saving on the web goes; the source of `Object`, `Callable`, the message queue, the main loop and its timing, and the web version's storage and focus; the manual on signals, instancing, scene organisation, notifications, groups, unique names, autoloads, pausing, the scene tree, changing scenes, resources, background loading, saving, data paths, exports, tool scripts, debugging, exporting for the web and `JavaScriptBridge`; Estella's guides on the app, lifecycle, systems, components, plugins and resources, transforms, scripting, events, script modules, timers, saving, scenes, prefabs, streaming, assets and memory, with the matching SDK code.

**Left out:** `MultiplayerAPI` and the network parts of `Node` (networking), `Thread` and process thread groups (threads, not for games in one tab), `ResourceSaver`, `ResourceFormatLoader` and `EditorScript` (tools for engine builders), `ResourceUID` (Godot's own file ids), `ClassDB` (looking up types while running), `Object` translation functions (translating texts), tweens (see `animation.md`), input functions of nodes (an input catalogue), Estella's system sets, run conditions, queries and change detection (plumbing of its own model), its screen pages (a drawing catalogue), side modules and headless apps (hosting and servers), most of its maths helpers (plain maths), far proxies (3D only), procedural chunks (generated worlds), server storage (networking), mini-games, iOS and Android (not a browser); from the page on exporting for the web: sound, full screen, gamepads, clipboard and networking (other catalogues), WebGL versions (drawing), the shell page (settings of the export).

**Gaps:**
- The browser calls the main loop once for each of its frames (`S:platform/web/web_main.cpp:172`), and `max_fps` only skips calls that come too early (`S:platform/web/web_main.cpp:93`). That a hidden tab stands still comes from the manual (TIME-025); what happens after it is read from the main loop, not tried (TIME-027, TIME-028).
- Godot's own page on GDScript wasn't downloaded, so errors in GDScript while running, and `await` on a node that is freed, are missing.
- Estella was read from its guides and the main files. Its WASM core, and how its editor stores prefabs, were not read.
- Nothing was run: all of this comes from reading. The Lasse column comes from reading `packages/`, with changes that weren't committed yet.
