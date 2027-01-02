# Effects

Particles, light and shadow, shaders, effects over the whole screen, and video, as far as they are useful in 2D. How to read this: `README.md`.

Prefixes: `PART` particles, `LIGHT` light and shadow, `SHADE` shaders and effects on the screen, `VIDEO` video.

Lasse has none of these yet, except one plain colour over the screen for fading, plants that lean in the wind, light and shadow that go over a picture, flashes, dissolving and other colors (`LOOKS.md`, section 2). "no" below means just that. In a browser, Godot always uses its simplest renderer (Compatibility), so what that one can't do is named too.

# PART: particles

## Emitting

| # | Spec | Source | Lasse |
|---|---|---|---|
| PART-001 | Godot has two kinds: `GPUParticles2D`, worked out on the graphics card, and `CPUParticles2D`, worked out by the processor. They do nearly the same. The second can be faster for small effects and on weak machines. | `M:tutorials/2d/particle_systems_2d.rst` | no |
| PART-002 | In a browser `GPUParticles2D` has no trails, no particles that make other particles, no collision and no `emit_particle`. | `M:tutorials/rendering/renderers.rst:354-356`, `S:scene/2d/gpu_particles_2d.cpp:391-397`, `C:GPUParticles2D.emit_particle` | no |
| PART-003 | `GPUParticles2D` does nothing useful without a `process_material`, which holds its behaviour. The editor warns. `CPUParticles2D` has the settings on the node itself. | `S:scene/2d/gpu_particles_2d.cpp:376-378`, `C:GPUParticles2D.process_material` | no |
| PART-004 | There is no "particles a second". `amount` (8) is the number alive at once, and the rate is `amount ÷ lifetime`. With a lifetime of 1.0 (default) that is 8 a second; doubling the lifetime halves the rate. | `C:GPUParticles2D.amount`, `C:GPUParticles2D.lifetime` | no |
| PART-005 | `amount` below 1 and a `lifetime` of 0 or less are errors, and nothing changes. | `S:scene/2d/gpu_particles_2d.cpp:71-78`, `S:scene/2d/cpu_particles_2d.cpp:68`, `S:scene/2d/cpu_particles_2d.cpp:86` | no |
| PART-006 | Changing `amount` of `GPUParticles2D` starts the effect again. For rain that grows heavier, use `amount_ratio` (1.0), which doesn't. It saves no work: all of `amount` is still calculated. | `C:GPUParticles2D.amount`, `C:GPUParticles2D.amount_ratio` | no |
| PART-007 | `emitting` is true by default. Setting it to false stops new particles; those alive live on to their end. | `C:CPUParticles2D.emitting`, `S:scene/2d/cpu_particles_2d.cpp:786-788`, `S:scene/2d/cpu_particles_2d.cpp:843-847` | no |
| PART-008 | `explosiveness` 0 (default) spreads the births evenly over the lifetime. At 1 all are born at once, with a pause until the next round. | `C:CPUParticles2D.explosiveness`, `S:scene/2d/cpu_particles_2d.cpp:795-809` | no |
| PART-009 | `randomness` (0) moves each birth a little later, at most as far as the next particle's turn. | `S:scene/2d/cpu_particles_2d.cpp:797-806` | no |
| PART-010 | `one_shot` (default false) does one round and then sets `emitting` to false by itself. | `C:CPUParticles2D.one_shot`, `S:scene/2d/cpu_particles_2d.cpp:759-765` | no |
| PART-011 | To repeat a one-shot effect at once, call `restart()`. Setting `emitting` to true does nothing until all particles of the last round are gone. | `C:GPUParticles2D.emitting`, `C:GPUParticles2D.restart` | no |
| PART-012 | `restart()` removes all particles that are alive. Two explosions shortly after each other therefore need two emitters. | `C:GPUParticles2D.restart` | no |
| PART-013 | The signal `finished` comes when the last particle of a one-shot effect is gone: the moment to remove the node. | `C:CPUParticles2D.finished` | no |
| PART-014 | By the code, `CPUParticles2D` also sends `finished` without `one_shot`, once `emitting` was turned off and the last particle has died. The class reference says it never does. | `S:scene/2d/cpu_particles_2d.cpp:1138-1141`, `C:CPUParticles2D.finished` | no |
| PART-015 | `GPUParticles2D` doesn't look at its particles for this. It counts time: `lifetime × (2 − explosiveness)`. This clock ignores `speed_scale`, so for a slowed-down effect the signal comes too early. | `S:scene/2d/gpu_particles_2d.cpp:47-56`, `S:scene/2d/gpu_particles_2d.cpp:773-789` | no |
| PART-016 | `preprocess` (0 seconds) runs the effect ahead, so that mist is already there when a scene opens. It works out all those steps in one frame: 30 for each second, or `fixed_fps`. High numbers make the game stop for a moment. | `C:GPUParticles2D.preprocess`, `S:scene/2d/cpu_particles_2d.cpp:704-720` | no |
| PART-017 | The first particles show in the same frame in which emitting starts. | `S:scene/2d/cpu_particles_2d.cpp:58-65`, `S:scene/2d/cpu_particles_2d.cpp:1261-1265` | no |
| PART-018 | `speed_scale` (1.0) speeds up or slows down everything. 0 freezes the effect. | `C:CPUParticles2D.speed_scale` | no |
| PART-019 | When the node is paused with the game, the particles stand still. | `S:scene/2d/gpu_particles_2d.cpp:756-767` | no |
| PART-020 | A hidden `CPUParticles2D` stands still. It goes on where it was when shown again, and `finished` doesn't come while it is hidden. | `S:scene/2d/cpu_particles_2d.cpp:683-687` | no: animations go on while hidden |
| PART-021 | `GPUParticles2D` only works while its `visibility_rect` is on screen. The default is 200 × 200 around the node. A larger effect vanishes when the node itself leaves the screen. | `C:GPUParticles2D.visibility_rect` | no |
| PART-022 | Each start looks different. With `use_fixed_seed` (default false) and a `seed`, it is the same each time. | `C:CPUParticles2D.use_fixed_seed`, `S:scene/2d/gpu_particles_2d.cpp:41-46` | no |

