# Tiles

Levels painted on a grid from a set of small pictures, with walls, walkable ground and shadows that come with the tiles. How to read this: `README.md`.

Prefix: `TILE`.

Lasse has no tilemaps yet. "no" below means just that. Where something that exists already comes close, it is named.

## The map

| # | Spec | Source | Lasse |
|---|---|---|---|
| TILE-001 | A `TileMapLayer` is one grid of tiles. A cell holds one tile or nothing. For ground, walls and decoration on top of each other you use several layers. | `C:TileMapLayer`, `M:tutorials/2d/using_tilemaps.rst` | no |
| TILE-002 | The older `TileMap` with several layers in one node still works, and is deprecated. The editor can turn it into separate layers. | `C:TileMap` | no |
| TILE-003 | The tiles come from a `TileSet`, a file that several layers and levels can share. A layer without one draws nothing and has no walls. | `C:TileMapLayer.tile_set`, `S:scene/2d/tile_map_layer.cpp:224`, `S:scene/2d/tile_map_layer.cpp:755` | no: sheets are shared in this way |
| TILE-004 | A cell says which tile it has with three numbers: the source in the set, the column and row in the picture, and the variant. An empty cell has −1, (−1, −1) and −1. | `C:TileMapLayer.set_cell`, `S:scene/2d/tile_map_layer.cpp:2777-2790` | no |
| TILE-005 | `set_cell` with one of the three left at "nothing" empties the whole cell. With only a source given, the column and row are missing, so the cell is emptied too. | `S:scene/2d/tile_map_layer.cpp:2786-2791`, `C:TileMapLayer.set_cell` | no |
| TILE-006 | Setting the tile that is already there does nothing and costs nothing. | `S:scene/2d/tile_map_layer.cpp:2803-2805` | no |
| TILE-007 | Changes take effect together at the end of the frame: pictures, walls, paths and scenes. The cell itself can be read at once. | `C:TileMapLayer`, `S:scene/2d/tile_map_layer.cpp:2033-2042` | no |
| TILE-008 | `update_internals` does it right away, for example to test for walls just after making a level. | `C:TileMapLayer.update_internals` | no |
| TILE-009 | An update goes in a fixed order: tiles changed by scripts, own additions (`_update_cells`), drawing, walls, paths, scenes. | `S:scene/2d/tile_map_layer.cpp:2054-2074` | no |
| TILE-010 | Only filled cells take memory. There is no width or height to set, and cells can have negative numbers. | `S:scene/2d/tile_map_layer.cpp:2793-2801`, `S:scene/2d/tile_map_layer.cpp:2094-2096` | no |
| TILE-011 | In a saved file, columns and rows go from −32,768 to 32,767. Tiles beyond that end up at the other side, without a warning. | `C:TileMapLayer`, `S:scene/2d/tile_map_layer.cpp:3282-3284` | no |
| TILE-012 | A saved cell takes 12 bytes. Empty cells take none. | `S:scene/2d/tile_map_layer.cpp:3260-3292` | no |
| TILE-013 | Data that is too short or of a newer version gives an error. With a newer version the map stays as it was; with missing bytes, the cells before the break are kept. | `S:scene/2d/tile_map_layer.cpp:3230-3255` | no |
| TILE-014 | `enabled` false (default true) turns a layer off completely: drawing, walls, paths and scenes. | `C:TileMapLayer.enabled` | no |
| TILE-015 | A hidden layer (`visible` false) isn't drawn and casts no shadows, but its walls still work and its scenes stay. | `S:scene/2d/tile_map_layer.cpp:224`, `S:scene/2d/tile_map_layer.cpp:460`, `S:scene/2d/tile_map_layer.cpp:755`, `S:scene/2d/tile_map_layer.cpp:1571` | no: hidden nodes also still block |
| TILE-016 | The signal `changed` comes for each change of a property, the set or cells, so possibly very often. Don't do much work in it. | `C:TileMapLayer.changed` | no |

**Easy to get wrong**
- TILE-005: `set_cell(place, 0)` looks as if it places the first tile. It erases.
- TILE-007: a tile placed in this step doesn't block until the next.
- TILE-015: hiding a secret wall doesn't open the way.

## Asking the map

