# Performance and loading

What costs time and memory in a 2D game in a browser, and what Godot and Estella do about it. How to read a spec is in [README.md](README.md).
Measured times are from the source that is named, on its computer. They show proportions, not what a game may expect.

## Measuring first

| # | Spec | Source | Lasse |
|---|---|---|---|
| PERF-001 | Find the slow part before changing anything, and measure again after every change. The time of a frame is set by the slower of processor and graphics card, so speeding up the other gives nothing. | `M:tutorials/performance/general_optimization.rst` | partly: measured by hand for the core and drawing (`docs/engine/DESIGN.md`) |
| PERF-002 | A profiler makes the game slower itself. Godot's only measures after "Start". Estella's timing plugin is off by default. | `M:tutorials/performance/cpu_optimization.rst`, `E:docs/astro/src/content/docs/performance/profiling/overview.mdx` | no profiler |
| PERF-003 | One run of a short function can't be measured. Run it 1,000 times or more, unless it is very slow. | `M:tutorials/performance/cpu_optimization.rst` | partly: done for the measurements in the docs |
| PERF-004 | If the game gets faster in a much smaller window, filling pixels is the limit. | `M:tutorials/performance/gpu_optimization.rst` | no |
| PERF-005 | `Performance` gives numbers while the game runs: frames per second, time in `_process` and `_physics_process`, objects, nodes, draw calls, texture memory, bodies and pairs. | `C:Performance` | no |
| PERF-006 | `TIME_FPS` counts the frames of the last second and is only renewed once a second. | `C:Performance.TIME_FPS` | no |
| PERF-007 | Memory numbers and the count of nodes without a parent are 0 in a released game. | `C:Performance.MEMORY_STATIC`, `C:Performance.OBJECT_ORPHAN_NODE_COUNT` | no |
| PERF-008 | `get_rendering_info` gives 0 until two frames have been drawn. | `C:RenderingServer.get_rendering_info` | no |
| PERF-009 | Estella: frames per second and frame time are averages of 60 frames, and the last 300 frames are kept. The overlay is renewed at most every 500 ms and shows the five slowest systems. | `E:docs/astro/src/content/docs/performance/profiling/overview.mdx` | no |
| PERF-010 | Estella: a recorder keeps at most 1,800 frames, with the budget to judge them by (a sixtieth of a second by default). | `E:docs/astro/src/content/docs/performance/profiling/recording.mdx` | no |
| PERF-011 | Estella: a captured frame says for each draw call why it couldn't join the one before: other shader, blending, material, clipping, or more than eight textures. | `E:docs/astro/src/content/docs/performance/profiling/frame-capture.mdx` | no |
| PERF-012 | Estella: the number of draw calls that the engine makes and the number that reach the graphics card are counted apart. The budget is for the second. | `E:docs/astro/src/content/docs/performance/profiling/overview.mdx` | no |
| PERF-013 | The time of the graphics card can be measured in WebGL 2 with `EXT_disjoint_timer_query_webgl2` and in WebGPU with timestamps. Estella only does so while the profiler is on. | `E:docs/GPU_PERFORMANCE_OPTIONS.md` | no |

## Benchmarks that stay true

| # | Spec | Source | Lasse |
|---|---|---|---|
| PERF-014 | Estella: the time of 234 cases is saved in a file and compared again, with a tolerance of 0.5. It also keeps ratios, which mean the same on every computer. | `E:sdk/etc/perf.snapshot.json` | no |
| PERF-015 | A world ten times as large takes 11 times as long to place. A deep tree costs 1.08 times a flat one. | `E:sdk/etc/perf.snapshot.json` | no: only sizes were compared, not depth |
| PERF-016 | Reading all results of a query into a list costs 2.54 times as much as visiting them one at a time. Noting what was changed costs 1.02 times. | `E:sdk/etc/perf.snapshot.json` | no queries: nodes are asked one by one |
| PERF-017 | A check must be able to fail. Count what was measured, and see it fail once on purpose, or an empty test passes for ever. | `E:docs/VERIFICATION.md` | partly: tests, but none for speed |
| PERF-018 | What measures can change the result: one of Estella's baselines went from 116.7 to 200.1 ms without the game being slower. | `E:docs/VERIFICATION.md` | no |

