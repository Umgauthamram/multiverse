# Theater V2 release validation

Validated 2 December 2026 on Windows x64, Node 22.20.0, using the in-app Chromium browser. This is a release-candidate validation record. Physical-device and deployed-service sign-off remain below.

## Automated checks

- 387 tests passed across 59 files, including the new controlled-session, intake safety and checkpoint reuse cases.
- ESLint and the production build, including TypeScript checking, passed.
- Production dependency audit: zero findings. Next.js is pinned to 16.4.5, Zod to 4.6.6, and the existing transitive Undici resolved to 7.30.2. Compatible development-tool updates removed the critical cross-spawn finding.
- The full development audit still reports two high findings: the optional Veeshree CLI and its Zod 3 dependency. No compatible fix is offered. The CLI is now a development dependency; the application's separately implemented HTTP memory client does not import it. It remains available for local development. Do not interpret the production-only audit as a clean development-tool audit.

## Controlled browser session

The normal homepage preset/intake handler mounted the production theater with a real EventSource connection through the loopback-only release harness. The harness supplies synthetic records and blocks simulation service writes. It does not load credentials, contact providers, or use MongoDB. Actual result and stream route behavior is separately covered with controlled database/transport tests.

The first connection supplied metadata and an early S1 Q2 batch, then disconnected before Q1 was available. The client resumed with `after=fixture-1`, accepted shuffled operations and duplicate metadata, and presented quarters in order. Computation reached 8/8 while presentation was still at the beginning. The final captured API trace contained:

1. One POST to the synthetic start endpoint.
2. One ordered SSE connection and one cursor-bearing reconnect.
3. One GET for the stored session results.

There were zero unexpected simulation requests. Seeking, playback speed, result navigation and report return produced no dispatch, narrator or step-batch requests. All four comparisons said “Matches stored outcome,” including S1's zero balance and zero happiness. The displayed narrator reflection, path summaries and trade-offs matched the stored fixture. Returning retained the final journal cursor.

Screenshots were inspected for the complete world, HQ activity, post-pan/zoom actor picking, stored comparison/report, portrait inspector and short landscape layout. Clicking RONIN after panning and zooming selected RONIN. The final portrait inspector had no completion banner covering its text. Document width equaled viewport width at 390 px and 840 px. No browser console errors were observed in these runs.

## Rendering measurements

The opt-in `perf=1` output measures renderer CPU time and RAF intervals over at most 600 frames. Heap values are Chromium samples, without forced garbage collection. They are not a retained-object or GPU-memory analysis. The browser's normal device pixel ratio was 1.25; `renderDpr=2` deliberately exercises a doubled backing store. The 390 px canvas had a fractional CSS width of 390.4 px and a rounded backing width of 781 px, confirming the scale was applied once.

| Sample window | CPU p50 / p95 / p99, ms | RAF p95, ms | Sampled heap |
| --- | --- | --- | --- |
| Final desktop playback, 1280 × 720, DPR 1.25 | 1.50 / 5.20 / 6.90 | 18.30 | 16.2 MiB |
| Portrait, 390 × 844, DPR 2, reduced-motion override | 0.60 / 1.50 / 2.50 | 18.20 | 17.7 MiB |
| Portrait after 20 full-range keyboard seeks, DPR 2 | 0.60 / 1.70 / 7.80 | 18.70 | 18.9 MiB |

Decoded map and atlas surfaces stayed at 7.65 MiB, below a 16 MiB source-art cache budget. This excludes the viewport backing surface and GPU texture copies. A later inspection/resize sample showed 10.6 MiB heap; no monotonic heap growth was observed, which is not proof against leaks.

An earlier repeated-seek window exposed a 253.3 ms CPU p99. Forward seeks were recomputing movement despite cached later checkpoints. The corrected scheduler restores the nearest cached checkpoint in either direction. A regression test verifies identical poses with fewer than 30 state clones for a warm final seek. The before/after browser windows used different viewport/DPR settings.

Renderer CPU p95 was below the proposed 16.7 ms desktop and 33.3 ms mobile budgets in these windows. RAF p95 was roughly 18–19 ms, so strict 16.7 ms end-to-end frame cadence has not been demonstrated. The portrait test ran on desktop hardware, not a representative mobile device.

The final build's entire static artifact inventory was 1,254,088 bytes; independently gzipping those files estimated 557,234 bytes. This includes assets beyond one route. Browser caching suppressed most network asset requests, so these are artifact sizes, not a measured cold-transfer size or HAR.

## Fixes from validation

- Finale readiness requires every expected quarter checkpoint as well as branch endings, terminal evidence and drained presentation time.
- The inspector behind the results panel is inert to keyboard navigation.
- A completion banner no longer obscures an open inspector.
- Warm forward seeks reuse cached movement checkpoints.
- Runtime dependency patches resolve the previously reported production advisories. The newer candidate package artifacts failed module/native-compiler checks; the pinned versions above passed schema runtime, native compiler, unit and production checks.

## Reproduce

Run `npm ci`, `npm run ci`, and `npm run audit:production`. In separate terminals, start the production app with `npm run start -- --hostname 127.0.0.1 --port 3131`, then run `npm run release:fixture`.

Open `http://127.0.0.1:3132/?perf=1` and choose “Quick Demo: Seed vs Bootstrap.” Wait for Computed 8/8, then use Return to live, Life Cards, Compare outcomes and Session report. Check the zero values and four reconciliation messages. Replay and seek with Home/End while the timeline is focused. Use `?perf=1&renderDpr=2&motion=reduce` for the backing-store/reduced-motion test.

The harness resets its synthetic request and SSE logs on startup under ignored `.tmp/theater-release/`. Run `npm run release:report` against the same build to produce `summary.json`. Its request asset totals exclude browser-cache hits; unavailable old-build assets are reported explicitly. Keep the harness bound to loopback and stop both processes after testing.

## Remaining release sign-off

- Physical phone/tablet pinch, pointer cancellation, device safe areas and native high-DPR performance.
- Native fullscreen entry/exit and resize in a browser that permits it. The in-app browser previously declined entry; its fallback was verified.
- Background-tab throttling, GPU profiling, strict desktop frame cadence, and an uncached cold-transfer capture on representative release hardware.
- Deployed intake → real queue/database/provider → reconnect → persisted report smoke test using an explicitly controlled staging session. Current coverage uses local synthetic services and unit tests for real route boundaries.
- Upgrade or remove the optional Veeshree development CLI when a compatible fix for its remaining advisory is available.

These checks have not been recorded as passes. No deployment or push was performed.