**Easy to get wrong**
- PART-004: `amount` isn't a rate. Making the particles live longer thins the effect out.
- PART-011: a hit effect that only plays the first time, or only sometimes, when hits come quickly.
- PART-013: removing the node together with the enemy also removes the explosion. Put the effect next to the enemy in the tree, not under it.

## Where they are born, and which space they live in

| # | Spec | Source | Lasse |
|---|---|---|---|
| PART-023 | Particles stay where they are born by default (`local_coords` false), so a moving node leaves a trail of smoke. With true they move and turn along with it. | `C:CPUParticles2D.local_coords`, `S:scene/2d/cpu_particles_2d.cpp:947-950` | no |
| PART-024 | Places of birth: a point (default), a circle, its rim, a rectangle, a ring, or a list of points with own colours and directions. | `C:CPUParticles2D.emission_shape` | no |
| PART-025 | The size of the rectangle is given from the middle: extents of (50, 10) give 100 × 20. | `S:scene/2d/cpu_particles_2d.cpp:909-911` | no |
| PART-026 | In the circle, particles crowd around the middle, because the distance is picked evenly. In the ring they are spread evenly over the area. | `S:scene/2d/cpu_particles_2d.cpp:899-903`, `S:scene/2d/cpu_particles_2d.cpp:935-941` | no |
| PART-027 | "Surface of a sphere" isn't a sharp rim in 2D. The ball is seen from the front, so some particles start inside. For a sharp rim, use a ring with two equal radii. | `S:scene/2d/cpu_particles_2d.cpp:904-908` | no |
| PART-028 | The editor can make a list of points from a picture: its filled part, its edge, or its edge with directions outward, with the colours if wanted. | `M:tutorials/2d/particle_process_material_2d.rst` | no |
| PART-029 | The editor draws the shape of birth around the node. | `S:scene/2d/gpu_particles_2d.cpp:810-830` | no |

## Movement

| # | Spec | Source | Lasse |
|---|---|---|---|
| PART-030 | Most settings have a lowest and a highest value; each particle gets one in between. A curve over its life then multiplies that. | `M:tutorials/2d/particle_process_material_2d.rst` | no |
| PART-031 | Particles leave in `direction` (1, 0), to the right, turned at random by up to `spread` (45) degrees to either side. 180 is all around. | `C:CPUParticles2D.direction`, `C:CPUParticles2D.spread`, `S:scene/2d/cpu_particles_2d.cpp:879-881` | no |
| PART-032 | The speed at birth (`initial_velocity`) is 0 by default, in pixels a second. Direction and spread do nothing until it is set. | `C:CPUParticles2D.initial_velocity_max`, `M:tutorials/2d/particle_process_material_2d.rst` | no |
| PART-033 | Particles fall by default, and at different speeds: 980 pixels/s² for `CPUParticles2D`, 98 for a new material of `GPUParticles2D`. For smoke, set a negative y. | `C:CPUParticles2D.gravity`, `S:scene/2d/gpu_particles_2d.cpp:163-168` | no |
| PART-034 | Besides gravity: `linear_accel` along the direction of movement, `radial_accel` away from the emitter (negative pulls in), `tangential_accel` around it. All 0. | `C:CPUParticles2D.linear_accel_max`, `C:CPUParticles2D.radial_accel_max`, `C:CPUParticles2D.tangential_accel_max`, `S:scene/2d/cpu_particles_2d.cpp:1012-1025` | no |
| PART-035 | `orbit_velocity` turns particles around the emitter, in whole turns a second. | `S:scene/2d/cpu_particles_2d.cpp:1027-1035` | no |
| PART-036 | `damping` takes off this much speed each second, until the particle stands still. It never goes backward. | `S:scene/2d/cpu_particles_2d.cpp:1040-1048` | no |
| PART-037 | `angle` is the rotation at birth and `angular_velocity` the turning, in degrees and degrees a second. | `C:CPUParticles2D.angle_max`, `C:CPUParticles2D.angular_velocity_max` | no |
| PART-038 | `particle_flag_align_y` (default false) turns the picture along the movement, for sparks and arrows. The picture's y axis then points forward. | `C:CPUParticles2D.particle_flag_align_y` | no |
| PART-039 | `GPUParticles2D` also has turbulence (default off): a field of noise that makes smoke curl. | `C:ParticleProcessMaterial.turbulence_enabled` | no |
| PART-040 | With `inherit_velocity_ratio` (0) particles take over part of the speed of the emitter. `GPUParticles2D` only. | `C:ParticleProcessMaterial.inherit_velocity_ratio` | no |
| PART-041 | A frame of more than 0.1 second counts as 0.1 for `CPUParticles2D` with a `fixed_fps`. Without one (the default, 0) the whole time counts as a single step, and particles jump. | `S:scene/2d/cpu_particles_2d.cpp:725-744` | no |
| PART-042 | `fixed_fps` works the effect out in fixed steps: 30 a second for `GPUParticles2D`, with smooth movement in between, and once each frame (0) for `CPUParticles2D`. | `C:GPUParticles2D.fixed_fps`, `C:GPUParticles2D.interpolate`, `C:CPUParticles2D.fixed_fps` | no |
| PART-043 | `fract_delta` (default true) counts from the exact moment of birth within a frame, so fast particles don't come out in clumps. | `C:CPUParticles2D.fract_delta`, `S:scene/2d/cpu_particles_2d.cpp:812-835` | no |

## Look

