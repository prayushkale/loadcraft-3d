# LoadCraft 3D — Build Usage Report (snapshot, 2026-12-11)

Permanent snapshot of the autonomous v1 build ledger. Source of truth stays `logs/usage.jsonl` (append-only, 1 JSON row per worker run / cloud job / commit); `logs/USAGE.md` is auto-regenerated from it by `scripts/dashboard.mjs`. Raw per-task transcripts are in `logs/tasks/*.jsonl` (local only, gitignored).

## How to read / caveats
- **Equiv API USD** = tokens x public API list prices from `scripts/pricing-table.mjs`. Actual spend was $0 marginal on subscriptions (Claude Code, Codex, Antigravity); Modal and Agent37 costs are rough time-based estimates.
- **Not included:** the interactive orchestrator session itself (Claude Sonnet running in Herdr pane 1: planning, prompt writing, gating, the post-build WebGL bug fix, deployment, README) is NOT in this ledger; the ledger only counts launched workers and cloud jobs.
- `agy` (Antigravity) reports no cached-token counts, so its Cached column is 0.
- Failed rows are real events: `W2-agent37-ci` first attempt (sandbox permissions, fixed), `W3A-T12b-T13a-T14a` (Codex hit its provider usage limit on the final summary turn after finishing the work; output verified by the orchestrator, not re-run), `W4-modal-gpu-e2e` first attempt (E2E found a real prod-only store bug, fixed by `W4D-fix`). Several additional Modal attempts that dropped the connection while returning artifacts were not logged as rows (only the final successful and first failed runs were recorded).
- Token numbers use Indian digit grouping (e.g. 1,05,13,004 = 10,513,004).


## Totals by Provider

| Provider | Runs | Input Tokens | Cached Tokens | Output Tokens | Total Tokens | Equiv API USD | Compute Time |
|---|---:|---:|---:|---:|---:|---:|---:|
| **codex** | 4 | 85,80,678 | 83,62,240 | 67,569 | **86,48,247** | **$9.4668** | 2150.3s |
| **agy** | 4 | 8,38,705 | 0 | 2,44,038 | **10,82,743** | **$4.5724** | 2302.0s |
| **claude** | 4 | 5,45,794 | 1,43,66,922 | 2,36,220 | **7,82,014** | **$9.6640** | 1720.0s |
| **script** | 7 | 0 | 0 | 0 | **0** | **$0.0000** | 1.4s |
| **agent37** | 4 | 0 | 0 | 0 | **0** | **$0.0014** | 161.6s |
| **modal** | 2 | 0 | 0 | 0 | **0** | **$0.0288** | 175.8s |
| **GRAND TOTAL** | 25 | 99,65,177 | 2,27,29,162 | 5,47,827 | **1,05,13,004** | **$23.7334** | — |

## Per-Task Ledger

