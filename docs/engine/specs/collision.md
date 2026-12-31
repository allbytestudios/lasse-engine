# Collision

Shapes, layers, walls, characters that move, rigid bodies, questions to the world ("what is here?") and joints. Areas and triggers have their own file, `areas.md`. How to read this: `README.md`.

Prefixes: `SHAPE` shapes, `LAYER` layers and masks, `BODY` kinds of bodies, `CHAR` moving a character, `QUERY` rays and other questions, `JOINT` joints.

# SHAPE: shapes

## Kinds of shapes

| # | Spec | Source | Lasse |
|---|---|---|---|
| SHAPE-001 | A `CollisionShape2D` or `CollisionPolygon2D` counts only as a **direct** child of a body or area. Deeper down it does nothing; the editor warns. | `S:scene/2d/physics/collision_shape_2d.cpp:55`, `S:scene/2d/physics/collision_shape_2d.cpp:171` | differs: a `Shape` anywhere else is an error |
| SHAPE-002 | One object can have many shapes. They act as one: they never collide with each other. | `M:tutorials/physics/collision_shapes_2d.rst` | yes for solids and areas; a character has one circle |
| SHAPE-003 | `CircleShape2D`: `radius`, default 10. Below 0 is an error. | `C:CircleShape2D.radius`, `S:scene/resources/2d/circle_shape_2d.cpp:46` | yes: also refuses 0 |
| SHAPE-004 | `RectangleShape2D`: `size` is the full width and height, default 20 × 20, centered on the node. Below 0 is an error. | `C:RectangleShape2D.size`, `S:scene/resources/2d/rectangle_shape_2d.cpp:61` | yes: `box`, with width and height |
| SHAPE-005 | `CapsuleShape2D`: `radius` 10 and `height` 30 by default. The height includes both round ends. | `C:CapsuleShape2D.height`, `C:CapsuleShape2D.radius` | started |
| SHAPE-006 | The height is never less than twice the radius. Setting one of them changes the other to fit. | `S:scene/resources/2d/capsule_shape_2d.cpp:61`, `S:scene/resources/2d/capsule_shape_2d.cpp:78` | started: width and height are given, and a height below the width isn't checked in the same way |
| SHAPE-007 | `mid_height` is the straight part between the round ends: height minus twice the radius. | `S:scene/resources/2d/capsule_shape_2d.cpp:93` | no |
| SHAPE-008 | `SegmentShape2D`: one line from `a` (0, 0) to `b` (0, 10). It blocks from both sides. | `C:SegmentShape2D.a`, `C:SegmentShape2D.b` | no: a thin box does the same |
| SHAPE-009 | `WorldBoundaryShape2D`: an endless line. Everything behind it is solid. `normal` (0, −1) points to the free side, `distance` 0 moves the line. A normal of zero is an error. | `C:WorldBoundaryShape2D.normal`, `S:scene/resources/2d/world_boundary_shape_2d.cpp:64` | no |
| SHAPE-010 | `ConvexPolygonShape2D`: a filled outline without dents. Points that turn the wrong way round are reversed. With a dent there is only a warning, and it collides wrongly. | `S:scene/resources/2d/convex_polygon_shape_2d.cpp:66`, `C:ConvexPolygonShape2D.points` | differs: an outline may have dents |
| SHAPE-011 | `set_point_cloud` makes the smallest outline without dents around loose points. | `C:ConvexPolygonShape2D.set_point_cloud`, `S:scene/resources/2d/convex_polygon_shape_2d.cpp:80` | no |
| SHAPE-012 | `ConcavePolygonShape2D`: loose lines, two points each. It is **hollow**. It is meant for things that stand still. | `C:ConcavePolygonShape2D.segments`, `M:tutorials/physics/collision_shapes_2d.rst` | differs: an outline is filled in areas, and in walls its lines block |
| SHAPE-013 | Two hollow shapes never collide with each other. There is one warning. | `S:modules/godot_physics_2d/godot_collision_solver_2d.cpp:260` | no |
| SHAPE-014 | `SeparationRayShape2D`: a line, `length` 20, that pushes the body away until its end is free. It keeps a character above the ground, over small steps. `slide_on_slope` is off by default. | `C:SeparationRayShape2D.length`, `C:SeparationRayShape2D.slide_on_slope`, `S:modules/godot_physics_2d/godot_space_2d.cpp:757` | no |
| SHAPE-015 | `CollisionPolygon2D` with `BUILD_SOLIDS` (default) cuts an outline with dents into filled parts. `BUILD_SEGMENTS` makes hollow lines around it, closed at the end. | `C:CollisionPolygon2D.build_mode`, `S:scene/2d/physics/collision_polygon_2d.cpp:69` | differs: no cutting needed |
| SHAPE-016 | Fewer than 3 points (solid) or 2 (lines) give no collision, without an error; the editor warns. | `S:scene/2d/physics/collision_polygon_2d.cpp:45`, `S:scene/2d/physics/collision_polygon_2d.cpp:59`, `S:scene/2d/physics/collision_polygon_2d.cpp:232` | differs: an error |
| SHAPE-017 | Estella has box, circle, capsule, segment, polygon and chain. Sizes are in metres: a box has `halfExtents` 0.5, a circle radius 0.5, a capsule radius 0.25 and half height 0.5. | `E:docs/gameplay/physics-2d/bodies.mdx` | differs: pixels |
| SHAPE-018 | Estella: a box always has corners rounded by 0.05 m, which can't be changed. | `E:docs/gameplay/physics-2d/bodies.mdx` | differs: sharp corners |
| SHAPE-019 | Estella: a polygon with dents or more than 8 corners is cut into parts. When its lines cross each other, the outline around all points is used instead. | `E:docs/gameplay/physics-2d/bodies.mdx`, `E:sdk/src/physics/PhysicsSystem.ts:133` | partly: dents work; crossing lines aren't checked |
| SHAPE-020 | Estella: a chain is a line of at least 4 points, a loop by default, for ground and caves. It can't be a sensor and its points can't change while the game runs. | `E:docs/gameplay/physics-2d/bodies.mdx`, `E:sdk/src/physics/PhysicsSystem.ts:159` | no |
| SHAPE-021 | Estella: a segment blocks from one side only. | `E:docs/gameplay/physics-2d/bodies.mdx` | no |

## Changing and sharing shapes

