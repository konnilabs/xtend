# Adaptive Motion production qualification

Run the normal behavioral suite with `npm run test:rmt-adaptive-motion`. The browser benchmark is separate:

```sh
npm run test:rmt-adaptive-motion:performance
```

It requires Node with built-in WebSocket, Chromium (`CHROMIUM_BINARY`, default `/usr/bin/chromium`) and Linux `taskset`. No ChromeDriver or PHP is needed. It creates a private temporary profile and loopback HTTP server, never uses an existing browser session, and cleans up its own browser and bounded CPU workers.

The benchmark runs five warmups and thirty measurements for each case: sixteen Blur surfaces under CPU contention in full/auto/reduced modes, and one idle Slide surface in full/auto modes. Chromium and four external CPU workers share one allowed logical core. Each fixed 3.2-second observation window contains the same four rounds at 0/700/1400/2100 ms. Work is independent of animation completion time. All animation execution and policy decisions use the production modules, without the exploratory policy adapter.

`scripts/measure_adaptive_motion.mjs --quick` performs a smoke run; its `qualifying` field is false. Use `MOTION_OUTPUT` to place evidence elsewhere. The default output is `.xtend-test-results/adaptive-motion/results.json` plus `qualification.json`.

Evidence includes Chromium/GPU identity, viewport, CPU affinity, source hashes, fixed workload counts, native handle counts, live record cleanup, main-thread durations, browser-process CPU time and frame delivery intervals. The qualification compares median Chromium CPU time and pooled p95 delivery intervals: at least 20% CPU saving for loaded Auto versus Full; loaded Auto p95 no more than 1.5 times Reduced; idle Auto p95 no more than 5% above Full. Failed targets produce a nonzero exit code on a full run.

CPU time includes the software GPU process when Chromium uses SwiftShader. These results do not establish hardware-GPU performance, display frame presentation, field INP, full-app SSR/hydration performance or 60/120Hz physical-device qualification. The functional suite separately simulates healthy 60/120Hz callback delivery.
