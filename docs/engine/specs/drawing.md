# Drawing

What appears on the screen, in which order, with which picture, and at which size. How to read this: `README.md`.

Prefixes: `DRAW` items and shapes, `SORT` the order of drawing, `SPRITE` pictures, `SCREEN` the size of the screen.

Where a spec tells how Godot's drawing server works, that is the code for browsers (the Compatibility renderer, on WebGL2). The other renderers weren't read.

# DRAW: items and shapes

## Showing and hiding

| # | Spec | Source | Lasse |
|---|---|---|---|
| DRAW-001 | An item is seen when it is `visible` itself and every item above it is too. `is_visible_in_tree` gives the result. `visible` is true by default. | `S:scene/main/canvas_item.cpp:62-65`, `C:CanvasItem.is_visible_in_tree` | yes |
| DRAW-002 | Only a direct chain of drawable nodes passes on visibility, position and colour. A plain `Node` in between breaks the chain: what is below it stays visible and stays where it is. | `C:CanvasItem`, `S:scene/main/canvas_item.cpp:306-352` | differs: every node is in the chain |
| DRAW-003 | Hiding a parent doesn't change `visible` of its children. Showing the parent again brings back exactly those that were visible before. | `S:scene/main/canvas_item.cpp:62-74` | yes |
| DRAW-004 | Setting `visible` to the value it already has does nothing: no signal, no redraw. | `S:scene/main/canvas_item.cpp:76-90` | partly: nothing is drawn differently, but there is no signal at all |
| DRAW-005 | When an item disappears, `visibility_changed` comes first, then `hidden`, and after that its children get theirs: parents before children. | `S:scene/main/canvas_item.cpp:92-111` | no |
| DRAW-006 | A child that is hidden itself gets no signal when its parent is shown or hidden, because nothing changes for it. | `S:scene/main/canvas_item.cpp:67-74` | no |
| DRAW-007 | Changing `visible` while a parent is hidden sends `visibility_changed`, but not `hidden`. | `S:scene/main/canvas_item.cpp:76-90` | no |
| DRAW-008 | Hiding only stops the drawing. Scripts, physics and timers go on. | `C:CanvasItem.visible`, `C:VisibleOnScreenEnabler2D` | yes: a hidden node still blocks and notices |
| DRAW-009 | `visibility_layer` (default layer 1) decides which viewports draw an item. The viewport's `canvas_cull_mask` (default all 32 layers) has to share a layer with it and with every item above it. `is_visible_in_tree` doesn't look at this. | `C:CanvasItem.visibility_layer`, `C:Viewport.canvas_cull_mask` | no: there is one view |
| DRAW-010 | `VisibleOnScreenNotifier2D` tells when a rectangle (default 20 × 20, centred on the node) enters or leaves a screen: `screen_entered` and `screen_exited`. | `S:scene/2d/visible_on_screen_notifier_2d.cpp:61-78`, `S:scene/2d/visible_on_screen_notifier_2d.cpp:143` | no |
| DRAW-011 | `is_on_screen` is false for the first frame after the node is added, because it is known only after drawing. A hidden notifier never notices anything. | `C:VisibleOnScreenNotifier2D.is_on_screen` | no |
| DRAW-012 | `VisibleOnScreenEnabler2D` pauses a node (default its parent) while the rectangle is off screen. It starts paused when it enters the tree, until it is seen. | `S:scene/2d/visible_on_screen_notifier_2d.cpp:189-225`, `C:VisibleOnScreenEnabler2D.enable_node_path` | no |

**Easy to get wrong**
- DRAW-002: putting a plain node between two sprites for order in the tree stops the lower one from moving along.
- DRAW-008: a hidden enemy can still hurt the player. To take something out of the game, remove it or stop it as well.

## Colour and transparency

| # | Spec | Source | Lasse |
|---|---|---|---|
| DRAW-013 | `modulate` multiplies the colour of an item and of everything below it. White (1, 1, 1, 1) by default, which changes nothing. | `C:CanvasItem.modulate`, `S:scene/main/canvas_item.cpp:494-518` | no: a node has no colour or transparency |
| DRAW-014 | `self_modulate` multiplies only the item's own picture, not its children. White by default. | `C:CanvasItem.self_modulate`, `S:scene/main/canvas_item.cpp:574-582` | no |
| DRAW-015 | Colours multiply all the way up the chain. A child at half transparency in a parent at half transparency shows at a quarter. | `S:scene/main/canvas_item.cpp:494-518` | no |
| DRAW-016 | Transparency is applied to each picture on its own. Where two parts of a half transparent character overlap, you see both. | `C:CanvasGroup` | no |
| DRAW-017 | `CanvasGroup` first draws its children together on a separate picture, and then draws that as one. Transparency then has no overlaps. Use `self_modulate` of the group for this. | `C:CanvasGroup` | no |
| DRAW-076 | A `CanvasGroup` only takes in children that end up at its own z index. A child with another z is drawn apart, outside the group. The same goes for `clip_children`: such a child isn't clipped. | `S:servers/rendering/renderer_canvas_cull.cpp:196-220`, `S:servers/rendering/renderer_canvas_cull.cpp:471-476` | no |
| DRAW-077 | A group inside a group doesn't work as a group of its own. Its children are drawn straight into the outer one. | `S:drivers/gles3/rasterizer_canvas_gles3.cpp:463-486`, `S:drivers/gles3/rasterizer_canvas_gles3.cpp:492-516` | no |
| DRAW-078 | A group or clipping item that has y-sort on itself takes in nothing: its children are sorted and drawn as if there were no group. By the code, not by the texts. | `S:servers/rendering/renderer_canvas_cull.cpp:460-469`, `S:servers/rendering/renderer_canvas_cull.cpp:196-206` | no |
| DRAW-018 | A `CanvasGroup` takes 10 pixels extra around its children (`fit_margin`), and clears 10 pixels more (`clear_margin`), so that effects such as outlines have room. A negative margin is an error. | `C:CanvasGroup.fit_margin`, `C:CanvasGroup.clear_margin`, `S:scene/2d/canvas_group.cpp:47` | no |
| DRAW-019 | `CanvasModulate` tints a whole canvas, for example for night. Only one counts per canvas: the first visible one. When it is hidden or removed, the next takes over; without any, white. | `S:scene/2d/canvas_modulate.cpp:39-58`, `S:scene/2d/canvas_modulate.cpp:105-110` | no |
| DRAW-020 | More than one visible `CanvasModulate` in a canvas gives a warning in the editor. | `S:scene/2d/canvas_modulate.cpp:122-124` | no |
| DRAW-021 | `CanvasModulate` doesn't tint nodes on another `CanvasLayer`. Menus on a layer of their own stay bright. | `C:CanvasModulate` | no |
| DRAW-022 | Blend modes come from a material (`CanvasItemMaterial.blend_mode`): mix (default), add, subtract, multiply, and mix for pictures with premultiplied alpha. | `C:CanvasItemMaterial.blend_mode` | no |
| DRAW-023 | `use_parent_material` (default false) gives an item the material of the item above it. | `C:CanvasItem.use_parent_material`, `S:scene/main/canvas_item.cpp:1215-1219` | no |
| DRAW-024 | Estella: `GroupOpacity` multiplies the transparency of everything below it. It isn't drawn as one picture first, so overlaps are visible. | `E:docs/astro/src/content/docs/graphics/sprites/overview.mdx` | no |

**Easy to get wrong**
- DRAW-016: fading a character out that is built from parts shows the parts through each other. That is what DRAW-017 is for.
- DRAW-019: with two of them, nothing mixes. The second is simply ignored.