| # | Spec | Source | Lasse |
|---|---|---|---|
| SHAPE-022 | A shape is a resource. Two nodes with the same one change together: making one circle larger makes all larger. `duplicate()` or `resource_local_to_scene` separates them. | `M:tutorials/physics/troubleshooting_physics_issues.rst`, `C:Resource.resource_local_to_scene` | yes: each `Shape` has its own size |
| SHAPE-023 | `disabled` (default false) takes one shape out of collision. Its outline is drawn grey. | `C:CollisionShape2D.disabled`, `S:scene/2d/physics/collision_shape_2d.cpp:99` | no: only a whole solid (`active`) |
| SHAPE-024 | `disabled` can't be changed inside a physics signal; use `set_deferred`. | `S:modules/godot_physics_2d/godot_physics_server_2d.cpp:654` | no |
| SHAPE-025 | Collision shapes mustn't be scaled, by themselves or through a parent. Change the size instead. | `M:tutorials/physics/physics_introduction.rst`, `M:tutorials/physics/troubleshooting_physics_issues.rst` | differs: one scale for both directions works |
| SHAPE-026 | Estella: the size of a collider ignores the entity's scale. | `E:sdk/src/physics/PhysicsSystem.ts:82` | differs: scale counts |
| SHAPE-027 | Simple shapes (circle, rectangle, capsule) are the fastest; outlines with many points are slow. | `M:tutorials/physics/collision_shapes_2d.rst`, `M:tutorials/physics/troubleshooting_physics_issues.rst` | yes: the same advice |
| SHAPE-028 | `custom_solver_bias` (0 to 1, default 0) decides how hard two shapes are pushed apart; 0 uses the project's value. | `C:Shape2D.custom_solver_bias` | no |
| SHAPE-029 | `debug_color` is the color of the shape in the editor and with visible collision shapes switched on. | `C:CollisionShape2D.debug_color` | partly: the editor draws shapes; no choice of color |
| SHAPE-030 | `Shape2D` can be compared without the world: `collide`, `collide_with_motion` and `collide_and_get_contacts` (up to 16 pairs of points). | `C:Shape2D.collide`, `C:Shape2D.collide_with_motion`, `S:scene/resources/2d/shape_2d.cpp:63` | no |

## One-way collision

| # | Spec | Source | Lasse |
|---|---|---|---|
| SHAPE-031 | `one_way_collision` (default false): the shape blocks only what comes from its own top. From below and from the side things pass. The direction turns with the node. | `C:CollisionShape2D.one_way_collision`, `S:modules/godot_physics_2d/godot_space_2d.cpp:640`, `S:modules/godot_physics_2d/godot_space_2d.cpp:806` | no |
| SHAPE-032 | `one_way_collision_margin` (default 1 pixel) is how deep something may be in the shape and still be put on top. Faster things need more. | `C:CollisionShape2D.one_way_collision_margin`, `S:modules/godot_physics_2d/godot_space_2d.cpp:642` | no |
| SHAPE-033 | The margin is never less than the body's own safe margin, and grows by how far a moving platform moved in that step. | `S:modules/godot_physics_2d/godot_space_2d.cpp:643`, `S:modules/godot_physics_2d/godot_space_2d.cpp:655` | no |
| SHAPE-034 | Someone who is already in the shape and moves up through it isn't stopped. | `S:modules/godot_physics_2d/godot_space_2d.cpp:803` | no |
| SHAPE-035 | For rigid bodies it is decided when they first touch, and stays that way until they are apart. | `S:modules/godot_physics_2d/godot_body_pair_2d.cpp:299`, `S:modules/godot_physics_2d/godot_body_pair_2d.cpp:319` | no |
| SHAPE-036 | It has no effect in areas; the editor warns. | `S:scene/2d/physics/collision_shape_2d.cpp:181` | no |
| SHAPE-037 | Dropping through isn't built in. The usual way is to switch off a mask bit of the character for a moment, or to add an exception. | `C:CollisionObject2D.set_collision_mask_value`, `C:PhysicsBody2D.add_collision_exception_with` | no |
| SHAPE-038 | Estella: `OneWayPlatform2D` on a body, `normal` (0, 1), is solid on that side only. It is in the world's directions unless `localSpace` is on. | `E:docs/gameplay/physics-2d/bodies.mdx` | no |
| SHAPE-039 | Estella: a character has `dropThrough`, which lets it pass all one-way platforms while it is on. | `E:docs/gameplay/physics-2d/characters.mdx`, `E:src/esengine/bindings/modules/physics/PhysicsQueries.cpp:83` | no |

**Easy to get wrong**
- A shape as grandchild of the body does nothing (SHAPE-001).
- Making one enemy larger makes them all larger (SHAPE-022).
- A hollow outline doesn't keep things out that are already in it (SHAPE-012).

**Godot and Estella differ**
- Godot measures in pixels, y down. Estella's bodies are in metres, y up, with 100 pixels to a metre (SHAPE-017).
- One-way is a switch on the shape in Godot (SHAPE-031) and a component on the body in Estella.

# LAYER: layers and masks

## Who meets whom

| # | Spec | Source | Lasse |
|---|---|---|---|
| LAYER-001 | A layer says where something is, a mask says what it looks for. Both have 32 bits and are 1 by default. | `C:CollisionObject2D.collision_layer`, `C:CollisionObject2D.collision_mask`, `M:tutorials/physics/physics_introduction.rst` | differs: names; a solid is in "walls", a character in "people" and is blocked by "walls" |
| LAYER-002 | A moving character is stopped by what **its own mask** has. Whether the other one looks for it doesn't matter. | `S:modules/godot_physics_2d/godot_space_2d.cpp:516`, `S:modules/godot_physics_2d/godot_collision_object_2d.h:186` | yes: `blockedBy` |
| LAYER-003 | Between rigid bodies each side decides for itself. When only A looks for B, A bounces off and B isn't moved. | `S:modules/godot_physics_2d/godot_body_pair_2d.cpp:258` | no |
| LAYER-004 | Layers can have names in the project's settings (`layer_names/2d_physics/layer_1`). They only help the editor; code uses numbers. | `C:ProjectSettings`, `M:tutorials/physics/physics_introduction.rst` | differs: names are what code uses |
| LAYER-005 | `set_collision_mask_value(number, on)` counts from 1, while the bits of `collision_mask` count from 0: layer 3 has the value 4. | `S:scene/2d/physics/collision_object_2d.cpp:155`, `C:CollisionObject2D.set_collision_mask_value` | differs: no numbers |
| LAYER-006 | `add_collision_exception_with(body)` lets two bodies ignore each other. One call on one side is enough for both. | `C:PhysicsBody2D.add_collision_exception_with`, `S:modules/godot_physics_2d/godot_space_2d.cpp:518` | no |
| LAYER-007 | An exception isn't only for characters and rigid bodies, but areas can't have one: the other must be a `PhysicsBody2D`, else an error. | `S:scene/2d/physics/physics_body_2d.cpp:162` | no |
| LAYER-008 | `collision_priority` (default 1, must be above 0): when a character is stuck in several things, it is pushed out of the one with the highest value more strongly. | `C:CollisionObject2D.collision_priority`, `S:modules/godot_physics_2d/godot_space_2d.cpp:718`, `S:modules/godot_physics_2d/godot_collision_object_2d.h:170` | no |
| LAYER-009 | Changing a layer or mask counts from the next move or step, also inside signals. | `S:modules/godot_physics_2d/godot_physics_server_2d.cpp:488`, `S:modules/godot_physics_2d/godot_collision_object_2d.h:157` | yes: from the next move |
| LAYER-010 | Estella: solid things collide only when both masks agree. 16 layers; a matrix in the project settings can decide for all. | `E:docs/gameplay/physics-2d/bodies.mdx`, `E:sdk/src/physics/PhysicsSystem.ts:66` | differs: one direction |

