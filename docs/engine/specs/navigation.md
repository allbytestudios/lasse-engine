# Navigation

Finding a way around walls and walking it: areas to walk in, paths, characters that follow them, keeping apart, grids, and what an enemy sees and hears. How to read this: `README.md`.

Prefix: `NAV`.

Lasse has nothing for finding a way yet. Characters slide along walls when they walk straight at something, and that is all. So the last column says `no` nearly everywhere, and names what exists where there is something.

## Which kind to use

| # | Spec | Source | Lasse |
|---|---|---|---|
| NAV-001 | Godot has two separate systems: a **mesh** of areas to walk in (`NavigationRegion2D`, `NavigationAgent2D`), where any place can be a goal, and **points or cells** (`AStar2D`, `AStarGrid2D`), for games on a grid. | `M:tutorials/navigation/navigation_introduction_2d.rst` | no |
| NAV-002 | A mesh is good for large open places, because one polygon can cover what would be thousands of cells. | `M:tutorials/navigation/navigation_introduction_2d.rst` | no |
| NAV-003 | Neither knows about walls or pictures by itself. It only knows the areas or cells it was given. | `M:tutorials/navigation/navigation_using_navigationmeshes.rst` | no |
| NAV-004 | Neither moves anything. The script gets places to go to and moves the character. | `M:tutorials/navigation/navigation_using_navigationagents.rst` | no; `Character.move` can do the walking |
| NAV-005 | Estella has one resource, `Nav`, with one active surface: a grid (`NavGrid`) or a mesh (`NavMesh`). Agents and questions work the same on both. The mesh is baked from 3D shapes, so for a flat game it is the grid. | `E:docs/gameplay/ai/navigation/overview.mdx`, `E:docs/gameplay/ai/navigation/navmesh.mdx` | no |

## Grids: AStarGrid2D

| # | Spec | Source | Lasse |
|---|---|---|---|
| NAV-006 | `region` says which cells exist (default none), `cell_size` (default (1, 1)) and `offset` how cells become places. | `C:AStarGrid2D.region`, `C:AStarGrid2D.cell_size`, `C:AStarGrid2D.offset` | no |
| NAV-007 | After changing one of these, `update()` must be called before asking for a path. `is_dirty()` tells whether it is needed. | `C:AStarGrid2D.update`, `C:AStarGrid2D.is_dirty` | no |
| NAV-008 | `update()` forgets all solid cells and weights. | `C:AStarGrid2D.update` | no |
| NAV-009 | `set_point_solid(id)` closes a cell, `fill_solid_region` a rectangle of them. These don't need `update()`. | `C:AStarGrid2D.set_point_solid`, `C:AStarGrid2D.fill_solid_region` | no |
| NAV-010 | `set_point_weight_scale(id, weight)` makes a cell more expensive to step into (mud) or cheaper (a road): the cost of the step times the weight. | `C:AStarGrid2D.set_point_weight_scale` | no |
| NAV-011 | `get_id_path(from, to)` gives cells, `get_point_path(from, to)` gives places, both with the start and the goal. No way gives an empty list. | `C:AStarGrid2D.get_id_path`, `C:AStarGrid2D.get_point_path` | no |
| NAV-012 | With `allow_partial_path` they give the way to the reachable cell closest to the goal instead. When the goal itself is solid this can take very long. | `C:AStarGrid2D.get_id_path` | no |
| NAV-013 | When the start is solid the path is empty, also when start and goal are the same. | `C:AStarGrid2D.get_id_path` | no |
| NAV-014 | `diagonal_mode`: always (default; passes between two solid corners), never, only when at least one of the two cells beside it is free, or only when both are. | `C:AStarGrid2D.diagonal_mode`, `C:AStarGrid2D` | no |
| NAV-015 | The default lets a character cut the corner of a wall. For something with a size, "only if no obstacles" is right. | `C:AStarGrid2D` | no |
| NAV-016 | The estimate of the rest of the way can be Euclidean (default), Manhattan (for no diagonals), octile or Chebyshev. | `C:AStarGrid2D.default_estimate_heuristic`, `C:AStarGrid2D` | no |
| NAV-017 | `jumping_enabled` (default false) is faster on open grids, but ignores weights. | `C:AStarGrid2D.jumping_enabled` | no |
| NAV-018 | `cell_shape` can be square or one of two diamond layouts, for isometric maps. | `C:AStarGrid2D.cell_shape` | no |
| NAV-019 | `_compute_cost` and `_estimate_cost` can be replaced by a script for own rules. | `C:AStarGrid2D._compute_cost`, `C:AStarGrid2D._estimate_cost` | no |