## Loop and time

| # | Spec | Source | Lasse |
|---|---|---|---|
| PERF-019 | The physics runs 60 times a second. At most 8 steps are done in one frame, so below 7.5 frames per second the game itself becomes slower. | `C:ProjectSettings.physics/common/physics_ticks_per_second`, `C:ProjectSettings.physics/common/max_physics_steps_per_frame` | partly: 60 steps a second; at most a quarter of a second is caught up in one frame, which is 15 steps |
| PERF-020 | Estella: 8 steps at most as well, or until a time budget is used up. What is left after that is thrown away. | `E:sdk/src/app/app.ts:1648`, `E:sdk/src/app/app.ts:1662` | partly: a long frame is cut to 0.25 s; there is no time budget, so slow steps make slow frames |
| PERF-021 | Estella: a frame counts for at most 0.25 seconds, whatever really passed. | `E:sdk/src/app/app.ts:236`, `E:sdk/src/app/app.ts:1464` | yes: the same number |
| PERF-022 | A press stays "just pressed" until a fixed step has seen it. So it isn't lost in a frame without a step, nor seen twice in a frame with two. | `E:sdk/src/app/app.ts:1641` | no: movement only reads which keys are down |
| PERF-023 | Physics can run 20 or 30 times a second when drawing goes between the last two places (interpolation, off by default). It moves smoothly then, but reacts a little later. | `M:tutorials/performance/cpu_optimization.rst`, `C:ProjectSettings.physics/common/physics_interpolation` | no: on a screen of 144 Hz movement goes in steps of 1/60 s |
| PERF-024 | `max_fps` is 0 by default, which means no limit. In a browser the screen decides. | `C:Engine.max_fps` | yes: the screen decides |
| PERF-025 | Estella: a limit counts from a fixed rhythm, not from the last frame. Counting from the last frame gave 24 instead of 30 per second on a 60 Hz screen. | `E:sdk/src/app/app.ts:1445` | no limit can be set |
| PERF-026 | The time that `requestAnimationFrame` hands over is used, not the clock at the start of the callback. The second one trembles. | `E:sdk/src/app/app.ts:1432` | yes |
| PERF-027 | For tools and quiet games, drawing only happens when something changed (`low_processor_usage_mode`, off). | `C:ProjectSettings.application/run/low_processor_mode` | no: the room view draws all the time |
| PERF-028 | Estella has the same as `renderOnDemand` (off), which goes on for 30 frames after the last change. Drawing with its direct `Draw` functions isn't noticed: the game has to ask for it. | `E:docs/astro/src/content/docs/performance/quality-levels/runtime.mdx` | no |

## A page in the background

| # | Spec | Source | Lasse |
|---|---|---|---|
| PERF-029 | A hidden page gets no `requestAnimationFrame`, and timers run once a second at most. | `E:sdk/src/app/app.ts:932`, `E:sdk/src/app/app.ts:191` | yes: the game stands still |
| PERF-030 | Estella: the game pauses by itself when the page is hidden (`autoPause`, on), and tells the game. It only goes on by itself if it paused by itself. | `E:docs/astro/src/content/docs/core-concepts/app/lifecycle.mdx` | partly: the loop stands still, but the game isn't told and sounds go on |
| PERF-031 | Estella: a hidden page can go on with a timer at the rate of the frames. Only the editor uses it. | `E:sdk/src/app/app.ts:935`, `E:sdk/src/app/app.ts:1412` | no |
| PERF-032 | Coming back doesn't replay the time that passed. | `E:sdk/src/app/app.ts:1464` | yes: 0.25 s at most |
| PERF-033 | Estella: saving power (off by default) limits to 30 frames a second below 20% battery. Browsers that don't tell the battery never do so. | `E:docs/astro/src/content/docs/performance/quality-levels/runtime.mdx` | no |