**Easy to get wrong**
- A character walks through a wall although the wall's mask is right: only the character's mask counts (LAYER-002).

**Godot and Estella differ**
- One side is enough in Godot (LAYER-002); Estella wants both (LAYER-010).

# BODY: kinds of bodies

## Static bodies

| # | Spec | Source | Lasse |
|---|---|---|---|
| BODY-001 | `StaticBody2D` is never moved by others. Setting its position puts it there at once, without pushing what is in the way. | `C:StaticBody2D`, `S:modules/godot_physics_2d/godot_body_2d.cpp:313` | yes: `Solid` |
| BODY-002 | `constant_linear_velocity` (pixels per second) and `constant_angular_velocity` move what touches it, while the body stays: a conveyor belt. Default 0. | `C:StaticBody2D.constant_linear_velocity`, `S:scene/2d/physics/static_body_2d.cpp:47` | no |
| BODY-003 | A character on such a belt is moved too, because it uses the velocity as that of a platform (CHAR-030). | `S:modules/godot_physics_2d/godot_space_2d.cpp:992`, `S:scene/2d/physics/character_body_2d.cpp:60` | no |
| BODY-004 | `physics_material_override` gives friction and bounce. Without one: friction 1, bounce 0. | `C:StaticBody2D.physics_material_override`, `S:scene/2d/physics/static_body_2d.cpp:84` | no |
| BODY-005 | Tiles that collide are joined in blocks of 16 × 16 cells, which makes fewer bodies and avoids bumps between tiles. | `C:TileMapLayer.physics_quadrant_size`, `M:tutorials/physics/troubleshooting_physics_issues.rst` | no: no tile maps yet |
| BODY-006 | Changing one cell makes the collision of its whole block again. | `S:scene/2d/tile_map_layer.cpp:806` | no: no tile maps yet |

## Moving platforms

| # | Spec | Source | Lasse |
|---|---|---|---|
| BODY-007 | `AnimatableBody2D` is moved by code or an animation, isn't pushed, and moves others. The physics works out its speed from how far it went, so that passengers go along. | `C:AnimatableBody2D`, `S:modules/godot_physics_2d/godot_body_2d.cpp:304` | no: a moved `Solid` doesn't take anyone along |
| BODY-008 | `sync_to_physics` (default true): the node's place is changed together with the physics step. For animations use the physics update of `AnimationPlayer`. | `C:AnimatableBody2D.sync_to_physics`, `S:scene/2d/physics/animatable_body_2d.cpp:88` | no |
| BODY-009 | With it on, reading `position` right after setting it gives the old place, until the next step. | `S:scene/2d/physics/animatable_body_2d.cpp:88`, `S:scene/2d/physics/animatable_body_2d.cpp:65` | no |
| BODY-010 | `move_and_collide` on it with `sync_to_physics` on is an error in the log. | `S:scene/2d/physics/physics_body_2d.cpp:70` | no |
| BODY-011 | It isn't stopped by a character. Someone who is squeezed between it and a wall ends up in one of the two. | `C:AnimatableBody2D`, `S:modules/godot_physics_2d/godot_space_2d.cpp:811` | partly: a moved solid can end up on a character, which is pushed out when it next moves |

## Rigid bodies

| # | Spec | Source | Lasse |
|---|---|---|---|
| BODY-012 | `RigidBody2D` is moved by the simulation: gravity, forces, collisions. Setting its position or velocity every frame works against it; use forces, impulses or `_integrate_forces`. | `C:RigidBody2D`, `M:tutorials/physics/rigid_body.rst` | no: rigid bodies aren't there |
| BODY-013 | `mass` 1 (above 0, else an error), `inertia` 0 = worked out from the shapes, `gravity_scale` 1. | `C:RigidBody2D.mass`, `S:scene/2d/physics/rigid_body_2d.cpp:318`, `C:RigidBody2D.gravity_scale` | no |
| BODY-014 | A force acts over time and is given in each step. An impulse acts at once and doesn't depend on the step. `apply_*` can take a place, which also makes the body turn; `apply_central_*` doesn't. | `C:RigidBody2D.apply_force`, `C:RigidBody2D.apply_impulse`, `C:RigidBody2D.apply_central_impulse` | no |
| BODY-015 | `constant_force` and `constant_torque` stay until they are set back to 0. | `C:RigidBody2D.constant_force`, `C:RigidBody2D.constant_torque` | no |
| BODY-016 | `linear_damp` and `angular_damp` (0 by default) are added to the world's values with `DAMP_MODE_COMBINE`, or take their place with `DAMP_MODE_REPLACE`. | `C:RigidBody2D.linear_damp`, `C:RigidBody2D.linear_damp_mode`, `S:modules/godot_physics_2d/godot_body_2d.cpp:533` | no |
| BODY-017 | A body that hardly moves falls asleep (`can_sleep`, default true) and costs nothing. A touch or a force wakes it. `sleeping_state_changed` tells, but not when code sets `sleeping`. | `C:RigidBody2D.can_sleep`, `C:RigidBody2D.sleeping_state_changed`, `S:modules/godot_physics_2d/godot_body_2d.cpp:704` | no |
| BODY-018 | Moving a static body away doesn't leave sleeping bodies in the air: its neighbours are woken. | `S:modules/godot_physics_2d/godot_body_2d.cpp:316`, `S:modules/godot_physics_2d/godot_body_2d.cpp:657` | no |
| BODY-019 | `lock_rotation` keeps it from turning. `freeze` holds it still, as static (default) or, with `FREEZE_MODE_KINEMATIC`, moved by code. | `C:RigidBody2D.lock_rotation`, `C:RigidBody2D.freeze`, `C:RigidBody2D.freeze_mode` | no |
| BODY-020 | Its `body_entered` and `body_exited` come only when `contact_monitor` is on (default false) **and** `max_contacts_reported` is above 0 (default 0). | `C:RigidBody2D.contact_monitor`, `C:RigidBody2D.max_contacts_reported` | no |
| BODY-021 | In one step it reports who left before who came, unlike an area. | `S:scene/2d/physics/rigid_body_2d.cpp:243`, `S:scene/2d/physics/rigid_body_2d.cpp:251` | no: areas do so here |
| BODY-022 | Switching `contact_monitor` off gives no exits, also unlike an area. Inside its own signal it is refused. | `S:scene/2d/physics/rigid_body_2d.cpp:598`, `S:scene/2d/physics/rigid_body_2d.cpp:599` | no |
| BODY-023 | `continuous_cd` (default off) keeps fast bodies from passing through thin walls, with a ray (`CCD_MODE_CAST_RAY`, faster) or its own shape (`CCD_MODE_CAST_SHAPE`, more exact). | `C:RigidBody2D.continuous_cd` | no |
| BODY-024 | The ray is used only when it moves more than 30% of its size in a step. | `S:modules/godot_physics_2d/godot_body_pair_2d.cpp:185` | no |
| BODY-025 | Bounce of both sides is added, up to 1. Friction is the lower of the two, except when one is `rough`. With `absorbent` the bounce is taken off. | `C:PhysicsMaterial.rough`, `C:PhysicsMaterial.absorbent`, `S:modules/godot_physics_2d/godot_body_pair_2d.cpp:242`, `S:modules/godot_physics_2d/godot_body_pair_2d.cpp:246` | no |
| BODY-026 | `_integrate_forces(state)` is the safe place to read and change a body. With `custom_integrator` nothing else moves it, except collisions. | `C:RigidBody2D._integrate_forces`, `C:RigidBody2D.custom_integrator` | no |
| BODY-027 | At most 2 contacts for each pair of shapes are used, the deepest. | `S:modules/godot_physics_2d/godot_body_pair_2d.h:38`, `S:modules/godot_physics_2d/godot_body_pair_2d.cpp:78` | no |