## Loose points: AStar2D

| # | Spec | Source | Lasse |
|---|---|---|---|
| NAV-020 | `AStar2D` has points with a number (0 or higher), a place and a weight, connected by hand with `connect_points`. For world maps, turn-based boards and waypoints. | `C:AStar2D.add_point`, `C:AStar2D.connect_points` | no |
| NAV-021 | A connection goes both ways unless `bidirectional` is false. | `C:AStar2D.connect_points` | no |
| NAV-022 | `set_point_disabled` closes a point for a while without losing its connections. | `C:AStar2D.set_point_disabled` | no |
| NAV-023 | `get_closest_point` gives the nearest point's number, −1 when there are none, and the lowest number for equal distances. | `C:AStar2D.get_closest_point` | no |
| NAV-024 | Adding a point with a number that exists moves that point. | `C:AStar2D.add_point` | no |

**Easy to get wrong**
- Changing `cell_size` or `region` after marking walls loses the walls (NAV-008).
- Characters clip corners with the default diagonals (NAV-014).

## Areas to walk in

| # | Spec | Source | Lasse |
|---|---|---|---|
| NAV-025 | `NavigationRegion2D` holds a `NavigationPolygon`: the area where a **center** may walk. The size of the character has to be cut off when the area is made. | `C:NavigationRegion2D.navigation_polygon`, `M:tutorials/navigation/navigation_using_navigationmeshes.rst` | no |
| NAV-026 | `enabled` (default true) takes the area out, for example for a broken bridge. | `C:NavigationRegion2D.enabled` | no |
| NAV-027 | Two regions are joined when they share an edge, or have edges that are nearly parallel within 1 pixel (`edge_connection_margin`). **Overlapping isn't enough** and even gets in the way. | `C:NavigationRegion2D`, `C:ProjectSettings.navigation/2d/default_edge_connection_margin`, `M:tutorials/navigation/navigation_connecting_navmesh.rst` | no |
| NAV-028 | `use_edge_connections` (default true) switches off joining by nearness. | `C:NavigationRegion2D.use_edge_connections` | no |
| NAV-029 | `travel_cost` (default 1) multiplies distances in the region. `enter_cost` (default 0) is added on coming in from another one, not when starting in it. Below 0 is an error. | `C:NavigationRegion2D.travel_cost`, `C:NavigationRegion2D.enter_cost`, `S:scene/2d/navigation/navigation_region_2d.cpp:112` | no |
| NAV-030 | Changes to regions, links and layers count only after the next synchronization, about one physics step later, or more, because it runs in the background (`map_use_async_iterations`). | `M:tutorials/navigation/navigation_using_navigationservers.rst`, `C:ProjectSettings.navigation/world/map_use_async_iterations` | no |
| NAV-031 | In `_ready` the map is still empty: every path is empty. Wait for a physics frame, or for the signal `map_changed`. | `M:tutorials/navigation/navigation_using_navigationservers.rst`, `M:tutorials/navigation/navigation_using_navigationagents.rst`, `C:NavigationServer2D.map_changed` | no |
| NAV-032 | Each world has one map by default. Things on different maps don't know about each other. | `M:tutorials/navigation/navigation_using_navigationmaps.rst` | no |
| NAV-033 | Characters of different sizes need a baked area each, on a map of their own. A radius on the agent doesn't change its path. | `M:tutorials/navigation/navigation_different_actor_types.rst`, `C:NavigationAgent2D.radius` | no |
| NAV-034 | Tiles can have their own walkable areas (navigation layers of the `TileSet`), used while `navigation_enabled` is on (default). | `C:TileMapLayer.navigation_enabled`, `C:TileSet.add_navigation_layer` | no |
| NAV-035 | Many small areas, such as one for each tile, are slow and give angular paths. Bake one large area from the tile map instead. | `M:tutorials/navigation/navigation_optimizing_performance.rst` | no |
| NAV-036 | `map_get_closest_point` gives the nearest walkable place, and `region_get_random_point` one at random, for wandering. | `C:NavigationServer2D.map_get_closest_point`, `C:NavigationServer2D.region_get_random_point` | no |

## Making areas from shapes (baking)