| # | Spec | Source | Lasse |
|---|---|---|---|
| PART-044 | Without a `texture`, a particle is a white square of 1 × 1 pixel. | `C:GPUParticles2D.texture`, `S:scene/2d/gpu_particles_2d.cpp:608-615` | no |
| PART-045 | The colour is `color` × a random one from `color_initial_ramp` × the one from `color_ramp` at this point in its life. Fading out is a ramp that ends with alpha 0. | `C:CPUParticles2D.color_ramp`, `C:CPUParticles2D.color_initial_ramp`, `S:scene/2d/cpu_particles_2d.cpp:1098-1109` | no |
| PART-046 | There is no fading out by default. Particles vanish at once at the end. | `C:CPUParticles2D.color_ramp` | no |
| PART-047 | The size is a factor of the picture's (1.0), times a curve over its life, if wanted separate for width and height. | `C:CPUParticles2D.scale_amount_min`, `C:CPUParticles2D.split_scale` | no |
| PART-048 | `lifetime_randomness` (0) makes some particles live shorter, never longer: with 0.4, between 60% and 100% of the lifetime. | `C:ParticleProcessMaterial.lifetime_randomness`, `S:scene/2d/cpu_particles_2d.cpp:889-892` | no |
| PART-049 | For particles with frames, give the node a `CanvasItemMaterial` with `particles_animation` on and its columns and rows. Without it the whole sheet shows on every particle. | `C:CanvasItemMaterial.particles_animation`, `S:scene/2d/cpu_particles_2d.cpp:307` | no: sheets with frames exist for sprites |
| PART-050 | Speed 1 plays all frames once in a lifetime, 2 twice. Speed 0 with an offset between 0 and 1 gives every particle one random frame. | `M:tutorials/2d/particle_process_material_2d.rst` | no |
| PART-051 | `CPUParticles2D` draws in order of birth by default. `GPUParticles2D` draws those with the most life left on top. | `C:CPUParticles2D.draw_order`, `C:GPUParticles2D.draw_order`, `C:CPUParticles2D.DRAW_ORDER_LIFETIME` | no |
| PART-052 | All particles of a node are one item for drawing. They can't sort one by one against characters. | `S:scene/2d/cpu_particles_2d.cpp:1276`, `S:scene/2d/gpu_particles_2d.cpp:728` | no |
| PART-053 | Particles never collide with bodies or walls of the physics. `GPUParticles2D` can collide with the shapes that cast shadows (`LightOccluder2D`), but not in a browser. | `C:GPUParticles2D`, `M:tutorials/rendering/renderers.rst:356` | no |
| PART-054 | The editor can turn one kind of node into the other. What only one of them has is lost. | `M:tutorials/2d/particle_systems_2d.rst`, `C:CPUParticles2D.convert_from_particles` | no |

## Estella's particles

| # | Spec | Source | Lasse |
|---|---|---|---|
| PART-055 | `rate` is in particles a second (10), apart from `lifetimeMin` and `lifetimeMax` (both 5 s). `maxParticles` (1000) is the most alive at once. | `E:docs/astro/src/content/docs/world/particles/overview.mdx` | no |
| PART-056 | Bursts: `burstCount` every `burstInterval` second, or a list of moments with a number for each, on top of the rate. | `E:docs/astro/src/content/docs/world/particles/overview.mdx`, `E:src/esengine/particle/ParticleSystem.cpp:251-271` | no |
| PART-057 | When `maxParticles` are alive, no new ones come until some have died. | `E:docs/astro/src/content/docs/world/particles/overview.mdx` | no |
| PART-058 | `looping` (true) repeats after `duration` (5 s); `startDelay` comes before. Without looping it stops emitting then, and the rest lives on. | `E:docs/astro/src/content/docs/world/particles/overview.mdx`, `E:src/esengine/particle/ParticleSystem.cpp:236-249` | no |
| PART-059 | `play`, `stop` (the living ones finish) and `reset` (all gone at once). | `E:docs/astro/src/content/docs/world/particles/overview.mdx` | no |
| PART-060 | `emitAt` puts a number of particles at any place now, without moving or restarting the emitter. One emitter then serves all hits in a game. | `E:docs/astro/src/content/docs/world/particles/overview.mdx` | no |
| PART-061 | By default particles fade to transparent (`endColor` alpha 0) and add their light to what is behind (`Additive`). | `E:docs/astro/src/content/docs/world/particles/rendering.mdx` | no |
| PART-062 | Speed is 500 a second and size 100 by default, in world units; there is no gravity. An emitter points up, and turning the entity aims it. | `E:docs/astro/src/content/docs/world/particles/motion.mdx`, `E:docs/astro/src/content/docs/world/particles/rendering.mdx`, `E:docs/astro/src/content/docs/world/particles/overview.mdx` | no |
| PART-063 | A cone's angle is the whole opening: 25 is 12.5 degrees to each side. In Godot `spread` is one side. | `E:docs/astro/src/content/docs/world/particles/overview.mdx` | no |
| PART-064 | Noise makes particles flow without clumping. `noiseStrength` is a speed, 0 is off. | `E:docs/astro/src/content/docs/world/particles/motion.mdx` | no |
| PART-065 | A `ParticleForceField` is a thing in the scene that pushes the particles of all emitters within its `radius`: wind, pull, whirl or drag. The default radius of 0 means the whole scene (EST-161). Particles in local space ignore it. | `E:docs/astro/src/content/docs/world/particles/motion.mdx` | no |
| PART-066 | Particles can bounce on a flat floor at a height you give, without physics. Bounce 0.5 and friction 0.1 by default. | `E:docs/astro/src/content/docs/world/particles/collision.mdx` | no |
| PART-067 | They can also hit bodies and tiles of the 2D physics. That has a limit of 128 checks an emitter and 4096 in all for each update; the rest takes turns. | `E:docs/astro/src/content/docs/world/particles/collision.mdx` | no |
| PART-068 | With `collisionEvents` a hit is reported to scripts in the next frame, at most 32 an emitter. | `E:docs/astro/src/content/docs/world/particles/collision.mdx` | no |
| PART-069 | A particle can set off another emitter when it is born, dies or hits something: a rocket that bursts. Chains stop at eight. | `E:docs/astro/src/content/docs/world/particles/collision.mdx` | no |
| PART-070 | Particles can stretch with their speed, for rain and sparks. | `E:docs/astro/src/content/docs/world/particles/rendering.mdx` | no |
| PART-071 | Each particle can draw a ribbon behind it of 2 to 12 points (6). | `E:docs/astro/src/content/docs/world/particles/rendering.mdx` | no |
| PART-072 | A `TrailRenderer` draws one behind a whole object (0.5 s long, 20 wide). Clear it when the object jumps to another place, or a line crosses the screen. | `E:docs/astro/src/content/docs/graphics/sprites/effects.mdx` | no |
| PART-073 | Simulation on the graphics card takes up to 2,000,000 particles. Where the browser can't, the processor does it, with at most 20,000. | `E:docs/astro/src/content/docs/world/particles/gpu-simulation.mdx`, `E:src/esengine/particle/ParticleSystem.cpp:168-174` | no |
| PART-074 | In the editor particles are shown without playing. Changing a setting works on the running effect; only the timing ones start it again. | `E:docs/astro/src/content/docs/world/particles/overview.mdx` | no |