## Steps

| # | Spec | Source | Lasse |
|---|---|---|---|
| BODY-028 | Physics runs 60 steps a second (`physics_ticks_per_second`). Reading and moving belongs in `_physics_process`. | `M:tutorials/physics/physics_introduction.rst`, `C:ProjectSettings.physics/common/physics_ticks_per_second` | yes: 60 steps |
| BODY-029 | A slow frame does at most 8 steps (`max_physics_steps_per_frame`); after that the game runs slower instead of falling further behind. | `C:ProjectSettings.physics/common/max_physics_steps_per_frame` | yes: at most 0.25 s, 15 steps |
| BODY-030 | Things that shake on fast screens can be drawn between two steps (`physics_interpolation`, default off). | `C:ProjectSettings.physics/common/physics_interpolation` | no |
| BODY-031 | Far away from (0, 0) numbers become less exact and collisions rougher. | `M:tutorials/physics/troubleshooting_physics_issues.rst` | differs: not measured here |
| BODY-032 | Estella: 30 steps a second with 4 smaller steps each, at most 8 a frame, gravity −9.81 m/s² (y up), 100 pixels to a metre. | `E:docs/gameplay/physics-2d/overview.mdx`, `E:src/esengine/bindings/modules/physics/PhysicsContext.hpp:21` | differs: 60 steps; pixels |
| BODY-033 | Estella: one component, `RigidBody2D`, with a `bodyType`: `Dynamic` (default), `Kinematic` or `Static`. | `E:docs/gameplay/physics-2d/bodies.mdx` | differs: kinds of nodes |
| BODY-034 | Estella: `bullet` (default false) is for fast, small bodies; the mass comes from `density` × size. | `E:docs/gameplay/physics-2d/bodies.mdx`, `E:docs/gameplay/physics-2d/queries.mdx` | no |
| BODY-035 | Estella: a kinematic body that is moved by changing its place gets the matching speed, so it carries and pushes others. | `E:sdk/src/physics/PhysicsSystem.ts:899`, `E:src/esengine/bindings/modules/physics/PhysicsModuleEntry.cpp:283` | no |
| BODY-036 | Estella: `collision_enter`, `collision_exit` and `collision_hit` (a hard hit, with `approachSpeed`) are sent to both sides without switching anything on. | `E:docs/gameplay/physics-2d/queries.mdx` | no |

**Easy to get wrong**
- A rigid body that reports nothing: both settings are needed (BODY-020).
- A platform made of a `StaticBody2D` that is moved by code leaves its passengers behind (BODY-001, BODY-007).

**Godot and Estella differ**
- Godot has a kind of node for each task; Estella has one body with a type (BODY-033).

# CHAR: moving a character

## move_and_slide

| # | Spec | Source | Lasse |
|---|---|---|---|
| CHAR-001 | `move_and_slide()` moves a `CharacterBody2D` by its `velocity` (pixels per second) for one step and slides along what is in the way. **Don't** multiply the velocity by delta. | `C:CharacterBody2D.move_and_slide`, `S:scene/2d/physics/character_body_2d.cpp:117` | differs: `move(x, y)` takes a distance |
| CHAR-002 | It returns whether something was hit. `velocity` is changed: into a wall it loses that part. | `C:CharacterBody2D.move_and_slide`, `S:scene/2d/physics/character_body_2d.cpp:113`, `S:scene/2d/physics/character_body_2d.cpp:270` | differs: gives how far it moved |
| CHAR-003 | It uses the step's time in `_physics_process` and the frame's time in `_process`. | `S:scene/2d/physics/character_body_2d.cpp:42` | no: there is only the fixed step |
| CHAR-004 | `max_slides` (default 4, at least 1): how often it may change direction in one call. What is left after that is lost. | `C:CharacterBody2D.max_slides`, `S:scene/2d/physics/character_body_2d.cpp:138` | differs: small steps of at most half its radius, each pushed out up to 6 times |
| CHAR-005 | Gravity isn't applied. The script adds it: `velocity += get_gravity() * delta`. | `C:PhysicsBody2D.get_gravity`, `M:tutorials/physics/using_character_body_2d.rst` | yes: no gravity either |
| CHAR-006 | A character is stopped by every body in its mask, also other characters and rigid bodies. It doesn't push rigid bodies; the script does, with an impulse. | `S:modules/godot_physics_2d/godot_space_2d.cpp:506`, `M:tutorials/physics/using_character_body_2d.rst` | differs: only solids block; characters pass through each other |
| CHAR-007 | Areas never stop it. | `S:modules/godot_physics_2d/godot_space_2d.cpp:514` | yes |
| CHAR-008 | Without an enabled shape it moves freely through everything. | `S:modules/godot_physics_2d/godot_space_2d.cpp:566` | differs: a character without a circle is an error |
| CHAR-009 | The way itself is checked, so it can't jump over a thin wall at any speed. | `S:modules/godot_physics_2d/godot_space_2d.cpp:744`, `S:modules/godot_physics_2d/godot_space_2d.cpp:798` | yes |