| # | Spec | Source | Lasse |
|---|---|---|---|
| NAV-037 | An outline is drawn around the whole area; baking cuts out everything that is in the way and makes polygons from the rest. Without an outline there is nothing. | `C:NavigationPolygon`, `C:NavigationPolygon.add_outline` | no |
| NAV-038 | `bake_navigation_polygon()` does it in the game, in the background by default. `bake_finished` tells when it is done, `is_baking()` whether it is busy. | `C:NavigationRegion2D.bake_navigation_polygon`, `C:NavigationRegion2D.bake_finished`, `C:NavigationRegion2D.is_baking` | no |
| NAV-039 | Reading the shapes from the scene always happens on the main thread, and is the part that makes a game stutter. | `M:tutorials/navigation/navigation_using_navigationmeshes.rst`, `S:scene/2d/navigation/navigation_region_2d.cpp:233` | no |
| NAV-040 | `agent_radius` (default 10) is kept free along every wall. With 0, mistakes in the outlines can't be repaired. | `C:NavigationPolygon.agent_radius` | no |
| NAV-041 | `parsed_geometry_type` (default both): it uses static bodies and tile collisions, pictures made of polygons or meshes, or both. | `C:NavigationPolygon.parsed_geometry_type`, `C:NavigationPolygon` | no |
| NAV-042 | Only static bodies count, with a layer that is in `parsed_collision_mask` (default all). A sprite isn't an obstacle; characters and rigid bodies aren't either. | `C:NavigationPolygon.parsed_collision_mask`, `S:scene/2d/physics/static_body_2d.cpp:104` | no |
| NAV-043 | Circles become outlines of 12 corners. | `S:scene/2d/physics/static_body_2d.cpp:184` | no |
| NAV-044 | `source_geometry_mode` (default: the children of the region). Walls elsewhere in the scene are found only when they are in the group and the mode is set to groups. | `C:NavigationPolygon.source_geometry_mode`, `C:NavigationPolygon.source_geometry_group_name` | no |
| NAV-045 | Shapes inside other shapes of the same kind can turn the area inside out. | `M:tutorials/navigation/navigation_using_navigationmeshes.rst` | no |
| NAV-046 | `cell_size` (default 1) is the raster on which corners are placed. It must be the same as that of the map. | `C:NavigationPolygon.cell_size`, `C:ProjectSettings.navigation/2d/default_cell_size` | no |
| NAV-047 | Large worlds are baked in pieces, with `baking_rect` and a `border_size`, so that the edges fit and `agent_radius` isn't cut off there. | `C:NavigationPolygon.baking_rect`, `C:NavigationPolygon.border_size`, `M:tutorials/navigation/navigation_using_navigationmeshes.rst` | no |
| NAV-048 | Polygons can also be given by hand: `vertices` and `add_polygon`, without baking. They must have no dents. | `C:NavigationPolygon.add_polygon`, `C:NavigationPolygon.set_vertices`, `C:NavigationPolygon` | no |

**Easy to get wrong**
- A path along a wall that the character can't follow: `agent_radius` is smaller than its shape (NAV-040).
- Two areas that overlap a bit and still aren't joined (NAV-027).
- Asking for a path in `_ready` (NAV-031).
- Walls outside the region's children aren't cut out (NAV-044).

## Paths

| # | Spec | Source | Lasse |
|---|---|---|---|
| NAV-049 | `NavigationServer2D.map_get_path(map, from, to, optimize, navigation_layers)` gives a list of places at once, without a node. | `C:NavigationServer2D.map_get_path`, `M:tutorials/navigation/navigation_using_navigationpaths.rst` | no |
| NAV-050 | The first is the walkable place nearest to the start, the last the one nearest to the goal. | `M:tutorials/navigation/navigation_using_navigationpaths.rst` | no |
| NAV-051 | A goal that can't be reached gives a path to the closest place, not an empty list. To know, compare the last place with the goal. | `M:tutorials/navigation/navigation_using_navigationpaths.rst` | no |
| NAV-052 | With `optimize` (corridor funnel) the path goes tightly around corners. Without it, it goes through the middle of each edge, which suits grids. | `M:tutorials/navigation/navigation_using_navigationpaths.rst`, `C:NavigationPathQueryParameters2D.path_postprocessing` | no |
| NAV-053 | `simplify_path` (default false) with `simplify_epsilon` leaves out points that hardly matter. | `C:NavigationPathQueryParameters2D.simplify_path`, `C:NavigationPathQueryParameters2D.simplify_epsilon` | no |
| NAV-054 | The search stops after 4096 polygons (`path_search_max_polygons`) and then gives the way to the closest place found so far. | `C:NavigationPathQueryParameters2D.path_search_max_polygons` | no |
| NAV-055 | A path can be cut off by length (`path_return_max_length`) or by distance from the start (`path_return_max_radius`), 0 = no limit. | `C:NavigationPathQueryParameters2D.path_return_max_length`, `C:NavigationPathQueryParameters2D.path_return_max_radius` | no |
| NAV-056 | Regions can be left out or be the only ones allowed (`excluded_regions`, `included_regions`). A region in both is left out. | `C:NavigationPathQueryParameters2D.excluded_regions`, `C:NavigationPathQueryParameters2D.included_regions` | no |
| NAV-057 | A goal that can't be reached costs the most, because everything is searched. | `M:tutorials/navigation/navigation_optimizing_performance.rst` | no |

