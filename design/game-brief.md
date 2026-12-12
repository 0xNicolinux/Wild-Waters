# Wild Waters — game brief

Peaceful third-person fishing adventure on an enormous enchanted mountain lake (source prompt: the user's English brief, 2026-12-12).
Art style: replicate crossps/world-turtle-3js (MIT; author authorized) — its Python asset pipeline and hand-written GLSL3 shaders are ported in `tools/world/` and `src/render/`.

## Decisions (2026-12-12)
- **First milestone:** playable fishing loop — small lake area in the reference style; fisherman walks, casts (hold click to charge), float/bite, hook, reel with line tension, land the fish, catch card; ~5 species.
- **Assets:** world & vegetation procedural (Python + shaders). Fisherman (50+ bones, 15+ clips), boat and fish modeled/rigged in **Blender 5.2 via the blender MCP**, exported as GLB to `public/models/`.
- **Target:** desktop, dedicated GPU, 60 fps @ 1080p.
- **Language:** pt-BR in game.
- **Controls:** keyboard + mouse (WASD, mouse orbit camera, hold LMB cast, LMB/wheel reel, E interact/boat).
- **Process:** lean; studio skills only when useful. Git: local commits per working step; push only on request.

## Later (from the prompt, after the first milestone)
40–60 species with AI (schools, predators, depth, weather/season), boat, weather (rain, storms, lightning, fireflies), illustrated collection & records, equipment progression, village, cabins, underwater caves, waterfalls, wildlife.
