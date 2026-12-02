# Multiverse Theater V2

Architecture proposal for the repository at `db3f5ab`. Phase 1 covers the audit and design. The starting recommendation is to keep Canvas 2D and replace the isometric world layer. The first playable milestone is one furnished neighborhood and one HQ workstation driven by a recorded quarter. It must demonstrate the same event, character, balance and camera target after a seek as it does in uninterrupted playback.

## What the application does today

| Area | Evidence in the repository | Consequence for V2 |
| --- | --- | --- |
| Entry and safety | `src/app/page.tsx` checks intake before calling `api/simulate/start` and handles a server crisis response. Failed starts enable a mock stream. The page calls `generateSimulatedMultiverse(values, 4)` even after a successful start. | Keep both safety checks. Use the session's persisted branches and quarters across theater, tree, Life Cards and reports. Offer the demo through an explicit, visibly labeled entry. A failed live start needs its own error state. |
| Computation | The start route creates the cast and four story seeds, writes BOOT/FORK/CAST and dispatches workers. `step-batch` runs five-quarter chunks. `timelineRunner.runQuarterStep` rolls an event, calculates finances, invokes the life model, applies deltas and clamps stats. It persists a record keyed by session, timeline and quarter. The narrator aggregates branches at completion. | Retain workers, provider fallback, finance, stat limits, persistence and narration. The authoritative interval is three months. Twenty quarters per branch yield eighty branch-quarter results. |
| Agent activity | `tokens.ts` defines nine theater roles. `sceneState.ts` maps operations into their workstation states. World builder, life simulation and narrator are actual model workloads. The worker accumulates scene operations for a quarter and appends them after computation. | A post-quarter THINK operation can show the recorded task during replay. It cannot establish that the provider is currently executing. Reserve “running now” for timestamped, correlated lifecycle telemetry. |
| Stream and history | `sceneStore.ts` upserts by session/story/quarter/index and pages by creation time/ObjectId, with a 24-hour TTL. The SSE route combines subscription, historical quarter records and polling of scene ops. Its scene payload exposes lines and a batch cursor. `TheaterView` appends lines into a ref and treats a stream error as server completion. | Arrival order can differ across workers. A reconnect can repeat history. A transport error and a finished simulation need separate states. A cursor identifies a transport position, not a moment on the timeline. |
| Presentation timing | `director.ts` advances four tracks with wall time, compresses beats and can mark every track complete at a hard timeout. `TheaterView` ticks it every 33 ms and re-ingests in-memory lines for replay. Changing reduced motion reconstructs the director independently of the stream subscription. | Own ingestion for the lifetime of the session. Make accessibility changes presentation settings. Introduce a seekable presentation clock and an explicit end-of-log condition. |
| Canvas and layout | `TheaterCanvas` already owns a ResizeObserver, RAF loop and cleanup. `renderer.ts` applies DPR and camera transforms, caches a fixed 1600 × 1200 static surface, and uses fixed overview targets. The canvas wrapper requires 420 px inside a clipped parent with a 380 px minimum, alongside a scrollable main area and ticker. | Reuse the lifecycle. Compute overview fit from map bounds and the actual unobscured viewport. Give the stage its own viewport-sized shell. Validate clipping at short landscape heights as well as narrow widths. |
| Movement and selection | `pathfinding.ts` has stable four-neighbor search but permits a blocked destination and returns a direct segment on failure. Walker pixels depend on isometric projection and facing has two values. The renderer schedules a small set of hardcoded destinations. Its click handler tests level-zero room rectangles. | Separate coordinates, navigation, animation and drawing. Unreachable targets leave the walker in a legal tile. Add a shared entity index for drawing, picking and accessible navigation. |
| Data fidelity and finale | The reducer substitutes defaults such as a name and personality for absent cast fields. Its CALC handler uses a truthy fallback for ending cash, which can replace a real zero with the opening balance. The reveal swaps the world for Life Cards, and page callbacks switch views. | Model absent values explicitly, preserve zero and negative cash, and retain the world behind report panels. Include regression cases for zero cash and replay before the first computed record. |

These are source findings. The baseline unit suite passed 296 tests across 47 files. Visual clipping, reference fidelity and frame timing still require browser measurements. The attachment directory contained the brief alone, and the Instagram reel could not be retrieved. The visual direction below follows the written brief pending direct reference comparison.

## Renderer decision