**Godot and Estella differ**
- How many: PART-004 against PART-055. Estella's is easier to explain and to change.
- By default Godot's particles fall (PART-033), stand on one spot (PART-032) and vanish at once (PART-046). Estella's fly up, without gravity, and fade.
- Bursts: Godot has only `explosiveness` (PART-008); Estella has a list (PART-056).

# LIGHT: light and shadow

## How light works

| # | Spec | Source | Lasse |
|---|---|---|---|
| LIGHT-001 | Without lights everything shows at full brightness. A light only adds to that, so first make the scene darker with a `CanvasModulate`. | `M:tutorials/2d/2d_lights_and_shadows.rst` | no |
| LIGHT-002 | The background colour of the game isn't lit. Use a sprite as background. | `M:tutorials/2d/2d_lights_and_shadows.rst:66` | no |
| LIGHT-003 | A `PointLight2D` shines with the shape of its `texture`. Without one it gives no light, and the editor warns. | `C:PointLight2D.texture`, `S:scene/2d/light_2d.cpp:434-436` | no |
| LIGHT-004 | The size of the light is that of the picture, times `texture_scale` (1.0). There is no radius. Larger lights cost more. | `C:PointLight2D.texture_scale`, `M:tutorials/2d/2d_lights_and_shadows.rst` | no |
| LIGHT-045 | A light whose rectangle doesn't touch the screen costs nothing more: it is left out before drawing, and its shadows aren't worked out. | `S:servers/rendering/renderer_viewport.cpp:450-488` | no |
| LIGHT-005 | `offset` moves the picture of the light, not the point where shadows start. | `C:PointLight2D.offset`, `M:tutorials/2d/2d_lights_and_shadows.rst` | no |
| LIGHT-006 | `energy` (1.0) is the strength and `color` (white) the colour. | `C:Light2D.energy`, `C:Light2D.color` | no |
| LIGHT-007 | Light adds (default), subtracts (a spot of darkness), or mixes with what is there. | `C:Light2D.blend_mode` | no |
| LIGHT-008 | A `DirectionalLight2D` is the sun: the same everywhere. Only its rotation counts, not its place. Without rotation it shines down. | `C:DirectionalLight2D` | no |
| LIGHT-009 | `enabled` false turns off the light but not the nodes under it; hiding the light hides those too. | `M:tutorials/2d/2d_lights_and_shadows.rst`, `S:scene/2d/light_2d.cpp:59` | no |
| LIGHT-010 | `editor_only` (default false) is a light to work by. It is off in the game. | `C:Light2D.editor_only`, `S:scene/2d/light_2d.cpp:45-57` | no |

## What a light reaches

| # | Spec | Source | Lasse |
|---|---|---|---|
| LIGHT-011 | A light reaches what shares a layer with it: its `range_item_cull_mask` against the `light_mask` of the item (both 1). | `C:Light2D.range_item_cull_mask`, `C:CanvasItem.light_mask` | no |
| LIGHT-012 | `light_mask` isn't passed on to nodes below. Each has its own. | `C:CanvasItem.light_mask` | no |
| LIGHT-013 | The sun ignores that mask and lights everything. Its mask for shadows does work. | `C:DirectionalLight2D` | no |
| LIGHT-046 | The sun ignores the z range as well. Only the range of canvas layers holds for it. | `S:servers/rendering/renderer_viewport.cpp:679-686`, `S:drivers/gles3/shaders/canvas.glsl:721-760`, `S:drivers/gles3/rasterizer_canvas_gles3.cpp:854-857` | no |
| LIGHT-014 | A light can be limited to items between two z indexes. By default from −1024 to 1024, so items above or below that aren't lit. | `C:Light2D.range_z_min`, `C:Light2D.range_z_max` | no |
| LIGHT-015 | It only lights canvas layer 0 by default (`range_layer_min` and `range_layer_max` both 0). Menus on a layer of their own stay as they are. | `C:Light2D.range_layer_min`, `C:Light2D.range_layer_max` | no |
| LIGHT-016 | An item can ignore light (`LIGHT_MODE_UNSHADED`), for example a glowing sign, or show only where light falls (`LIGHT_MODE_LIGHT_ONLY`), for hidden writing. | `C:CanvasItemMaterial.light_mode`, `C:CanvasItemMaterial.LIGHT_MODE_LIGHT_ONLY` | no |

## Shadows