## Floor, wall and ceiling

| # | Spec | Source | Lasse |
|---|---|---|---|
| CHAR-010 | `motion_mode` `MOTION_MODE_GROUNDED` (default) has a floor, walls and a ceiling, for platformers. `MOTION_MODE_FLOATING` calls everything a wall, for games seen from above. | `C:CharacterBody2D.motion_mode`, `S:scene/2d/physics/character_body_2d.cpp:406` | partly: only as seen from above |
| CHAR-011 | `up_direction` (default (0, −1)) says where up is. It is made length 1. Zero is an error. | `C:CharacterBody2D.up_direction`, `S:scene/2d/physics/character_body_2d.cpp:648` | no |
| CHAR-012 | Floor is what isn't steeper than `floor_max_angle` (default 45°, with 0.01 radians to spare), measured from up. The same from below is ceiling, all else is wall. | `C:CharacterBody2D.floor_max_angle`, `S:scene/2d/physics/character_body_2d.cpp:406`, `S:scene/2d/physics/character_body_2d.cpp:410` | no |
| CHAR-013 | `is_on_floor()`, `is_on_wall()` and `is_on_ceiling()` tell about the **last** `move_and_slide`. More than one can be true; the `_only` versions want just that one. | `C:CharacterBody2D.is_on_floor`, `C:CharacterBody2D.is_on_floor_only`, `S:scene/2d/physics/character_body_2d.cpp:75` | no |
| CHAR-014 | To be on the floor it has to move into it, so gravity is needed also while standing, or snapping (CHAR-022). | `M:tutorials/physics/using_character_body_2d.rst`, `S:scene/2d/physics/character_body_2d.cpp:375` | no |
| CHAR-015 | They are set back when the node comes into the scene. | `S:scene/2d/physics/character_body_2d.cpp:654` | no |
| CHAR-016 | `get_floor_normal()`, `get_wall_normal()` and `get_floor_angle()` hold for the last move and only when it touches one. | `C:CharacterBody2D.get_floor_normal`, `C:CharacterBody2D.get_wall_normal` | no |
| CHAR-017 | Landing sets the part of `velocity` toward the floor to 0, so falling speed doesn't pile up while standing. | `S:scene/2d/physics/character_body_2d.cpp:281` | no |
| CHAR-018 | Bumping into a wall by moving forward takes away the sideways part of `velocity`; on a slanted wall only a part. | `S:scene/2d/physics/character_body_2d.cpp:270` | no |

## Slopes, steps and ceilings

| # | Spec | Source | Lasse |
|---|---|---|---|
| CHAR-019 | `floor_stop_on_slope` (default true): someone who stands still on a slope doesn't slide down. | `C:CharacterBody2D.floor_stop_on_slope`, `S:scene/2d/physics/character_body_2d.cpp:166` | no |
| CHAR-020 | `floor_constant_speed` (default false): the same speed up and down slopes. Off, it is slower up and faster down. | `C:CharacterBody2D.floor_constant_speed`, `S:scene/2d/physics/character_body_2d.cpp:210` | no |
| CHAR-021 | `floor_block_on_wall` (default true): on the floor, a wall that leans stops the character instead of letting it climb. | `C:CharacterBody2D.floor_block_on_wall`, `S:scene/2d/physics/character_body_2d.cpp:184` | no |
| CHAR-022 | `floor_snap_length` (default 1 pixel): after moving, a character that was on the floor is pulled down that far, so it doesn't fly off at the top of a slope. 0 switches it off, except for the safe margin. | `C:CharacterBody2D.floor_snap_length`, `S:scene/2d/physics/character_body_2d.cpp:345` | no |
| CHAR-023 | Snapping is skipped while `velocity` points up, so a jump works by itself. | `S:scene/2d/physics/character_body_2d.cpp:376` | no |
| CHAR-024 | `apply_floor_snap()` snaps now, also when it wasn't on the floor before. | `C:CharacterBody2D.apply_floor_snap`, `S:scene/2d/physics/character_body_2d.cpp:334` | no |
| CHAR-025 | `slide_on_ceiling` (default true): it slides along a ceiling during a jump. Off, it falls straight down. | `C:CharacterBody2D.slide_on_ceiling`, `S:scene/2d/physics/character_body_2d.cpp:236` | no |
| CHAR-026 | A ceiling that comes down gives its speed to a character that touches it. | `S:scene/2d/physics/character_body_2d.cpp:154` | no |
| CHAR-027 | `wall_min_slide_angle` (default 15°, floating only): when it goes almost straight into a wall it stops instead of creeping sideways. 0 lets it always slide. | `C:CharacterBody2D.wall_min_slide_angle`, `S:scene/2d/physics/character_body_2d.cpp:313` | differs: always slides |
| CHAR-028 | In floating mode it keeps its full speed along a wall at the first slide, instead of only the sideways part. | `S:scene/2d/physics/character_body_2d.cpp:315` | differs: only the sideways part is left |
| CHAR-029 | Steps (stairs) aren't built in. A slope, a round shape or a separation ray (`SeparationRayShape2D`) helps. | `C:SeparationRayShape2D`, `S:modules/godot_physics_2d/godot_space_2d.cpp:755` | no |

## Moving platforms

| # | Spec | Source | Lasse |
|---|---|---|---|
| CHAR-030 | A character on a moving floor goes along with it: the speed of the platform is added **before** its own movement, and collides too. | `S:scene/2d/physics/character_body_2d.cpp:79`, `C:CharacterBody2D` | no |
| CHAR-031 | `platform_floor_layers` (default all) are the layers of floors that carry it. `platform_wall_layers` (default none) the same for walls. | `C:CharacterBody2D.platform_floor_layers`, `C:CharacterBody2D.platform_wall_layers`, `S:scene/2d/physics/character_body_2d.cpp:51` | no |
| CHAR-032 | `platform_on_leave` says what happens to the platform's speed on jumping off: added (default), added but not downward (`PLATFORM_ON_LEAVE_ADD_UPWARD_VELOCITY`), or nothing. | `C:CharacterBody2D.platform_on_leave`, `S:scene/2d/physics/character_body_2d.cpp:103` | no |
| CHAR-033 | Another character is never a moving wall. | `S:scene/2d/physics/character_body_2d.cpp:415` | no |
| CHAR-034 | `get_real_velocity()` is how fast it really moved, with sliding and platforms. `get_position_delta()` and `get_last_motion()` give distances. | `C:CharacterBody2D.get_real_velocity`, `S:scene/2d/physics/character_body_2d.cpp:101` | partly: `move` gives the distance |
| CHAR-035 | When the platform is removed, its speed is no longer used. | `S:scene/2d/physics/character_body_2d.cpp:61` | no |