| Criterion | Extend Canvas 2D | Migrate to Phaser 3 |
| --- | --- | --- |
| Map and animation | Reuse the canvas host, sprite appearance inputs and static caching pattern. Implement orthogonal layers, culling, atlas animation and picking. | Tile layers, sprite animation, cameras and input have engine support. Map authoring, artwork, collision metadata and event semantics still require project work. |
| Camera and UI | One transform serves draw, inverse picking, minimap and HTML overlays. The team owns gesture arbitration and bounds. | Built-in follow, pan, zoom and multiple cameras simplify game presentation. React overlays still need synchronization with the engine viewport. |
| Integration cost | Replace projection-specific modules incrementally. Keep React, existing data tests and client mount boundaries. | Introduce a client-loaded runtime, scene lifecycle, texture loading and teardown. Rebuild renderer tests, coordinate conversions and input integration. |
| Performance | Visible chunk blits and a small animated cast suit this workload. High DPR, overdraw and cache memory need measurement. | WebGL batching may help a larger active scene. Texture memory, startup transfer, context recovery and runtime overhead require device measurements. |

Canvas is the lower-cost starting point for this cast size. There are no measured FPS or bundle-size claims yet. Revisit Phaser if a representative five-region scene misses the frame target after culling, or if map and animation tooling becomes the dominant maintenance cost. Benchmark the same map, atlas, camera path and actors on both backends before switching. Phaser's camera model supports the relevant viewport and follow behavior. [Phaser camera documentation](https://docs.phaser.io/phaser/concepts/cameras)

## Ownership and data flow

```mermaid
flowchart LR
    Intake --> Safety --> Start --> Workers --> Records[(Quarter records)]
    Start --> Ops[(Scene operations)]
    Workers --> Ops
    Records --> Narrator --> Ops
    Records --> SSE
    Ops --> SSE
    SSE --> Journal --> Scheduler --> Projection
    Projection --> Actors --> Renderer
    Projection --> Inspector
    Projection --> Reports
    Scheduler --> Shots --> Camera --> Renderer
    Input --> Camera
    Input --> Scheduler
```

Keep the session controller in the client theater shell. Transport publishes schema-validated records. The journal owns identity, ordering and checkpoints. The scheduler owns the playback cursor. A pure projection owns semantic state for inspectors, actors, reports and the map. The renderer reads this state and owns disposable graphics caches. React subscribes to event boundaries and control changes. Frame updates stay outside React.

### Three clocks and a replay contract

1. **Simulation time** tracks each branch's highest contiguous committed quarter and the count of distinct completed records. A fast S1 may reach Q8 while S4 is at Q2. Report both branch progress and overall progress. A missing entry is unknown.
2. **Playback time** is an ordered event index plus elapsed presentation time within that event. BOOT, FORK and CAST precede quarterly scenes. Present completed quarters in ascending quarter, stable S1–S4 order and producer stage order. Buffer later arrivals behind the next required branch. Advance on a documented terminal branch failure with an explicit gap. A stalled branch remains waiting. Display year, quarter and backend month boundary, e.g. Year 2 · Q1 · Month 15.
3. **Animation time** uses monotonic RAF deltas for sprite frames, camera easing and decorative motion. Clamp background-tab deltas. Track movement against deterministic event-local ticks and a stable visual seed. Pause freezes narrative motion. Ambient idle can continue while waiting and can never write back into the simulation.

Extend SSE additively with operation identities and validated per-quarter records while preserving current event names and legacy lines. Use stable producer keys for global events too. Several current writers use wall time for global indices, which undermines retry deduplication. Retain the last accepted transport cursor, serialize polling, resume on disconnect and deduplicate overlapping history/live records. Reconcile quarter completion against the persisted record before committing its visual sequence. Handle late operations via a documented quarter seal or manifest with the expected final index. On a gap, request read-only history and show the waiting state.

Cache a projection checkpoint after every fully presented quarter across the four branches, including cast instances, location variants, actor destinations, reservations and the journal index. Version checkpoints by session, map and schema. Seeking restores the nearest earlier checkpoint and folds forward, then samples the target visual tick. Cached playback never calls start, dispatch, provider or narrator endpoints. For sessions older than the scene TTL, reconstruct only supported milestones from retained records and mark unavailable operation history. Store private session material only for its intended lifetime.

## Handcrafted world

