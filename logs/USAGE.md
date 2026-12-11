# LoadCraft 3D — Provider Token & Cost Ledger

> Subscriptions run at **$0 marginal spend**; Equiv USD shows the public API equivalent per provider/task.

## Totals by Provider

| Provider | Runs | Input Tokens | Cached Tokens | Output Tokens | Total Tokens | Equiv API USD | Compute Time |
|---|---:|---:|---:|---:|---:|---:|---:|
| **codex** | 4 | 85,80,678 | 83,62,240 | 67,569 | **86,48,247** | **$9.4668** | 2150.3s |
| **agy** | 2 | 5,25,569 | 0 | 1,96,465 | **7,22,034** | **$3.0760** | 1731.3s |
| **claude** | 3 | 4,41,365 | 1,19,35,800 | 2,13,894 | **6,55,259** | **$7.8961** | 1505.0s |
| **script** | 3 | 0 | 0 | 0 | **0** | **$0.0000** | 0.6s |
| **agent37** | 2 | 0 | 0 | 0 | **0** | **$0.0006** | 71.3s |
| **GRAND TOTAL** | 14 | 95,47,612 | 2,02,98,040 | 4,77,928 | **1,00,25,540** | **$20.4395** | — |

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