## Layers

| # | Spec | Source | Lasse |
|---|---|---|---|
| NAV-058 | A region or link is used in a path when one of its `navigation_layers` (default layer 1) is among those of the question or the agent. There are 32, with names in the project settings. | `C:NavigationRegion2D.navigation_layers`, `C:NavigationAgent2D.navigation_layers`, `M:tutorials/navigation/navigation_using_navigationlayers.rst` | no |
| NAV-059 | For doors, keys and animals that may swim: change the layers of the **agent**. That is cheaper than switching regions, and counts from the next path. | `M:tutorials/navigation/navigation_using_navigationlayers.rst` | no |
| NAV-060 | Changing them on an agent that is under way makes a new path. | `S:scene/2d/navigation/navigation_agent_2d.cpp:419` | no |
| NAV-061 | These layers have nothing to do with the physics layers. | `M:tutorials/navigation/navigation_using_navigationlayers.rst` | no |

## Links

| # | Spec | Source | Lasse |
|---|---|---|---|
| NAV-062 | `NavigationLink2D` joins two places over a gap: a jump, a ladder, a teleporter. Each end joins the nearest polygon within 4 pixels (`default_link_connection_radius`); without one, the link does nothing. | `C:NavigationLink2D`, `C:ProjectSettings.navigation/2d/default_link_connection_radius`, `M:tutorials/navigation/navigation_using_navigationlinks.rst` | no |
| NAV-063 | It goes both ways unless `bidirectional` is false; then only from `start_position` to `end_position`. | `C:NavigationLink2D.bidirectional` | no |
| NAV-064 | It has `enabled`, `navigation_layers`, `enter_cost` (0) and `travel_cost` (1) as regions have. | `C:NavigationLink2D.enter_cost`, `C:NavigationLink2D.travel_cost`, `C:NavigationLink2D.enabled` | no |
| NAV-065 | It doesn't make anyone jump. Without a script the character just walks straight on, over the pit. | `M:tutorials/navigation/navigation_using_navigationlinks.rst` | no |
| NAV-066 | The agent tells with `link_reached`, with where it goes in and where it comes out. | `C:NavigationAgent2D.link_reached`, `S:scene/2d/navigation/navigation_agent_2d.cpp:909` | no |

## Following a path: NavigationAgent2D