## What was hit

| # | Spec | Source | Lasse |
|---|---|---|---|
| CHAR-036 | After `move_and_slide`, `get_slide_collision(i)` gives each hit, from 0 to `get_slide_collision_count() − 1`. The same body can be in it more than once. | `C:CharacterBody2D.get_slide_collision`, `C:CharacterBody2D.get_slide_collision_count` | no: `move` doesn't tell what was hit |
| CHAR-037 | Each has the body, its speed, the point, the normal, the way travelled, the rest, and the depth. | `C:KinematicCollision2D.get_collider`, `C:KinematicCollision2D.get_normal`, `C:KinematicCollision2D.get_travel`, `C:KinematicCollision2D.get_remainder` | no |
| CHAR-038 | `get_last_slide_collision()` is nothing (`null`) when nothing was hit. | `S:scene/2d/physics/character_body_2d.cpp:530` | no |

## move_and_collide

| # | Spec | Source | Lasse |
|---|---|---|---|
| CHAR-039 | `move_and_collide(motion)` moves by a **distance** (multiply by delta) and stops at the first hit. It gives that hit, or nothing (`null`). | `C:PhysicsBody2D.move_and_collide`, `S:scene/2d/physics/physics_body_2d.cpp:49` | differs: `move` always slides |
| CHAR-040 | With `test_only` nothing moves, but the answer is the same: "could I go there?" | `C:PhysicsBody2D.move_and_collide`, `S:scene/2d/physics/physics_body_2d.cpp:114` | no |
| CHAR-041 | `test_move(from, motion)` answers yes or no from any place. It needs to be in the scene. | `C:PhysicsBody2D.test_move`, `S:scene/2d/physics/physics_body_2d.cpp:124` | no |
| CHAR-042 | `velocity.bounce(normal)` and `velocity.slide(normal)` with the hit's normal make a bouncing or sliding reaction. | `C:Vector2.bounce`, `C:Vector2.slide`, `M:tutorials/physics/using_character_body_2d.rst` | no |

## Margin and getting stuck

| # | Spec | Source | Lasse |
|---|---|---|---|
| CHAR-043 | `safe_margin` (default 0.08 pixels) is the gap that is kept to walls. It isn't seen, but two shapes that fit exactly don't fit. Large values make it shake or stop early. | `C:CharacterBody2D.safe_margin`, `S:scene/2d/physics/character_body_2d.h:115` | no: it goes until it touches |
| CHAR-044 | A margin below 0.0001 counts as 0.0001. | `S:modules/godot_physics_2d/godot_space_2d.cpp:574` | no |
| CHAR-045 | Each move first frees the body from what it is in: up to 4 rounds, each with 0.4 of the depth, so a deep overlap takes several steps. | `S:modules/godot_physics_2d/godot_space_2d.cpp:597`, `S:modules/godot_physics_2d/godot_space_2d.cpp:718` | yes: up to 6 rounds, pushed out in full |
| CHAR-046 | If it is still in something then, the wanted motion isn't done at all, also not away from the wall. Only the freeing counts. | `S:modules/godot_physics_2d/godot_space_2d.cpp:811`, `S:modules/godot_physics_2d/godot_space_2d.cpp:872` | yes: it stays where it was |
| CHAR-047 | The way out is the shortest, which can be the wrong side of a thin wall. | `S:modules/godot_physics_2d/godot_space_2d.cpp:718` | yes: the same |
| CHAR-048 | Freeing happens also with a motion of 0, so a standing character that calls `move_and_slide` is pushed out by a door that closes. | `S:modules/godot_physics_2d/godot_space_2d.cpp:593`, `S:modules/godot_physics_2d/godot_space_2d.cpp:891` | partly: only when `move` is called |

## Estella's characters

| # | Spec | Source | Lasse |
|---|---|---|---|
| CHAR-049 | `CharacterController2D` moves by `velocity` in pixels per second in each physics step by itself; no call is needed. It has results such as `isOnFloor`, `floorEntity` and `realVelocity`. | `E:docs/gameplay/physics-2d/characters.mdx` | differs: the script calls `move` |
| CHAR-050 | Defaults: `floorMaxAngle` 0.785 (45°), `skinWidth` 1 pixel, `maxSlides` 4, `snapLength` 0. | `E:docs/gameplay/physics-2d/characters.mdx` | no |
| CHAR-051 | `stepHeight` (default 0 = off) climbs steps up to that height, only when it was on the floor, isn't rising, and gets clearly further by it (a quarter). | `E:docs/gameplay/physics-2d/characters.mdx`, `E:src/esengine/bindings/modules/physics/PhysicsQueries.cpp:250`, `E:src/esengine/bindings/modules/physics/PhysicsQueries.cpp:451` | no |
| CHAR-052 | `followPlatform`, `stopOnSlope` and `blockSteepSlopes` are on by default, `constantSlopeSpeed` and `dropThrough` off. On a slope that is too steep it slides down. | `E:docs/gameplay/physics-2d/characters.mdx` | no |
| CHAR-053 | `dynamicBodies`: `Block` stops at bodies, `Push` pushes them with `pushForce` (40), `Ignore` passes through. | `E:docs/gameplay/physics-2d/characters.mdx` | no |
| CHAR-054 | A box collider moves as a capsule that fits in it, so corners are round. | `E:docs/gameplay/physics-2d/characters.mdx` | differs: always a circle |
| CHAR-055 | Other bodies only bump into a character when it also has a kinematic `RigidBody2D`. | `E:docs/gameplay/physics-2d/characters.mdx` | no |
| CHAR-056 | A velocity that isn't a finite number doesn't move it, with one error. | `E:sdk/src/physics/CharacterController2DSystem.ts:239` | yes: an error |
| CHAR-057 | `PlatformerController2D` is a ready-made way to run and jump. It reads keys and has speeds, acceleration, gravity (1600, falling × 1.25) and jumping (620 pixels per second). | `E:docs/gameplay/physics-2d/characters.mdx` | no: written in scripts |
| CHAR-058 | It has the usual kindnesses: a jump up to 0.1 s after leaving an edge (`coyoteTime`), one pressed up to 0.12 s before landing (`jumpBuffer`), and a lower jump when the button is let go (`jumpCut` 0.5). | `E:docs/gameplay/physics-2d/characters.mdx` | no |
| CHAR-059 | Also: more jumps in the air (`airJumps` 0), a dash (`dashSpeed` 0 = off, 0.18 s, then 0.35 s rest), and dropping through platforms for 0.2 s. | `E:docs/gameplay/physics-2d/characters.mdx` | no |
| CHAR-060 | `readKeyboard: false` leaves the keys to the game; it sets `moveInput` and `jumpPressed` itself. A short press between two steps isn't lost. | `E:docs/gameplay/physics-2d/characters.mdx` | no |

