# LoadCraft 3D — Provider Token & Cost Ledger

> Subscriptions run at **$0 marginal spend**; Equiv USD shows the public API equivalent per provider/task.

## Totals by Provider

| Provider | Runs | Input Tokens | Cached Tokens | Output Tokens | Total Tokens | Equiv API USD | Compute Time |
|---|---:|---:|---:|---:|---:|---:|---:|
| **codex** | 2 | 44,53,133 | 43,11,424 | 34,328 | **44,87,461** | **$3.3191** | 863.8s |
| **agy** | 1 | 2,20,479 | 0 | 90,925 | **3,11,404** | **$0.7302** | 914.0s |
| **claude** | 1 | 1,07,006 | 8,42,364 | 46,375 | **1,53,381** | **$0.9760** | 282.2s |
| **script** | 1 | 0 | 0 | 0 | **0** | **$0.0000** | 0.2s |
| **GRAND TOTAL** | 5 | 47,80,618 | 51,53,788 | 1,71,628 | **49,52,246** | **$5.0253** | — |

## Per-Task Ledger

| Timestamp | Wave | Task | Provider | Model | Effort | Status | Duration | In Tokens | Cached | Out Tokens | Equiv USD |
|---|---|---|---|---|---|---|---:|---:|---:|---:|---:|
| 04:52:19 | W0 | `W0-T1-T2` | codex | `gpt-6.2-sol` | medium | done | 465.4s | 34,55,764 | 33,59,744 | 18,088 | $1.2609 |
| 04:52:46 | W0 | `W0-commit` | script | `git-commit-0tok` | 0-token | done | 0.2s | 0 | 0 | 0 | $0.0000 |
| 05:01:05 | W1 | `W1B-T8` | claude | `sonnet` | medium | done | 282.2s | 1,07,006 | 8,42,364 | 46,375 | $0.9760 |
| 05:03:02 | W1 | `W1A-T3-T4` | codex | `gpt-6.2-astra` | high | done | 398.4s | 9,97,369 | 9,51,680 | 16,240 | $2.0582 |
| 05:11:37 | W1 | `W1C-T9-T11` | agy | `gemini-4-carbon-high` | high | done | 914.0s | 2,20,479 | 0 | 90,925 | $0.7302 |