## Clipping

| # | Spec | Source | Lasse |
|---|---|---|---|
| DRAW-025 | `clip_children` makes an item a mask for what is below it: `CLIP_CHILDREN_ONLY` shows only the children, `CLIP_CHILDREN_AND_DRAW` the item as well. Disabled by default. | `C:CanvasItem.clip_children` | no |
| DRAW-026 | The mask is the item's own transparency. Where it is half transparent, the children are half visible. | `C:CanvasItem.CLIP_CHILDREN_ONLY` | no |
| DRAW-027 | Clipping doesn't work inside another clipping item or inside a `CanvasGroup`. The editor warns. | `C:CanvasItem.clip_children`, `S:scene/main/canvas_item.cpp:1302-1312`, `S:scene/2d/canvas_group.cpp:67-97` | no |
| DRAW-079 | A control with `clip_contents` cuts off along an upright rectangle on the screen, also when it is turned itself. The rectangle is rounded to whole pixels. Inside another one, only the part they share counts. | `C:Control.clip_contents`, `S:servers/rendering/renderer_canvas_cull.cpp:382-387`, `S:servers/rendering/renderer_canvas_cull.cpp:412-424` | no |
| DRAW-080 | When less than half a pixel of width or height is left of that rectangle, the item and everything below it isn't drawn. | `S:servers/rendering/renderer_canvas_cull.cpp:418-421` | no |
| DRAW-081 | Below an item that sorts by y, a second sorting item that clips doesn't clip its children: they follow the clipping of the outermost one. | `S:servers/rendering/renderer_canvas_cull.cpp:437-469` | no |
| DRAW-028 | Estella: a `SpriteMask` clips other sprites that ask for it. Each sprite chooses `maskInteraction`: none (default), visible inside, or visible outside. | `E:docs/astro/src/content/docs/graphics/sprites/sorting.mdx` | no |
| DRAW-029 | Estella: a mask only affects sprites that are drawn after it. A sprite with the same layer and order as the mask isn't clipped. | `E:docs/astro/src/content/docs/graphics/sprites/sorting.mdx` | no |
| DRAW-030 | Estella: a mask can be limited to a range of layers and orders (`limitRange`, off by default), and `alphaCutoff` (default 0) says from which transparency a pixel counts. | `E:docs/astro/src/content/docs/graphics/sprites/sorting.mdx` | no |
| DRAW-031 | Estella: masks are only for drawing. A part that is hidden by a mask can still be clicked and still collides. | `E:docs/astro/src/content/docs/graphics/sprites/sorting.mdx` | no |

## Drawing in code

| # | Spec | Source | Lasse |
|---|---|---|---|
| DRAW-032 | What `_draw` draws is kept and shown each frame, until `queue_redraw` is called. `_draw` doesn't run for each frame by itself. | `C:CanvasItem._draw`, `M:tutorials/2d/custom_drawing_in_2d.rst` | no: nothing can be drawn in code in a room |
| DRAW-033 | Several calls of `queue_redraw` in one frame give one redraw, at the end of the frame. | `S:scene/main/canvas_item.cpp:472-484` | no |
| DRAW-034 | Drawing functions only work during drawing: in `_draw` or in a listener of `draw`. Elsewhere they give an error and draw nothing. | `S:scene/main/canvas_item.cpp:43-44` | no |
| DRAW-035 | A redraw first throws away everything drawn before. Then the engine's own drawing comes (the picture of a sprite), then listeners of the `draw` signal, then `_draw` of the script. | `S:scene/main/canvas_item.cpp:133-157` | no |
| DRAW-036 | An item that can't be seen isn't redrawn. The redraw happens when it is shown again. | `S:scene/main/canvas_item.cpp:92-111`, `S:scene/main/canvas_item.cpp:141` | no |
| DRAW-037 | Positions are measured from the item itself, and turn and scale with it. Later calls cover earlier ones. | `M:tutorials/2d/custom_drawing_in_2d.rst` | no |
| DRAW-038 | `draw_set_transform` moves, turns and scales the calls after it. A second call replaces the first; they don't add up. | `S:scene/main/canvas_item.cpp:942-948` | no |
| DRAW-039 | A line of an odd width that lies on whole pixels covers half pixels on both sides. Move the points by 0.5 for a sharp line. | `M:tutorials/2d/custom_drawing_in_2d.rst` | no |
| DRAW-040 | Line functions have width −1 by default: a line of one pixel that stays one pixel when the item is scaled or the camera zooms. A width above 0 grows along. | `C:CanvasItem.draw_line` | partly: the line function of the renderer has a width that grows along |
| DRAW-041 | `antialiased` for a line, off by default, adds soft edges by drawing extra triangles. It only works for a width above 0. | `C:CanvasItem.draw_line`, `M:tutorials/2d/2d_antialiasing.rst` | differs: the whole picture is antialiased |
| DRAW-042 | `draw_rect` is filled by default. A negative size is turned round. With an outline wider than the rectangle itself, it draws a filled one that is half the width larger on each side. | `S:scene/main/canvas_item.cpp:815-842` | no |
| DRAW-043 | An outline of a circle or ellipse has 64 pieces. When its width is twice the radius or more, it is filled. | `S:scene/main/canvas_item.cpp:844-878` | no |
| DRAW-044 | `draw_arc` goes at most one full turn, and spreads the given number of points evenly, with the first and last point included. | `S:scene/main/canvas_item.cpp:784-788` | no |
| DRAW-045 | `draw_dashed_line` has dashes of 2 units by default. The gaps are as long as the dashes. With `aligned` (default) the line starts and ends with a dash. | `C:CanvasItem.draw_dashed_line`, `S:scene/main/canvas_item.cpp:717-751` | no |
| DRAW-046 | A dashed line that is shorter than one dash is drawn whole. A dash of 0 or less is an error. | `S:scene/main/canvas_item.cpp:717-751` | no |
| DRAW-047 | `draw_polygon` fills any simple shape with one colour or one colour per corner. A shape that crosses itself can't be filled and gives an error. | `C:CanvasItem.draw_polygon`, `C:CanvasItem.draw_colored_polygon` | no |
| DRAW-048 | `draw_primitive` takes 1 to 4 points: a dot, a line, a triangle or a four-sided shape. Any other number is an error. | `C:CanvasItem.draw_primitive` | no |
| DRAW-049 | Many separate lines are faster with one `draw_multiline` than with many calls of `draw_line`. | `C:CanvasItem.draw_multiline` | no |
| DRAW-050 | `draw_string` places the start of the text's baseline at the position, so the text stands above it. | `C:CanvasItem.draw_string` | differs: the label of the renderer is placed by its own rules; a room has no text |
| DRAW-051 | Estella: `Draw` is for shapes of one frame only. They are gone in the next frame unless drawn again. | `E:docs/astro/src/content/docs/graphics/drawing/overview.mdx` | no |
| DRAW-052 | Estella: `Graphics` records paths, curves and fills, makes triangles once, and then draws copies with their own position, turn, scale and colour. | `E:docs/astro/src/content/docs/graphics/drawing/vector-paths.mdx` | no |
| DRAW-053 | Estella: code can draw under the scene, over the scene, or over everything. Registering a name again replaces what was there. | `E:docs/astro/src/content/docs/graphics/drawing/overview.mdx` | no |
| DRAW-054 | Estella: `feather` lets the outer edge of a shape fade out over a width. This gives smooth edges without multisampling. | `E:docs/astro/src/content/docs/graphics/drawing/vector-paths.mdx` | no |