**Easy to get wrong**
- Multiplying `velocity` by delta before `move_and_slide` makes the character very slow (CHAR-001); not multiplying for `move_and_collide` makes it very fast (CHAR-039).
- `is_on_floor()` asked before `move_and_slide` is the answer of the step before (CHAR-013).
- A game seen from above in grounded mode: walls at the bottom count as floor, and it sticks or slows there (CHAR-010).
- A passage exactly as wide as the character is too narrow (CHAR-043).

**Godot and Estella differ**
- Godot gives a call and leaves jumping to the script (CHAR-001); Estella has a component that does everything (CHAR-049, CHAR-057).
- Going along with platforms is on in both. Steps are built in only in Estella.

# QUERY: asking the world

## Rays

| # | Spec | Source | Lasse |
|---|---|---|---|
| QUERY-001 | `RayCast2D` looks along a line in every physics step: from its place to `target_position` (default (0, 50)). `is_colliding()`, `get_collider()`, `get_collision_point()` and `get_collision_normal()` give the nearest hit. | `C:RayCast2D.target_position`, `C:RayCast2D.get_collider`, `S:scene/2d/physics/ray_cast_2d.cpp:172` | no |
| QUERY-002 | The answer is from the last step. After moving it, `force_raycast_update()` asks again now, also when `enabled` is off. | `C:RayCast2D.force_raycast_update`, `S:scene/2d/physics/ray_cast_2d.cpp:262` | no |
| QUERY-003 | The hit's point and normal are only right while `is_colliding()` is true; else they keep old values. | `S:scene/2d/physics/ray_cast_2d.cpp:212`, `C:RayCast2D.get_collision_point` | no |
| QUERY-004 | `collision_mask` (default 1), `collide_with_bodies` (on) and `collide_with_areas` (**off**) decide what it finds. | `C:RayCast2D.collide_with_areas`, `C:RayCast2D.collide_with_bodies` | no |
| QUERY-005 | `exclude_parent` (default true) ignores the body it belongs to. `add_exception` ignores others. `clear_exceptions` keeps ignoring the parent. | `C:RayCast2D.exclude_parent`, `C:RayCast2D.clear_exceptions`, `S:scene/2d/physics/ray_cast_2d.cpp:284` | no |
| QUERY-006 | A ray that starts in a shape doesn't find that shape, unless `hit_from_inside` is on; then the hit is at the start with a normal of (0, 0). | `C:RayCast2D.hit_from_inside`, `S:modules/godot_physics_2d/godot_space_2d.cpp:118` | no |
| QUERY-007 | A `target_position` of (0, 0) becomes (0, 0.01), so that there is a direction. | `S:scene/2d/physics/ray_cast_2d.cpp:190` | no |
| QUERY-008 | A ray stops at the first hit. For more: exclude what was found and ask again, or use a shape. | `C:RayCast2D`, `M:tutorials/physics/ray-casting.rst` | no |

## Casting a shape

| # | Spec | Source | Lasse |
|---|---|---|---|
| QUERY-009 | `ShapeCast2D` is a ray with a thickness: it moves a `shape` to `target_position` and gives everything it touches at the first place of contact, up to `max_results` (32). | `C:ShapeCast2D.shape`, `C:ShapeCast2D.max_results`, `S:scene/2d/physics/shape_cast_2d.cpp:326` | no |
| QUERY-010 | With a target of (0, 0) it gives everything that overlaps now. | `C:ShapeCast2D.target_position`, `S:scene/2d/physics/shape_cast_2d.cpp:308` | no |
| QUERY-011 | `get_closest_collision_safe_fraction()` (0 to 1) is how far it can go without touching, `..._unsafe_fraction()` where it touches. | `C:ShapeCast2D.get_closest_collision_safe_fraction`, `C:ShapeCast2D.get_closest_collision_unsafe_fraction` | no |
| QUERY-012 | Without a shape there is an error at each use. | `S:scene/2d/physics/shape_cast_2d.cpp:288` | no |
| QUERY-013 | `clear_exceptions` here also forgets the parent, unlike `RayCast2D`. | `S:scene/2d/physics/shape_cast_2d.cpp:364` | no |

## Direct questions

| # | Spec | Source | Lasse |
|---|---|---|---|
| QUERY-014 | `get_world_2d().direct_space_state` answers at once, without nodes. Use it in `_physics_process`; at other times it can be locked and give an error. | `M:tutorials/physics/ray-casting.rst`, `S:modules/godot_physics_2d/godot_physics_server_2d.cpp:279`, `C:PhysicsDirectSpaceState2D` | no |
| QUERY-015 | `intersect_ray` gives the nearest hit, with `position`, `normal`, `collider`, `rid` and `shape`, or an empty dictionary. | `C:PhysicsDirectSpaceState2D.intersect_ray` | no |
| QUERY-016 | `intersect_point` gives everything at a point, at most 32, in no useful order. Hollow shapes and lines are never found. | `C:PhysicsDirectSpaceState2D.intersect_point`, `S:modules/godot_physics_2d/godot_space_2d.cpp:59` | partly: `Area.contains` asks one area (started) |
| QUERY-017 | `intersect_shape` gives everything a shape overlaps, once for each **shape** that is hit, so the same body can be in it several times. | `C:PhysicsDirectSpaceState2D.intersect_shape`, `S:modules/godot_physics_2d/godot_space_2d.cpp:224` | no |
| QUERY-018 | `cast_motion` gives two parts of the way, from 0 to 1: how far it is free and where it hits. (1, 1) means free. What it is already in is ignored. | `C:PhysicsDirectSpaceState2D.cast_motion`, `S:modules/godot_physics_2d/godot_space_2d.cpp:267`, `S:modules/godot_physics_2d/godot_space_2d.cpp:288` | no |
| QUERY-019 | It halves the way 8 times, so on a long way it is exact to about 1/256. | `S:modules/godot_physics_2d/godot_space_2d.cpp:299` | no |
| QUERY-020 | `collide_shape` gives pairs of points where shapes touch. `get_rest_info` gives the deepest one only. | `C:PhysicsDirectSpaceState2D.collide_shape`, `C:PhysicsDirectSpaceState2D.get_rest_info`, `S:modules/godot_physics_2d/godot_space_2d.cpp:417` | no |
| QUERY-021 | By default questions find bodies on **all** layers and no areas. The node itself is found too, so exclude it. | `C:PhysicsRayQueryParameters2D.collision_mask`, `C:PhysicsRayQueryParameters2D.collide_with_areas`, `C:PhysicsRayQueryParameters2D.exclude`, `M:tutorials/physics/ray-casting.rst` | no |
| QUERY-022 | Questions use the places of the last step. A character that moved in this step is still found at its old place. | `S:modules/godot_physics_2d/godot_body_2d.cpp:305`, `S:modules/godot_physics_2d/godot_space_2d.cpp:240` | no |
| QUERY-023 | At most 2048 shapes near the question are looked at. | `S:modules/godot_physics_2d/godot_space_2d.h:103` | no |