```text
  S1 courtyard and neighborhood       S2 garden and neighborhood
                 \                       /
                  plaza — agent HQ — park
                 /                       \
  S3 square and neighborhood          S4 green and neighborhood
```

Build an authored orthogonal map at a proposed 16 px tile scale, with 16 × 24 px people anchored at their feet. Use connected paths, visible door thresholds, roof cutaways, window light, paving edges, garden beds and distinct roof silhouettes to make locations legible at overview scale. HQ has a reception, nine named workstations, research shelves and a shared meeting table. Each branch has a home with kitchen and bedroom, a workplace, café or social space, financial office, clinic and recreation area. Vary street plans, gardens and materials by neighborhood. Use FORK metadata for actual scenario names and workplaces only when supported.

Author ground, walls, furniture, overheads, doorways, interaction anchors and semantic room footprints as separate layers. Give every meaningful object an ID and a walkable interaction tile. Draw ground and lower walls first, then entities sorted by foot position, then canopy/overheads and screen-space bubbles. Keep world art continuous across the plaza. Navigation graphs and mutable state are scoped to HQ or a single story. A global CAST definition supplies immutable appearance data. Each participating story gets its own instance, history and occupancy.

Create original tile and sprite atlases specifically for this repository. Establish a small palette, shared lighting direction, four walking directions and readable silhouettes at native zoom. Review one fully furnished block at gameplay size before expanding it. Record artist/source, creation method, file, applicable license or ownership and modifications in an asset manifest when assets land. For outside assets retain license text and required credits. The requested visual references guide composition and motion only.

### Characters, interactions and environmental changes

Use the state sequence idle → route → walk → align → activity → release. Activities include sitting, working, resting, sleeping, eating, recreation, conversation and meetings. Validate destination, room, doorway clearance and story ownership. Reserve interaction slots and the next movement tile in stable actor order. On conflict wait, then replan to a legal alternate slot. On interrupted movement start from the current legal segment. Group actions reserve all participants and adjacent slots before starting.

| Evidence at the playback cursor | World response | Inspector evidence |
| --- | --- | --- |
| BOOT / FORK / CAST | Introduce HQ, establish each known branch, instantiate supported cast members | Recorded branch decision, location, role and supplied personality |
| ROLL / SAY | Frame the affected actor. Show a brief recorded title or attributed line. Route to a specific place only when an event identifies it. | Event and quarter; named participants only when supplied |
| CALC / CLAMP / STATUS | Animate the associated HQ workstation and apply recorded balances and final stats | Opening and closing cash, career, health, happiness and relationship values at that cursor |
| Explicit multi-person or location development | Stage a conversation or update a persistent room variant using validated participants, place and source event ID | Occupants, previous location events, consequence and source quarter |
| END / FINISH | Drain scheduled events, widen to overview and show the four available outcomes | Read the same session summaries and narrator output used by the reports |

Existing scene lines do not guarantee participant IDs, building IDs, a home upgrade or a new job. Add optional structured references at the producer only where the simulation actually supplies them. A balance increase alone cannot justify a house purchase. Keep generic activity visual and reversible. Suppress unsupported biography, dialogue and relationship claims.

## Viewport, director and controls

The shell occupies the available dynamic viewport. The header holds scenario navigation and status. The world fills the central area, with minimap lower left, playback dock below, and inspector on demand. On a phone the inspector becomes a dismissible sheet and the dock wraps within safe-area insets. Scroll lengthy inspector content internally. Logs live in an optional activity drawer.

The director starts at overview, visits HQ, frames each received fork, then schedules shots from recorded significant events. Rank confirmed developments and interactions above routine updates. Use minimum hold times and coalesce neighboring shots without changing event order. Derive shots from world bounds, actor foot positions and real building bounds. Reduced motion uses stationary cuts. Completion requires a terminal session record plus drained playable history. While computing, keep the world visible and display the missing quarter or connection state.

Pointer drag, wheel, pinch, keyboard pan, minimap click or explicit focus take camera ownership immediately and cancel outstanding tweens. Follow tracks a selected character. Resume Cinematic hands ownership back at the current cursor. Overview/reset fits all map bounds including sprite overhang and visible HUD insets. Convert client coordinates to canvas CSS pixels, invert the current camera, then pick front-to-back by sprite hit shape, furniture, room, building and region. Apply DPR once at the backing store. Use the same transform in reverse for bubbles. Resolve overlaps with ranked candidate positions, viewport clipping and suppression of lower-priority bubbles. Fade them by event-local time.