**Easy to get wrong**
- DRAW-032: changing a variable that `_draw` uses changes nothing on the screen until `queue_redraw`.
- DRAW-034: drawing from the update function is the most common mistake for beginners.

**Godot and Estella differ**
- Godot keeps what was drawn (DRAW-032). Estella has both: gone after a frame (DRAW-051) and kept (DRAW-052).

## Lines: `Line2D`

| # | Spec | Source | Lasse |
|---|---|---|---|
| DRAW-055 | A `Line2D` goes through a list of points. Width 10, white, sharp corners, no caps and no texture by default. Fewer than two points or a width of 0 draws nothing. | `C:Line2D`, `S:scene/2d/line_2d.cpp:273-277` | partly: the renderer has a line, for the editor; there is no line node |
| DRAW-056 | Corners are sharp (default), bevelled or round. A sharp corner turns into a bevelled one when its point would be further out than `sharp_limit` (default 2.0) times half the width. | `C:Line2D.sharp_limit`, `S:scene/2d/line_builder.cpp:253-255` | no |
| DRAW-057 | Ends have no cap (default), a box or a round one. A box adds half the width at that end. | `C:Line2D.begin_cap_mode`, `S:scene/2d/line_builder.cpp:134-140` | partly: always round |
| DRAW-058 | `round_precision` (default 8) is the number of pieces in a half circle for round corners and caps. At least 1. | `C:Line2D.round_precision`, `S:scene/2d/line_builder.cpp:512` | no |
| DRAW-059 | `width_curve` multiplies the width along the line, from the start (0) to the end (1). It is measured by distance, not by the number of points. | `C:Line2D.width_curve`, `S:scene/2d/line_builder.cpp:88` | no |
| DRAW-060 | `gradient` colours the line along its distance, and replaces `default_color`. | `C:Line2D.gradient`, `S:scene/2d/line_builder.cpp:194` | no |
| DRAW-061 | A texture on a line is repeated (`LINE_TEXTURE_TILE`) or stretched once over the whole line. Repeating also needs `texture_repeat` of the item to be on. | `C:Line2D.texture_mode`, `S:scene/2d/line_builder.cpp:282-286` | no |
| DRAW-062 | A part of a sheet (`AtlasTexture`) as the texture of a line shows the whole sheet. | `S:scene/2d/line_2d.cpp:296`, `S:scene/resources/atlas_texture.cpp:55-61` | no |
| DRAW-063 | `closed` (default false) connects the last point to the first. It needs at least three points. | `C:Line2D.closed`, `S:scene/2d/line_builder.cpp:61` | no |
| DRAW-064 | `add_point` with a place outside the list puts the point at the end. No error. | `S:scene/2d/line_2d.cpp:149-156` | no |
| DRAW-065 | `antialiased` can be set on a `Line2D`, but in 4.6 the drawing code never reads it. | `S:scene/2d/line_2d.cpp:264-312` | no |
| DRAW-066 | Estella: `TrailRenderer` draws a tail behind a moving thing. A point is added each 5 units and lives 0.5 seconds; the width goes from 20 to 0. | `E:docs/astro/src/content/docs/graphics/sprites/effects.mdx` | no |
| DRAW-067 | Estella: with `emitting` off, the tail that exists fades out by itself. After a jump to another place, clear the trail, or a line is drawn across the screen. | `E:docs/astro/src/content/docs/graphics/sprites/effects.mdx` | no |

## Filled shapes and meshes

| # | Spec | Source | Lasse |
|---|---|---|---|
| DRAW-068 | `Polygon2D` fills a shape of at least three points with a colour (white by default) or a texture. | `C:Polygon2D`, `S:scene/2d/polygon_2d.cpp:116-118` | no |
| DRAW-069 | Texture positions (`uv`) only count when there are as many as points. Otherwise the texture is laid on by position, with its own offset, turn and scale. | `S:scene/2d/polygon_2d.cpp:221-240` | no |
| DRAW-070 | Colours per corner only count when there are as many as points. Otherwise the whole shape gets `color`. | `S:scene/2d/polygon_2d.cpp:310-319` | no |
| DRAW-071 | `invert_enabled` fills everything around the shape instead, up to `invert_border` (default 100) outside it. Useful for holes and spotlights. | `C:Polygon2D.invert_enabled`, `S:scene/2d/polygon_2d.cpp:170-219` | no |
| DRAW-072 | A `Polygon2D` can be cut into several polygons with points inside, and bent by a skeleton, with at most 4 bones per point. | `C:Polygon2D.polygons`, `S:scene/2d/polygon_2d.cpp:242-304` | no |
| DRAW-073 | A picture with much empty space can be turned into a mesh that follows its outline. Fewer transparent pixels are drawn then, which helps on phones. | `M:tutorials/2d/2d_meshes.rst` | no |
| DRAW-074 | `MultiMeshInstance2D` draws thousands of copies of one shape in one call, each with its own place and colour. They aren't nodes, and they are shown or hidden together. | `C:MultiMeshInstance2D`, `C:MultiMesh` | partly: a layer draws many pictures in one call, all from sheets |
| DRAW-075 | Estella: `ShapeRenderer` draws a circle, capsule or rounded rectangle of 100 × 100 by default, as a component that is sorted like a sprite. | `E:docs/astro/src/content/docs/graphics/sprites/effects.mdx` | no |

**Easy to get wrong**
- DRAW-069 and DRAW-070: one entry too few and the whole list is ignored. The class reference says that missing colours are filled in; the code doesn't do that.
- DRAW-065: the same holds for `Polygon2D.antialiased`. Setting it has no effect in 4.6.

## What is drawn at all, and what is drawn together

| # | Spec | Source | Lasse |
|---|---|---|---|
| DRAW-082 | An item is only sent to the graphics card when its rectangle touches the screen. Its children are always looked at too, each by itself, so a parent off screen costs little and hides nothing. | `S:servers/rendering/renderer_canvas_cull.cpp:259`, `S:servers/rendering/renderer_canvas_cull.cpp:478-490` | no: every picture of a room is handed to PixiJS |
| DRAW-083 | When the transparency of an item, multiplied down the tree, is below 0.007, it and everything below it is skipped. `self_modulate` doesn't count for this. | `S:servers/rendering/renderer_canvas_cull.cpp:326-330`, `S:servers/rendering/renderer_canvas_cull.cpp:268` | no: a node has no transparency |
| DRAW-084 | Neighbours in the order of drawing go to the graphics card in one draw call when they share texture, material, blend mode, `texture_filter`, `texture_repeat`, clipping, and being lit or not. The first difference starts a new call. | `S:drivers/gles3/rasterizer_canvas_gles3.cpp:601-605`, `S:drivers/gles3/rasterizer_canvas_gles3.cpp:622-637`, `S:drivers/gles3/rasterizer_canvas_gles3.cpp:817-829`, `S:drivers/gles3/rasterizer_canvas_gles3.cpp:878-883`, `S:drivers/gles3/rasterizer_canvas_gles3.cpp:926-930`, `S:drivers/gles3/rasterizer_canvas_gles3.cpp:941-947` | differs: PixiJS joins neighbours, and can join several textures in one call |
| DRAW-085 | Place, turn, scale, colour, mirroring and the part of the sheet can differ within one draw call. A thousand sprites of one sheet are then one call. | `S:drivers/gles3/rasterizer_canvas_gles3.cpp:892-895`, `S:drivers/gles3/rasterizer_canvas_gles3.cpp:953-978`, `S:drivers/gles3/rasterizer_canvas_gles3.h:206-215` | yes: done by PixiJS |
| DRAW-086 | Only neighbours are joined. A, B, A with two textures is three calls; nothing is moved to save one. | `S:drivers/gles3/rasterizer_canvas_gles3.cpp:598-661`, `S:drivers/gles3/rasterizer_canvas_gles3.cpp:941-942` | yes: PixiJS keeps the order |
| DRAW-087 | Polygons and meshes are never joined: each is a draw call of its own. A `MultiMesh` or a particle effect is one call for all its copies. | `S:drivers/gles3/rasterizer_canvas_gles3.cpp:1094-1098`, `S:drivers/gles3/rasterizer_canvas_gles3.cpp:1178-1182`, `S:drivers/gles3/rasterizer_canvas_gles3.cpp:1193-1214` | no: a room has none of these |
| DRAW-088 | A draw call takes at most 16,384 pictures (a setting of the project). After that a new one starts. The class reference says that the rest isn't drawn; the code does draw it. | `C:ProjectSettings.rendering/gl_compatibility/item_buffer_size`, `S:drivers/gles3/rasterizer_canvas_gles3.cpp:1550-1571`, `S:drivers/gles3/rasterizer_canvas_gles3.cpp:2787` | no: PixiJS decides |
| DRAW-089 | A `CanvasGroup`, a clipping item, a copy of the screen and the next canvas layer all end the current draw call, even when the pictures are the same. | `S:drivers/gles3/rasterizer_canvas_gles3.cpp:463-471`, `S:drivers/gles3/rasterizer_canvas_gles3.cpp:501`, `S:drivers/gles3/rasterizer_canvas_gles3.cpp:518-528`, `S:drivers/gles3/rasterizer_canvas_gles3.cpp:589-592` | no |

