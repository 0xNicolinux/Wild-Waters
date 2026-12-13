# Wild Waters — game brief

Peaceful third-person fishing adventure on an enormous enchanted mountain lake (source prompt: the user's English brief, 2026-12-12).
Art style: replicate crossps/world-turtle-3js (MIT; author authorized) — its Python asset pipeline and hand-written GLSL3 shaders are ported in `tools/world/` and `src/render/`.

## Decisions (2026-12-12)
- **First milestone:** playable fishing loop — small lake area in the reference style; fisherman walks, casts (hold click to charge), float/bite, hook, reel with line tension, land the fish, catch card; ~5 species.
- **Assets:** everything procedural (Python + shaders), including the fisherman, boat and fish — Blender dropped (2026-12-12). Generated GLB to `public/models/`.
- **Target:** desktop, dedicated GPU, 60 fps @ 1080p.
- **Language:** pt-BR in game.
- **Controls:** keyboard + mouse (WASD, mouse orbit camera, hold LMB cast, LMB/wheel reel, E interact/boat).
- **Process:** lean; studio skills only when useful. Git: local commits per working step; push only on request.

## Later (from the prompt, after the first milestone)
40–60 species with AI (schools, predators, depth, weather/season), boat, weather (rain, storms, lightning, fireflies), illustrated collection & records, equipment progression, village, cabins, underwater caves, waterfalls, wildlife.

## Character decisions (2026-12-12, after reference images in `Fisherman_ex/`)
- **Design:** stylized top-heavy fisherman *based on* the reference silhouette (big jacket/torso, short thin legs, big hands and boots, beanie, big beard), with its own palette and details — never a copy.
- **Animation:** Mixamo-compatible humanoid skeleton + free Mixamo mocap (user's free Adobe account; I give step-by-step guidance), retargeted at runtime in three.js (SkeletonUtils) onto our own Mixamo-named T-pose skeleton; in-game layers: foot IK, rod aim, secondary motion (beard, beanie, line). Hand-keyed only for fishing-specific clips Mixamo lacks.
- **Customization:** modular parts on the shared skeleton (head/hat, torso, legs, feet, gloves, beard) + palette tint per part; rod, reel and accessories attach to sockets (hand, back, belt).
- **Finish:** cartoon 'painted' look done in the character shader (stripes, seams, fabric, painted shading) with tint masks for palette swap.
- **Pipeline:** `tools/character/` (Python): SDF primitives (smooth union) -> marching cubes (scikit-image) -> decimate; skin weights from the primitive-to-bone ownership; one GLB per modular part. Research proven techniques before building.
- **Face:** basic — blink, look-at (fish/float), jaw and brows via shape keys (surprise, joy, frustration).
- **Budget:** zero — free tools/services only.