| # | Spec | Source | Lasse |
|---|---|---|---|
| NAV-067 | It is a child of the character. Setting `target_position` starts. Then, in each physics step: stop if `is_navigation_finished()`, else ask `get_next_path_position()` and move there. | `C:NavigationAgent2D.target_position`, `C:NavigationAgent2D.get_next_path_position`, `M:tutorials/navigation/navigation_using_navigationagents.rst` | no |
| NAV-068 | `get_next_path_position()` isn't only a question: it is what moves on to the next point, finds new paths and gives the signals. Call it once in each step, and not after the end. | `C:NavigationAgent2D.get_next_path_position`, `S:scene/2d/navigation/navigation_agent_2d.cpp:732` | no |
| NAV-069 | Setting the target only marks it. The path is made at the next question. | `S:scene/2d/navigation/navigation_agent_2d.cpp:641`, `S:scene/2d/navigation/navigation_agent_2d.cpp:831` | no |
| NAV-070 | Setting it again makes a new path, also when it is the same place. Doing it in each frame is slow and can make the character shake. | `S:scene/2d/navigation/navigation_agent_2d.cpp:642`, `M:tutorials/navigation/navigation_optimizing_performance.rst` | no |
| NAV-071 | To follow the player: set a new target only when the player is far enough from the last one, and not for all enemies in the same frame. | `M:tutorials/navigation/navigation_optimizing_performance.rst` | no |
| NAV-072 | A point counts as reached closer than `path_desired_distance` (20 pixels), the target closer than `target_desired_distance` (10 pixels). | `C:NavigationAgent2D.path_desired_distance`, `C:NavigationAgent2D.target_desired_distance`, `S:scene/2d/navigation/navigation_agent_2d.cpp:846` | no |
| NAV-073 | Too small for the speed: it runs past the point and comes back again and again. Too large: it cuts corners and leaves the area. | `C:NavigationAgent2D.path_desired_distance` | no |
| NAV-074 | Several points can be passed in one step; each gives its own signal. | `S:scene/2d/navigation/navigation_agent_2d.cpp:819` | no |
| NAV-075 | A new path is made by itself when the map changes, when there is no path, or when it is 100 pixels (`path_max_distance`) or more from its line, for example after a push. `path_changed` tells. | `C:NavigationAgent2D.path_max_distance`, `C:NavigationAgent2D.path_changed`, `S:scene/2d/navigation/navigation_agent_2d.cpp:747`, `S:scene/2d/navigation/navigation_agent_2d.cpp:759` | no |
| NAV-076 | At the goal: `waypoint_reached` (when also near a point), then `target_reached`, then `navigation_finished`. Each of the last two comes once for each path. | `S:scene/2d/navigation/navigation_agent_2d.cpp:798`, `C:NavigationAgent2D.navigation_finished` | no |
| NAV-077 | When the goal can't be reached, `target_reached` never comes; `navigation_finished` comes at the last point. | `C:NavigationAgent2D.navigation_finished`, `S:scene/2d/navigation/navigation_agent_2d.cpp:807` | no |
| NAV-078 | `is_target_reachable()` compares the end of the path with the target, so it needs a path first and costs as much. | `S:scene/2d/navigation/navigation_agent_2d.cpp:682`, `M:tutorials/navigation/navigation_optimizing_performance.rst` | no |
| NAV-079 | Before a target is set, `is_navigation_finished()` is true. | `S:scene/2d/navigation/navigation_agent_2d.h:96` | no |
| NAV-080 | Without a path, `get_next_path_position()` gives the character's own place, so it stands still. `get_final_position()` gives (0, 0). | `S:scene/2d/navigation/navigation_agent_2d.cpp:661`, `S:scene/2d/navigation/navigation_agent_2d.cpp:698` | no |
| NAV-081 | Asking for the next position inside one of the agent's own signals can go around without end. Defer it. | `C:NavigationAgent2D` | no |
| NAV-082 | The parent has to be a `Node2D`; the editor warns otherwise. | `S:scene/2d/navigation/navigation_agent_2d.cpp:725` | no |
| NAV-083 | `waypoint_reached` tells what kind of place it was only while `path_metadata_flags` has it (default all). Switched off, `link_reached` doesn't come at all. | `C:NavigationAgent2D.path_metadata_flags`, `S:scene/2d/navigation/navigation_agent_2d.cpp:867`, `S:scene/2d/navigation/navigation_agent_2d.cpp:909` | no |

**Easy to get wrong**
- Waiting for `target_reached` with a goal inside a wall waits forever (NAV-077); use `navigation_finished`.
- A character with a path that slides along walls: walls and areas are separate (NAV-003), so `agent_radius` must fit.
- Forgetting to call `get_next_path_position()`: nothing happens, also no signals (NAV-068).

## Keeping apart (avoidance)

| # | Spec | Source | Lasse |
|---|---|---|---|
| NAV-084 | With `avoidance_enabled` (default false) the agent gets the wanted `velocity` and answers with a safe one in `velocity_computed`; the script moves with that. | `C:NavigationAgent2D.avoidance_enabled`, `C:NavigationAgent2D.velocity_computed` | no |
| NAV-085 | It only knows other agents and obstacles that take part, as circles. It knows no walls and no areas, so it can push someone into a wall. | `M:tutorials/navigation/navigation_using_navigationagents.rst` | no; characters pass through each other |
| NAV-086 | The agent needs a `target_position`, also when it is used only for this. Without one the answer is always zero. | `M:tutorials/navigation/navigation_using_navigationagents.rst`, `S:scene/2d/navigation/navigation_agent_2d.cpp:298` | no |
| NAV-087 | Defaults: `radius` 10, `max_speed` 100 pixels per second, `neighbor_distance` 500, `max_neighbors` 10. | `C:NavigationAgent2D.radius`, `C:NavigationAgent2D.max_speed`, `C:NavigationAgent2D.neighbor_distance`, `C:NavigationAgent2D.max_neighbors` | no |
| NAV-088 | A character that is faster than `max_speed` is slowed down by it, because the answer never exceeds it. | `C:NavigationAgent2D.max_speed`, `M:tutorials/navigation/navigation_using_navigationagents.rst` | no |
| NAV-089 | `time_horizon_agents` (1 s) and `time_horizon_obstacles` (0 s) say how far it looks ahead. More means that it turns away earlier and is slower. | `C:NavigationAgent2D.time_horizon_agents`, `C:NavigationAgent2D.time_horizon_obstacles` | no |
| NAV-090 | `avoidance_layers` and `avoidance_mask` (both layer 1) decide who avoids whom, in one direction. | `C:NavigationAgent2D.avoidance_layers`, `C:NavigationAgent2D.avoidance_mask` | no |
| NAV-091 | `avoidance_priority` (0 to 1, default 1): it doesn't step aside for agents with a lower one. | `C:NavigationAgent2D.avoidance_priority`, `S:scene/2d/navigation/navigation_agent_2d.cpp:986` | no |
| NAV-092 | Two that walk exactly toward each other can get stuck, because neither knows which side to take. | `M:tutorials/navigation/navigation_using_navigationagents.rst` | no |
| NAV-093 | After moving an agent to another place at once, use `set_velocity_forced` in the same frame. Using it often makes agents stick. | `C:NavigationAgent2D.set_velocity_forced` | no |
| NAV-094 | While the game is paused for the parent, the agent is left out of the calculation. | `S:scene/2d/navigation/navigation_agent_2d.cpp:277` | no |