**Easy to get wrong**
- DRAW-086: two sheets in turn, for example trees and bushes sorted by y, give a draw call per picture. One sheet for both solves it.
- DRAW-076: a child with a z index falls out of a group that fades, and stays fully visible.

# SORT: what is in front

## Order in the tree

| # | Spec | Source | Lasse |
|---|---|---|---|
| SORT-001 | Items are drawn in the order of the tree: a parent first, then its children from first to last. What is drawn later is in front. | `C:CanvasItem`, `S:scene/main/canvas_item.cpp:453-466` | yes |
| SORT-002 | A child with everything below it is drawn before its next sibling. | `C:CanvasItem` | yes |
| SORT-003 | `move_to_front` makes an item the last child of its parent. It only changes the order among siblings. | `S:scene/main/canvas_item.cpp:486-492` | partly: `add` can place a child before another, but there is no way to move one later |
| SORT-004 | `show_behind_parent` (default false) draws an item behind its parent instead of in front of it. | `C:CanvasItem.show_behind_parent`, `S:scene/main/canvas_item.cpp:1190-1197` | no |
| SORT-036 | `show_behind_parent` only works between a child and a parent with the same z index. For a child of an item that sorts by y it does nothing: there only the y counts. | `S:servers/rendering/renderer_canvas_cull.cpp:78-99`, `S:servers/rendering/renderer_canvas_cull.cpp:478-490`, `S:servers/rendering/renderer_canvas_cull.cpp:437-469` | no |
| SORT-005 | `top_level` (default false) cuts an item loose: it no longer takes over the position, colour and z of its parent, and is drawn in front of items that aren't top level. It stays in the tree. | `C:CanvasItem.top_level`, `S:scene/main/canvas_item.cpp:520-543` | no |
| SORT-006 | A `top_level` item is still hidden together with its parent. | `S:scene/main/canvas_item.cpp:92-111` | no |
| SORT-007 | The order of drawing doesn't change the order in which scripts run. | `C:CanvasItem.z_index` | yes |

## The z index

| # | Spec | Source | Lasse |
|---|---|---|---|
| SORT-008 | `z_index` moves an item in front of (higher) or behind (lower) others, whatever the tree says. 0 by default. With the same z, the tree decides. | `C:CanvasItem.z_index` | no |
| SORT-009 | The z index goes from −4096 to 4096. A value outside gives an error, and the old one stays. | `S:scene/main/canvas_item.cpp:666-673`, `C:RenderingServer.CANVAS_ITEM_Z_MAX` | no |
| SORT-010 | `z_as_relative` (default true) adds the parent's z to the item's own. A child of a parent at 2 with its own z of 3 is at 5. Off, it is at 3. | `C:CanvasItem.z_as_relative`, `S:scene/main/canvas_item.cpp:694-704` | no |
| SORT-037 | A sum of z indexes that goes outside −4096 to 4096 gives no error; it becomes the limit. | `S:servers/rendering/renderer_canvas_cull.cpp:431-435` | no |
| SORT-011 | The z index works within one canvas layer only. A higher layer is in front of every z of a lower one. | `C:CanvasLayer`, `C:CanvasLayer.layer` | no |
| SORT-012 | The z index doesn't change which control gets a click, and not which item gets input first: the tree decides about that. | `C:CanvasItem.z_index` | no |

## Sorting by y

| # | Spec | Source | Lasse |
|---|---|---|---|
| SORT-013 | `y_sort_enabled` (default false) draws the children of an item from low y to high y, so what stands lower on the screen is in front. | `C:CanvasItem.y_sort_enabled`, `C:RenderingServer.canvas_item_set_sort_children_by_y` | yes: `sorted` |
| SORT-014 | The item takes part with its own picture, at y 0 of its own space. A child with a negative y is therefore drawn behind the picture of its parent, one at 0 or lower on the screen in front. (The class reference only speaks of the children.) | `S:servers/rendering/renderer_canvas_cull.cpp:443-459`, `S:servers/rendering/renderer_canvas_cull.h:115-124` | differs: the parent's own picture is always behind its children |
| SORT-015 | What counts is the y of a child's own position, not the bottom of its picture. Move the picture up (`offset`) so that the position is at the feet. | `C:CanvasItem.y_sort_enabled`, `M:tutorials/2d/using_tilesets.rst` | yes: sheets can have their middle at the feet |
| SORT-016 | When a child of a sorted item also has y-sort on, its children are sorted together with the children of the item above, as one list. This is how a character sorts between tiles and trees in different branches. | `C:CanvasItem.y_sort_enabled` | differs: each sorted node sorts its own children apart |
| SORT-017 | A child without y-sort is placed at its own y with everything below it, as a whole. | `C:CanvasItem.y_sort_enabled` | yes |
| SORT-038 | A sorted item inside a sorted one gives its own picture a place at its own y, apart from its children. One of them can end up behind the parent, with others in between. | `S:servers/rendering/renderer_canvas_cull.cpp:130-155`, `S:servers/rendering/renderer_canvas_cull.cpp:460-469` | differs: a node and its children stay together |
| SORT-039 | What is compared is the y in the space of the outermost sorted item. Turning or mirroring that item doesn't change the order, also when it stands upside down on the screen. | `S:servers/rendering/renderer_canvas_cull.cpp:446`, `S:servers/rendering/renderer_canvas_cull.cpp:131`, `S:servers/rendering/renderer_canvas_cull.h:117-123` | differs: the y in the world |
| SORT-040 | Turning, mirroring or scaling a child doesn't change its place in the order, because only its position counts. For a sorted item in between it does matter, as it moves the positions of its children. | `S:servers/rendering/renderer_canvas_cull.cpp:131`, `S:servers/rendering/renderer_canvas_cull.h:117-123` | partly: true for a child, but there is no turning, and items in between sort apart |
| SORT-041 | Hidden items are left out, with everything below them. Showing one again puts it back at the place of its y. | `S:servers/rendering/renderer_canvas_cull.cpp:113-115`, `S:servers/rendering/renderer_canvas_cull.cpp:306-308` | yes |
| SORT-042 | With "snap 2D transforms to pixel" on, positions are rounded before sorting. Two items less than a pixel apart can then count as equal, and the tree decides. | `S:servers/rendering/renderer_canvas_cull.cpp:116-128` | no |
| SORT-018 | Sorting by y only happens between items with the same z index. | `C:CanvasItem.y_sort_enabled` | no: there is no z index |
| SORT-043 | Being in one sorted list doesn't change the z index: each item still adds its own to that of its real parent. So a z on a branch lifts the whole branch out of the sorting. | `S:servers/rendering/renderer_canvas_cull.cpp:143-154`, `S:servers/rendering/renderer_canvas_cull.cpp:430-435` | no: there is no z index |
| SORT-019 | With the same y, or as good as the same, the order in the tree decides: a parent before its children, siblings from first to last. | `S:servers/rendering/renderer_canvas_cull.h:115-124`, `S:servers/rendering/renderer_canvas_cull.cpp:130-155` | yes: ties keep the order of the tree |
| SORT-020 | Lasse and Estella compare the y in the world, so a child that is scaled or moved with its parent sorts at the place where it is seen. | `E:src/esengine/renderer/draw/DrawCommand.hpp:311` | yes |