The dock exposes play/pause, previous/next event, restart, 0.5×/1×/2×/5×/10×, a keyboard-operable timeline, significant markers, computed and playback progress, live edge, cinematic mode and fullscreen. Return to live seeks to the latest contiguous playable moment. Provide equivalent keyboard entity selection and a readable event transcript. Announce major events without streaming every animation frame into a live region. After the finale, the user can explore, replay or open cards, comparison, tree and reports, then return to the same cursor and camera.

## Implementation sequence and exit checks

| Phase | Depends on | Deliverable and exit check |
| --- | --- | --- |
| 1. Audit and decision | Current repository | Review this plan and the Canvas recommendation. The cited reference image is still needed for an exact art comparison. |
| 2. Map engine | 1 | Build orthogonal transforms, layered map, entities, resize and fit. One threshold aligns visually and logically at every tested zoom/DPR. |
| 3. Art and animation | 2 | Produce the original atlas, animation clips and furnished vertical slice. Inspect silhouettes and interiors at native and overview scale. |
| 4. Navigation | 2–3 | Implement bounded search, door paths, reservations and activity states. Prove all interaction anchors are reachable and isolated by branch. |
| 5. Playback | 1, recorded session fixture | Implement journal, seals, checkpoints, reconnect and read-only replay. Deliver the same final projection from shuffled, duplicated and correctly ordered inputs. |
| 6. Cinematic camera | 2, 4, 5 | Stage the recorded quarter, pause, seek and resume it. Manual gestures interrupt every camera transition immediately. |
| 7. Inspectors and bubbles | 3–6 | Inspect all five entity types, transient dialogue and agent evidence. Verify overlapping actors, missing fields and genuine zero values. |
| 8. HUD and full world | 2–7 | Expand the approved art slice to five authored regions. Wire minimap, navigation and full playback dock. Verify touch and keyboard control. |
| 9. Evolution and finale | 5–8 | Apply reversible, evidence-backed world variants. Drain final events and reconcile all four outcomes with the reports while preserving exploration. |
| 10. Release validation | 1–9 | Profile and test through intake, live stream, disconnect, replay, completion and report return. Capture and inspect browser screenshots. |

Place transport and history under the existing scene domain, and map, navigation, actors, camera, picking and drawing under the theater domain. Keep HUD, inspectors and controls in React theater components. Introduce the new renderer alongside the current one for fixture comparison, then switch the normal theater entry and retire obsolete isometric code once its callers have migrated. Read the installed Next.js 16.4.2 guides before touching client boundaries or stream routes.

## Verification before release

### First playable slice

Open “Watch a recorded quarter” on the home page for the captured S1 demo quarter, or visit `/theater` for the full offline demo. Intake sessions mount the same world with their scene stream. The first map pairs a furnished garden house with CIPHER's finance workstation. The neighborhood selector switches the displayed branch. Each event retains its projected state, and walking is sampled from playback time so a seek also restores the resident's position. Phase 2 expands this slice into the five-region layout below, and Phase 5 adds chronological buffering. Session-backed comparison reports remain a later milestone.

The orthogonal map, tree masks, furniture, characters and ground textures in `src/lib/theater/village.ts`, `world.ts` and `villageArt.ts` are original artwork authored for this project, distributed under the project's MIT terms described in the README. No third-party sprite sheets were used.

### Phase 2 completed

- The theater now draws a connected 66 × 44 tile world with four bounded life neighborhoods and a central HQ. Each neighborhood has a furnished home, workplace, garden and an entrance onto the central path. HQ has nine workstation positions and a shared meeting area.
- `world.ts` owns region bounds, stable building IDs, doorways, interaction anchors and ground, structure and object layers. Collision derives from these layers. The renderer caches the composed static map and draws characters in foot-position order.
- Every received branch has its own resident in its own region. The neighborhood selector focuses that region. Building and character picking preserve story identity, including when a user inspects a region whose branch has yet to arrive.
- Overview fits the complete map. Focus fits a building or region with tile clearance. Rendering and selection share the camera transform and its inverse, with DPR applied to the backing surface.
- All 306 tests passed, along with lint, typecheck and the production build. Added checks cover plaza-to-door reachability, interaction anchors, collision boundaries, region isolation, overview/focus fitting and inverse picking. Production browser screenshots confirmed the overview, S4 house selection, S2 neighborhood focus and portrait layout at 390 px. The browser reported zero console errors.

