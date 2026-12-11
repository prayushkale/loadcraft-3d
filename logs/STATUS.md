# LoadCraft 3D — Live Build Status

- **Updated:** 2026-12-11T05:44:32.172Z
- **Active Wave:** Wave 3
- **Tasks:** 12 done · 0 running · 1 failed (13 tracked)
- **Live App Preview:** http://localhost:5173

| Wave | Task | Status | Provider / Model | Effort | Duration | Tokens (In / Out) | Equiv USD | Last Activity |
|---|---|---|---|---|---:|---:|---:|---|
| W0 | `W0-commit` | **DONE** | `script/git-commit-0tok` | 0-token | 0.2s | 0 / 0 | $0.0000 | Committed 3aebd2d: feat: scaffold monorepo, domain types, 19-vehicle catalog and 6 presets |
| W0 | `W0-T1-T2` | **DONE** | `codex/gpt-6.2-sol` | medium | 465.4s | 34,55,764 / 18,088 | $1.2609 | Completed in 465.4s |
| W1 | `W1-commit` | **DONE** | `script/git-commit-0tok` | 0-token | 0.2s | 0 / 0 | $0.0000 | Committed fa601fa: feat: Wave 1 physics/axle engine, Cloudflare Worker API, web store, I/O and PDF exporter |
| W1 | `W1A-T3-T4` | **DONE** | `codex/gpt-6.2-astra` | high | 398.4s | 9,97,369 / 16,240 | $2.0582 | Completed in 398.4s |
| W1 | `W1B-T8` | **DONE** | `claude/sonnet` | medium | 282.2s | 1,07,006 / 46,375 | $0.9760 | Completed in 282.2s |
| W1 | `W1C-T9-T11` | **DONE** | `agy/gemini-4-carbon-high` | high | 914.0s | 2,20,479 / 90,925 | $0.7302 | Completed in 914s |
| W2 | `W2-agent37-ci` | **DONE** | `agent37/agent37-linux-sandbox` | remote-cpu | 30.5s | 0 / 0 | $0.0003 | Remote CI (pnpm typecheck && pnpm test) rc=0 in 30.5s |
| W2 | `W2-commit` | **DONE** | `script/git-commit-0tok` | 0-token | 0.2s | 0 / 0 | $0.0000 | Committed 1b00251: feat: Wave 2 3D packing engine, tyre solver, Three.js studio and CAD components |
| W2 | `W2A-T5-T6-T7` | **DONE** | `codex/gpt-6.2-astra` | high | 883.0s | 41,27,545 / 33,241 | $6.1477 | Completed in 883s |
| W2 | `W2B-T10` | **DONE** | `agy/gemini-4-neon-xhigh` | xhigh | 817.3s | 3,05,090 / 1,05,540 | $2.3458 | Completed in 817.3s |
| W2 | `W2C-T12` | **DONE** | `claude/opus` | medium | 1111.7s | 2,48,840 / 1,41,892 | $6.8819 | Completed in 1111.7s |
| W3 | `W3A-T12b-T13a-T14a` | **FAIL** | `codex/gpt-6.2-sol` | medium | 403.5s | 0 / 0 | $0.0000 | Failed (exit 1) |
| W3 | `W3B-T13b` | **DONE** | `claude/haiku` | low | 111.1s | 85,519 / 25,627 | $0.0382 | Completed in 111.1s |

## Recent Orchestrator Events

- [10:58:45] W2B-T10 (agy/gemini-4-neon-xhigh) -> done
- [10:59:51] W2A-T5-T6-T7 (codex/gpt-6.2-astra) -> done
- [11:03:40] W2C-T12 (claude/opus) -> done
- [11:05:31] W2-agent37-ci (agent37/agent37-linux-sandbox) -> failed
- [11:07:09] W2-agent37-ci (agent37/agent37-linux-sandbox) -> done
- [11:07:12] W2-commit (script/git-commit-0tok) -> done
- [11:07:48] W3A-T12b-T13a-T14a (codex/gpt-6.2-sol) -> running
- [11:07:48] W3B-T13b (claude/haiku) -> running
- [11:09:39] W3B-T13b (claude/haiku) -> done
- [11:14:32] W3A-T12b-T13a-T14a (codex/gpt-6.2-sol) -> failed

- **Event (Wave 3):** W3A codex/gpt-6.2-sol hit provider usage limit (resets 3:14 PM) on its final summary turn AFTER completing work; deliverables verified by orchestrator (typecheck+build green). No fallback rerun needed. Wave 4 visual QA routed to agy.