| # | Spec | Source | Lasse |
|---|---|---|---|
| LIGHT-017 | Shadows need two things: `shadow_enabled` on the light (default false), and shapes that block light. With only the first, nothing changes. | `C:Light2D.shadow_enabled`, `M:tutorials/2d/2d_lights_and_shadows.rst` | no |
| LIGHT-018 | A shape is a `LightOccluder2D` with a polygon, or belongs to a tile. Without a polygon the editor warns. | `C:LightOccluder2D.occluder`, `S:scene/2d/light_occluder_2d.cpp:268-276` | no |
| LIGHT-019 | The polygon is closed by default. An open one is a line that throws a shadow. | `C:OccluderPolygon2D.closed` | no |
| LIGHT-020 | `cull_mode` lets only the lines count that face to or from the light, by the order of the points. Default: both. | `C:OccluderPolygon2D.cull_mode` | no |
| LIGHT-021 | Which shapes throw shadows for which light goes by masks: `shadow_item_cull_mask` of the light against `occluder_light_mask` of the shape (both 1). | `C:Light2D.shadow_item_cull_mask`, `C:LightOccluder2D.occluder_light_mask` | no |
| LIGHT-022 | Shadows take away the light fully by default. With `shadow_color` they can have a colour, as strong as its alpha. | `C:Light2D.shadow_color`, `M:tutorials/2d/2d_lights_and_shadows.rst` | no |
| LIGHT-047 | A shadow of a point light is only seen on items whose `light_mask` shares a layer with `shadow_item_cull_mask` of the light. Others are lit as if nothing stood in between. | `S:drivers/gles3/rasterizer_canvas_gles3.cpp:857-863`, `S:drivers/gles3/shaders/canvas.glsl:818` | no |
| LIGHT-023 | Edges are hard by default. PCF5 is softer, PCF13 softest and slowest: use it for a few lights only. Too much `shadow_filter_smooth` gives stripes. | `C:Light2D.shadow_filter`, `C:Light2D.shadow_filter_smooth` | no |
| LIGHT-024 | Shadows of the sun are endless, whatever its height. | `M:tutorials/2d/2d_lights_and_shadows.rst` | no |
| LIGHT-025 | The sun's shadows stop 10,000 pixels from the middle of the camera (`max_distance`). Zoom isn't taken into account. | `C:DirectionalLight2D.max_distance` | no |
| LIGHT-026 | All shadows are worked out in one picture of 2048 pixels, a setting of the project. Larger is sharper. | `C:ProjectSettings.rendering/2d/shadow_atlas/size` | no |
| LIGHT-048 | Each point light with shadows gets a strip of that picture, a quarter of it for each of four directions. With 2048 pixels that is 512 per direction, whatever the size of the light. So shadows of large lights are coarser. | `S:drivers/gles3/rasterizer_canvas_gles3.cpp:1652-1663`, `S:drivers/gles3/rasterizer_canvas_gles3.cpp:1708-1710` | no |
| LIGHT-049 | For each point light with shadows, every shape near any such light is drawn four times. Shapes outside the rectangle around all these lights are skipped. | `S:servers/rendering/renderer_viewport.cpp:520-549`, `S:drivers/gles3/rasterizer_canvas_gles3.cpp:1708-1748` | no |
| LIGHT-050 | A shadow reaches to 1.1 times the diagonal of the light's picture. | `S:servers/rendering/renderer_viewport.cpp:485`, `S:servers/rendering/renderer_viewport.cpp:556` | no |
| LIGHT-027 | The editor can make the shape from the outline of a sprite, a bit wider or narrower if wanted. | `M:tutorials/2d/2d_lights_and_shadows.rst` | no |

**Easy to get wrong**
- LIGHT-001: a light in a bright scene only makes a white spot.
- LIGHT-018: a sprite throws no shadow by itself, however solid it looks.
- LIGHT-024: Godot can't make the short shadow of a character in the afternoon with this. Games draw it as a sprite.

## How many lights

| # | Spec | Source | Lasse |
|---|---|---|---|
| LIGHT-051 | At most 15 point lights light one item. The code has room for 16 but stops one earlier. Further lights are left out for that item, without a warning. The sun doesn't count. | `S:drivers/gles3/rasterizer_canvas_gles3.cpp:847-872`, `S:drivers/gles3/rasterizer_canvas_gles3.h:95`, `S:drivers/gles3/shaders/canvas.glsl:764-767` | no |
| LIGHT-052 | Which lights are left out isn't decided by strength or distance, but by the order in Godot's own list. A strong light can be missing while a weak one shows. | `S:drivers/gles3/rasterizer_canvas_gles3.cpp:853-872`, `S:servers/rendering/renderer_viewport.cpp:667-677` | no |
| LIGHT-053 | A light counts for an item as soon as their upright rectangles on the screen touch, also when it lights no pixel of it. | `S:drivers/gles3/rasterizer_canvas_gles3.cpp:857` | no |
| LIGHT-054 | A block of 16 × 16 tiles is one item, and so is one large floor sprite: 15 lights for all of it. Neighbouring blocks can then show a hard edge. Smaller blocks help. | `S:scene/2d/tile_map_layer.cpp:549-554`, `S:drivers/gles3/rasterizer_canvas_gles3.cpp:853-872` | no |
| LIGHT-055 | At most 256 lights count per canvas layer, suns first. The rest gives no light. | `S:drivers/gles3/rasterizer_canvas_gles3.cpp:143-156`, `S:drivers/gles3/rasterizer_canvas_gles3.cpp:209-220`, `S:drivers/gles3/rasterizer_canvas_gles3.h:96` | no |
| LIGHT-056 | At most 8 suns. | `C:RenderingServer.MAX_2D_DIRECTIONAL_LIGHTS`, `S:servers/rendering/renderer_viewport.cpp:509-513` | no |

**Easy to get wrong**
- LIGHT-051: a level with many torches over one large floor picture goes wrong at the sixteenth torch, and only there.

## Surfaces

| # | Spec | Source | Lasse |
|---|---|---|---|
| LIGHT-028 | A normal map tells for each pixel which way it faces, so that light gives relief. It is set with a `CanvasTexture`, together with the picture and a map for shine. | `C:CanvasTexture.normal_texture`, `C:CanvasTexture.specular_texture`, `M:tutorials/2d/2d_lights_and_shadows.rst` | no |
| LIGHT-029 | With normal maps, a light at `height` 0 (default) shines along the surface and is hardly seen. Raise it: pixels for a point light, 0 to 1 for the sun. | `C:PointLight2D.height`, `C:DirectionalLight2D.height` | no |
| LIGHT-030 | A normal map made for 3D looks inside out. A shader can correct it with `NORMAL_MAP`. | `M:tutorials/shaders/shader_reference/canvas_item_shader.rst` | no |
| LIGHT-031 | Light is worked out for each pixel of the screen, not of the art. In a pixel art game the edges look too fine, whatever the filter of the pictures. Snap it in a shader, or draw the game small and scale it up. | `M:tutorials/2d/2d_lights_and_shadows.rst` | no |
| LIGHT-032 | A cheap light is a sprite that adds its colour (`BLEND_MODE_ADD`). It throws no shadow, and can't light up what is fully dark. Good for bullets and explosions. | `M:tutorials/2d/2d_lights_and_shadows.rst:369-390` | no |

## Estella's lights

