# Overnight report — 2026-12-14
## 2026-12-14 night — focus asked by the user: remodel both fishers + gender choice, own animation

### Done
- **Gender choice**: Settings > Personagem (Pescador / Pescadora); `?body=m|f` overrides. The stall keeper is the other body. (3ca3e9c)
- **Bind pose**: the models are bound in a relaxed A pose (no T-pose, the chest no longer deforms); at load `zeroRestRotations` gives the code the T convention and fixes the inverse bind matrices. (3ca3e9c)
- **Remodel** (ad02ed8): vest closer and thinner, pockets/flaps/buttons/trim painted in the texture (no boxes); hats measured on the skull, and the hair under the hat is cut away; her cap is lower, its bill in the cap's own colour. Evidence: `production/qa/evidence/2026-12-14-fisher3-remodel-{m,f}.jpg`.
- **Own animation, no more Quaternius mocap**: `src/character/motion.js` (idle, walk, run, air, kneel, swim) + leg IK in `animator.js` `_legs` (feet placed by the motion, on the ground, slopes). `mocap.json`, `mocap.js`, `tools/anim/bake.py` removed. Pier title scene ported. Tuning in `animation.json` "motion". Tests: `tests/unit/player/motion_test.spec.js` (planted feet move at ground speed = no skating). Preview: `?char=90&gait=2.1` (walk on the spot; `gait=4.4` run; `gait=1.3,1&float=1` swim; `gait=0&camp=building` kneel). Evidence: `production/qa/evidence/2026-12-14-motion-*.jpg`.

### Left for later
- Face close-up review (eyes/skin) — not changed this round.
- Swim stroke only checked in still frames; jump air pose barely seen in captures (check in play).
- Arms while walking could swing a bit more naturally (palms turn); run torso lean could grow.
- Turning on the spot has no step-turn (feet slide round with the body).
- Fishing / rowing / vehicles / camp sitting were not changed; they use the same skeleton and still work in the captures.