## Obstacles

| # | Spec | Source | Lasse |
|---|---|---|---|
| NAV-095 | `NavigationObstacle2D` does two separate things: it changes how agents keep apart (`avoidance_enabled`, default true) and, if switched on, it cuts a hole when baking (`affect_navigation_mesh`, default false). | `C:NavigationObstacle2D.avoidance_enabled`, `C:NavigationObstacle2D.affect_navigation_mesh` | no |
| NAV-096 | By itself it doesn't change any path: paths still go straight through it. | `M:tutorials/navigation/navigation_introduction_2d.rst` | no |
| NAV-097 | With a `radius` (default 0) it is something that moves: agents make room for it. Its `velocity` helps them to see it coming. | `C:NavigationObstacle2D.radius`, `C:NavigationObstacle2D.velocity` | no |
| NAV-098 | With `vertices` it is a fixed border. It shouldn't move in each frame, and someone who is in it when it appears can get stuck. | `C:NavigationObstacle2D.vertices`, `M:tutorials/navigation/navigation_using_navigationobstacles.rst` | no |
| NAV-099 | The direction of the corners matters: clockwise pushes agents **in**, the other way round pushes them out. | `C:NavigationObstacle2D.vertices` | no |
| NAV-100 | `carve_navigation_mesh` (default false) cuts exactly its shape, without adding `agent_radius`. | `C:NavigationObstacle2D.carve_navigation_mesh` | no |
| NAV-101 | The radius grows with the largest scale of the node. A scale of 0 or below isn't supported. | `S:scene/2d/navigation/navigation_obstacle_2d.cpp:255`, `S:scene/2d/navigation/navigation_obstacle_2d.cpp:332` | no |

**Easy to get wrong**
- Putting an obstacle on a closed door and expecting paths around it (NAV-096).
- An agent that doesn't move at all with avoidance on: no target (NAV-086), or the signal isn't connected (NAV-084).

## Estella: grids

| # | Spec | Source | Lasse |
|---|---|---|---|
| NAV-102 | `NavGrid` has `width`, `height`, `cellSize` and `origin`, which is the **center** of cell (0, 0). All cells are open unless a `walkable` list is given. | `E:docs/gameplay/ai/navigation/overview.mdx`, `E:sdk/src/ai/nav/NavGrid.ts:84` | no |
| NAV-103 | `navGridFromTilemapLayer` makes one from a tile map: with the numbers of the tiles that block, or a function. With neither, every tile that isn't empty blocks. | `E:docs/gameplay/ai/advanced.mdx` | no |
| NAV-104 | A diagonal step needs both cells beside it to be free, so corners are never cut. | `E:sdk/src/ai/nav/pathfind.ts:7`, `E:sdk/src/ai/nav/pathfind.ts:111` | no |
| NAV-105 | A start or goal in a closed cell moves to the nearest open one, up to 8 cells away. | `E:sdk/src/ai/nav/pathfind.ts:49`, `E:sdk/src/ai/nav/pathfind.ts:192` | no |
| NAV-106 | `setCost` makes a cell dearer or cheaper; 1 is normal and 0 or less counts as 1. A cost never closes a cell. | `E:sdk/src/ai/nav/NavGrid.ts:154`, `E:sdk/src/ai/nav/NavGrid.ts:148` | no |
| NAV-107 | The size of the body counts: cells too close to a wall are left out (radius ÷ cell size + 0.5, rounded up). | `E:sdk/src/ai/nav/NavGrid.ts:216` | no |
| NAV-108 | Points in the middle of a straight stretch are left out, also slantwise over open cells, but never across cells with another cost. | `E:sdk/src/ai/nav/pathfind.ts:144`, `E:sdk/src/ai/nav/pathfind.ts:157` | no |
| NAV-109 | `setObstructed` closes a cell for a while without changing the map itself, so an opened door gives back just what was there. | `E:sdk/src/ai/nav/NavGrid.ts:126` | no |
| NAV-110 | `FlowField` works out the way to a goal once for all cells: for a crowd with the same goal. `update(maxMs)` spreads the work over frames, and a changed cell repairs only its surroundings. | `E:docs/gameplay/ai/navigation/overview.mdx` | no |
| NAV-111 | With `breach` a flow field may lead through walls at a price, for enemies that break them down. | `E:docs/gameplay/ai/navigation/overview.mdx` | no |