## Nodes and scripts

| # | Spec | Source | Lasse |
|---|---|---|---|
| PERF-034 | Every node costs something, also without a script. The limit is thousands to tens of thousands, depending on the device. | `M:tutorials/performance/cpu_optimization.rst` | partly: 10,000 walking characters take 5.2 ms for updating and 3.5 ms for drawing |
| PERF-035 | Taking a node out of the tree costs less than hiding it or stopping its processing, because the engine doesn't look at it any more. Keep a reference to put it back. | `M:tutorials/performance/cpu_optimization.rst` | no: nodes can be freed, not set aside |
| PERF-036 | For pure data an `Object` or `Resource` is much lighter than a node. | `M:tutorials/best_practices/node_alternatives.rst` | yes: any TypeScript object |
| PERF-037 | A list is stored in one piece. Reading any place is fast, and taking from the front is the slowest, because all others move up. | `M:tutorials/best_practices/data_preferences.rst` | partly: this is up to JavaScript |
| PERF-038 | The servers (`RenderingServer`, `PhysicsServer2D`) can be used without nodes, for thousands of simple things. | `M:tutorials/performance/using_servers.rst` | partly: the core has functions without nodes, but only `packages/world` uses them |
| PERF-039 | Asking a server for a value makes it finish all waiting work first. Doing that every frame costs a lot. | `M:tutorials/performance/using_servers.rst` | yes: reads come from shared memory |
| PERF-040 | A server doesn't keep a resource alive. Without your own reference the texture disappears. | `M:tutorials/performance/using_servers.rst` | differs: pictures stay loaded |
| PERF-041 | Physics gets cheaper with simpler shapes, and by taking bodies out that are out of view. | `M:tutorials/performance/cpu_optimization.rst` | partly: simple shapes; everything in the room takes part |
| PERF-042 | Reusing objects instead of making and deleting them is advised for physics objects. | `M:tutorials/performance/cpu_optimization.rst` | partly: sprites are reused, nodes are made anew |
| PERF-043 | `VisibleOnScreenNotifier2D` tells when its rectangle (20 × 20 around the middle by default) comes on the screen or leaves it. `is_on_screen()` is false until the first drawn frame. | `C:VisibleOnScreenNotifier2D.rect`, `C:VisibleOnScreenNotifier2D.is_on_screen` | no |
| PERF-044 | It doesn't send its signals in the editor. | `S:scene/2d/visible_on_screen_notifier_2d.cpp:62` | no |
| PERF-045 | `VisibleOnScreenEnabler2D` stops the processing of a node (the parent by default) while it is off the screen. | `C:VisibleOnScreenEnabler2D.enable_node_path` | no: everything runs, also far away |

## Drawing many things