| # | Spec | Source | Lasse |
|---|---|---|---|
| TILE-017 | `get_used_cells` lists the filled cells, in no promised order. `get_used_cells_by_id` lists only those of a source, a tile or a variant. | `C:TileMapLayer.get_used_cells`, `S:scene/2d/tile_map_layer.cpp:2896-2925` | no |
| TILE-018 | `get_used_rect` is the smallest rectangle around all filled cells, in cells. Use it for the limits of the camera, times the size of a tile. | `S:scene/2d/tile_map_layer.cpp:2928-2954` | partly: a room has a size of its own |
| TILE-019 | `get_cell_tile_data` gives what the set knows about the tile in a cell. For an empty cell and for a scene tile it is `null`. | `C:TileMapLayer.get_cell_tile_data`, `S:scene/2d/tile_map_layer.cpp:2882-2893` | no |
| TILE-020 | Own data: the set gets layers with a name and a type (such as `damage`, a number), and each tile a value. A script reads it with `get_custom_data("damage")`. | `C:TileData.get_custom_data`, `C:TileSet.add_custom_data_layer`, `M:tutorials/2d/using_tilesets.rst` | no |
| TILE-021 | This data belongs to the tile in the set, not to the cell. Changing it changes all cells with that tile. For one that differs, make a variant. | `M:tutorials/2d/using_tilesets.rst` | no |
| TILE-022 | Two layers of data can't have the same name: an error. | `C:TileSet.set_custom_data_layer_name` | no |
| TILE-023 | `map_to_local` gives the middle of a cell, not its corner, in the layer's own coordinates. For 16 × 16 tiles, cell (0, 0) has its middle at (8, 8). | `C:TileMapLayer.map_to_local`, `S:scene/2d/tile_map_layer.cpp:3149-3152`, `S:scene/resources/2d/tile_set.cpp:1540-1610` | no |
| TILE-024 | `local_to_map` gives the cell at a place, in the layer's own coordinates. Turn a place in the world into those first, or a moved layer gives the wrong cell. | `C:TileMapLayer.local_to_map` | no |
| TILE-025 | `get_surrounding_cells` gives the cells that share a side: 4 for squares, 6 for hexagons. Diagonal ones aren't included. | `C:TileMapLayer.get_surrounding_cells` | no |
| TILE-026 | The cell under the mouse is `local_to_map(get_local_mouse_position())`. | `C:TileMapLayer.get_cell_tile_data` | no |

**Easy to get wrong**
- TILE-023: putting a sprite at `cell × size` places it half a tile off.
- TILE-024: works in the first level, and fails when the map is moved or scaled.

## The shape of the grid

| # | Spec | Source | Lasse |
|---|---|---|---|
| TILE-027 | Tiles can be rectangles (default), diamonds (isometric), rectangles with every other row shifted by half, or hexagons. | `C:TileSet.tile_shape` | no |
| TILE-028 | `tile_size` is 16 × 16 by default. For other shapes it is the rectangle around the tile. | `C:TileSet.tile_size` | no |
| TILE-029 | Rows lie half a tile apart for diamonds and three quarters for hexagons. | `S:scene/resources/2d/tile_set.cpp:1592-1610` | no |
| TILE-030 | For the shifted shapes there are six ways to number the cells, and the shift can go by row (default) or by column. | `C:TileSet.tile_layout`, `C:TileSet.tile_offset_axis`, `S:scene/resources/2d/tile_set.cpp:1544-1590` | no |
| TILE-031 | A diamond map needs y-sort on all its layers and on their parent, or high tiles cover the wrong things. | `C:TileSet.TILE_SHAPE_ISOMETRIC` | no |

## The set: pictures

| # | Spec | Source | Lasse |
|---|---|---|---|
| TILE-032 | A `TileSetAtlasSource` divides a picture in cells of `texture_region_size` (16 × 16), with `margins` around and `separation` between them (0). | `C:TileSetAtlasSource.texture_region_size`, `C:TileSetAtlasSource.margins`, `C:TileSetAtlasSource.separation` | partly: sheets have a grid with margin and gap |
| TILE-033 | The region of a tile must be at least the tile size of the set. It may be larger, for a tree that sticks out of its cell. | `C:TileSetAtlasSource.texture_region_size`, `M:tutorials/2d/using_tilesets.rst` | no |
| TILE-034 | A cell of the picture is only a tile after it is made one. The editor can do that for all cells that aren't fully transparent. | `C:TileSetAtlasSource.create_tile`, `M:tutorials/2d/using_tilesets.rst` | differs: every cell of a sheet can be used |
| TILE-035 | A tile may cover several cells of the picture. Tiles in the picture can't overlap, and must lie inside it: an error otherwise. On the map it fills one cell. | `C:TileSetAtlasSource`, `S:scene/resources/2d/tile_set.cpp:4979-4985` | no |
| TILE-036 | `use_texture_padding` (default true) makes a copy of the picture with one pixel around each tile, so no thin lines show between tiles. | `C:TileSetAtlasSource.use_texture_padding` | no: no such lines are prevented for sheets |
| TILE-037 | `texture_origin` (0, 0) moves the picture in its cell, for example to let a tree stand on the lower edge. The cell itself doesn't move, nor its walls. | `C:TileData.texture_origin`, `S:scene/2d/tile_map_layer.cpp:2763-2771` | partly: `feet` of a sheet |
| TILE-038 | `uv_clipping` (default false) keeps what is drawn inside the tile's own part of the picture. | `C:TileSet.uv_clipping` | no |
| TILE-039 | A set can have several pictures. Each has its own number, that doesn't change when others are removed. | `C:TileSet.add_source`, `C:TileSet.get_source_id` | no |
| TILE-040 | A source belongs to one set. Adding it to another removes it from the first. | `C:TileSet.add_source` | no |
| TILE-041 | Changing the picture, margins or size of the grid can throw tiles away that no longer fit, with everything set on them. | `C:TileSetAtlasSource.get_tiles_to_be_removed_on_change`, `M:tutorials/2d/using_tilesets.rst` | no |
| TILE-042 | A set can say "old tile A is now B" (a proxy), so that levels keep working after pictures are merged. It is only used for tiles that no longer exist, and the editor can replace them for good. | `C:TileSet.map_tile_proxy`, `S:scene/resources/2d/tile_set.cpp:1279-1308`, `M:tutorials/2d/using_tilesets.rst` | no |
| TILE-043 | The most exact proxy wins: first for a variant, then for a tile, then for a whole source. | `S:scene/resources/2d/tile_set.cpp:1290-1306` | no |
| TILE-044 | A cell whose tile no longer exists keeps its numbers. In the game it draws nothing; the editor shows a mark. When the tile comes back, so does the picture. | `M:tutorials/2d/using_tilemaps.rst`, `S:scene/2d/tile_map_layer.cpp:542`, `S:scene/2d/tile_map_layer.cpp:589-601` | differs: an unknown sheet or cell is an error |
| TILE-045 | `fix_invalid_tiles` empties all cells of that kind. | `C:TileMapLayer.fix_invalid_tiles`, `S:scene/2d/tile_map_layer.cpp:2826-2838` | no |

