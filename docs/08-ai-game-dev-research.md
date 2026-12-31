# AI Game Development Research (Astra / Claude / Unity)

Researched 2026-12-31 for the Roller Riot experiment. Sources at the bottom of each section.

## 1. How Astra/Claude drive Unity (the official workflow)

Astra (GPT-6) and Claude are **not native Unity buttons**. The publicly documented
workflow (Unity + OpenAI) is:

1. An agent environment (Codex / Claude Code) started from the project directory.
2. Unity's published agent skills: https://github.com/Unity-Technologies/skills
   (project creation, Unity CLI, package management, builds, tests, UGS).
3. **Unity CLI** (`unity` binary) — the primary control channel. It can:
   - drive a *running* Editor live: create/modify GameObjects, edit scenes and
     assets, inspect hierarchy, run arbitrary C# (`unity command script eval`),
     enter Play Mode, read console, run tests, take screenshots, build;
   - install/manage Editors and licenses, create projects, run batch-mode builds
     in CI (`unity build --target StandaloneLinux64`);
   - expose Editor commands as MCP tools (`unity mcp`) for clients without a shell.
4. Computer use for visual feedback (scene inspection, screenshots).
5. Existing assets + a way to make and verify changes.

Key facts:
- Unity **deprecated** the in-editor MCP server (com.unity.ai.assistant) in favor
  of the Unity CLI. CLI reaches more than the server's tools.
- Editor control requires the project's `com.unity.pipeline` package (Unity 6.0+),
  installed once with `unity pipeline install`.
- Safe Mode: C# compile errors boot the Editor into Safe Mode where the Pipeline
  package doesn't load, so `unity command` can't connect. Fix compile errors first.
- One Editor per worktree; always pin with `--project-path`.
- Baseline version guidance (Sep 2026): Unity 6.3 LTS for production lock,
  6.6 Supported for new features.
- Playco's Playbot case study (openai.com/index/playco-game-prototyping-with-astra)
  shows an agent harness that edits scenes, plays the game, runs tests and
  validates changes inside Unity and Godot — evidence of what a *well-designed
  harness* supports, not a default.

### Claude-specific paths
- **Unity MCP (CoplayDev/unity-mcp)**: MIT-licensed community package; lets Claude
  Code / Codex / Cursor drive the Editor (create GameObjects, set properties,
  read console). https://github.com/CoplayDev/unity-mcp
- **Unity's official plugin for Claude Code**: skills + CLI + editor control,
  installed via marketplace; slash commands like `/new-unity-project`.
  https://unity.com/blog/unity-plugin-for-claude-code
- **Unity AI suite** (learn.unity.com/collection/build-with-unity-ai): Agentic
  Assistant (in-editor, /ask /run /code modes), AI Gateway (bring your own
  Claude/GPT subscription, no Unity credits), MCP Server, Generators.
  Lite vs Ultra model tiers; Ultra for complex multi-step work.

### Headless Unity on Linux (CI)
- Unity CLI is designed for CI: structured JSON/TSV output, stable exit codes,
  batch-mode builds, license activation.
- GameCI actions: `game-ci/unity-builder@v4`, `game-ci/unity-test-runner@v4`.
- Unity Editor Docker base image (beta) exists for containerized builds.
- Field report (dev.to, Oct 2026): Unity 6000.3 LTS ran fully headless in an
  Ubuntu 24.04 container — scene assembled from a C# editor script, working
  build produced, no display.
- **This machine has no Unity installed** (no `unity`, `dotnet`, `mono`). The
  TypeScript web stack remains the executable path for this experiment; the
  Unity CLI workflow is documented here for reference and future porting.

## 2. Reference prompt patterns (what actually works)

From ai-game.dev, aigamevault, vagon.io, Unity Spark docs, and Anthropic guidance:

### The three-part prompt
1. **Goal + done criteria** — what changes for the player, and how anyone
   (including the agent) can check it. Done criteria are the single biggest
   improvement: numbers, tests, clean console, screenshots, scope limits.
   - Weak: "Add a glide to the player."
   - Strong: "Add a glide: holding jump slows the fall so the player can cross
     gaps of ~8 m. Done when: fall speed capped at 2.5 m/s, glide lasts ≤3 s and
     refills on landing, covered by play-mode tests, suite green, console clean
     after a play session, screenshot of the player mid-glide."
2. **References** — screenshots, mockups, reference images, each with one line
   on what to take from it. Ask the agent to send pictures back from the same
   angle for comparison.
3. **Project rules in AGENTS.md/CLAUDE.md** — engine+version, where things go,
   naming, how to check work, hard rules. Under 200 lines. Nearest file wins.

### Staged build contract (vagon.io pattern)
- Freeze technical context first (version, pipeline, input system, packages,
  target platform) — the agent must not decide these mid-build.
- Report-only audit before any modification.
- Build in small stages, each compiled and tested independently:
  scene/collision → player/camera → one collectible → exit/win → restart.