## Estella: agents and questions

| # | Spec | Source | Lasse |
|---|---|---|---|
| NAV-112 | `NavAgent` **moves the entity itself**. `setNavDestination` starts it and may be called in each frame; `stopNavAgent` stops it. `speed` 120, `arriveRadius` 6. | `E:docs/gameplay/ai/navigation/agents.mdx`, `E:sdk/src/ai/nav/NavAgent.ts:35`, `E:sdk/src/ai/nav/NavAgent.ts:64` | no |
| NAV-113 | It isn't stopped by 2D colliders on the way: it moves along the path by changing its place. Only with a 3D character does it steer one. | `E:docs/gameplay/ai/navigation/agents.mdx` | no |
| NAV-114 | It makes a new path every 0.5 s (`repathInterval`), and when the goal or the grid changes or it is stuck. | `E:sdk/src/ai/nav/NavAgent.ts:39`, `E:docs/gameplay/ai/navigation/agents.mdx` | no |
| NAV-115 | When there is only a way to nearby, it goes there and **waits**: `arrived` stays false, and it goes on when a door opens. | `E:docs/gameplay/ai/navigation/agents.mdx`, `E:sdk/src/ai/nav/NavPlugin.ts:250` | no |
| NAV-116 | Paths are made in a queue: at most 16 each frame and about 2 ms, so many at once don't make the game stutter. | `E:docs/gameplay/ai/navigation/agents.mdx` | no |
| NAV-117 | With a `radius` above 0 (default 0) agents keep apart, looking 1.6 s ahead. Each does half, both keep right, and a step into a closed cell is refused. | `E:docs/gameplay/ai/navigation/agents.mdx`, `E:sdk/src/ai/nav/NavPlugin.ts:358`, `E:sdk/src/ai/nav/avoidance.ts:46`, `E:sdk/src/ai/nav/avoidance.ts:25` | no |
| NAV-118 | `findWorldPath` gives a path as far as possible, or nothing (`null`) when the start isn't on the surface. | `E:docs/gameplay/ai/navigation/route-queries.mdx` | no |
| NAV-119 | `queryWorldPath` also says how it went: complete, partial or unavailable, with a reason such as "disconnected" or "too narrow for this body". | `E:docs/gameplay/ai/navigation/route-queries.mdx`, `E:sdk/src/ai/nav/NavGrid.ts:247` | no |
| NAV-120 | `isNavigable(point, { radius })` tells whether a body can stand there. | `E:sdk/src/ai/nav/NavGrid.ts:221` | no |
| NAV-121 | `NavObstacle` closes cells in a box while `enabled` is on; on a grid it counts from the next update. `NavArea` makes a box dearer (`cost` 3) without closing it. `NavLink` joins two places on a mesh, not on a grid. | `E:docs/gameplay/ai/navigation/navmesh.mdx` | no |
| NAV-122 | A new surface can be loaded in the background (`beginSurfaceUpdate`, `commit`, `cancel`). Until then agents keep their goals and stand still. | `E:docs/gameplay/ai/navigation/overview.mdx` | no |
| NAV-123 | In the editor, "Inspect current route" on an agent shows why it has no complete way. An overlay draws walkable places and borders. | `E:docs/gameplay/ai/navigation/route-queries.mdx`, `E:docs/gameplay/ai/navigation/navmesh.mdx` | no |

## Seeing and hearing (Estella)

Godot has nothing for this. There it is made from an area for the distance and a ray for walls (`areas.md`, and `QUERY` in `collision.md`).