**Easy to get wrong**
- SORT-015: a tree with its position in the middle is drawn in front of a player who stands before its trunk.
- SORT-014: a sorted map node with a picture of its own (a floor) covers every child with a negative y. Put the floor in a node of its own, before the sorted one.
- SORT-016: forgetting it on one node in between makes a whole branch one block, which is in front or behind as a whole.
- SORT-008: raising the z of one sprite takes it out of the y-sorting (SORT-018).

## Canvas layers

| # | Spec | Source | Lasse |
|---|---|---|---|
| SORT-021 | A `CanvasLayer` draws what is below it on a layer of its own, that doesn't move with the camera. `layer` is 1 by default; the normal scene is 0. Higher is in front, negative is behind. | `C:CanvasLayer.layer`, `M:tutorials/2d/canvas_layers.rst` | no: everything in a room moves with the camera |
| SORT-022 | The place of a layer in the tree doesn't matter for the order; only its number does. With the same number, its place among its own siblings is used, also when the two layers have different parents. The class reference doesn't promise that. | `M:tutorials/2d/canvas_layers.rst`, `C:CanvasLayer.layer`, `S:scene/main/canvas_layer.cpp:206`, `S:servers/rendering/renderer_viewport.cpp:517`, `S:servers/rendering/renderer_viewport.cpp:1328-1335` | no |
| SORT-023 | Hiding a layer hides the items directly below it, but not a second `CanvasLayer` below it. | `C:CanvasLayer.visible`, `S:scene/main/canvas_layer.cpp:49-65` | no |
| SORT-044 | The layers are drawn one after the other, each complete with its own z indexes and its own sorting by y. Nothing can be sorted across two layers. | `S:servers/rendering/renderer_viewport.cpp:662-688`, `S:servers/rendering/renderer_canvas_cull.cpp:70-108` | no: there are no layers |
| SORT-024 | A layer doesn't take over position, colour or y-sorting from the nodes above it. | `C:CanvasLayer`, `S:scene/main/canvas_item.cpp:234-285` | no |
| SORT-025 | `follow_viewport_enabled` (default false) lets a layer move with the camera after all. With `follow_viewport_scale` (1.0) other than 1 it moves faster or slower, as if nearer or further away. | `C:CanvasLayer.follow_viewport_scale`, `S:scene/main/canvas_layer.cpp:91-101` | no |
| SORT-026 | A layer has its own `offset`, `rotation` and `scale`: it turns and scales first, then moves. | `S:scene/main/canvas_layer.cpp:104-105` | no |
| SORT-027 | A layer can draw into another viewport (`custom_viewport`). One layer is drawn in one viewport only. | `C:CanvasLayer.custom_viewport`, `S:scene/main/canvas_layer.cpp:171-190` | no |

## Estella's order

| # | Spec | Source | Lasse |
|---|---|---|---|
| SORT-028 | The order is decided by layer first, then `order`, then the rule of the layer, and last by the order in the scene. | `E:docs/astro/src/content/docs/graphics/sprites/sorting.mdx`, `E:src/esengine/renderer/draw/DrawCommand.hpp:311-327` | no |
| SORT-029 | A project has 32 layers with a name, at 0 to 31. A camera can leave out layers (`cullingMask`). A draw outside those is seen by every camera. | `E:docs/astro/src/content/docs/graphics/sprites/sorting.mdx`, `E:src/esengine/renderer/draw/DrawList.hpp:265-274` | no |
| SORT-030 | `order` goes from −128 to 127. A value outside becomes the nearest limit, and doesn't wrap round. | `E:src/esengine/renderer/draw/DrawCommand.hpp:277-283` | no |
| SORT-031 | Each layer has a rule: by depth (z, default), by y, by the tree, or with a real depth buffer. When several are set, y wins, then the tree. | `E:src/esengine/renderer/draw/DrawList.hpp:283-291` | differs: a rule per parent node |
| SORT-032 | In a layer sorted by y, an `order` other than 0 is stronger than y. That way a shadow stays under its owner. | `E:src/esengine/renderer/draw/DrawCommand.hpp:305-313` | no |
| SORT-045 | In a layer sorted by y, the position of the object counts (`Transform`), whatever the `pivot` of the picture. For particles it is the place of the emitter. | `E:src/esengine/renderer/plugins/SpritePlugin.cpp:352-363`, `E:src/esengine/renderer/plugins/ParticlePlugin.cpp:270` | yes: also the position |
| SORT-046 | With exactly the same y, the shader and the blend mode come before the order in the scene. Two objects with different materials can so end up the other way round than in the scene. | `E:src/esengine/renderer/draw/DrawCommand.hpp:298-300`, `E:src/esengine/renderer/draw/DrawCommand.hpp:309-326`, `E:src/esengine/renderer/draw/DrawList.cpp:20-31` | differs: only the order of the tree decides |
| SORT-033 | A `SortingGroup` (layer 0, order 0) makes everything below it one block, that is placed with the layer, order and y of the group. Groups can be in groups. | `E:docs/astro/src/content/docs/graphics/sprites/sorting.mdx`, `E:src/esengine/renderer/draw/DrawList.hpp:293-303` | partly: a child of a sorted node is always one block |
| SORT-034 | Something without a group, with the same layer and order as a group, may end up between its parts. The order isn't fixed. | `E:docs/astro/src/content/docs/graphics/sprites/sorting.mdx` | no |
| SORT-035 | Sorting by y costs more draw calls, because neighbours in the order often use other sheets. Pictures in one atlas help. | `E:docs/astro/src/content/docs/graphics/sprites/sorting.mdx` | partly: rows of the same sheet are drawn together |

**Godot and Estella differ**
- Godot chooses per item, along the tree (SORT-001, SORT-008, SORT-013). Estella ignores the tree by default and uses layers with a name (SORT-028).
- In Godot a character of several parts is one block unless you say otherwise (SORT-017). In Estella it needs a `SortingGroup` (SORT-033).
- A z index outside the range is refused in Godot (SORT-009) and limited in Estella (SORT-030).

# SPRITE: pictures

## The sprite