Later phases still cover richer activities, cross-worker playback ordering, camera gestures, minimap, world evolution and authoritative report integration. The installed Next.js version emits a security advisory during builds, and the production build succeeds on retry after its reminder.

### Phase 3 completed

- Added original transparent 24 × 24 px character frames for four resident identities and nine distinct HQ agents, with stable skin, hair, clothing, headwear and glasses variants.
- Each cached character atlas contains four directions, four frames per clip and idle, walk, sit, work, rest, sleep, talk and eat clips. Samples derive from playback time, and reduced motion holds frame zero. Resident movement drives walk/idle, while recorded agent status drives work/sit. Phase 4 will connect the remaining clips to supported interactions.
- All nine agents appear at their own workstation and can be inspected. Picking uses the actors drawn in the previous frame, in reverse draw order, with bounds matching the larger sprites.
- Five palettes distinguish the regions' roofs, walls, floors, rugs, grass and flowers. Added orchard fruit, expanded windows, sofas, tables and chairs. New furniture shares the collision layer and preserves the validated routes.
- The asset manifest is in `docs/THEATER_ASSETS.md`. All artwork is original source art, with no external sprite sheets or attribution dependencies.
- All 309 tests passed, along with lint, typecheck and the production build. Tests cover frame reconstruction, reduced motion, four directions, atlas cell bounds and stable appearance, alongside existing collision and playback cases. Production browser screenshots verified HQ at gameplay scale, direct CIPHER selection, furnished home interiors and regional overview colors with zero browser errors.

### Phase 4 completed

- `worldNavigation.ts` provides bounded orthogonal routes against the authored walls, water and furniture. Movement reserves both the previous and next tiles, uses stable actor ordering, replans around occupied tiles and yields into open space after a wait. A blocked or unreachable destination keeps the actor on a legal tile.
- `interactions.ts` schedules route, walk, align, activity and release behavior. Residents use their own home's sofa, kitchen table and bed, their workplace desk, and their garden. Doorways are crossed through the map's actual openings. Furniture poses align from reserved adjacent tiles and release before a queued interruption.
- Ambient routines are identified in the inspector and cannot alter scene records or metrics. Recorded promotion, layoff and health events can redirect a resident. HQ task handoffs select the recorded pair of agents, reserve separate meeting positions, wait for both to arrive, play the conversation clip and release them back to their desks. Rapid handoffs coalesce to the latest pending pair while the active meeting completes.
- Movement uses 0.4-second deterministic steps with smooth frame interpolation and a cached next step. Checkpoints every 25 steps restore routes, reservations, pending work, furniture dwell and meetings after a seek. Camera follow and hit-testing consume the same sampled actor positions.
- This stage represents recorded orchestration handoffs at HQ. Life conversations still require explicit participant evidence, which the current scene language does not provide. No new relationship or dialogue facts are inferred.
- Verification includes furniture/doorway reachability, scenario isolation, opposing walkers clearing a doorway, unique occupied tiles, all eight activity clips, unchanged scene records, interrupted bed release, reconstruction after arbitrary seeks and stability when later stream batches arrive. Production browser screenshots verified sofa use, kitchen routing and a recorded MUSE/CIPHER handoff before and after seeking. The browser reported no errors.
- The full suite passed 317 tests across 50 files. Lint, typecheck and the production build passed. The installed Next.js security advisory persists.

### Phase 5 completed