## Variants and turning

| # | Spec | Source | Lasse |
|---|---|---|---|
| TILE-046 | An alternative tile uses the same picture with other settings: colour, walls, data. Number 0 is the tile itself and can't be removed. | `C:TileSetAtlasSource.create_alternative_tile`, `C:TileSetAtlasSource.remove_alternative_tile` | no |
| TILE-047 | A new variant starts with nothing set. It doesn't take over the walls or data of the tile. | `M:tutorials/2d/using_tilesets.rst` | no |
| TILE-048 | Every tile can be mirrored or turned in steps of 90 degrees when it is placed, without a variant. This is kept in the cell's variant number, as extra bits (4096, 8192, 16,384). | `C:TileSetAtlasSource.TRANSFORM_FLIP_H`, `C:TileSetAtlasSource.TRANSFORM_FLIP_V`, `C:TileSetAtlasSource.TRANSFORM_TRANSPOSE` | no |
| TILE-049 | 90 degrees clockwise is swapping x and y plus mirroring left and right. 180 is both mirrors. 270 is swapping plus mirroring up and down. | `C:TileSetAtlasSource.TRANSFORM_FLIP_H` | no |
| TILE-050 | Walls, paths and shadow shapes turn with the tile. | `S:scene/2d/tile_map_layer.cpp:860-862`, `S:scene/2d/tile_map_layer.cpp:913`, `S:scene/2d/tile_map_layer.cpp:1409-1426`, `C:TileData.get_occluder_polygon` | no |
| TILE-051 | Because of these bits, comparing `get_cell_alternative_tile` with 0 fails for a mirrored tile. | `C:TileMapLayer.get_cell_alternative_tile`, `C:TileSetAtlasSource.TRANSFORM_FLIP_H` | no |
| TILE-052 | A tile has its own colour (`modulate`, white), material and `z_index` (0, on top of that of the layer). | `C:TileData.modulate`, `C:TileData.material`, `C:TileData.z_index` | no |

## Drawing

| # | Spec | Source | Lasse |
|---|---|---|---|
| TILE-053 | Tiles are drawn in blocks of 16 × 16 cells (`rendering_quadrant_size`), each block as one item. Changing one cell draws its whole block again. Smaller blocks suit maps that change much, larger ones maps that don't. | `C:TileMapLayer.rendering_quadrant_size`, `S:scene/2d/tile_map_layer.cpp:549-554`, `S:scene/2d/tile_map_layer.cpp:297-304` | no |
| TILE-054 | A block of less than 1 is an error. | `S:scene/2d/tile_map_layer.cpp:3373` | no |
| TILE-055 | Inside a block, a new item starts whenever the material or z index changes from one tile to the next. Mixing them costs speed. | `S:scene/2d/tile_map_layer.cpp:339-367` | no |
| TILE-056 | A layer's tiles are always behind the nodes below it in the tree, unless z or y-sort says otherwise. | `S:scene/2d/tile_map_layer.cpp:410-432` | no |
| TILE-057 | Each tile is drawn a hundred-thousandth larger than it is, so rounding leaves no lines between them. | `S:scene/2d/tile_map_layer.cpp:2752-2754`, `S:scene/2d/tile_map_layer.h:385` | no |
| TILE-058 | A tile that lies outside the picture (after the picture got smaller) draws nothing, without an error. | `S:scene/2d/tile_map_layer.cpp:2680-2684` | no |

## Sorting by y