| # | Spec | Source | Lasse |
|---|---|---|---|
| LIGHT-033 | A sprite is only lit when its `lit` is on. All others stay at full brightness, so a light needs no dark scene around it. | `E:docs/astro/src/content/docs/graphics/lighting/surfaces.mdx` | no |
| LIGHT-034 | Point, spot, directional and ambient in one component. Ambient is the light that is everywhere. | `E:docs/astro/src/content/docs/graphics/lighting/lights.mdx` | no |
| LIGHT-035 | A point light has a `radius` (200) and needs no picture. `innerRadius` stays at full strength, `falloff` (1, a straight line) shapes the rest. | `E:docs/astro/src/content/docs/graphics/lighting/lights.mdx` | no |
| LIGHT-036 | A picture can shape the light; only its alpha counts. At most four such lights a frame. | `E:docs/astro/src/content/docs/graphics/lighting/lights.mdx` | no |
| LIGHT-037 | `pulse` makes a light swell or flicker like a flame without a script. Each light has its own rhythm. | `E:docs/astro/src/content/docs/graphics/lighting/lights.mdx` | no |
| LIGHT-038 | `layerMin` and `layerMax` (all by default) say which drawing layers of sprites it reaches. Tilemaps and particles are lit whatever the range. | `E:docs/astro/src/content/docs/graphics/lighting/lights.mdx` | no |
| LIGHT-039 | A frame has a limit: 112 lights in WebGL2, 1040 in WebGPU. Past it, the least important ones are left out: off screen first, then weak and far ones. | `E:docs/astro/src/content/docs/graphics/lighting/lights.mdx` | no |
| LIGHT-040 | A `ShadowCaster2D` is a box (32 × 32) or an outline, which the editor can trace from the sprite. The object itself stays lit; the shadow starts behind it. | `E:docs/astro/src/content/docs/graphics/lighting/shadows.mdx` | no |
| LIGHT-041 | At most eight lights that overlap can throw shadows. A light that gets no place still shines, without shadows. | `E:docs/astro/src/content/docs/graphics/lighting/shadows.mdx` | no |
| LIGHT-042 | The sun throws 2D shadows only when `shadowDistance` is above 0. That is also their length, so they can be short. | `E:docs/astro/src/content/docs/graphics/lighting/shadows.mdx` | no |
| LIGHT-043 | `shadowStrength` (1) below 1 gives grey shadows. `shadowSoftness` (0) is the size of the lamp, and makes shadows softer further away. | `E:docs/astro/src/content/docs/graphics/lighting/shadows.mdx` | no |
| LIGHT-044 | An option (`GlobalIllumination2D`) lets shapes and glowing sprites light the room, with light that bounces off walls. | `E:docs/astro/src/content/docs/graphics/lighting/shadows.mdx` | no |

**Godot and Estella differ**
- In Godot everything takes part unless you exclude it (LIGHT-011); in Estella nothing does until you switch it on (LIGHT-033).
- The reach is a picture in Godot (LIGHT-004) and a number in Estella (LIGHT-035).
- Only Estella gives the sun's shadows an end (LIGHT-042 against LIGHT-024).

# SHADE: shaders and effects on the screen

## Shaders on an item

| # | Spec | Source | Lasse |
|---|---|---|---|
| SHADE-001 | A shader is a small program that runs on the graphics card for each corner (`vertex`) and each pixel (`fragment`) of an item. In 2D it starts with `shader_type canvas_item`. | `M:tutorials/shaders/shader_reference/canvas_item_shader.rst` | no |
| SHADE-002 | It goes into a `ShaderMaterial`, set as `material` of an item. Without one, the item is drawn the normal way. | `C:ShaderMaterial.shader`, `C:CanvasItem.material` | no |
| SHADE-003 | With `use_parent_material` (default false) an item uses that of its parent. | `C:CanvasItem.use_parent_material` | no |
| SHADE-004 | Values from outside are `uniform`s. They show up in the editor by themselves, as a slider with `hint_range(0, 1)` or a colour with `source_color`. | `M:tutorials/shaders/shader_reference/shading_language.rst` | no |
| SHADE-005 | A script sets one with `set_shader_parameter("name", value)`. The name must match exactly, including capitals. | `C:ShaderMaterial.set_shader_parameter` | no |
| SHADE-006 | This changes all items with the same material: hit one enemy, and all of them flash. Use an `instance uniform`, with a value per item, or a copy of the material. | `C:ShaderMaterial.set_shader_parameter`, `C:CanvasItem.set_instance_shader_parameter` | no |
| SHADE-007 | A value per item only works if the shader says `instance uniform`. | `C:CanvasItem.set_instance_shader_parameter` | no |
| SHADE-008 | A `global uniform` has one value for all shaders of the game, such as the wind. It must exist in the settings of the project, or the shader doesn't compile. | `M:tutorials/shaders/shader_reference/shading_language.rst` | no |
| SHADE-009 | In `vertex`, `VERTEX` is in the item's own pixels. In `fragment`, `UV` goes from 0 to 1 over the picture, and `SCREEN_UV` over the screen. | `M:tutorials/shaders/shader_reference/canvas_item_shader.rst` | no |
| SHADE-010 | One pixel of the picture is `TEXTURE_PIXEL_SIZE`: 1/64 by 1/32 for one of 64 × 32. An outline looks one such step to each side. | `M:tutorials/shaders/shader_reference/canvas_item_shader.rst` | no |
| SHADE-011 | For a sprite that shows part of a sheet, `UV` is that of the whole sheet. An effect from 0 to 1 over the sprite must use `REGION_RECT`. | `M:tutorials/shaders/shader_reference/canvas_item_shader.rst` | no |
| SHADE-012 | `COLOR` comes in as picture × `modulate` × `self_modulate`, and goes out as the result. Writing `texture(TEXTURE, UV)` into it loses the tint. | `M:tutorials/shaders/shader_reference/canvas_item_shader.rst` | no |
| SHADE-013 | A shader only draws within the item's own rectangle. A glow or outline outside it needs empty space around the picture, or larger corners in `vertex`. | `M:tutorials/shaders/shader_reference/canvas_item_shader.rst` | no |
| SHADE-014 | `TIME` is in seconds since the start and begins again each 3600. It follows the speed of the game, but goes on while the game is paused. | `M:tutorials/shaders/shader_reference/canvas_item_shader.rst`, `C:ProjectSettings.rendering/limits/time/time_rollover_secs` | no |
| SHADE-015 | Blending is part of the shader: mix (default), add, subtract, multiply, premultiplied or none. | `M:tutorials/shaders/shader_reference/canvas_item_shader.rst` | no |
| SHADE-016 | A function `light` replaces the normal light for the item, also when it is empty: then no light falls on it. | `M:tutorials/shaders/shader_reference/canvas_item_shader.rst` | no |
| SHADE-017 | A shader can ask how far a pixel is from the nearest shape that blocks light. | `M:tutorials/shaders/shader_reference/canvas_item_shader.rst`, `C:LightOccluder2D.sdf_collision` | no |
| SHADE-018 | `discard` draws nothing for a pixel, but the work was done. It isn't a way to save time. | `M:tutorials/shaders/shader_reference/shading_language.rst` | no |
| SHADE-019 | On phones, numbers can have less precision when a shader asks for that. Results differ from one phone to another, so leave it out unless needed. | `M:tutorials/shaders/shader_reference/shading_language.rst` | no |