- `orderedSceneBuffer.ts` separates received computation from the immutable presentation journal. Complete quarters release in quarter order, then S1–S4 order. A fast worker can compute ahead while playback waits at a missing branch-quarter. FINISH and branch outcomes remain buffered until the preceding quarters are available.
- New worker batches include their quarter operation count. Playback requires every index in that batch, plus its recorded result stages. Existing line-only histories use their recorded result stages and DONE as a compatibility boundary. Duplicate replay batches do not append the same quarter twice. Conflicting immutable identities stop further release and show an explicit history problem.
- The additive `playback=ordered` SSE protocol carries public operation identities and a history-catch-up signal. Polls are serialized, initial history drains all pages, and a ten-second reconciliation recovers writes that arrived behind a cursor from another worker. Disconnects resume after the last accepted cursor, and cancellation releases timers and subscriptions. Existing stream consumers retain their completion behavior.
- Global operation identities now derive from a stable event key or content. Per-quarter fallback telemetry has a separate counter so it cannot create holes in the quarter's operation indices. Terminal detection parses the scene verb, including when diary text contains the word FINISH.
- When operation history has expired or is incomplete, persisted quarter records can restore the known branch metadata, rolled event, balances, stats and diary at their authoritative quarterly resolution. The HUD identifies this as recorded quarter checkpoint replay. The recovery omits unavailable provider activity and intermediate deltas. The displayed reconciliation cash term is derived from stored opening/closing balances and income/expenses. It introduces no new financial outcome.
- Backend completion requires recorded FINISH or the persisted completed-session status. Failed sessions show an explicit stopped status and preserve the available journal. Missing quarters remain gaps. Replay, seek and return-to-live use cached data and never dispatch a worker or call an AI provider.
- The HUD reports computed quarters independently of presented quarters. The playback clock controls semantic movement and state, while an independent animation clock maintains ambient sprite frames when waiting at the computed edge. Seeking keeps already presented projections and movement checkpoints stable.
- Production browser screenshots verified computation at 80/80 while presentation was still at the beginning, return-to-live at Month 60, and an earlier balance and activity after seeking back. Unit tests cover shuffled workers, duplicate overlaps, missing operation indices, early FINISH, expired-history recovery, zero cash, reconnect cleanup, stable global identities and serialized polling.
- The full suite passed 327 tests across 52 files. Lint, typecheck and the production build passed. Reconnect and database polling cases use controlled test transports. Browser checks use the offline fixture through the production app. The installed Next.js security advisory persists.

### Phase 6 completed

- `cinematicDirector.ts` derives shots from the presentation journal: opening overview and HQ, received branches, significant events, recorded diaries, CIPHER's calculations and the final overview. Real-time minimum holds and priority coalescing keep accelerated playback readable. Seeking and Resume Cinematic reconstruct the shot at the current cursor.
- `cameraController.ts` resolves frames from live actor positions and authored building/region bounds, reserves space for the camera controls, clamps zoom and panning, and preserves the world center on resize. Camera easing uses animation time independently of narrative playback. Reduced motion uses stationary cuts.
- Drag, wheel, two-pointer pinch, arrow keys, plus/minus and zoom buttons take ownership immediately. Overview and explicit entity focus remain manual; Follow character tracks the selected actor. Resume Cinematic returns control at the current playback position. Picking uses the last painted transform.
- Opening and branch/event presentation intervals now allow the establishing shots to play. Interaction tests use recorded moment boundaries rather than assuming every event has the same duration.
- The full suite passed 335 tests across 53 files. Added camera tests cover shot ordering, accelerated playback, priority holds, seek/resume, anchored zoom, immediate manual arbitration, resize and three viewport sizes. Lint, typecheck and the production build passed. Production browser checks exercised automatic framing, pause/seek, character follow, drag, zoom, keyboard overview and cinematic resume; desktop and 390 px portrait screenshots were inspected with no console errors. Touch pinch and reduced-motion behavior are implemented but still require device/browser validation in Phase 10. The installed Next.js security advisory persists.

### Phase 7 completed

- Added dedicated inspectors for residents, homes, workplaces, neighborhoods, HQ and all nine agents. Public fields come from an explicit allowlist of recorded operations at the current playback cursor. Each recorded value includes its branch, quarter, verb and journal event number. Unrecorded balances and stats show `Not recorded`; recorded zero values remain zero.
- Residents and neighborhoods expose final recorded stats and status, while homes and workplaces describe their map facilities and recorded branch context. HQ lists its agents. Each agent shows its own recorded work across branches, including CIPHER's opening balance, monthly income/expenses, event adjustment and closing balance. Histories retain the latest five relevant events and reconstruct when seeking backward. Ambient movement remains separately labeled.
- Added screen-space bubbles anchored to the same sampled actors and camera used for drawing. Resident diaries require `who=you`; unknown speakers are not attributed to a resident. Recorded event titles and agent operation labels remain distinct from dialogue. Bubbles use filtered diary text, expire and fade over four seconds of playback time, prefer higher-priority events, avoid other bubbles and sprites, and stay below the controls within the visible canvas. Full diary text remains readable in the inspector.
- The inspector scrolls internally, retains its close control while scrolling, supports Escape dismissal and returns focus to Inspect. It remains a bottom sheet in portrait layouts. Production screenshots verified resident dialogue, CIPHER's actual zero event adjustment, missing values after an early seek, building/region context, and the portrait sheet before and after scrolling. At 390 px, document width matched the viewport and no browser errors were reported. Browser checks used the recorded quarter fixture.
- All 358 tests across 54 files passed, including 23 new inspector/bubble cases covering entity rendering, source attribution, branch isolation, historical reconstruction, missing fields, zeroes, filtered text, unknown speakers, overlapping actors, clipping and word wrapping. Lint and the production build (including typecheck) passed. The installed Next.js security advisory still requires a build retry after its reminder.