| # | Spec | Source | Lasse |
|---|---|---|---|
| PERF-046 | Things that are drawn one after the other with the same texture, material and blending go to the graphics card in one call. Another texture between them breaks that. | `M:tutorials/performance/gpu_optimization.rst` | partly: PixiJS does this; the order of drawing decides how much |
| PERF-047 | One draw call holds at most 16,384 commands (`item_buffer_size`). | `C:ProjectSettings.rendering/2d/batching/item_buffer_size` | differs: PixiJS decides |
| PERF-048 | In the web renderer, a viewport has a buffer of 16,384 commands. What goes over it isn't drawn at all. | `C:ProjectSettings.rendering/gl_compatibility/item_buffer_size` | differs: no such limit of our own |
| PERF-049 | Estella: up to eight textures share one call. | `E:docs/ARCHITECTURE.md:187` | differs: PixiJS also uses several textures, as many as the device allows |
| PERF-050 | Sorting by height breaks batches when neighbours have other textures, and in Godot it also takes tiles out of their groups. | `E:docs/ARCHITECTURE.md:188`, `C:TileMapLayer.rendering_quadrant_size` | partly: drawn sorted by height, with one texture for each sheet |
| PERF-051 | 20,000 things with 100 materials draw much faster than 20,000 with a material each. | `M:tutorials/performance/gpu_optimization.rst` | yes: there is one |
| PERF-052 | A tile layer draws groups of 16 × 16 tiles as one item. When a tile changes, only its group is made again. | `C:TileMapLayer.rendering_quadrant_size`, `S:scene/2d/tile_map_layer.cpp:282` | no tiles |
| PERF-053 | Changing the tile set, the sorting or the size of the groups makes all groups again. With sorting by height the size isn't used, and groups follow the height. | `S:scene/2d/tile_map_layer.cpp:246`, `S:scene/2d/tile_map_layer.cpp:546` | no tiles |
| PERF-054 | Changes to tiles are gathered until the end of the frame. `update_internals()` does them at once. | `C:TileMapLayer.update_internals` | no tiles |
| PERF-055 | Estella: chunks of 16 × 16 tiles too. While a row is being edited it is cut in pieces of four chunks, and joined again 1,800 frames after the last change. | `E:docs/astro/src/content/docs/world/tilemaps/code.mdx` | no tiles |
| PERF-056 | `MultiMeshInstance2D` draws thousands of copies of one mesh in one call. All are drawn or none, so spread them over several by area. | `M:tutorials/performance/using_multimesh.rst`, `C:MultiMeshInstance2D` | no |
| PERF-057 | The number of copies (`instance_count`) clears everything when it is set. `visible_instance_count` (-1 is all) changes how many are drawn without that. | `C:MultiMesh.instance_count`, `C:MultiMesh.visible_instance_count` | no |
| PERF-058 | What is outside the view is skipped. The rectangle for that comes from what a node draws, or is given with `canvas_item_set_custom_rect`, which saves time with many things. | `C:RenderingServer.canvas_item_set_custom_rect` | no: all sprites are given to PixiJS, also those off the screen |
| PERF-059 | Large see-through pictures over each other are what costs most on phones, because every layer fills all its pixels again. | `M:tutorials/performance/gpu_optimization.rst` | partly: nothing is done about it |
| PERF-060 | A sprite can be turned into a `MeshInstance2D` that follows its visible part, so that empty corners aren't filled. | `M:tutorials/2d/2d_meshes.rst` | no |
| PERF-061 | Estella: the same is done in a build, with an outline of up to eight corners. It took 3.3 ms instead of 6.0 and is left out when it saves less than 10%. | `E:docs/astro/src/content/docs/assets/textures.mdx` | no |
| PERF-062 | Estella: 32 layers with light over the whole screen took 6.3 ms, and 1.7 ms at a quarter of the pixels. The time follows the number of pixels. | `E:docs/astro/src/content/docs/assets/textures.mdx` | no: drawn at twice the size at least, and at the density of the screen if that is higher |
| PERF-063 | Estella: 150, 400 and 1,500 draw calls are the budgets for low, medium and high. They are only shown, and nothing is left out. | `E:docs/astro/src/content/docs/performance/quality-levels/settings.mdx` | no |
| PERF-064 | Estella: at most 1,000, 5,000 and 20,000 particles for the same levels, drawn at 0.75, 1 and 1 times the resolution. | `E:docs/astro/src/content/docs/performance/quality-levels/settings.mdx` | no particles |
| PERF-065 | Estella: phones and tablets start at "medium", others without a level. The player's own choice goes before all. | `E:docs/astro/src/content/docs/performance/quality-levels/overview.mdx` | no |
| PERF-066 | Estella: the resolution can follow the speed (off by default), aiming at 60 frames per second. | `E:docs/astro/src/content/docs/performance/quality-levels/overview.mdx` | no |

## Pictures in memory