| # | Spec | Source | Lasse |
|---|---|---|---|
| TILE-059 | With `y_sort_enabled` on the layer, each row of tiles is an item of its own at its own y, so a character can walk behind one wall and in front of the next. The size of blocks doesn't count then. | `S:scene/2d/tile_map_layer.cpp:546-548`, `C:TileMapLayer.rendering_quadrant_size` | no: this has to work together with `sorted` |
| TILE-060 | The y of a tile is the middle of its cell, plus its own `y_sort_origin`, plus that of the layer (both 0). | `S:scene/2d/tile_map_layer.cpp:547`, `C:TileData.y_sort_origin`, `C:TileMapLayer.y_sort_origin` | no |
| TILE-061 | A wall stands at the bottom of its cell, so for 16 × 16 tiles an origin of 8 is often right. For a tree of three cells it is lower still. | `C:TileData.y_sort_origin`, `M:tutorials/2d/using_tilesets.rst` | no |
| TILE-062 | Tiles and characters only sort among each other when their common parent has y-sort on as well. | `C:CanvasItem.y_sort_enabled` | no |
| TILE-155 | A row of tiles and a character with the same y are drawn in the order of the tree. The items of a layer come before the nodes below it, so such a node is in front of its own layer's tiles. | `S:servers/rendering/renderer_canvas_cull.h:115-124`, `S:servers/rendering/renderer_canvas_cull.cpp:130-155`, `S:scene/2d/tile_map_layer.cpp:410-432` | no |
| TILE-156 | Only tiles with the same y (rounded to a hundredth) and the same material and z index share an item. A row in which some tiles have another `y_sort_origin` is several items. | `S:scene/2d/tile_map_layer.cpp:546-566`, `S:scene/2d/tile_map_layer.cpp:339-367` | no |
| TILE-063 | The origin of the layer can place a whole layer "higher", for a second floor. | `C:TileMapLayer.y_sort_origin` | no |
| TILE-064 | Tiles of one row are drawn from left to right. `x_draw_order_reversed` turns that round, only with y-sort. | `C:TileMapLayer.x_draw_order_reversed`, `S:scene/2d/tile_map_layer.cpp:306-311` | no |
| TILE-065 | Y-sort costs more: at least one item per row instead of one per 16 × 16 cells. Keep the ground on a layer without it. | `S:scene/2d/tile_map_layer.cpp:546-567` | no |

**Easy to get wrong**
- TILE-060: without an origin, the player disappears behind a wall while standing with the feet in front of it.
- TILE-062: switched on for the tiles only, nothing changes between tiles and the player.

## Moving tiles

| # | Spec | Source | Lasse |
|---|---|---|---|
| TILE-066 | A tile can have several frames, next to each other in the picture. Each has a duration (1.0) and the tile a speed (1.0): a frame shows for duration ÷ speed seconds. | `C:TileSetAtlasSource.set_tile_animation_frame_duration`, `S:scene/2d/tile_map_layer.cpp:2704-2720`, `S:scene/resources/2d/tile_set.cpp:4990` | no |
| TILE-067 | Frames go to the right in one row, or wrap after a number of columns, with a gap in whole tiles if wanted. The places must be free: an error otherwise. | `C:TileSetAtlasSource.set_tile_animation_columns`, `C:TileSetAtlasSource.set_tile_animation_separation`, `S:scene/resources/2d/tile_set.cpp:5042-5057` | no |
| TILE-068 | All copies of a tile move in step, so water looks like one surface. In the other mode each cell starts at its own moment, the same one each time the block is drawn again. | `C:TileSetAtlasSource.TILE_ANIMATION_MODE_DEFAULT`, `S:scene/2d/tile_map_layer.cpp:376-380` | no |
| TILE-069 | A speed or duration of 0 or less, and fewer than one frame, are errors. | `S:scene/resources/2d/tile_set.cpp:5088-5092`, `S:scene/resources/2d/tile_set.cpp:5116-5118`, `S:scene/resources/2d/tile_set.cpp:5149-5152` | no |
| TILE-070 | The animation is done while drawing. The cell doesn't change, and there is no signal for a frame. | `S:scene/2d/tile_map_layer.cpp:2711-2722` | no |
| TILE-071 | Walls and data are those of the tile, not of a frame. A drawbridge that opens needs another tile, or an object. | `S:scene/2d/tile_map_layer.cpp:855-870` | no |

## Walls

| # | Spec | Source | Lasse |
|---|---|---|---|
| TILE-072 | Collision needs two steps: a physics layer in the set, and shapes (polygons) on each tile for that layer. Without them everything walks through. | `C:TileSet.add_physics_layer`, `C:TileData.add_collision_polygon`, `M:tutorials/2d/using_tilesets.rst` | no: walls are drawn as `Solid` in a room |
| TILE-073 | A set can have several physics layers, each with its own collision layer and mask, for example one for walls and one for water that only stops walkers. | `C:TileSet.set_physics_layer_collision_layer`, `C:TileSet.set_physics_layer_collision_mask` | no: layers with a name exist for solids |
| TILE-074 | Without a material, tiles have friction 1 and no bounce. | `S:scene/2d/tile_map_layer.cpp:903-909` | no: no friction |
| TILE-075 | Shapes are merged into larger ones, within blocks of 16 × 16 cells (`physics_quadrant_size`), so a character doesn't trip over the seams between floor tiles. | `C:TileMapLayer.physics_quadrant_size`, `S:scene/2d/tile_map_layer.cpp:928-944` | no: a wall is one shape |
| TILE-076 | By the code, only tiles in the same row are merged, with the same layer, one-way setting and speed. A high wall stays a stack of separate shapes. | `S:scene/2d/tile_map_layer.cpp:872-885` | no |
| TILE-077 | Nothing is merged across the edge of a block, so a seam stays every 16 cells. | `S:scene/2d/tile_map_layer.cpp:881-944` | no |
| TILE-078 | A hit gives a body, and `get_coords_for_body_rid` the block it belongs to. For the exact cell, set the block size to 1, or work it out from the place of the hit. | `C:TileMapLayer.get_coords_for_body_rid` | no |
| TILE-079 | What a character bumps into is the `TileMapLayer` itself, not a tile. | `S:scene/2d/tile_map_layer.cpp:896` | no |
| TILE-080 | A shape can be one-way: it stops from above and lets through from below, with a margin. | `C:TileData.set_collision_polygon_one_way`, `C:TileData.set_collision_polygon_one_way_margin` | no: solids have no one-way |
| TILE-081 | `constant_linear_velocity` moves whatever stands on the tile, like a conveyor belt. The tile itself stays. | `C:TileData.set_constant_linear_velocity` | no |
| TILE-082 | A layer that moves needs `use_kinematic_bodies` (default false), so that it carries and pushes others. | `C:TileMapLayer.use_kinematic_bodies` | no |
| TILE-083 | Tiles don't send mouse events. | `S:scene/2d/tile_map_layer.cpp:899` | no |
| TILE-084 | `collision_enabled` false (default true) turns off the walls and keeps the pictures. | `C:TileMapLayer.collision_enabled` | no |

