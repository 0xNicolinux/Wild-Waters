# Character pipeline — research notes and decisions (2026-12-12)

Source of the decisions: `design/game-brief.md` "Character decisions". Zero budget.

## Modelling: SDF primitives -> marching cubes -> decimate
- Implicit primitives (round cones, ellipsoids, tori, boxes) joined with polynomial smooth-min give the soft,
  blobby stylized forms in the reference (Pixar uses smooth-unioned SDF spheres for "noodle" limbs:
  graphics.pixar.com/library/ElioOooooRig/paper.pdf).
- Each modular piece is its own field, meshed with `skimage.measure.marching_cubes` on a ~6 mm grid, then
  reduced with `pyfqmr` (fast quadric mesh reduction). Normals come from the field gradient (exact, smooth).
- Clothing is a shell (`max(d, -(d+t))`) cut open where needed; the inside is flagged so the shader paints lining.
- Colour regions that need a hard edge (cuffs, collar, buckle, eyes) are separate pieces; soft patterns
  (stripes, knit, fabric) are procedural in the shader from the bind-pose position, so they stick to the cloth.

## Skin weights
- Each body primitive belongs to one bone. Weight of bone b at a vertex = exp(-(d_b - d_min)/sigma) over the
  signed distances to that bone's primitives, top 4, normalised (a distance-falloff variant of the
  "bone ownership" heuristic; MeshAvatar/SkinCells-style learned weights are overkill here).
- Clothes take their weights from the *body* proxies, restricted to an allowed bone set per piece, so cloth
  follows the skin under it exactly (standard weight transfer). Head gear is rigid to Head; the lower beard
  blends to the jaw and to two beard bones for secondary motion.

## Skeleton and Mixamo
- Mixamo names (`mixamorig:Hips`, ...; three.js sanitises to `mixamorigHips`), T-pose, every bone with identity
  rest rotation (world-aligned), +Y up, facing +Z, metres.
- Extra non-Mixamo bones: `jaw`, `beard1`, `beard2`, `beanieTip`, sockets `socket_hand_R/L`, `socket_back`, `socket_belt`.
- Clips: downloaded from Mixamo as FBX "Without Skin" on Mixamo's own character (no upload needed — upload of
  custom-rigged FBX often fails with "Unable to map your existing skeleton").
- Retarget: `SkeletonUtils.retargetClip` is known to misbehave with differing rest poses (inverted feet,
  backward hands — discourse.threejs.org/t/54892, /65149). We use the plain world-space delta method instead:
  `q_target_world(t) = q_src_world(t) * inverse(q_src_world_rest) * q_target_world_rest`, then back to local;
  hips translation scaled by the ratio of hip heights. Baked once per clip at load.

## Shading ("painted")
- Custom GLSL3 ShaderMaterial in the world pipeline style (linear HDR out, shared sun/sky/shadow uniforms),
  with three's skinning and morph chunks.
- Per-vertex: slot id (flat, palette index for tint/customisation), aux (lining flag), baked SDF ambient
  occlusion. Banded wrap lighting + painted noise breakup + rim light; patterns per slot.

## Face
- Morph targets: `blink`, `browUp`, `browAngry`, `smile`, `jawOpen` (beard drops; mouth piece shows).
  Look-at by rotating the eyes is not possible on dot eyes; the head bone turns instead.

## Secondary motion
- Beard and beanie tip: damped springs on `beard1/2` and `beanieTip` driven by the head's acceleration, in JS.

## Update 2026-12-12 — body types, remeshing, removable parts, Mixamo upload
- **Body types** (`tools/character/variants.py`): body 'f' is a smooth space warp of body 'm' (PCHIP height
  remap: longer legs, shorter torso; width/depth factors by height; arm and leg thickness about their axes;
  a bust bump in front). Every piece is read through the same warp, so any garment fits any body; joints are
  warped with Newton inversion; morph deltas map through the inverse Jacobian. Face, lashes, brows, mouth and
  hair (cap, fringe, ponytail with `pony1/2` spring bones) are body-specific, added before the warp.
- **Remeshing:** marching cubes gives skinny, uneven triangles (Dietrich et al., TVCG 2008; Schreiner et al.,
  EG 2006). Solid pieces are now quadric-reduced then isotropically remeshed (pymeshlab, curvature-adaptive,
  reprojected), for even triangles that deform better at the joints. Thin shells (jacket, cuffs) and tiny
  pieces keep per-component pyfqmr decimation: the remesher roughened the shell cut edges.
- **Removable parts:** surfaces under another *part* are no longer deleted; each vertex carries coverage
  flags (`_COVA/_COVB`: hat, hair, beard, torso, legs, feet) and the shader discards what a shown part
  covers. Culling remains only inside a part and under always-on parts (body, face).
- **Mixamo:** an already-rigged custom FBX often fails to map ("Unable to map your existing skeleton"), so we
  export an unrigged OBJ in a ZIP (cm, T-pose, origin, per-slot MTL colours, default outfit only) for the
  auto-rigger. Clips downloaded on our own body carry Mixamo's proportion and arm-space fitting; our
  retargeter then maps them onto our skeleton. Guide: `docs/mixamo-guide.md`.