| # | Spec | Source | Lasse |
|---|---|---|---|
| PERF-067 | A picture takes 4 bytes for each pixel in video memory, whatever the size of its file. With mipmaps: 512 × 512 is 1.33 MiB, 1,024 × 1,024 is 5.33, 2,048 × 2,048 is 21.33 and 4,096 × 4,096 is 85.33. | `M:tutorials/assets_pipeline/importing_images.rst` | partly: the same, without mipmaps |
| PERF-068 | For phones and the web a side of at most 4,096 pixels is safe. | `C:ResourceImporterTexture.process/size_limit` | partly: pictures up to 8,192 pixels are taken, without a warning |
| PERF-069 | Mipmaps take a third more memory and stop shimmering when a picture is drawn much smaller. Off by default for 2D. | `C:ResourceImporterTexture.mipmaps/generate` | partly: none |
| PERF-070 | Estella: mipmaps are on by default, and should be off for pixel art. | `E:docs/astro/src/content/docs/assets/textures.mdx` | partly: none |
| PERF-071 | Compression for video memory makes a picture four times as small there. It leaves visible marks in 2D and isn't meant for pixel art. | `M:tutorials/assets_pipeline/importing_images.rst`, `M:tutorials/performance/gpu_optimization.rst` | no |
| PERF-072 | Estella: a compressed picture needs a width and height that divide by 4. Others are left as they are, with a warning. | `E:docs/astro/src/content/docs/publishing/overview.mdx` | no |
| PERF-073 | Estella: a texture that nobody uses any more stays in memory until those together go over 64 MiB (sounds 32 MiB). Then the one unused for longest goes first. What is in use is never thrown away. | `E:docs/astro/src/content/docs/assets/memory.mdx` | no: everything stays loaded |
| PERF-074 | Estella: every load counts one user and every release takes one off. Loading twice and releasing once keeps the picture. | `E:docs/astro/src/content/docs/assets/textures.mdx`, `E:docs/astro/src/content/docs/assets/memory.mdx` | no: nothing is ever released |
| PERF-075 | The browser can take away the graphics context. Estella then loads the pictures again. Textures that the game had drawn itself come back empty, and the game is told so. | `E:docs/astro/src/content/docs/assets/memory.mdx` | partly: left to PixiJS, not tested |
| PERF-076 | Estella: the pictures in a folder `<name>.atlas/` are put together in one, only in a build. Empty borders are cut off, and the picture still appears in the same place. | `E:docs/astro/src/content/docs/assets/textures.mdx` | no |

## Loading

| # | Spec | Source | Lasse |
|---|---|---|---|
| PERF-077 | `load` gives the same object while something uses it. The second load costs nothing. | `C:ResourceLoader.load` | yes, for assets by name |
| PERF-078 | `load_threaded_request` loads beside the game, and `load_threaded_get_status` tells how far it is, from 0 to 1. Asking for the result too early waits for it. | `C:ResourceLoader.load_threaded_request`, `C:ResourceLoader.load_threaded_get_status`, `C:ResourceLoader.load_threaded_get` | partly: loading is asynchronous, without progress |
| PERF-079 | `load_threaded_request` uses one thread by default (`use_sub_threads` off). | `C:ResourceLoader.load_threaded_request` | no |
| PERF-080 | Estella: a list of files can be loaded before it is needed, with progress and a list of those that failed. Six scenes at most are loaded ahead at the same time. | `E:docs/astro/src/content/docs/assets/overview.mdx`, `E:docs/astro/src/content/docs/performance/quality-levels/settings.mdx` | partly: the pictures of all rooms are loaded at the start, and one failure stops the start |
| PERF-081 | Estella: a file that takes longer than 30 seconds counts as failed. | `E:docs/astro/src/content/docs/editor/settings.mdx` | no |
| PERF-082 | The first use of a shader can stop the picture for a moment. Estella has them made in the background on the web. | `E:docs/astro/src/content/docs/performance/quality-levels/runtime.mdx` | no: PixiJS makes its own few at the start |
| PERF-083 | Shapes, scripts and pictures that a game needs all the time are better loaded once at the start than in the middle of a fight. | `M:tutorials/best_practices/logic_preferences.rst` | yes: everything at the start |

## The border between TypeScript and WASM