| # | Spec | Source | Lasse |
|---|---|---|---|
| NAV-124 | A `Perceiver` sees the nearest `PerceptionTarget` that is within `range` (220), in its field of view (`fovDegrees`, 360 = all around) and not behind a wall. | `E:docs/gameplay/ai/perception.mdx`, `E:sdk/src/ai/perception/PerceptionPlugin.ts:71` | no: an area around the enemy gives only the distance |
| NAV-125 | The answer is written to `Perception` on the same entity in each frame, before the game's own systems run: `visible`, `distance`, place and direction. | `E:docs/gameplay/ai/perception.mdx`, `E:sdk/src/ai/perception/PerceptionPlugin.ts:96` | no |
| NAV-126 | When it no longer sees anything, place and distance become 0. The last seen place must be kept by the game. | `E:sdk/src/ai/perception/PerceptionPlugin.ts:102` | no |
| NAV-127 | The limits count as inside: exactly at `range`, or exactly on the edge of the cone, is seen. Two at the same place see each other. | `E:sdk/src/ai/perception/sense.ts:56`, `E:sdk/src/ai/perception/sense.ts:59`, `E:sdk/src/ai/perception/sense.ts:65` | no |
| NAV-128 | The cone points along the entity's own right side (`facingAxis` 'x') and turns with it. | `E:sdk/src/ai/perception/sense.ts:27`, `E:docs/gameplay/ai/perception.mdx` | no |
| NAV-129 | Any collider between the two blocks sight, except their own. The last 2% of the line doesn't count. In 2D no layers can be chosen for it (`losLayers` is for 3D only). | `E:sdk/src/ai/perception/PerceptionPlugin.ts:120`, `E:docs/gameplay/ai/perception.mdx` | no |
| NAV-130 | Sight goes from center to center: someone whose middle is behind a wall isn't seen, also when an arm sticks out. | `E:sdk/src/ai/perception/PerceptionPlugin.ts:50`, `E:sdk/src/ai/perception/PerceptionPlugin.ts:113` | no |
| NAV-131 | Without a physics world only range and cone count. | `E:docs/gameplay/ai/perception.mdx` | no |
| NAV-132 | It never sees itself, and never more than one target: the nearest. | `E:sdk/src/ai/perception/PerceptionPlugin.ts:72`, `E:sdk/src/ai/perception/PerceptionPlugin.ts:75` | no |
| NAV-133 | A `Noise` has a place, a `loudness` (1) and a `source`. It is heard within `hearingRange` × loudness, also through walls. `hearingRange` is 0 by default, which is deaf. | `E:docs/gameplay/ai/perception.mdx`, `E:sdk/src/ai/perception/PerceptionPlugin.ts:88` | no |
| NAV-134 | Of several noises the nearest counts, not the loudest. The one who makes it doesn't hear it. | `E:sdk/src/ai/perception/PerceptionPlugin.ts:86`, `E:sdk/src/ai/perception/PerceptionPlugin.ts:88` | no |
| NAV-135 | `heard` is true for one frame. The place stays, and `sinceHeard` counts the seconds (−1 = never). | `E:sdk/src/ai/perception/PerceptionPlugin.ts:92` | no |
| NAV-136 | A noise is heard one frame after it was made. | `E:docs/gameplay/ai/perception.mdx` | no |

**Godot and Estella differ**
- Godot only gives the next place (NAV-004); Estella's agent walks by itself (NAV-112).
- Godot cuts corners on grids by default (NAV-014); Estella never does (NAV-104).
- The size of a character is fixed when baking in Godot (NAV-033); on Estella's grid it is given with each question (NAV-107).
- An unreachable goal: in Godot the agent ends there (NAV-077), in Estella it waits for the way to open (NAV-115).
- Two that meet head-on can get stuck in Godot; Estella has a fixed side (NAV-117). Estella's agents also don't step into walls, Godot's can (NAV-085).
- Godot's paths tell nothing about why (NAV-051); Estella gives a reason (NAV-119).

## Covered

Catalogued: `AStarGrid2D`, `AStar2D`, `NavigationRegion2D`, `NavigationPolygon`, `NavigationAgent2D`, `NavigationLink2D`, `NavigationObstacle2D`, `NavigationPathQueryParameters2D`, `NavigationServer2D` (what games use of it), the manual's 2D navigation pages; Estella's `Nav`, `NavGrid`, `FlowField`, `NavAgent`, `NavLink`, `NavArea`, `NavObstacle`, route questions and perception.

Left out: `NavigationServer3D` and other 3D classes (3D only), Estella's `NavVolume`, `NavMesh` baking and streamed tiles (need 3D shapes), `NavigationMeshSourceGeometryData2D` details (low-level data), threads and debug colors (fine tuning), `NavigationPathQueryResult2D` fields (same data as paths), Estella's behavior trees and state machines (not navigation).

Not reached: the code of Godot's navigation server isn't in the sources, so the search itself, baking, synchronization and the avoidance formula come from the class reference and the manual only. Estella's own pages disagree on `findPath` with a goal that can't be reached: one page says it gives nothing, the code gives the way to the nearest reachable cell; this file follows the code. Nothing was run: all specs come from reading.