**Easy to get wrong**
- TILE-072: the shapes were drawn, but the character is on another layer than the mask of the set.
- TILE-076: sliding along a high wall can still catch on a seam between two rows. Test this case in an engine of your own.

## Paths and shadows

| # | Spec | Source | Lasse |
|---|---|---|---|
| TILE-085 | A navigation layer in the set gives each tile an area where one can walk. Areas of neighbouring tiles connect at their edges. | `C:TileSet.add_navigation_layer`, `C:TileData.set_navigation_polygon`, `S:scene/2d/tile_map_layer.cpp:1385-1441` | no: no path finding |
| TILE-086 | The area goes to the edge of the tile, without room for the size of the character, which then cuts corners. The manual advises one area for the whole level, made from the tiles, instead. | `M:tutorials/2d/using_tilemaps.rst` | no |
| TILE-087 | Walkable areas of two layers on top of each other on one navigation map break the path finding. | `M:tutorials/2d/using_tilemaps.rst` | no |
| TILE-088 | An occlusion layer gives tiles a shape that casts shadows, with its own light mask. `occlusion_enabled` (default true) turns it off for a map. | `C:TileSet.add_occlusion_layer`, `C:TileSet.set_occlusion_layer_light_mask`, `C:TileMapLayer.occlusion_enabled` | no |

## Terrains: tiles that fit together

