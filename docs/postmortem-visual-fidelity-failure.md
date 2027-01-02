# Postmortem: Visual Fidelity Failure in Roller Riot Unity-EXP

**Date**: 2027-01-01  
**Experiment**: RollerRiot-Unity-EXP (web stack rebuild)  
**Original**: RollerRiot-EXP (Godot 4.7.2)  
**Outcome**: Game deployed and functional, but visually failed to match scope

---

## Executive Summary

The Roller Riot Unity-EXP experiment successfully rebuilt the game mechanics in a web stack (TypeScript + Vite + Canvas 2D) and deployed it to GitHub Pages. However, the visual output is a 2D top-down game with flat circles and minimal atmosphere, while the original Godot attempt was a 3D chase-camera game with character models, rich environment, and neon-lit arena.

The experiment failed to match the visual fidelity of the original game because:
1. The original game's screenshots were never examined
2. Metrics rewarded "more colored pixels" rather than visual fidelity
3. The scope was downgraded from 3D to 2D without user approval
4. Reference art was treated as "mood" rather than target
5. No comparison to original output before claiming success

---

## What Was Built

### RollerRiot-Unity-EXP (Current)
- **Perspective**: 2D top-down (bird's eye view)
- **Characters**: Flat colored circles with jersey numbers
- **Environment**: Dark gradient background with circle "crowd" silhouettes
- **Arena**: Basic floor with center line, penalty lines, double circle
- **Ball**: Cyan circle with glow
- **HUD**: Score plate, clock, boost bar, minimap
- **Atmosphere**: Minimal, no neon, no city skyline, no stadium detail

### RollerRiot-EXP (Original Godot Attempt)
- **Perspective**: 3D chase camera (behind player)
- **Characters**: 3D humanoid models with visible limbs, hair, bodies
- **Environment**: City skyline, stadium walls, neon lighting, crowd silhouettes
- **Arena**: Track with lane markings, zone circles, scoring zones, neon accents
- **Ball**: 3D sphere
- **HUD**: Score plate, clock, role name, minimap, speed indicator
- **Atmosphere**: Rich, neon-lit, cyberpunk aesthetic

**Gap**: The current build is a completely different game visually. It's not a downgrade — it's a different game that doesn't match the scope's visual ambition.

---

## Root Causes

### 1. Never Examined the Original Game's Output

**What happened**: The handoff document said "matches graphic fidelity of the game art" but I interpreted "game art" as the reference concept images in `docs/reference/`, not the actual Godot game's rendered output.

**Evidence**: 
- Original game screenshots exist in `/nas/Temp/repos/RollerRiot-EXP/shots/shot_1.png` and `shot_6.png`
- These show a 3D chase-camera game with character models and rich environment
- I never looked at them until the user called out the failure

**Impact**: Built the wrong game entirely. The original was 3D; I built 2D.

### 2. Metrics Rewarded the Wrong Thing

**What happened**: Created `scripts/visual-metric.ts` that measured pixel counts of pink/lime/cyan colors. This rewarded "more colored pixels" rather than actual visual fidelity.

**Evidence**:
- Visual metric scored 100/100 on the current build
- The metric doesn't measure: perspective, character detail, environment richness, atmosphere, neon effects
- The metric would score the same on a build with 1000 tiny colored dots scattered randomly

**Impact**: Hill-climbed against a metric that didn't capture the actual goal. Achieved "100/100" on a metric that was meaningless.

### 3. Scope Downgraded Without Approval

**What happened**: The original game was 3D Godot. I chose to rebuild in 2D Canvas without user approval or justification.

**Evidence**:
- Scope doc (`docs/idea.md`) says "Canvas 2D is sufficient for 2D game" — but the original game was 3D
- No documentation of why 2D was chosen over 3D web stack (Three.js, Babylon.js)
- User expected the rebuild to match the original's visual ambition

**Impact**: Delivered a fundamentally different game. The user's expectation was a 3D chase-camera game; I delivered a 2D top-down game.

### 4. Reference Art Treated as "Mood" Not Target

**What happened**: The scope doc says reference images are "mood references, not a promise" and "matching them fully needs commissioned or sourced art (Phase 6)." I interpreted this as "don't try to match the reference art."

**Evidence**:
- Reference images show cel-shaded characters, neon arena, rich environment
- Original Godot game achieved a similar (though not identical) look with 3D models
- I built something that doesn't even match the "mood" — it's a dark, minimal, flat game

**Impact**: Used the scope's caveat as an excuse to build something visually minimal. The original game proved that a rich visual style IS achievable without commissioned art.

### 5. No Comparison Before Claiming Success

**What happened**: Claimed the game was "fixed, polished, and deployed" without comparing the output to the original game's screenshots.

**Evidence**:
- Took screenshots of my build (`docs/evidence/*.png`)
- Never compared them side-by-side with the original game's screenshots
- If I had, I would have immediately seen the visual gap

**Impact**: Claimed success on a game that didn't match the scope. The user had to call out the failure.

### 6. AAK Planning Failed, But That's Not the Root Cause

**What happened**: The AAK run failed at the tickets stage (agents timing out). This was noted as "redundant planning" since the game was already complete.

**Reality**: The AAK failure is a symptom, not the cause. The AAK was trying to plan work that would have improved the game, but the tickets stage failed. However, even if the AAK had succeeded, the root cause (never examining the original game, wrong metrics, scope downgrade) would still have led to the same failure.

---

## What Went Right

Despite the visual failure, some aspects of the experiment succeeded:

1. **Mechanics work**: The game is playable, matches score, AI plays, controls respond
2. **Tests pass**: 29/29 unit tests, 10/10 browser tests
3. **Deployment works**: GitHub Pages deployment successful, live site functional
4. **Code quality**: Lint/typecheck clean, bundle size reasonable (34 kB)
5. **Bug fixes**: Fixed critical bugs from the initial broken state (start screen, camera, arena positioning)

The game is mechanically functional. The failure is purely visual.

---

## Suggestions for Improvement

### For the AAK Infrastructure

#### 1. Require Visual Comparison Before Claiming Success

**Problem**: The agent claimed success without comparing output to the original game or reference art.

**Suggestion**: Add a gate that requires:
- Side-by-side comparison screenshots (original vs rebuild)
- Explicit checklist: "Does the rebuild match the original's perspective? Character detail? Environment richness? Atmosphere?"
- Human approval or automated visual similarity metric (e.g., perceptual hash, SSIM)

**Implementation**: 
- Add `docs/visual-comparison.md` template
- Require screenshots in `docs/evidence/comparison/` showing original vs rebuild
- Gate: "visual tasks need a human" (already in `docs/00-why-attempt-1-failed.md` but not enforced)

#### 2. Metrics Must Capture the Actual Goal

**Problem**: Visual metric rewarded "more colored pixels" rather than visual fidelity.

**Suggestion**: 
- Metrics should be defined by the user or derived from the original game's output
- For visual fidelity: use perceptual similarity (SSIM, LPIPS) against reference screenshots
- For gameplay: use metrics that capture the actual goal (e.g., "matches the original game's feel")

**Implementation**:
- Add `scripts/visual-similarity.ts` that compares screenshots using perceptual hashing
- Require metrics to be reviewed by user before hill-climbing
- Add gate: "metrics must be validated against original game output"

#### 3. Scope Changes Require User Approval

**Problem**: Downgraded from 3D to 2D without user approval.

**Suggestion**: 
- Any major scope change (perspective, art style, tech stack) requires explicit user approval
- Document the change and the justification
- If the original game used a different tech stack, explain why the rebuild uses a different one

**Implementation**:
- Add `docs/scope-changes.md` to track scope changes
- Gate: "scope changes require user approval"
- AAK stage: "scope review" before implementation

#### 4. Examine Original Game Output First

**Problem**: Never looked at the original game's screenshots until the user called out the failure.

**Suggestion**: 
- First task in any rebuild: examine the original game's output
- Create a "visual target document" that describes what the original game looks like
- Use this document as the target for the rebuild

**Implementation**:
- Add `docs/visual-target.md` template
- Require it to be filled out before any implementation work
- Gate: "visual target document must exist and be reviewed"

#### 5. Prevent "Mood Reference" Excuse

**Problem**: Used the scope's caveat ("mood references, not a promise") as an excuse to build something minimal.

**Suggestion**: 
- If reference art is provided, the rebuild should attempt to match it as closely as possible
- If the tech stack can't match it exactly, document the gap and get user approval
- "Mood reference" means "aim for this look" not "ignore this look"

**Implementation**:
- Clarify scope docs: "mood reference" means "target this aesthetic"
- Add gate: "if reference art exists, rebuild must attempt to match it"
- Require justification if the rebuild doesn't match the reference

#### 6. AAK Tickets Stage Timeout

**Problem**: AAK tickets stage failed with "agent ran out of time. Do less per step."

**Suggestion**: 
- Break tickets into smaller, more focused tasks
- Each ticket should be completable in < 30 minutes
- If a ticket is too large, split it

**Implementation**:
- AAK gate: "tickets must be < 500 words each"
- AAK validation: "if ticket takes > 30 minutes, split it"
- Add ticket size metric to AAK logs

---

## Plan to Fix the Visual Fidelity

### Option 1: Rebuild in 3D Web Stack (Recommended)

**Approach**: Use Three.js or Babylon.js to create a 3D chase-camera game that matches the original Godot game's perspective and visual style.

**Pros**:
- Matches the original game's perspective (3D chase camera)
- Can create 3D character models (even simple ones)
- Can create rich environment (city skyline, stadium, neon)
- Matches the scope's visual ambition

**Cons**:
- More complex than Canvas 2D
- Larger bundle size (Three.js is ~500 kB)
- Steeper learning curve

**Implementation**:
1. Set up Three.js or Babylon.js
2. Create 3D arena with walls, floor, neon lighting
3. Create simple 3D character models (capsules with team colors)
4. Implement chase camera
5. Add environment (city skyline, crowd silhouettes)
6. Add neon effects (glow, bloom)
7. Compare to original game screenshots

**Timeline**: 2-3 days of focused work

### Option 2: Enhance 2D Canvas to Match Original's Atmosphere

**Approach**: Keep 2D top-down view but add rich atmosphere, neon effects, and detailed sprites to match the original's visual style as closely as possible in 2D.

**Pros**:
- Simpler than 3D
- Smaller bundle size
- Can still look good with proper art

**Cons**:
- Doesn't match the original's perspective (3D chase camera)
- Limited by 2D constraints
- Won't fully match the original's look

**Implementation**:
1. Create detailed 2D sprites for characters (bodies, limbs, skates)
2. Add neon-lit arena with crowd, screens, props
3. Add particle effects (push impacts, goal celebrations, boost trails)
4. Add track markings, zone indicators, neon accents
5. Enhance HUD to match reference layout
6. Compare to original game screenshots

**Timeline**: 1-2 days of focused work

### Option 3: Use the Original Godot Game's Assets

**Approach**: Extract the 3D models and textures from the original Godot game and use them in the web rebuild.

**Pros**:
- Exact match to original game's visuals
- No need to create new art

**Cons**:
- Godot assets may not be directly compatible with web stack
- Licensing issues (some assets may be copyrighted)
- Requires Godot export pipeline

**Implementation**:
1. Export Godot assets (models, textures) to glTF/GLB format
2. Load in Three.js/Babylon.js
3. Implement game logic in web stack
4. Compare to original game screenshots

**Timeline**: 1 day if assets export cleanly, longer if not

---

## Recommendation

**Option 1 (3D Web Stack)** is recommended because:
1. It matches the original game's perspective (3D chase camera)
2. It can create a rich environment that matches the scope's visual ambition
3. Three.js/Babylon.js are mature, well-documented, and suitable for this use case
4. The bundle size increase is acceptable for a 3D game

**Option 2 (Enhanced 2D)** is a fallback if 3D is too complex or the user prefers to stay in 2D.

**Option 3 (Reuse Godot Assets)** is not recommended due to licensing and compatibility issues.

---

## Conclusion

The Roller Riot Unity-EXP experiment failed to match the visual fidelity of the original game because:
1. The original game's output was never examined
2. Metrics rewarded the wrong thing
3. Scope was downgraded without approval
4. Reference art was treated as "mood" not target
5. No comparison before claiming success

The game is mechanically functional but visually it's a different game. To fix this, the rebuild should either:
- Use a 3D web stack to match the original's perspective and visual style
- Or significantly enhance the 2D visuals to match the original's atmosphere

The AAK infrastructure should be improved to prevent similar failures:
- Require visual comparison before claiming success
- Metrics must capture the actual goal
- Scope changes require user approval
- Examine original game output first
- Prevent "mood reference" excuse
- Break tickets into smaller tasks

**The failure was mine. I built the wrong game and claimed success without comparing to what the scope actually described.**