## Estella's questions

| # | Spec | Source | Lasse |
|---|---|---|---|
| QUERY-024 | `raycast` gives **all** hits, nearest first, at most 64, each with entity, point, normal and part of the way. | `E:docs/gameplay/physics-2d/queries.mdx`, `E:src/esengine/bindings/modules/physics/PhysicsContext.hpp:23`, `E:sdk/src/physics/Physics2D.ts:173` | no |
| QUERY-025 | `overlapCircle` and `overlapAABB` give each entity once, at most 64. | `E:docs/gameplay/physics-2d/queries.mdx`, `E:src/esengine/bindings/modules/physics/PhysicsContext.hpp:24`, `E:sdk/src/physics/Physics2D.ts:207` | no |
| QUERY-026 | `shapeCastCircle`, `shapeCastBox` and `shapeCastCapsule` give everything along the way, not only at the first contact. | `E:docs/gameplay/physics-2d/queries.mdx` | no |
| QUERY-027 | `checkPlacement` tells whether something fits on a grid: free of colliders, solid tiles and the game's own blocked cells. It gives what is in the way. `snapFootprint` puts it on whole cells. | `E:docs/gameplay/physics-2d/queries.mdx` | no |
| QUERY-028 | A collider that only touches the edge of the place doesn't block, because the place is made slightly smaller first. | `E:docs/gameplay/physics-2d/queries.mdx` | no |

**Easy to get wrong**
- Rays don't see areas by default (QUERY-004), so a line of sight or a click test on an area finds nothing.
- A ray from the middle of the player finds the player (QUERY-021); a `RayCast2D` child doesn't.

**Godot and Estella differ**
- Godot gives the nearest hit of a ray (QUERY-001), Estella all of them, sorted (QUERY-024).

# JOINT: joints

## Godot

| # | Spec | Source | Lasse |
|---|---|---|---|
| JOINT-001 | A joint holds two bodies together: `node_a` and `node_b`. Both must be physics bodies and not the same one, else it does nothing and the editor warns. | `C:Joint2D.node_a`, `C:Joint2D.node_b`, `S:scene/2d/physics/joints/joint_2d.cpp:78`, `S:scene/2d/physics/joints/joint_2d.cpp:87` | no: no joints |
| JOINT-002 | `disable_collision` (default true): the two don't collide with each other. | `C:Joint2D.disable_collision`, `S:scene/2d/physics/joints/joint_2d.h:47` | no |
| JOINT-003 | `bias` (default 0 = the project's value) is how fast it pulls them back into place. | `C:Joint2D.bias` | no |
| JOINT-004 | When one of the bodies leaves the scene, the joint lets go. | `S:scene/2d/physics/joints/joint_2d.cpp:49` | no |
| JOINT-005 | `PinJoint2D` holds them at one point, around which they turn: a pendulum, a wheel. `softness` 0. It can have limits of the angle and a motor (radians per second), both off. | `C:PinJoint2D`, `C:PinJoint2D.angular_limit_enabled`, `C:PinJoint2D.motor_target_velocity` | no |
| JOINT-006 | `GrooveJoint2D` lets B slide along a line on A: `length` 50, starting at `initial_offset` 25. | `C:GrooveJoint2D.length`, `C:GrooveJoint2D.initial_offset` | no |
| JOINT-007 | `DampedSpringJoint2D` is a spring: `length` 50 is the longest it gets, `rest_length` 0, `stiffness` 20, `damping` 1. | `C:DampedSpringJoint2D.length`, `C:DampedSpringJoint2D.rest_length`, `C:DampedSpringJoint2D.stiffness`, `C:DampedSpringJoint2D.damping` | no |
| JOINT-008 | Joints pull only on rigid bodies. A static or animatable body can be the fixed end; to a `CharacterBody2D` nothing happens. | `C:PinJoint2D`, `S:modules/godot_physics_2d/godot_body_2d.h:287` | no |

## Estella

| # | Spec | Source | Lasse |
|---|---|---|---|
| JOINT-009 | There are six: hinge, distance (rod or spring), slider, fixed, wheel and motor. The joint is a component on body B; `connectedEntity` is A. | `E:docs/gameplay/physics-2d/joints.mdx` | no |
| JOINT-010 | `collideConnected` is false by default, `enabled` true. Hinge, distance, slider and wheel can have limits and a motor, all off. | `E:docs/gameplay/physics-2d/joints.mdx` | no |
| JOINT-011 | A wheel is a spring (5 per second, damping 0.7) with free turning. | `E:docs/gameplay/physics-2d/joints.mdx` | no |
| JOINT-012 | Anchors in the components are in pixels, but in `createRevoluteJoint` in metres. | `E:docs/gameplay/physics-2d/joints.mdx` | no |
| JOINT-013 | `createMouseJoint` drags a body with the pointer, one at a time, as a spring (7.5 per second, damping 1). | `E:docs/gameplay/physics-2d/joints.mdx` | no |

## Covered

Catalogued: `CollisionShape2D`, `CollisionPolygon2D`, all `Shape2D` kinds, `CollisionObject2D` (layers; the rest in `areas.md`), `PhysicsBody2D`, `StaticBody2D`, `AnimatableBody2D`, `CharacterBody2D`, `KinematicCollision2D`, `RigidBody2D`, `PhysicsMaterial`, `RayCast2D`, `ShapeCast2D`, `PhysicsDirectSpaceState2D` and its parameters, `Joint2D` and its three kinds, the manual's physics pages; Estella's 2D physics pages (overview, bodies, characters, queries, joints) and their code.

Left out: `PhysicalBone2D` (part of skeletons), `PhysicsServer2D` and `PhysicsDirectBodyState2D` calls (low-level duplicates), the server's extension classes (native only), 3D physics (3D only), Estella's debug drawing (editor display only), project-wide solver settings (fine tuning).

Not reached: the solver's formulas beyond what is listed, Box2D's own rules (not in the sources), `TileSet` physics settings per tile (tile maps have their own file). Nothing was run: all specs come from reading.