| # | Spec | Source | Lasse |
|---|---|---|---|
| TILE-089 | A tile can belong to a terrain (grass) and say for each side and corner which terrain it expects there. Painting with the terrain then picks fitting tiles by itself. | `C:TileData.terrain`, `C:TileData.set_terrain_peering_bit`, `M:tutorials/2d/using_tilesets.rst` | no |
| TILE-090 | A set of terrains looks at corners and sides (default, 47 tiles for a full set by Estella's count), only corners, or only sides (16). | `C:TileSet.TERRAIN_MODE_MATCH_CORNERS_AND_SIDES`, `C:TileSet.set_terrain_set_mode`, `E:docs/astro/src/content/docs/world/tilemaps/tilesets.mdx` | no |
| TILE-091 | A side set to −1 expects "nothing there". | `M:tutorials/2d/using_tilesets.rst` | no |
| TILE-092 | `set_cells_terrain_connect` joins the painted cells with all neighbours of the same terrain, and changes those neighbours too. | `C:TileMapLayer.set_cells_terrain_connect`, `S:scene/2d/tile_map_layer.cpp:2426-2527` | no |
| TILE-093 | `set_cells_terrain_path` only joins cells that follow each other in the list. Two roads can then lie next to each other without joining. Each cell must be a neighbour of the one before, or it is an error. | `C:TileMapLayer.set_cells_terrain_path`, `S:scene/2d/tile_map_layer.cpp:2530-2599` | no |
| TILE-094 | If no tile fits exactly, the one with the fewest mismatches is used. What was painted counts double compared with what follows from neighbours. | `S:scene/2d/tile_map_layer.cpp:1846-1903`, `S:scene/2d/tile_map_layer.cpp:2417`, `S:scene/2d/tile_map_layer.cpp:2488` | no |
| TILE-095 | When several tiles fit, one is picked at random, by their `probability` (1.0). So running the same code twice can give another level. | `S:scene/2d/tile_map_layer.cpp:3045-3048`, `S:scene/resources/2d/tile_set.cpp:1405-1440`, `C:TileData.probability` | no |
| TILE-096 | Neighbours that already fit aren't replaced, so their random choice stays. | `S:scene/2d/tile_map_layer.cpp:3049-3067` | no |
| TILE-097 | `ignore_empty_terrains` (default true) leaves empty cells out of the search for a fitting tile. | `C:TileMapLayer.set_cells_terrain_connect` | no |
| TILE-098 | It only works well when the set has a tile for every combination. With gaps the result surprises. | `C:TileMapLayer.set_cells_terrain_connect` | no |

**Easy to get wrong**
- TILE-098: one missing corner tile gives strange tiles two cells further. An editor that shows which combinations are missing helps a lot (TILE-137).
- TILE-095: for the same level on each run, choose the seed of the random numbers first.

## Tiles that are scenes

| # | Spec | Source | Lasse |
|---|---|---|---|
| TILE-099 | A `TileSetScenesCollectionSource` holds scenes instead of pictures. Placing such a tile makes the scene there: a chest, a torch. | `C:TileSetScenesCollectionSource` | no: objects are placed freely in a room |
| TILE-100 | The scenes are made at the end of the frame, as children of the layer. In `_ready` of a parent they aren't there yet. | `C:TileSetScenesCollectionSource`, `C:TileMapLayer` | no |
| TILE-101 | Emptying the cell removes the scene, also when the player has changed it. Any new update of that cell makes a fresh one. | `S:scene/2d/tile_map_layer.cpp:1601-1653` | no |
| TILE-102 | A scene that removes itself leaves the cell filled. When the map is made again, it is back. | `S:scene/2d/tile_map_layer.cpp:1601-1614` | no |
| TILE-103 | Mirroring and turning the cell also works on the scene. | `S:scene/2d/tile_map_layer.cpp:1706-1722` | no |
| TILE-104 | Each one is a full scene with its own nodes. Use pictures for what is only looked at. | `M:tutorials/2d/using_tilesets.rst` | no |

## Changing tiles while playing

| # | Spec | Source | Lasse |
|---|---|---|---|
| TILE-105 | A script can change a tile's data for one cell just before it is used, with `_use_tile_data_runtime_update` (which cells) and `_tile_data_runtime_update` (what changes). The set itself doesn't change. | `C:TileMapLayer._tile_data_runtime_update`, `S:scene/2d/tile_map_layer.cpp:1786-1794` | no |
| TILE-106 | Shapes and materials in that data are shared with the set. Copy them first, or all tiles change. | `C:TileMapLayer._tile_data_runtime_update` | no |
| TILE-107 | The change is only made again when the cell changes, or after `notify_runtime_tile_data_update`. That is slow; don't call it each frame. | `C:TileMapLayer.notify_runtime_tile_data_update` | no |

## Patterns

| # | Spec | Source | Lasse |
|---|---|---|---|
| TILE-108 | A `TileMapPattern` is a piece of map to place again and again. `get_pattern` makes one from cells, `set_pattern` places it. | `C:TileMapLayer.get_pattern`, `C:TileMapLayer.set_pattern` | no |
| TILE-109 | It starts at (0, 0) and can't have negative cells. The top left of the cells becomes (0, 0). | `C:TileMapPattern`, `S:scene/2d/tile_map_layer.cpp:2978-2988` | no |
| TILE-110 | Empty cells of a pattern leave the map as it is. | `S:scene/2d/tile_map_layer.cpp:3026-3029` | no |
| TILE-111 | For hexagons and other shifted grids, adding the numbers isn't enough. `map_pattern` gives the right cell. | `C:TileMapLayer.map_pattern` | no |
| TILE-112 | Patterns are kept in the set, so every level that uses the set has them. | `C:TileSet.add_pattern`, `M:tutorials/2d/using_tilemaps.rst` | no |

## Painting in Godot's editor

| # | Spec | Source | Lasse |
|---|---|---|---|
| TILE-113 | Tools: paint, line, rectangle, fill, pick and select. The right mouse button erases with each of them. | `M:tutorials/2d/using_tilemaps.rst` | no: a room editor for objects and walls |
| TILE-114 | While painting: Shift draws a line, Ctrl+Shift a rectangle, and Ctrl picks the tile under the mouse. | `M:tutorials/2d/using_tilemaps.rst` | no |
| TILE-115 | Several tiles chosen together are placed as a block, and repeat in lines, rectangles and fills. | `M:tutorials/2d/using_tilemaps.rst` | no |
| TILE-116 | Fill replaces connected cells with the same tile, going sideways and up and down, not diagonally. With "contiguous" off, it replaces that tile on the whole map; for empty cells, within the rectangle that is in use. | `M:tutorials/2d/using_tilemaps.rst` | no |
| TILE-117 | Random painting picks one of the chosen tiles for each cell, by probability. "Scattering" above 0 leaves some cells empty. | `M:tutorials/2d/using_tilemaps.rst`, `C:TileData.probability` | no |
| TILE-118 | A selection can be copied, cut and pasted; pasting shows it at the mouse until you click. | `M:tutorials/2d/using_tilemaps.rst` | no |
| TILE-119 | While you edit a layer, the others are shown darker. | `M:tutorials/2d/using_tilemaps.rst`, `S:scene/2d/tile_map_layer.cpp:207-216` | no |
| TILE-120 | In the editor for sets, a setting such as a wall shape can be painted onto many tiles at once. A key (F) gives a tile a full rectangle. | `M:tutorials/2d/using_tilesets.rst` | no |
| TILE-121 | Several pictures can be merged into one, and proxies keep existing levels right. | `M:tutorials/2d/using_tilesets.rst` | no |

## Estella's tilemaps

| # | Spec | Source | Lasse |
|---|---|---|---|
| TILE-122 | A layer has a size of cell (32 × 32 units by default), a colour, a transparency, a parallax factor and a place in the drawing order. These can be animated, without making the map again. | `E:docs/astro/src/content/docs/world/tilemaps/overview.mdx` | no |
| TILE-157 | A tile layer isn't sorted per row or tile. In a drawing layer that sorts by y, all its tiles count as y 0 of the world: characters above that line are behind the whole layer, characters below it in front. In very large worlds, y 0 is that of the moving point the picture is drawn from. | `E:src/esengine/renderer/plugins/TilemapRenderPlugin.cpp:334-346`, `E:src/esengine/renderer/draw/BatchBuilder.hpp:95-97`, `E:src/esengine/renderer/draw/BatchBuilder.cpp:88-90`, `E:src/esengine/renderer/RenderOrigin.hpp:5-6` | no: there are no tiles |
| TILE-158 | In a drawing layer that sorts by depth, a tile layer counts as depth 0, whatever the z of its own position. A tile layer has no `order` either. | `E:src/esengine/renderer/plugins/TilemapRenderPlugin.cpp:250-261`, `E:src/esengine/renderer/plugins/TilemapRenderPlugin.cpp:334-345`, `E:src/esengine/ecs/components/TilemapLayer.hpp:77-78` | no |
| TILE-159 | So a wall that a character can walk both behind and in front of has to be a sprite, not a tile. Tiles belong in drawing layers below and above that of the characters. This follows from the code; the guides don't say it. | `E:src/esengine/renderer/plugins/TilemapRenderPlugin.cpp:334-346`, `E:docs/astro/src/content/docs/graphics/sprites/sorting.mdx` | no: for now, walls are sprites too |
| TILE-123 | Tiles have one number, from 1; 0 is empty. With 13 bits for it there are at most 8191 different tiles in a layer. The other three bits are for mirroring. | `E:docs/astro/src/content/docs/world/tilemaps/overview.mdx`, `E:sdk/src/tilemap/tileBits.ts:5`, `E:sdk/src/tilemap/tileBits.ts:33-51` | no |
| TILE-124 | Cells are kept in chunks of 16 × 16. A layer can have a fixed size, or be endless and get its chunks one at a time while the player moves. | `E:src/esengine/tilemap/TilemapSystem.hpp:20`, `E:docs/astro/src/content/docs/world/tilemaps/code.mdx` | no |
| TILE-125 | Chunks that are far away can be removed again, with their picture. | `E:docs/astro/src/content/docs/world/tilemaps/code.mdx` | no |
| TILE-126 | Rows count downward from the layer's origin, although y goes up in the world: row 3 lies at −3 times the height. | `E:docs/astro/src/content/docs/world/tilemaps/code.mdx` | no: y goes down everywhere |
| TILE-127 | A layer can use several pictures, each for a range of numbers. Each picture is one draw call per layer. | `E:docs/astro/src/content/docs/world/tilemaps/code.mdx` | no |
| TILE-128 | Against lines between tiles, the picture can have repeated edge pixels around each cell. Without them, half a pixel at the edge of each tile isn't used. | `E:docs/astro/src/content/docs/world/tilemaps/code.mdx` | no |
| TILE-129 | A number past the last tile of the picture draws nothing. | `E:docs/astro/src/content/docs/world/tilemaps/overview.mdx` | differs: an error |
| TILE-130 | A tile's wall is a box, a circle or a polygon, with ready-made slopes and half tiles. It can be one-way in four directions, or only notice (sensor), and have its own friction and bounce. | `E:docs/astro/src/content/docs/world/tilemaps/tilesets.mdx` | no |
| TILE-131 | Full boxes without extras are merged into the largest rectangles: first to the right, then down. All others get one collider per tile. | `E:sdk/src/tilemap/collisionMerge.ts`, `E:docs/astro/src/content/docs/world/tilemaps/collision.mdx` | no |
| TILE-132 | The colliders exist only while the game runs. The editor can show them over the map, exactly as they will be. | `E:docs/astro/src/content/docs/world/tilemaps/collision.mdx` | no |
| TILE-133 | A collision layer shows nothing and is painted with nine brushes (solid, slopes, halves, one-way, trigger). For levels that are one large picture. | `E:docs/astro/src/content/docs/world/tilemaps/collision.mdx` | partly: solids are drawn freely over a room, as rectangles, circles and other shapes |
| TILE-134 | `isTileSolid` answers without physics. One-way tiles count as solid and sensors don't. | `E:docs/astro/src/content/docs/world/tilemaps/collision.mdx` | no |
| TILE-135 | Terrains by sides (16 tiles), by sides and corners (47 tiles), or by colours at the corners, where several terrains meet in one set. | `E:docs/astro/src/content/docs/world/tilemaps/tilesets.mdx` | no |
| TILE-136 | Without an exact fit, the tile with the fewest differing sides is used, so an incomplete set still paints. | `E:sdk/src/tilemap/autotile.ts:9`, `E:sdk/src/tilemap/autotile.ts:110` | no |
| TILE-137 | The editor can mark every cell where such a second choice was used, and count them. | `E:docs/astro/src/content/docs/world/tilemaps/painting.mdx` | no |
| TILE-138 | Tile animation has a time per frame in milliseconds, kept in the set. | `E:docs/astro/src/content/docs/world/tilemaps/tilesets.mdx` | partly: animations of sheets have a time per frame |
| TILE-139 | Own data is a list of names and texts per tile. `getTileProperty` reads it for a cell. | `E:docs/astro/src/content/docs/world/tilemaps/tilesets.mdx`, `E:docs/astro/src/content/docs/world/tilemaps/code.mdx` | no |
| TILE-140 | A layer can be made to break: each tile has a hardness, `dig` and `explode` do damage, and neighbours choose fitting tiles again. | `E:docs/astro/src/content/docs/world/tilemaps/code.mdx` | no |
| TILE-141 | Saving such a layer stores only the cells that differ from the start. A damaged save is refused as a whole. | `E:docs/astro/src/content/docs/world/tilemaps/code.mdx` | no |
| TILE-142 | `castShadows` lets the painted tiles cast shadows along their outline, without a shape for each tile. | `E:docs/astro/src/content/docs/world/tilemaps/overview.mdx` | no |
| TILE-143 | A layer can have a material, for example with a normal map. It sees the picture of the whole set, so a second picture for it must have the same layout. | `E:docs/astro/src/content/docs/world/tilemaps/overview.mdx` | no |
| TILE-144 | The editor's tools have one key each (B brush, E erase, U rectangle, O ellipse, L line, G fill, M select, I pick, T terrain), and H, V and R turn the brush. | `E:docs/astro/src/content/docs/world/tilemaps/painting.mdx` | no |
| TILE-145 | A block of tiles can be saved as a stamp for the whole project. | `E:docs/astro/src/content/docs/world/tilemaps/painting.mdx` | no |
| TILE-146 | "Replace tiles" changes one tile into another in the selection or the layer. It shows and counts the cells first, and is one step to undo. | `E:docs/astro/src/content/docs/world/tilemaps/painting.mdx` | no |

## Maps from Tiled

| # | Spec | Source | Lasse |
|---|---|---|---|
| TILE-147 | Estella loads maps made with the free editor Tiled, saved as `.tmj` (JSON). Each layer of the map becomes a normal layer. | `E:docs/astro/src/content/docs/world/tilemaps/tiled.mdx` | no |
| TILE-148 | Sets in the map and in separate `.tsj` files both work, with their margin and spacing. A set with one file per tile is packed into one picture; each file must have the size of the map's tiles, or loading fails with a message. | `E:docs/astro/src/content/docs/world/tilemaps/tiled.mdx` | no |
| TILE-149 | Animations, own data, mirrored tiles and wall shapes come along. | `E:docs/astro/src/content/docs/world/tilemaps/tiled.mdx`, `E:docs/astro/src/content/docs/world/tilemaps/collision.mdx` | no |
| TILE-150 | Properties of a tile in Tiled set how it blocks: `oneway`, `sensor`, `friction`, `restitution`, `density`. | `E:docs/astro/src/content/docs/world/tilemaps/collision.mdx` | no |
| TILE-151 | Objects in Tiled become markers (points) and trigger areas (shapes), the same things as those placed in Estella's own editor. | `E:docs/astro/src/content/docs/world/tilemaps/tiled.mdx` | no |
| TILE-152 | A group of objects with the name `collision`, or with the property `collision` set, becomes walls. | `E:docs/astro/src/content/docs/world/tilemaps/tiled.mdx` | no |
| TILE-153 | Tiles placed as objects become sprites, mirrored as in Tiled. | `E:docs/astro/src/content/docs/world/tilemaps/tiled.mdx` | no |
| TILE-154 | Godot can't read files from Tiled by itself; nothing about it is in its manual or class reference for tiles, except that terrains work in a similar way. | `M:tutorials/2d/using_tilesets.rst` | no |

**Godot and Estella differ**
- A tile is three numbers in Godot (TILE-004) and one in Estella (TILE-123).
- Walls are merged per row in Godot (TILE-076) and into rectangles in Estella (TILE-131). Estella's way leaves fewer seams.
- Sorting by y works per tile in Godot, with an origin for each (TILE-060). Estella's guides on tilemaps mention nothing of the kind for single tiles.
- Own data has a type in Godot (TILE-020); in Estella it is always text (TILE-139).
- Godot can place scenes as tiles (TILE-099); Estella uses markers and objects next to the tiles (TILE-151).

## Covered

Catalogued: `TileMapLayer`, `TileSet`, `TileSetSource`, `TileSetAtlasSource`, `TileSetScenesCollectionSource`, `TileData`, `TileMapPattern`; the manual on using tilesets and tilemaps; Estella's guides on tilemaps (basics, tilesets, painting, collision, Tiled, in code) and the matching code for cell bits, merging and terrains.

Left out: `TileMap` (deprecated, same behaviour in layers), the functions to move and remove layers of a set (plain editing of lists), `navmesh` parsing from tiles (belongs to navigation), debug drawing (editor detail), Estella's voxel terrain, world generation and streaming (3D or separate subjects). Read in the code: how both engines sort tiles against characters (TILE-155, TILE-157).