### Phase 8 completed

- Expanded the world to 66 × 62 tiles. All four life neighborhoods now have a furnished home, workplace, café, finance office, clinic and recreation room, plus their existing gardens and regional palette/landscaping. The center contains HQ and two small plaza ponds. Stable building IDs, doorways, interaction anchors, collision layers, camera focus and picking cover all 25 buildings. All five regions remain disjoint and connected to the plaza.
- Added original examination-couch and board-game-table art and building labels at gameplay zoom. Ambient resident routines now visit their own café and recreation room. These visual activities do not establish medical, financial or relationship outcomes. Inspectors retain recorded branch context and evidence for the new locations.
- Added a toggleable minimap showing region/building footprints and the current camera viewport. Pointer selection centers the camera and immediately takes manual ownership. Arrow keys operate the map, and five region buttons provide keyboard navigation. Its panel height adapts to the available canvas, including when a phone inspector is open. Dialogue placement avoids the open minimap.
- Completed the dock with significant-event timeline ticks and a matching event-jump selector, year/quarter/month presentation, camera ownership status and fullscreen controls with a dismissible unavailable-browser message. Existing play/pause, event stepping, restart, five speeds, live-edge navigation and activity transcript remain available. Space plays/pauses and M toggles the map while the world canvas has focus. Timeline dates follow the playback branch even when inspecting another branch.
- Production browser checks exercised minimap pointer takeover, keyboard map control, region links, Space/M shortcuts, facility inspection and a recorded Q18 event jump. Screenshots verified the complete overview, clinic interior, 390 × 844 portrait and 840 × 390 short landscape layouts. Document width matched each tested viewport, controls remained visible, and no console errors appeared. The test browser declined fullscreen entry; its fallback was verified. Native fullscreen entry and physical multi-touch remain release-device checks.
- All 369 tests across 55 files passed, including facility reachability, collision, non-overlap, minimap coordinate/viewport conversion, manual camera arbitration, significant-event positions and calendar boundaries. Lint and the production build, including typecheck, passed. The existing Next.js advisory persists; the build passed on retry after its reminder.

### Phase 9 completed

- `worldEvolution.ts` folds recorded developments into reversible home/workplace markers. Promotions and layoffs update the workplace marker; health setbacks identify the affected quarter at home; recorded burnout adds a rest marker until a later STATUS clears it. The inspector names each marker's exact source event. No purchases, employer changes, cast relationships or medical visits are inferred. These decorative layers preserve the collision map and cannot alter simulation records.
- Finale readiness now requires recorded FINISH, the expected branch endings, and fully drained presentation time. The director widens to the overview in cinematic mode, then the world remains explorable. Seeking backward clears finale readiness and reconstructs the earlier world presentation.
- Replaced the theater's exit into separately generated client results with in-world recorded life cards, comparison, quarter tree and stored-report views. Cards and comparisons use recorded END balances, final recorded stats and statuses, preserving negative and zero values and marking unavailable fields. Quarter nodes expose the same journal's historical diary and source-attributed values.
- The new read-only `/api/simulate/results/[id]` handler retrieves public timeline summaries and the saved narrator report from the same session's persisted collections. Responses are schema-validated and private/no-store. The comparison reconciles branch identity, quarter count, balance and every final stat; discrepancies remain explicit. Missing reports can be refreshed with another read. These views never dispatch simulation work or generate replacement narration. Offline demos explicitly have no stored report.
- Results remain over the mounted world. Opening them pauses narrative playback and suspends camera easing, and returning preserves the cursor and camera ownership. Replay is explicit. The mobile comparison table scrolls within its panel; the return control stays available while scrolling.
- Production browser checks verified drained completion, all four source-attributed outcomes, the Q1 historical balance and stats, report-unavailable messaging for the offline demo, a promotion marker at its source event, and its removal after seeking before that event. Returning from results retained the final cursor. Desktop and 390 px portrait result layouts were visually inspected, document width matched the viewport and no browser errors appeared. Persisted report delivery and reconciliation use controlled database tests; a live session/database end-to-end remains part of Phase 10.
- All 382 tests across 57 files passed. Coverage includes terminal/drain gating, incomplete endings, reversible isolated world markers, zero/missing values, exact quarter checkpoints, stored-summary differences, validated stored report delivery, unavailable storage and session-scoped public response fields. Lint and production build/typecheck passed. The installed Next.js security advisory remains and requires its existing build retry.