| # | Spec | Source | Lasse |
|---|---|---|---|
| PERF-084 | When WASM memory grows, all typed arrays that look into it lose their contents (length 0). Keep the place in memory, and make the view again. | `E:sdk/src/ecs/WasmPoolMemory.ts:51`, `E:sdk/src/ecs/ScriptPool.ts:274` | yes: the core's views are renewed when tables grow |
| PERF-085 | Do all reservations of memory first and make the views after. The second reservation can make the first view useless. | `E:sdk/src/ecs/ScriptPool.ts:194` | yes: views are made after growing |
| PERF-086 | Numbers of 8 bytes need an address that divides by 8. Otherwise making the view is an error. | `E:sdk/src/ecs/WasmPoolMemory.ts:31` | yes: laid out in `core/layout.ts` |
| PERF-087 | Estella: both sides get the layout of memory from one description, and compare a checksum at the start. If it differs, the engine doesn't start. | `E:docs/ARCHITECTURE.md:271` | partly: one shared description, no checksum |
| PERF-088 | Few calls with much data are faster than many small ones. Placing 1,000 entities took under 1 ms in one call, 5 ms through a query and 15 ms or more by reading and writing each. | `E:docs/astro/src/content/docs/core-concepts/transforms.mdx` | partly: two calls for each update, plus one for each walking character |
| PERF-089 | Estella found 18 ways to reach its data, and 7 of them changed it without the engine noticing. Now one way to write always reports it. | `E:docs/MUTATION_CONTRACT.md` | partly: nodes write through properties, but the core doesn't keep what changed |
| PERF-090 | Estella: a build can carry a version without WASM (off by default). It is 4.3 MB instead of 2.1 (0.98 and 0.67 MB compressed), and a frame took 11.5 ms instead of 9.3. | `E:docs/astro/src/content/docs/publishing/overview.mdx` | no: WASM is needed |

## Threads and workers

| # | Spec | Source | Lasse |
|---|---|---|---|
| PERF-091 | Threads that share memory need two headers from the server (`COOP: same-origin` and `COEP: require-corp`). Without them Estella draws on the page's own thread. | `E:docs/ARCHITECTURE.md` | no: planned as a worker without shared memory |
| PERF-092 | Godot's pool of workers has one thread on the web, against as many as the processor has elsewhere. | `C:ProjectSettings.threading/worker_pool/max_threads` | no |
| PERF-093 | The active scene tree may only be changed from the main thread. Another thread asks with `call_deferred`, or builds a part outside the tree. | `M:tutorials/performance/thread_safe_apis.rst` | yes: there is one thread |
| PERF-094 | Starting a thread is slow. Start them before they are needed, and always wait for the end of each. | `M:tutorials/performance/using_multiple_threads.rst` | partly: tests start a worker for each run |
| PERF-095 | Estella: drawing can run in a worker with the canvas handed over (off by default). At most two frames wait in the queue. | `E:docs/ARCHITECTURE.md` | no: measured, then left for later |

## What WebGL and WebGPU allow

| # | Spec | Source | Lasse |
|---|---|---|---|
| PERF-096 | In a browser Godot only has the WebGL 2 renderer. It has no smoothing of 2D edges by MSAA, no FXAA, no HDR in 2D and no trails for particles. | `M:tutorials/rendering/renderers.rst` | differs: PixiJS with smoothing on |
| PERF-097 | WebGL 2 has no compute shaders and can't let the graphics card decide what to draw. WebGPU can. | `M:tutorials/rendering/renderers.rst`, `E:docs/GPU_PERFORMANCE_OPTIONS.md` | no: neither is used |
| PERF-098 | Values for all shaders together have room for 1,024 entries on the web, against 65,536 elsewhere. | `C:ProjectSettings.rendering/limits/global_shader_variables/buffer_size` | no shaders of our own |
| PERF-099 | Pixel art can tremble while moving. `snap_2d_transforms_to_pixel` (off) rounds places while drawing. | `C:ProjectSettings.rendering/2d/snap/snap_2d_transforms_to_pixel` | no |
| PERF-100 | `TIME` in shaders starts again after 3,600 seconds, because large numbers lose their fine steps. | `C:ProjectSettings.rendering/limits/time/time_rollover_secs` | no shaders of our own |