- Inspect the actual git diff at each stage; the agent's summary is not proof.
- Validate in four layers: compile+console, automated tests, human play mode,
  build verification (built app launched separately).

### Game idea shape (Unity Spark / 50 ideas blog)
- A game idea = who you play, where it happens, what you do over and over,
  how you win or lose.
- Unity Spark `/new-game [idea]` runs a single-form interview (core action,
  genre, art style, audience, references) → game brief → plan.
- Genre-first: pick a genre, get its player actions, then make it yours.

### Playtest → fix loop (aigamevault / opendrama)
- One command that starts the game and prints errors to the terminal.
- Change one mechanic per prompt; play after every change.
- Debug panel (FPS, position, velocity, state) so every screenshot carries facts.
- "Make it prove it's done": start the game, play the changed part, screenshot,
  paste console output, state what was NOT tested.
- Describe what you see on screen, not what you think the code does.
- Two corrections still wrong → /clear and one better prompt.

### Application to this project (AAK loop)
The AAK harness already implements most of this: think → red (failing tests) →
green (implementation) → review (separate session reads diff) → verify → lock.
Improvements to carry into ticket prompts:
- Every ticket goal must carry measurable done criteria (numbers, tests).
- View-layer tickets should require a screenshot or rendered-state assertion.
- One mechanic per ticket; never bundle.
- AGENTS.md holds the hard rules (determinism, no DOM in sim, fixed timestep).

## 3. Where to find assets

### Kenney (kenney.nl) — the default
- **Everything is CC0 / public domain.** Commercial use OK, attribution not
  required. Thousands of packs: 2D sprites, tilesets, UI kits, pixel art,
  textures, audio, 3D models.
- Most relevant for Roller Riot:
  - **Sports Pack** (380 assets, tags: sports, top-down) — players, balls,
    arena elements. https://kenney.nl/assets/sports-pack
  - **Racing Pack** (top-down tiles) — arena floor. https://kenney.nl/assets/racing-pack
  - **Micro Roguelike** (1-bit pixel) — fallback style.
  - **1-Bit Pack**, **Board Game Pack**, **Mini Arena** (see support page).
- Also mirrored on itch.io (kenney-assets.itch.io) and OpenGameArt
  ("Sports pack 350+", https://opengameart.org/content/sports-pack-350).

### itch.io CC0 filter
- https://itch.io/game-assets/assets-cc0/free — curated CC0 list.
- Notable: Quaternius (110+ nature models, UE/Godot/Unity ready),
  RGS_Dev "Free CC0 Modular Animated Vector Characters 2D" (separated body
  parts — good for derby skaters), Bountiful Bits.

### Other libraries
- 3D Valley: 854 CC0 sprite sets (animated characters, tilesets, UI, parallax).
  https://3dvalley.com/sprites
- egmatic.com "Free Game Assets: 15 Best Libraries in 2026" — catalog overview.
- oryn.dev "Free Game Assets: Best 2D, 3D and Audio Sources" — confirms Kenney
  CC0 policy.

### For this project (Canvas 2D web game)
- Current renderer draws procedural shapes (circles, rects) — zero dependencies,
  fully deterministic, works offline.
- If art polish is wanted: Kenney Sports Pack (CC0) sprites for skaters/ball/
  arena, loaded as PNGs; keep the sim untouched (view-layer only change).
- Audio: procedural SFX via WebAudio (no assets needed) per docs/05-art-and-audio.md.

## 4. Sources

- https://vagon.io/blog/how-to-build-a-unity-game-with-gpt-6-astra (Astra+Unity workflow, staged contract, 4-layer validation)
- https://github.com/Unity-Technologies/skills (official agent skills)
- https://github.com/Unity-Technologies/skills/blob/main/skills/unity-cli/SKILL.md (Unity CLI control)
- https://docs.unity.com/en-us/unity-cli (CLI docs, CI)
- https://unity.com/blog/cicd-made-easier-with-unity-cli
- https://discussions.unity.com/t/build-unity-projects-in-docker-with-unity-editor-base-image-beta/1742375
- https://dev.to/nydjustin/running-unity-6000x-headless-builds-in-a-linux-container-a-linux-container-a-field-report (headless field report)
- https://unity.com/blog/unity-plugin-for-claude-code (Claude Code plugin)
- https://github.com/CoplayDev/unity-mcp (community Unity MCP)
- https://learn.unity.com/collection/build-with-unity-ai (Unity AI suite)
- https://unity.com/blog/50-video-game-ideas (idea shape, genre-first)
- https://docs.unity.com/en-us/unity-spark/create/assistant/slash-commands/slash-commands-reference (/new-game)
- https://ai-game.dev/blog/ai-prompts-for-game-development (prompt best practices)
- https://aigamevault.com/guides/claude-code-game-development (CLAUDE.md, playtest loop)
- https://kenney.nl/assets/sports-pack, https://kenney.nl/support (CC0 assets)
- https://itch.io/game-assets/assets-cc0/free, https://3dvalley.com/sprites
- https://openai.com/index/playco-game-prototyping-with-astra/ (Playbot case study)