| # | Spec | Source | Lasse |
|---|---|---|---|
| SPRITE-001 | A `Sprite2D` shows one texture. Without one it draws nothing. | `C:Sprite2D`, `S:scene/2d/sprite_2d.cpp:158-161` | yes: a cell of a sheet |
| SPRITE-002 | `centered` (default true) puts the middle of the picture on the position. Off, the top left corner is there. | `C:Sprite2D.centered`, `S:scene/2d/sprite_2d.cpp:113-116` | partly: the point is set per sheet (`feet`), the middle without it |
| SPRITE-003 | `offset` (default 0, 0) moves the picture, not the node. It turns and scales with the node. | `C:Sprite2D.offset` | partly: only through the sheet |
| SPRITE-004 | A centred picture with an odd size lies on half pixels and gets blurred or uneven. Use even sizes, turn `centered` off, or turn on snapping. | `C:Sprite2D.centered` | partly: Lasse doesn't warn or snap |
| SPRITE-005 | `flip_h` and `flip_v` mirror the picture in its own rectangle. The rectangle stays where it is. | `S:scene/2d/sprite_2d.cpp:124-129` | differs: `flipped` mirrors left and right, about the feet |
| SPRITE-006 | So with an `offset`, a mirrored sprite stays at the same side of the node. Mirror the offset in code as well, or scale the parent by −1. | `S:scene/2d/sprite_2d.cpp:113-129` | differs: the offset is mirrored too |
| SPRITE-007 | `hframes` and `vframes` (both 1) divide the picture in equal cells. `frame` counts from 0, from left to right and then down. | `C:Sprite2D.hframes`, `S:scene/2d/sprite_2d.cpp:106-111` | yes: columns and rows of the sheet |
| SPRITE-008 | A `frame` that doesn't exist gives an error, and the old one stays. | `S:scene/2d/sprite_2d.cpp:295-296` | yes: an error |
| SPRITE-009 | `frame_changed` comes only when the frame really changes. | `S:scene/2d/sprite_2d.cpp:298-304` | no |
| SPRITE-010 | Changing `hframes` keeps the same row and column if they still exist; otherwise `frame` becomes 0. This doesn't send `frame_changed`. | `S:scene/2d/sprite_2d.cpp:343-368` | no: a sheet doesn't change while playing |
| SPRITE-011 | Cells of a sheet in `Sprite2D` can't have a margin or gaps. | `S:scene/2d/sprite_2d.cpp:98-111` | differs: sheets have `margin` and `gap` |
| SPRITE-012 | With `region_enabled` (default false) only `region_rect` of the texture is used. Frames then divide the region. | `C:Sprite2D.region_rect`, `S:scene/2d/sprite_2d.cpp:98-106` | no |
| SPRITE-013 | A region larger than the texture repeats it, if `texture_repeat` is on. This is the usual way to fill an area with a pattern. | `C:CanvasItem.texture_repeat`, `M:tutorials/2d/2d_parallax.rst` | no |
| SPRITE-014 | With soft filtering, pixels next to a region can leak in at its edge. `region_filter_clip_enabled` (default false) prevents it. | `C:Sprite2D.region_filter_clip_enabled` | partly: `gap` between cells helps |
| SPRITE-015 | `is_pixel_opaque` tells whether the picture has something at a position (in the sprite's own units), with mirroring counted. Outside the picture it is false. | `S:scene/2d/sprite_2d.cpp:375-420`, `C:Sprite2D.is_pixel_opaque` | no |
| SPRITE-016 | Setting another texture sends `texture_changed`; setting the same one does nothing. | `S:scene/2d/sprite_2d.cpp:174-191` | no |
| SPRITE-017 | A sprite can turn, and be scaled differently in both directions. | `C:Node2D.rotation`, `C:Node2D.scale` | no: one scale for both, and no turning |
| SPRITE-018 | Estella: a sprite has a size in units, apart from its picture. In the editor, choosing a picture sets the size to that of the picture, until someone changes the size by hand. | `E:docs/astro/src/content/docs/assets/textures.mdx`, `E:docs/astro/src/content/docs/graphics/sprites/overview.mdx` | no |
| SPRITE-019 | Estella: the `pivot` is a fraction of the size, 0.5 and 0.5 by default, and may be outside 0 to 1. | `E:docs/astro/src/content/docs/graphics/sprites/overview.mdx` | partly: `feet` of the sheet |
| SPRITE-020 | Estella: a sprite without a texture draws a white rectangle, which is useful for bars and blocks. | `E:docs/astro/src/content/docs/graphics/sprites/overview.mdx` | no: it needs a sheet |
| SPRITE-021 | Estella: a sprite library gives pictures a name by category and label, so a whole set can be exchanged (another suit). An unknown name leaves the sprite as it is, and says so once. | `E:docs/astro/src/content/docs/graphics/sprites/sprite-libraries.mdx` | no |
| SPRITE-022 | Estella: `SpriteFilter` gives a sprite an outline (width 1), a glow (2) or a shadow (3 to the side and down), without a shader. | `E:docs/astro/src/content/docs/graphics/sprites/effects.mdx` | no |

**Easy to get wrong**
- SPRITE-005: a character whose picture isn't centred seems to jump when it turns round.
- SPRITE-004: pixel art looks uneven, though everything seems right.

## Parts of a picture

| # | Spec | Source | Lasse |
|---|---|---|---|
| SPRITE-023 | An `AtlasTexture` is a rectangle of a larger texture that can be used like a texture of its own. A region with no size means the whole texture. | `C:AtlasTexture.region`, `S:scene/resources/atlas_texture.cpp:33-53` | partly: cells of a sheet, no free rectangles |
| SPRITE-024 | `margin` adds empty space around the part, so a picture whose empty edges were cut off keeps its old size. | `C:AtlasTexture.margin`, `S:scene/resources/atlas_texture.cpp:158-164` | no |
| SPRITE-025 | An `AtlasTexture` can't repeat. Put pictures that have to repeat in files of their own. | `C:AtlasTexture` | no: nothing repeats |
| SPRITE-026 | A nine-patch keeps its four corners at their own size and stretches the edges and the middle. The margins are 0 by default, so nothing is kept until you set them. | `C:NinePatchRect.patch_margin_left`, `C:NinePatchRect` | no |
| SPRITE-027 | Edges and middle can stretch (default), repeat, or repeat with a whole number of copies that are slightly stretched to fit. | `C:NinePatchRect.axis_stretch_horizontal`, `C:NinePatchRect.AXIS_STRETCH_MODE_TILE_FIT` | no |
| SPRITE-028 | The middle can be left out (`draw_center`, default true), for a frame around something. | `C:NinePatchRect.draw_center` | no |
| SPRITE-029 | Estella: a sprite draws itself repeated when it has a tile size, else as a nine-patch when its picture has borders, else plain. A tile size is stronger than borders. | `E:src/esengine/renderer/draw/SpriteDrawResolve.hpp:19-40` | no |
| SPRITE-030 | Estella: a repeated sprite cuts off the last copies at the edge. With more than 16,384 copies it draws one stretched picture instead. | `E:src/esengine/renderer/plugins/SpritePlugin.cpp:759`, `E:docs/astro/src/content/docs/graphics/sprites/textures.mdx` | no |
| SPRITE-031 | Estella: a folder that ends in `.atlas` is packed into one sheet at the build, and empty edges are cut away. Games keep using the names of the separate pictures. | `E:docs/astro/src/content/docs/assets/textures.mdx` | no |
| SPRITE-032 | Estella: an atlas can be made while playing: at most 2048 pixels, 2 pixels between pictures. A picture that doesn't fit is an error. | `E:docs/astro/src/content/docs/graphics/drawing/render-textures.mdx` | no |

## Sharp or soft

| # | Spec | Source | Lasse |
|---|---|---|---|
| SPRITE-033 | `texture_filter` says how a picture is enlarged: nearest (sharp pixels) or linear (soft), with or without mipmaps. An item takes over the setting of the item above it; at the top is the project's setting, which is linear. | `C:CanvasItem.texture_filter`, `S:scene/main/canvas_item.cpp:1625-1640` | differs: set for the game (`pixelArt`) or per sheet (`smooth`) |
| SPRITE-034 | A change goes down to all items that follow their parent. It stops at an item with its own setting, and at `top_level` items. | `S:scene/main/canvas_item.cpp:1647-1662` | no |
| SPRITE-035 | `texture_repeat` is off (default), on, or mirrored. Off, the pixels at the edge are stretched outward; a border of one transparent pixel hides that. | `C:CanvasItem.texture_repeat`, `C:CanvasItem.TEXTURE_REPEAT_DISABLED` | no |
| SPRITE-036 | Without mipmaps, a picture that is shown much smaller becomes grainy and flickers when it moves. Mipmaps solve it, cost a third more memory, and can make it softer. They are off by default in 2D. | `M:tutorials/assets_pipeline/importing_images.rst:360-374`, `M:tutorials/rendering/multiple_resolutions.rst` | no: no mipmaps |
| SPRITE-037 | The colour of fully transparent pixels can show as a dark edge with soft filtering. The import fixes that by giving them the colour of their neighbours, on by default. | `M:tutorials/assets_pipeline/importing_images.rst:400-411` | no |
| SPRITE-038 | A texture is at most 16,384 × 16,384 pixels. Many phones and browsers allow less, so the import can limit the longer side. | `C:Texture2D`, `M:tutorials/assets_pipeline/importing_images.rst:466-480` | no: no check of the size |
| SPRITE-039 | `snap_2d_transforms_to_pixel` (default false) rounds the position of items to whole pixels when drawing. The position in the game stays exact. | `C:ProjectSettings.rendering/2d/snap/snap_2d_transforms_to_pixel` | no |
| SPRITE-040 | `snap_2d_vertices_to_pixel` (default false) rounds the corners instead. Don't use both. | `C:ProjectSettings.rendering/2d/snap/snap_2d_vertices_to_pixel` | no |
| SPRITE-041 | Rounding makes slow movement less smooth, most of all together with a smoothed camera. | `C:ProjectSettings.rendering/2d/snap/snap_2d_transforms_to_pixel` | no |
| SPRITE-042 | Estella: filter and wrapping belong to the texture, not to the sprite. In code, setting one resets the other: a new filter turns repeating off, a new wrapping makes the filter linear. | `E:docs/astro/src/content/docs/graphics/sprites/textures.mdx` | partly: per sheet, no wrapping |
| SPRITE-043 | Estella: a new picture is imported with linear filter, mipmaps and repeating on. | `E:docs/astro/src/content/docs/assets/textures.mdx` | no |

**Easy to get wrong**
- SPRITE-033: pixel art looks blurred until the project is set to nearest.
- SPRITE-014: thin lines from the next cell show at the edge of a sprite, only at some zoom levels.
- SPRITE-036: the picture looks fine at full size and flickers on a phone.

## Pictures made while playing

| # | Spec | Source | Lasse |
|---|---|---|---|
| SPRITE-044 | A gradient can be a texture: 256 pixels wide (`GradientTexture1D`), or 64 × 64 and linear, round or square (`GradientTexture2D`). | `C:GradientTexture1D.width`, `C:GradientTexture2D` | no |
| SPRITE-045 | `AnimatedTexture` (at most 256 frames) plays wherever it is used, all copies in step. It is deprecated, because it no longer works well. | `C:AnimatedTexture` | differs: frames belong to an animated sprite |
| SPRITE-046 | What a `SubViewport` draws can be used as a texture, for a small map or a mirror. It is empty in the first frame; wait for `RenderingServer.frame_post_draw`. | `C:ViewportTexture`, `M:tutorials/rendering/viewports.rst` | no |
| SPRITE-047 | Reading pixels back from the graphics card (`get_image`) is slow. Don't do it in every frame. | `C:ViewportTexture`, `C:Texture2D.get_image` | no |
| SPRITE-048 | Estella: a camera can draw to a `RenderTexture`. Those cameras go first, so the picture of the same frame can be used. | `E:docs/astro/src/content/docs/graphics/drawing/render-textures.mdx` | no |
| SPRITE-049 | Estella: when the browser takes the graphics card away, pictures made while playing lose their content and are drawn again. | `E:docs/astro/src/content/docs/graphics/drawing/render-textures.mdx` | no: nothing is done when the graphics context is lost |

# SCREEN: the size of the screen

## Fitting the game on the screen

| # | Spec | Source | Lasse |
|---|---|---|---|
| SCREEN-001 | A game has a base size, 1152 × 648 by default. Everything is placed for that size, and the stretch mode says what happens on another one. | `C:ProjectSettings.display/window/size/viewport_width`, `C:ProjectSettings.display/window/size/viewport_height` | yes: width and height of the game |
| SCREEN-002 | Stretch mode `disabled` (default): one unit is one pixel. A larger window shows more of the world. | `C:ProjectSettings.display/window/stretch/mode`, `S:scene/main/window.cpp:1230-1232` | no |
| SCREEN-003 | Stretch mode `canvas_items`: everything is made larger, and drawn at the full sharpness of the screen. Good for drawn art and text. | `S:scene/main/window.cpp:1309-1315`, `M:tutorials/rendering/multiple_resolutions.rst` | differs: drawn at the game's size times 2 or more, then the browser scales it |
| SCREEN-004 | Stretch mode `viewport`: the game is drawn at its base size and then enlarged as one picture. Good for pixel art: all pixels are equally large, also of turned sprites. | `S:scene/main/window.cpp:1316-1326`, `M:tutorials/rendering/multiple_resolutions.rst` | no |
| SCREEN-005 | Aspect `keep` (default): the game keeps its shape, with black bars at the sides or above and below. | `C:ProjectSettings.display/window/stretch/aspect`, `S:scene/main/window.cpp:1248-1277` | partly: it keeps its shape; the page decides about the rest |
| SCREEN-006 | Aspect `ignore` stretches to fill the window, so circles become ovals. | `S:scene/main/window.cpp:1244-1247` | no |
| SCREEN-007 | `keep_width` shows more above and below on a tall screen, and has bars on a wide one. `keep_height` shows more at the sides on a wide screen. | `S:scene/main/window.cpp:1248-1277` | no |
| SCREEN-008 | `expand` never has bars: it keeps at least the base size in view and shows more in the direction where there is room. | `S:scene/main/window.cpp:1248-1277`, `C:Window.CONTENT_SCALE_ASPECT_EXPAND` | no |
| SCREEN-009 | Scale mode `integer` only enlarges by whole numbers: 640 × 360 in 1366 × 768 becomes 1280 × 720, with bars around it. `fractional` (default) would make it 2.13 times as large. | `S:scene/main/window.cpp:1282-1291`, `M:tutorials/rendering/multiple_resolutions.rst` | no |
| SCREEN-010 | An integer scale is at least 1. In a window smaller than the base size, a part of the game is cut off. | `S:scene/main/window.cpp:1282-1291` | no |
| SCREEN-011 | Bars are divided equally over both sides, rounded to whole pixels. | `S:scene/main/window.cpp:1293-1304` | no |
| SCREEN-012 | A scale factor (default 1.0) comes on top, for example as a setting for larger text and buttons. | `C:ProjectSettings.display/window/stretch/scale`, `C:Window.content_scale_factor` | no |
| SCREEN-013 | What isn't covered has the clear colour, dark grey (0.3, 0.3, 0.3). | `C:ProjectSettings.rendering/environment/defaults/default_clear_color` | yes: a background colour can be set |
| SCREEN-014 | For a game that works upright and on its side, a square base size with `expand` is advised, with menus tied to the edges. | `M:tutorials/rendering/multiple_resolutions.rst` | no |
| SCREEN-015 | For pixel art the manual advises a base of 640 × 360, mode `viewport`, aspect `keep` or `expand`, and integer scale. | `M:tutorials/rendering/multiple_resolutions.rst` | no |

**Easy to get wrong**
- SCREEN-002: by default nothing scales. The game looks right on your own screen, and tiny on a larger one.
- SCREEN-008: players with a wide screen see more of the world. Don't put secrets just outside the view, and don't place menus with fixed numbers.
- SCREEN-003: with pixel art, slightly different pixel sizes in one picture come from this mode with a scale that isn't whole.

## Pixel density and smoothness

| # | Spec | Source | Lasse |
|---|---|---|---|
| SCREEN-016 | A screen can have several pixels for one unit of the page. A game that ignores this looks blurred on phones. | `C:DisplayServer.screen_get_scale`, `M:tutorials/rendering/multiple_resolutions.rst` | yes: drawn with at least 2 pixels per unit |
| SCREEN-017 | On the web, Godot's 2D has no multisampling (MSAA). Only its soft lines work there. | `M:tutorials/rendering/renderers.rst:295`, `M:tutorials/rendering/renderers.rst:158` | differs: antialiasing is on |
| SCREEN-018 | When the screen's rate isn't a multiple of the fixed step (60), movement jitters: some frames get two steps, others none. | `M:tutorials/rendering/jitter_stutter.rst` | partly: the same problem, nothing done about it |
| SCREEN-019 | Physics interpolation (default off) draws things between their last two steps. Movement is smooth on every screen, but is shown up to one step late. | `C:ProjectSettings.physics/common/physics_interpolation`, `M:tutorials/rendering/jitter_stutter.rst` | no |
| SCREEN-020 | With interpolation, a thing that jumps to another place slides there, unless `reset_physics_interpolation` is called. | `C:Node.reset_physics_interpolation` | no |
| SCREEN-021 | The first time an effect is shown, its shader has to be prepared, and the game stutters. Show each effect for one frame while loading. | `M:tutorials/rendering/jitter_stutter.rst` | no: there are no effects yet |
| SCREEN-022 | After a long frame, at most 8 fixed steps are done to catch up. The game runs slower rather than freeze. | `C:ProjectSettings.physics/common/max_physics_steps_per_frame` | yes: at most 0.25 seconds, which is 15 steps |

## Viewports and several views

| # | Spec | Source | Lasse |
|---|---|---|---|
| SCREEN-023 | A `SubViewport` is a second screen inside the game, 512 × 512 by default and at least 2 × 2. It draws only what is below it in the tree. | `C:SubViewport.size`, `S:scene/main/viewport.cpp:1120`, `M:tutorials/rendering/viewports.rst` | no |
| SCREEN-024 | Each viewport has its own 2D world. For a split screen, give the second one the `world_2d` of the first. | `C:Viewport.world_2d`, `M:tutorials/rendering/viewports.rst` | no |
| SCREEN-025 | A `SubViewport` draws only while it is visible (default), always, never, or once and then not again. | `C:SubViewport.render_target_update_mode` | no |
| SCREEN-026 | A `SubViewportContainer` shows a viewport on the screen and passes on input. With `stretch` (default false) the viewport follows its size; setting the size by hand then only gives a warning. | `C:SubViewportContainer.stretch`, `S:scene/main/viewport.cpp:5425-5440` | no |
| SCREEN-027 | `stretch_shrink` (default 1) draws at a half, a third and so on of the size. A cheap way to have pixel art with sharp menus over it. | `C:SubViewportContainer.stretch_shrink` | no |
| SCREEN-028 | `transparent_bg` (default false) keeps the background of a viewport transparent. | `C:Viewport.transparent_bg` | no |

## Estella's screen

| # | Spec | Source | Lasse |
|---|---|---|---|
| SCREEN-029 | One unit is one pixel of the design size, 1920 × 1080 by default. Y goes up. | `E:docs/astro/src/content/docs/core-concepts/screen/overview.mdx`, `E:docs/astro/src/content/docs/graphics/sprites/overview.mdx` | differs: y goes down |
| SCREEN-030 | The camera's height in units is fitted to the screen: fixed height (default), fixed width, expand (the largest of both), shrink (the smallest), or a mix. | `E:docs/astro/src/content/docs/core-concepts/screen/overview.mdx` | no |
| SCREEN-031 | There are no black bars, except with `IntegerMultiple`. The game always fills the screen and shows more or less of the world. | `E:docs/astro/src/content/docs/core-concepts/screen/overview.mdx`, `E:docs/astro/src/content/docs/core-concepts/screen/camera-fit.mdx` | no |
| SCREEN-032 | `pixelPerfect` (default false) rounds the zoom so that a pixel of the art is a whole number of screen pixels. It then shows a bit more of the world, never less. | `E:docs/astro/src/content/docs/core-concepts/screen/camera-fit.mdx` | no |
| SCREEN-033 | It rounds the edges of the view to whole pixels, not its middle, because the middle of an odd size lies on half a pixel. Clicks use the same rounded view. | `E:docs/astro/src/content/docs/core-concepts/screen/camera-fit.mdx` | no |
| SCREEN-034 | The safe area of a phone (no notch, no rounded corners) is known to the game, so menus can stay inside it. | `E:docs/astro/src/content/docs/core-concepts/screen/devices.mdx` | no |

**Godot and Estella differ**
- Godot scales the finished picture and may add bars (SCREEN-005). Estella changes what the camera sees (SCREEN-030).
- For pixel art, Godot draws small and enlarges (SCREEN-004); Estella draws at full size and rounds the zoom (SCREEN-032).

## Covered

Catalogued: `CanvasItem`, `CanvasLayer`, `CanvasGroup`, `CanvasModulate`, `CanvasItemMaterial` (blending), `Line2D`, `Polygon2D`, `MultiMeshInstance2D`, `Sprite2D`, `AtlasTexture`, `NinePatchRect`, `Texture2D`, gradient textures, `AnimatedTexture`, `ViewportTexture`, `VisibleOnScreenNotifier2D`, `VisibleOnScreenEnabler2D`, `Viewport` and `Window` (size and stretch), `SubViewport`, `SubViewportContainer`, and the 2D and screen project settings; the manual on custom drawing, antialiasing, meshes, canvas layers, viewports, several resolutions, jitter, importing images; Estella's guides on sprites, sorting, effects (drawing part), textures, sprite libraries, custom drawing, vector paths, render textures, texture assets and the screen.

Left out: `BackBufferCopy` and materials (in `effects.md`), `AnimatedSprite2D` (in `animation.md`), `MeshInstance2D` details (rarely used in 2D), `CanvasTexture` (in `effects.md`, with light), HDR 2D (not on the web), windows of the desktop (not for a browser), Estella's fog of war, cover fading, rain shelter and footsteps (game features, not drawing), ground bands (2.5D), `BitmapText` (text), depth-buffer layers (2.5D). Read in the code: how Godot's drawing server sorts, skips and joins items, in the version for browsers. Not reached: its other renderers, the definition of the key that orders canvas layers (only its use), and what counts as "as good as the same" y (SORT-019).