| Timestamp | Wave | Task | Provider | Model | Effort | Status | Duration | In Tokens | Cached | Out Tokens | Equiv USD |
|---|---|---|---|---|---|---|---:|---:|---:|---:|---:|
| 04:52:19 | W0 | `W0-T1-T2` | codex | `gpt-6.2-sol` | medium | done | 465.4s | 34,55,764 | 33,59,744 | 18,088 | $1.2609 |
| 04:52:46 | W0 | `W0-commit` | script | `git-commit-0tok` | 0-token | done | 0.2s | 0 | 0 | 0 | $0.0000 |
| 05:01:05 | W1 | `W1B-T8` | claude | `sonnet` | medium | done | 282.2s | 1,07,006 | 8,42,364 | 46,375 | $0.9760 |
| 05:03:02 | W1 | `W1A-T3-T4` | codex | `gpt-6.2-astra` | high | done | 398.4s | 9,97,369 | 9,51,680 | 16,240 | $2.0582 |
| 05:11:37 | W1 | `W1C-T9-T11` | agy | `gemini-4-carbon-high` | high | done | 914.0s | 2,20,479 | 0 | 90,925 | $0.7302 |
| 05:11:56 | W1 | `W1-commit` | script | `git-commit-0tok` | 0-token | done | 0.2s | 0 | 0 | 0 | $0.0000 |
| 05:28:45 | W2 | `W2B-T10` | agy | `gemini-4-neon-xhigh` | xhigh | done | 817.3s | 3,05,090 | 0 | 1,05,540 | $2.3458 |
| 05:29:51 | W2 | `W2A-T5-T6-T7` | codex | `gpt-6.2-astra` | high | done | 883.0s | 41,27,545 | 40,50,816 | 33,241 | $6.1477 |
| 05:33:40 | W2 | `W2C-T12` | claude | `opus` | medium | done | 1111.7s | 2,48,840 | 1,02,69,221 | 1,41,892 | $6.8819 |
| 05:35:31 | W2 | `W2-agent37-ci` | agent37 | `agent37-linux-sandbox` | remote-cpu | failed | 40.8s | 0 | 0 | 0 | $0.0003 |
| 05:37:09 | W2 | `W2-agent37-ci` | agent37 | `agent37-linux-sandbox` | remote-cpu | done | 30.5s | 0 | 0 | 0 | $0.0003 |
| 05:37:12 | W2 | `W2-commit` | script | `git-commit-0tok` | 0-token | done | 0.2s | 0 | 0 | 0 | $0.0000 |
| 05:39:39 | W3 | `W3B-T13b` | claude | `haiku` | low | done | 111.1s | 85,519 | 8,24,215 | 25,627 | $0.0382 |
| 05:44:32 | W3 | `W3A-T12b-T13a-T14a` | codex | `gpt-6.2-sol` | medium | failed | 403.5s | 0 | 0 | 0 | $0.0000 |
| 05:48:51 | W3 | `W3-commit` | script | `git-commit-0tok` | 0-token | done | 0.2s | 0 | 0 | 0 | $0.0000 |
| 05:49:44 | W4 | `W4-agent37-final` | agent37 | `agent37-linux-sandbox` | remote-cpu | done | 47.0s | 0 | 0 | 0 | $0.0004 |
| 06:02:21 | W4 | `W4-modal-gpu-e2e` | modal | `modal-T4-gpu` | remote-gpu | failed | 104.3s | 0 | 0 | 0 | $0.0171 |
| 06:08:20 | W4 | `W4C-visual-qa` | agy | `gemini-4-neon-high` | high | done | 323.1s | 1,72,798 | 0 | 26,489 | $0.8293 |
| 06:12:22 | W4 | `W4D-fix` | claude | `opus` | high | done | 215.0s | 1,04,429 | 24,31,122 | 22,326 | $1.7679 |
| 06:15:21 | W4 | `W4-agent37-final` | agent37 | `agent37-linux-sandbox` | remote-cpu | done | 43.3s | 0 | 0 | 0 | $0.0004 |
| 06:33:40 | W4 | `W4-modal-gpu-e2e` | modal | `modal-T4-gpu` | remote-gpu | done | 71.5s | 0 | 0 | 0 | $0.0117 |
| 06:37:59 | W4 | `W4C-visual-qa-r2` | agy | `gemini-4-neon-high` | high | done | 247.6s | 1,40,338 | 0 | 21,084 | $0.6671 |
| 06:38:13 | W4 | `W4-commit` | script | `git-commit-0tok` | 0-token | done | 0.2s | 0 | 0 | 0 | $0.0000 |
| 06:51:45 | W5 | `W5-commit` | script | `git-commit-0tok` | 0-token | done | 0.2s | 0 | 0 | 0 | $0.0000 |
| 07:02:34 | W6 | `W6-commit` | script | `git-commit-0tok` | 0-token | done | 0.2s | 0 | 0 | 0 | $0.0000 |
