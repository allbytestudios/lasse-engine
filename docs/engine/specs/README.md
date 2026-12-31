# Catalogue of specs

What other engines do, written as separate specs that we can consider one by one. It is a reference, not a plan: a spec in here is not a decision to build it.
Which engine to follow for what is in `../CHOICES.md`.

**Files** (3,702 specs on 2026-12-30): `nodes`, `areas`, `collision`, `navigation`, `drawing`, `camera`, `tiles`, `effects`, `animation`, `input`, `audio`, `ui`, `gameplay`, `editor`, `performance`,
and `estella` for what a second look at Estella added. Each file ends with what it covers and what wasn't read.

**Sources**
- **Godot 4.6** (2D only): the class reference and source code at tag `4.6-stable` (commit `89cea143`), MIT licence, and the manual at commit `b10b7ed3`, CC BY 3.0,
  "Juan Linietsky, Ariel Manzur and the Godot community".
- **Estella** at commit `e5462061`, Apache 2.0. A TypeScript engine with a WASM core. Its editor is closed since v0.55.0, so for the editor we only have its guides.

Specs are in our own words. No code or text is copied.

**Left out:** everything 3D, and everything that isn't for a browser (other platforms, native plugins, C#, desktop windows).

## How to read a spec

Each spec has a number that never changes, such as `AREA-012`. Refer to it in plans, tests and commits.

| Column | What it says |
|---|---|
| Spec | One thing that the engine does, that a test could prove right or wrong. With units, defaults and limits. |
| Source | Where it says so. `C:` Godot's class reference (`C:Area2D.body_entered`), `S:` Godot's source (`S:scene/2d/physics/area_2d.cpp:123`), `M:` the manual (`M:tutorials/physics/using_area_2d.rst`), `E:` Estella (`E:docs/…` or `E:sdk/src/…`). |
| Lasse | `yes`, `partly` (and what is missing), `no`, `started` (half built), or `differs` (and how). |

Under a table, **Easy to get wrong** lists the behaviour that surprises people, and **Godot and Estella differ** where they made another choice.