**Easy to get wrong**
- SHADE-006: the most common surprise with shaders.
- SHADE-011: an effect works on a single picture and breaks on a sheet.
- SHADE-014: water moves on behind the pause menu, and jumps once an hour unless the movement fits exactly into 3600 seconds.

## Reading the screen

| # | Spec | Source | Lasse |
|---|---|---|---|
| SHADE-020 | A shader can read what is already drawn, with a `sampler2D` that has `hint_screen_texture`: glass, water, heat. | `M:tutorials/shaders/screen-reading_shaders.rst` | no |
| SHADE-021 | The screen is copied just before the first item that reads it. Later items on the same canvas layer get that same copy. Of two lenses that overlap, the second doesn't see the first. Each canvas layer starts afresh with a copy of its own. | `M:tutorials/shaders/screen-reading_shaders.rst`, `S:drivers/gles3/rasterizer_canvas_gles3.cpp:395-435`, `S:drivers/gles3/rasterizer_canvas_gles3.cpp:518-534` | no |
| SHADE-022 | A `BackBufferCopy` between them makes a new copy. By default it copies a rectangle of 200 × 200 around it (`COPY_MODE_RECT`); it can also do the whole screen. | `C:BackBufferCopy.copy_mode`, `C:BackBufferCopy.rect` | no |
| SHADE-023 | Once there is such a node, the automatic copy no longer happens. Reading outside its rectangle gives rubbish, often from an earlier frame. | `M:tutorials/shaders/screen-reading_shaders.rst` | no |
| SHADE-044 | A `BackBufferCopy` makes its copy also when it is outside the screen. Hide it when it isn't needed. | `S:servers/rendering/renderer_canvas_cull.cpp:259`, `S:servers/rendering/renderer_canvas_cull.cpp:306-308`, `S:drivers/gles3/rasterizer_canvas_gles3.cpp:413-421` | no |
| SHADE-045 | Inside a `CanvasGroup` no copy of the screen is made, not for a shader that reads it and not by a `BackBufferCopy`. | `S:drivers/gles3/rasterizer_canvas_gles3.cpp:412-436` | no |
| SHADE-024 | Reading a blurred version is easy: `textureLod` with a level above 0. It only works when the filter has `mipmap` in its name. | `M:tutorials/shaders/screen-reading_shaders.rst` | no |

## Effects over the whole screen

| # | Spec | Source | Lasse |
|---|---|---|---|
| SHADE-025 | An effect over the game is a rectangle that fills the screen, on a `CanvasLayer`, with a shader that reads the screen. | `M:tutorials/shaders/custom_postprocessing.rst` | partly: `cover` lays one plain colour over the screen, for fading |
| SHADE-026 | It works on everything drawn before it. Menus on a higher layer stay sharp. | `M:tutorials/shaders/custom_postprocessing.rst`, `C:CanvasLayer.layer` | no |
| SHADE-027 | Several effects are several layers above each other. A blur is much faster as two: first sideways, then up and down. | `M:tutorials/shaders/custom_postprocessing.rst` | no |
| SHADE-028 | The rectangle is a `ColorRect`, and stops mouse clicks for the menus behind it unless its `mouse_filter` is set to ignore. | `C:Control.mouse_filter` | no |
| SHADE-029 | A glow around bright parts is a setting of the `Environment` (`glow_enabled`, default false). In 2D it needs colours brighter than white (`hdr_2d`), and that doesn't exist in a browser. | `C:Environment.glow_enabled`, `C:ProjectSettings.rendering/viewport/hdr_2d`, `M:tutorials/rendering/renderers.rst:363` | no |

## Estella's shaders and effects