### Phase 10 validation run completed

- Added a reproducible loopback-only controlled-session harness and public synthetic fixture. The normal homepage intake handler, ordered EventSource transport, forced disconnect/cursor resume, shuffled duplicate history, all four persisted outcomes and saved narrator report were exercised through the production app. The final trace contained one synthetic start, two stream connections and one results read, with zero unexpected simulation requests. Real provider/database calls were blocked by the harness.
- Fixed premature completion with missing quarter checkpoints, keyboard access to an inspector behind results, a completion banner obscuring inspector text, and forward seeks recomputing already cached movement history.
- Added opt-in bounded render measurements. Decoded art remained 7.65 MiB. A doubled-resolution portrait stress run after checkpoint reuse recorded CPU p95 1.70 ms and p99 7.80 ms over its rolling window. RAF p95 was approximately 18–19 ms; strict 16.7 ms frame cadence and physical mobile performance remain unproven. Desktop, portrait, short landscape, reduced-motion override, transformed picking and report return were checked without console errors or horizontal document overflow.
- Updated runtime packages to verified fixed patches: Next.js 16.4.5, Zod 4.6.6 and transitive Undici 7.30.2. Production audit now reports zero findings. The optional Veeshree CLI moved to development dependencies. Compatible development-tool fixes removed the critical advisory; two high findings remain in that CLI and its legacy schema dependency, with no compatible fix offered.
- All 387 tests across 59 files, ESLint and production build/typecheck passed. The former Next.js build advisory is resolved by the patch. The full evidence, reproduction commands, asset inventory and limitations are in [docs/THEATER_RELEASE_VALIDATION.md](docs/THEATER_RELEASE_VALIDATION.md).
- This completes the available automated and controlled-browser validation work. Final release sign-off still needs physical touch/native fullscreen checks, representative hardware and uncached transfer measurements, and a deployed staging service smoke test. Those checks were not recorded as passes; no deployment or push was performed.

- **Engine and replay** — Extend pathfinding, scene store, director and reducer tests. Cover blocked endpoints, failed routes, doorway queues, identical cast names across branches, out-of-order workers, repeated global operations, empty history, expired scenes, disconnect before FINISH, late narration and terminal failures. Compare serialized world states at every checkpoint and at a mid-walk seek.
- **Integration and safety** — Exercise the normal intake entry against a controlled session, capture its SSE traffic, and verify all report values against its records. Test crisis interception at client and server, worker retries and provider fallback. Allowlist public inspector fields. Check that replay and speed changes issue zero simulation writes or AI requests.
- **Browser evidence** — Run a deterministic fixture through the real app in desktop, narrow portrait and short landscape viewports at DPR 1 and 2. Capture overview, furnished interior, conversation, computing, manual camera, inspector, seek and final overview. Test clicks after pan/zoom, drag versus click, pinch, keyboard-only selection, fullscreen resize, hidden tabs and reduced motion. Assert document width stays within the viewport. Inspect screenshots for cropped controls, sprite seams, obscured bubbles and visible entrances.
- **Performance** — Profile the complete world, panning and 10× playback. Cache static chunks and decoded atlas frames, cull offscreen tiles and actors, and keep an explicit cache budget. Proposed targets are a 16.7 ms frame budget on a representative desktop and 33.3 ms on a representative mobile device. Record device, DPR, frame-time percentiles, memory after repeated seeks and cold load size. Tune measured bottlenecks.
- **Release gate** — Run repository lint, typecheck, full Vitest suite and production build. Verify the built app in a browser. Release requires successful visual inspection, collision-safe autonomous movement, truthful and isolated histories, uninterrupted automatic playback, responsive manual control and an explorable finale.
