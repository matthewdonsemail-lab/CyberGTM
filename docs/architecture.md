# How CyberGTM is built

CyberGTM finds founders on X whose company is under attack, judges them with SubQ Snap, ranks them by shared followers with SubQ Savant, and drafts replies and DMs in the owner's voice. It is written in **Blood**; its data is **SQLite**; the outside world is reached only through **log's MCP server**.

## Layout — one folder per area, same dotted namespace

```
src/
├── app/          main.blood, types.blood (Settings, Cmd), constants.blood, workflow_tests.blood   namespace cybergtm
├── posts/        posts.blood, types.blood, constants.blood                                         namespace cybergtm.posts
├── people/       people.blood, types.blood                                                         namespace cybergtm.people
├── replies/      replies.blood, types.blood                                                        namespace cybergtm.replies
├── corpus/       corpus.blood, types.blood, constants.blood                                        namespace cybergtm.corpus
├── plays/        plays.blood, types.blood, plays_tests.blood                                       namespace cybergtm.plays
├── schema/       schema.blood (migrate), constants.blood (PATH, FIRST, DAYS_SEARCHED)              namespace cybergtm.schema
├── mcp/          client.blood, types.blood, constants.blood                                        namespace cybergtm.mcp
├── bridge/       bridge.blood, types.blood, constants.blood   (still calling bridge/*.ts — see below) namespace cybergtm.bridge
└── generated/    plays.blood (DDL), log_tools.blood (log tool names)                               namespace cybergtm.generated
```

Rules:

- One folder per area. **Types go in `types.blood`, constants in `constants.blood`**, functions in `<area>.blood`. All files of an area declare the **same** `namespace cybergtm.<area>`, so callers write `cybergtm.posts.save(...)`, never an import.
- There is **no `import`** in Blood. `pub` exports an item or a field; bare/`priv` stays in the file. `src/generated/plays.blood` is `namespace cybergtm.generated` → `cybergtm.generated.PLAYS_DDL`.
- `needs { ... } fails { ... }` order is fixed (needs first). `no let mut` (locals are mutable until borrowed). `fail std.NotFound {}` for struct errors. `std.sys.Env.var("X")` for env. `s[a..b]` to slice a str.
- Tests live beside their area as `*_tests.blood`, run with `blood test`. They use `provide { std.sys.Clock.Fixed, sql.sqlite.Memory }` and never touch the network.

## `schema.yaml` is the one source

`bun run schema:build` (`scripts/schemaBuild.ts`) reads `schema.yaml` and writes:

- `src/generated/plays.blood` — `PLAYS_DDL`, the SQL for the plays tables (migration 3 in `src/schema/schema.blood`, `name: "plays"`).
- `src/generated/log_tools.blood` — `TOOL_*` constants for every log MCP tool in `mcp.log_tools`.
- `docs/schema.md` — the data dictionary.

`bun run schema:check` fails when any of the three differs from `schema.yaml`. Never edit generated files by hand.

Tables (migration 3): `campaigns`, `campaign_steps`, `campaign_searches`, `runs`, `queue`, `steps`, `sequences`, `sequence_steps`. Older migrations: `1 first` (posts, accounts, searches, replies…), `2 days_searched`.

## Campaigns are plays

A campaign is a **play**, shaped like log's use cases (`docs/useCases/*` in the log repo): steps in order with `n, act, step, tools, done_when`.

```
campaign "founders under attack"
  1 reply   reply on their post         voice, twitterReply, twitterQueueSendLive   done: X answer is sent
  2 dm 1    first DM, post quoted first  voice, twitterDm, twitterQueueSendLive      done: X answer is sent
  3 dm 2    follow up, never the ask     voice, twitterQueueSendLive                 done: X answer is sent
  4 watch   did they answer?             twitterNotifications                        done: they answered, or 7 days
```

- `src/plays/plays.blood`: `create(name, goal, seeds, now)` (campaign + the 4 steps + seed searches), `steps`, `searches`, `enqueue_searches` (one `queue` row per search not yet run), `tail(after)` (live queue ordered by autoincrement `seq`), `note(...)` (writes one `steps` row and returns its seq), `log(lead)` (all a lead's steps in order).
- `queue`: one row per unit of work; states `queued, running, done, failed, blocked, held, cancelled`. `steps`: one row per external call/state change, `tool` named exactly like the log tool (`twitterQueueSendLive`, `tregSearch`, `voice`), with request/response JSON, ms, tokens, cost, state (`ok, refused, lost, failed`). Joins: `steps.queue_seq → queue.seq`, `steps.run_id → runs.id`, `steps.lead_id`, `steps.campaign_id`.
- CLI (`src/app/main.blood`): `cybergtm campaign <name> --goal --seed` (creates a campaign and shows its steps), `cybergtm queue [--after N] [--enqueue <campaign>]`, `cybergtm play <campaign>`.

## The outside world: log's MCP server, spoken to in Blood

`src/mcp/` is the client, written in Blood, no bun proxy:

- `spawn(Server)` runs `bun <LOG_HOME or /root/log-fix>/bin/logMcp.ts` with `LOG_MCP_RELOAD=off` via `std.sys.spawn_stdin`, reading/writing its stdin/stdout.
- `start` does `initialize` (protocol 2025-06-18) then `notifications/initialized`. `call<R>(c, id, tool, args_json)` does `tools/call` and decodes `result.structuredContent` into a Blood struct; a JSON-RPC `error` or `isError: true` fails `std.NotFound`. `tools(c, id)` lists tools.
- The tool names CyberGTM may call live in `schema.yaml` under `mcp.log_tools` (12 tools: twitterPosts, twitterNotifications, twitterQueueShow, twitterQueueSend(Live), twitterFollow(Live), voice, tregSearch, tregCall(Live), tregGet, with required args), read from log's `tools/list` (451 tools).
- log's server owns the credentials (X session, treg login, SubQ key). CyberGTM stores none; `settings.json` has only `account`, `seed_post`, `tweets`.

**Transition still in progress:** `src/bridge/*.blood` (`x`, `treg`, `subq`, `new_searches`, `World`) still shells out to `bridge/{x,treg,subq}.ts` with `bun`. The plan is to rewrite those four functions over `cybergtm.mcp.call`, then delete `bridge/` and the `@listeningkit/log` link (SubQ: via log's decision tools, or SubQ's HTTPS API from Blood with `pkg/http` + `http.tls` and log's stored key).

## Commands

```sh
export PATH="$HOME/.blood/bin:$HOME/.bun/bin:$PATH"
bun run schema:build        # schema.yaml -> src/generated/* + docs/schema.md
bun run schema:check        # drift check
blood test                  # 14 tests, in-memory
blood check                 # full package check
blood build -o cybergtm     # binary
```

## Pushing

No GitHub account, no tokens. For each repo Jilly creates an SSH deploy key, the owner adds the **public** half under Settings → Deploy keys with **Allow write access**; push with `GIT_SSH_COMMAND="ssh -i <key> -o StrictHostKeyChecking=accept-new -o BatchMode=yes"`. A deploy key can push a branch but cannot open PRs or post comments (no API access).