| # | Spec | Source | Lasse |
|---|---|---|---|
| SHADE-030 | Ready-made materials for sprites: outline, hit flash, dissolve, sway in the wind, pixelate, moving texture, and water seen from the side or from above. | `E:docs/astro/src/content/docs/graphics/materials/overview.mdx` | no |
| SHADE-031 | An outline (1 wide), glow (2) or drop shadow (3 by 3, blur 2) in one line of code. The widths assume a picture of 512 pixels; for others you pass the size, or they are wrong. | `E:docs/astro/src/content/docs/graphics/sprites/effects.mdx` | no |
| SHADE-032 | Values are declared in the shader with a default and a range, and the editor makes the fields. A value that was never set has its default. | `E:docs/astro/src/content/docs/graphics/materials/esshader.mdx` | no |
| SHADE-033 | An instance of a material takes over everything and stores only what is set on it. | `E:docs/astro/src/content/docs/graphics/materials/code.mdx` | no |
| SHADE-034 | Shaders are written once, for WebGL2, and translated for WebGPU. If that fails, the build warns and the shader works in WebGL2 only. | `E:docs/astro/src/content/docs/graphics/materials/esshader.mdx` | no |
| SHADE-035 | A material can also be made as a graph of blocks; it becomes a normal shader. | `E:docs/astro/src/content/docs/graphics/materials/code.mdx` | no |
| SHADE-036 | Effects on the screen are a list in the scene, run from top to bottom. The order matters: glow before colours, a palette last. | `E:docs/astro/src/content/docs/graphics/post-processing/overview.mdx` | no |
| SHADE-037 | They can hold everywhere (default) or in an area, with a soft edge (`blendDistance`). Where areas overlap, the one with the higher `priority` wins. | `E:docs/astro/src/content/docs/graphics/post-processing/overview.mdx` | no |
| SHADE-038 | `weight` (1) mixes all effects of the area. Change that to fade an effect in, not `enabled`. | `E:docs/astro/src/content/docs/graphics/post-processing/overview.mdx` | no |
| SHADE-039 | Useful in 2D: `bloom`, `vignette`, `colorGrade`, `grayscale`, `blur`, `pixelate`, `palette`, `chromaticAberration`, `outline`, `filmGrain`. | `E:docs/astro/src/content/docs/graphics/post-processing/image-effects.mdx`, `E:docs/astro/src/content/docs/graphics/post-processing/color.mdx` | no |
| SHADE-040 | `palette` turns the picture into at most 64 colours from a small image, with a pattern of dots in between (`u_dither` 0.5). | `E:docs/astro/src/content/docs/graphics/post-processing/image-effects.mdx` | no |
| SHADE-041 | `bloom` makes everything brighter than 0.4 glow by default. In the normal colour mode a limit above about 0.75 never does anything. | `E:docs/astro/src/content/docs/graphics/post-processing/image-effects.mdx`, `E:docs/astro/src/content/docs/graphics/post-processing/overview.mdx` | no |
| SHADE-042 | Made for 2D: mist over the ground, rain with puddles and dry places under roofs, and fog of war that remembers what was seen. Their sizes are in world units, so they stay in place when the camera moves. | `E:docs/astro/src/content/docs/graphics/post-processing/sky-and-weather.mdx` | no |
| SHADE-043 | Each effect draws the whole screen once more, so keep the list short on phones. | `E:docs/astro/src/content/docs/graphics/post-processing/overview.mdx` | no |

**Godot and Estella differ**
- Godot expects you to write a shader for almost everything; Estella has the common ones ready (SHADE-030, SHADE-039). For beginners the second matters more.
- One value for one item: `instance uniform` in Godot (SHADE-006), an instance of the material in Estella (SHADE-033).

# VIDEO: video

## Playing

| # | Spec | Source | Lasse |
|---|---|---|---|
| VIDEO-001 | Godot's `VideoStreamPlayer` plays only Ogg Theora (`.ogv`), and decodes it on the processor. The class reference warns that it runs badly on the web. | `C:VideoStreamPlayer`, `M:tutorials/animation/playing_videos.rst` | no |
| VIDEO-002 | For web and phones the manual advises at most 720p, at 30 frames a second or fewer. | `M:tutorials/animation/playing_videos.rst` | no |
| VIDEO-003 | It doesn't start by itself (`autoplay` false) or repeat (`loop` false). It takes the size of the video unless `expand` is on. | `C:VideoStreamPlayer.autoplay`, `C:VideoStreamPlayer.loop`, `C:VideoStreamPlayer.expand` | no |
| VIDEO-004 | `play()` starts from the beginning, but doesn't undo `paused`. While paused, `is_playing()` is still true. | `C:VideoStreamPlayer.play`, `C:VideoStreamPlayer.is_playing` | no |
| VIDEO-005 | `finished` comes at the end. After `stop()` the last picture stays, not the first. | `C:VideoStreamPlayer.finished`, `C:VideoStreamPlayer.stop` | no |
| VIDEO-006 | Estella uses the browser's own video element, so what plays is what the browser can (`.mp4`, WebM). Each frame goes into the texture of a sprite or a picture in the menu. | `E:docs/astro/src/content/docs/graphics/video.mdx`, `E:sdk/src/video/WebVideoBackend.ts:49-79` | no |
| VIDEO-007 | It starts by itself, repeats and is silent by default. Browsers refuse to start a video with sound before the player has clicked or tapped. | `E:docs/astro/src/content/docs/graphics/video.mdx` | no |
| VIDEO-008 | When the browser refuses, Estella only logs a warning. It doesn't try again by itself; call `play()` after a click. | `E:sdk/src/video/WebVideoBackend.ts:97-103`, `E:sdk/src/video/WebVideoBackend.ts:233` | no |
| VIDEO-009 | A video from another site must allow being used (CORS). Otherwise it can't be put into a texture: it ends with an error. | `E:sdk/src/video/WebVideoBackend.ts:52`, `E:sdk/src/video/WebVideoBackend.ts:140-148` | no |
| VIDEO-010 | A video is marked to play inside the page (`playsinline`), so that phones don't open it full screen. | `E:sdk/src/video/WebVideoBackend.ts:53-54` | no |
| VIDEO-011 | `fitSize` (default true) gives the sprite the size of the video. Turn it off for a screen with a fixed size. | `E:docs/astro/src/content/docs/graphics/video.mdx` | no |
| VIDEO-012 | One video can show on many sprites, each with its own part, and is decoded once. | `E:docs/astro/src/content/docs/graphics/video.mdx` | no |

## Covered

Catalogued: `GPUParticles2D`, `CPUParticles2D`, `ParticleProcessMaterial` (2D part), `Light2D`, `PointLight2D`, `DirectionalLight2D`, `LightOccluder2D`, `OccluderPolygon2D`, `CanvasTexture`, `CanvasItemMaterial` (light and particles), `ShaderMaterial`, `BackBufferCopy`, `Environment` (glow in 2D only), `VideoStreamPlayer`; the manual on 2D particles, their material, 2D lights and shadows, canvas item shaders, reading the screen, effects on the screen, playing videos, and parts of the shading language and renderers; Estella's guides on particles, lights, 2D shadows, lit surfaces, materials, effects on the screen and video.

Left out: `CanvasModulate` and blending (in `drawing.md`), `GPUParticles2D` trails in detail (not in a browser), particle and compute shaders (not needed to start), `VisualShader` (an editor of its own), the shading language as a language (follows GLSL), `Environment` beyond glow (3D), baked light, reflections, mesh shadows, depth effects, sky and voxel light (3D), Estella's foliage, terrain and water guides (mostly 3D), cooked video (native platforms). Read in the code: Godot's lights, shadows and copies of the screen, in the version for browsers. Not reached: its other renderers, and its particles on the graphics card.