## Size of the download

| # | Spec | Source | Lasse |
|---|---|---|---|
| PERF-101 | Estella: files are divided in those needed for the start, those loaded when needed, and those on another server. The report shows the size of each and why it is in there. | `E:docs/astro/src/content/docs/publishing/package-size.mdx` | no export yet |
| PERF-102 | Estella: from 90% of a limit it shows orange. Going over only stops the build with `--enforce-budget`. | `E:docs/astro/src/content/docs/publishing/package-size.mdx` | no |
| PERF-103 | YouTube's game page allows less than 250 MiB in all, less than 30 MiB for one file and less than 30 MiB compressed until the game is ready. | `E:docs/astro/src/content/docs/publishing/web-portals.mdx` | no |
| PERF-104 | Estella: parts of the engine that no scene uses, such as physics, aren't downloaded. | `E:docs/astro/src/content/docs/publishing/overview.mdx` | partly: the core is 13 KB; the studio loads its type checker only when needed |
| PERF-105 | Estella: files on the web have a checksum in their name by default. So a browser can keep them for ever and still gets the new one. | `E:docs/astro/src/content/docs/publishing/overview.mdx` | no export yet |
| PERF-106 | Estella: on the web the engine can't tell how much is kept, and says so instead of giving 0. The browser's own cache decides. | `E:docs/CACHE_BUDGET.md` | differs: the project is in IndexedDB, and a full storage gives a warning |

**Easy to get wrong**

- PERF-067: a PNG of 200 KB can take 85 MiB in memory.
- PERF-084: works in every test and fails when the hundredth object makes the memory grow.
- PERF-025: a limit of 30 gives 24.
- PERF-022: jumps that are sometimes missed on a fast screen and doubled on a slow one.
- PERF-029: a game for two players stops when one of them looks at another tab.
- PERF-048: things disappear without an error.
- PERF-056: one tree in view draws the whole forest.
- PERF-073: memory doesn't go down after releasing, which looks like a leak.
- PERF-017: a benchmark that measures nothing is always fast.

**Godot and Estella differ**

- Backlog: both stop after 8 steps (PERF-019, PERF-020); Estella also has a time budget.
- Mipmaps: off in Godot (PERF-069), on in Estella.
- Unused pictures: Godot frees them at once when the last user is gone (PERF-077), Estella keeps them for a while (PERF-073).
- Threads: Godot has one worker on the web (PERF-092); Estella can use one for drawing (PERF-095).

## Covered

**Catalogued:** `Performance`, `Engine` (speed), `ProjectSettings` (rendering, physics steps, threads), `ResourceLoader`, `ResourceImporterTexture` (memory), `RenderingServer` (speed), `MultiMesh`, `MultiMeshInstance2D`, `VisibleOnScreenNotifier2D`, `VisibleOnScreenEnabler2D`, `TileMapLayer` (groups); manual: `tutorials/performance` (2D and processor), `tutorials/rendering/renderers.rst`, `tutorials/best_practices/data_preferences.rst`, `tutorials/best_practices/node_alternatives.rst`, `tutorials/2d/2d_meshes.rst`, `tutorials/io/background_loading.rst`; Estella: `performance`, `assets/memory`, `publishing` (size, portals, cache), `ARCHITECTURE.md`, `VERIFICATION.md`, `MUTATION_CONTRACT.md`, `CACHE_BUDGET.md`, `GPU_PERFORMANCE_OPTIONS.md`, `perf.snapshot.json`.

**Left out:** level of detail, occlusion culling, static batching, texture streaming, shadow and mesh settings (3D); pipeline compilation and shader baker (not in WebGL); `WorkerThreadPool` in detail (one thread on the web); mini-game platforms, Steam and phone apps (not a browser); quality of light and effects (3D mostly). The speed of Lasse on phones, in Safari and in Firefox hasn't been measured.
