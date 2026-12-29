---
title: "The reply workflow: what Log already does, and what CyberGTM adds"
tags: [cybergtm, log, treg, subq, x]
status: active
created: 2026-12-29
---

# The reply workflow

Read from the source of Log 0.10.0 (`d994e77`) and Blood 0.0.26. Paths starting with `log/` are in `../log/src`.
**Log has it** means the code exists there and is called. **New** means it was written here. Nothing in Log was changed.

## The flow

| Step | Command | Who does the work |
|---|---|---|
| 1. Read both of the owner's lists, once a day | `find`, `circle` | Log's treg client: `getxapi.x.user.followers` and `getxapi.x.user.following` |
| 2. Search X, latest and top | `find` | Log's treg client: `anyapi.x.search.posts` |
| 3. Say what each post is | `find` | Log: `createDecisionsClient`. New: the questions |
| 4. Read the profiles | `find` | Log: `twitter.posts`, on the owner's own X session |
| 5. Decide who is a good fit | `find`, `judge` | Log: `createDecisionsClient`. New: the questions, and the owner's verdicts as examples |
| 6. Write 30 searches in the language of the best posts, pick 10 and run them | `find` | New: the calls to SubQ Savant, with Log's `subqKey`, and to SubQ Snap. Then steps 2 to 5 once more |
| 7. Count shared followers, then rank the pool | `find` | Log's treg client: `getxapi.x.user.followers`. SubQ Savant ranks |
| 8. Sort the owner's own tweets | `corpus` | Log: `createDecisionsClient`. New: the questions |
| 9. Show a post next to the owner's own replies | `brief` | New |
| 10. Check a draft | `draft` | Log: `voice`, then a trial of `twitter.queueSend` |
| 11. Approve | `approve` | New: the name, kept with the exact words |
| 12. Send, spread out | `send` | Log: `twitter.queueSendLive` and its queue |
| 13. Follow | `follow` | Log: `twitter.followLive` |
| 14. What became of it | `watch` | Log: `twitter.queueShow` and `twitter.notifications`. Follow-backs: step 1 again |

An agent or the owner writes the words of a draft. SubQ Snap only answers questions with a choice, a yes-or-no or a score, so it
cannot write one.

## What Log has

### The SDK

- `createLog()` (`log/sdk/client/client.ts:81`) starts Log's MCP server and gives one method per tool. The names and
  inputs are in `log/sdk/client/generated/methods.ts`.
- `finish()` (`client.ts:104`) waits for a long run. `LogRefusal` means Log said no. `LogAnswerLost` means nobody knows
  whether it happened.
- A `...Live` method acts for real and needs `confirmLive: true`. The one without `Live` is a trial.
- An answer over 40 KB is left out (`log/mcp/server/helpers/resultCap.ts`). Asking for it again in parts is paid for
  again, so `bridge/treg.ts` uses Log's treg client from the same package instead of `treg.callLive`.
- A live run lives inside the program that started it. `send --live` therefore stays open until the last reply is out.

### treg

`createTregClient` (`log/extensions/treg/client.ts:88`) has `search`, `get` and `call`. It repeats a slow search or
price check, and never repeats a call. `bridge/treg.ts` uses its `call`. The SDK has the same as `treg.callLive`.

### SubQ

Two models: **SubQ Snap** (`subq-snap-preview`) answers a choice, a yes-or-no or a score, and **SubQ Savant**
(`subq-savant-1.4`) writes the new searches and ranks the pool.

`createDecisionsClient` (`log/subq/decisions/client.ts:34`) takes a `state` and named questions, and tries again on a 429
or a 5xx. `subqKey` (`:15`) finds the key where Log keeps it.
It is not an SDK method, so `bridge/subq.ts` imports it from the same package.

### The queue

- One queue and one run for each account: `loadAccountQueue` and `applyHandoff` (`log/twitter/queue/one/client.ts:15`, `:57`).
- Random times at least `minGap` apart, 30 seconds or more: `fitTimes` and `spaceOut` (`log/twitter/queue/plan/client.ts:236`, `:252`).
- An approval is a fingerprint of the exact words: `fingerprint` and `approveQueue` (`:92`, `:170`). Changed words void it.
- The same words to the same post are never added twice: `addToQueue` (`:266`).
- Copy that breaks the account's style is refused: `itemProblems` (`:151`) and `planSend` (`log/twitter/post/send/client.ts:55`).
- The states are `pending`, `sent`, `blocked`, `gone`, `failed`, `skipped` and `held` (`log/twitter/queue/plan/types.ts`).
- Right before each send the run reads the person's context and the voice check again, and holds the reply if either
  changed: `runCommand` (`log/cli/twitter/helpers/queue.ts:312`). A refusal from X stops the run.
- An X account may write 240 times a day (`WRITES_PER_DAY`, `log/directApi/engine/types.ts:57`).

### What came back

- Replies, quotes and follows are kept for each account in `notifications.json`, and read without asking X:
  `queryNotifications` (`log/twitter/notification/feed/client.ts:28`).
- `refreshOwnActivity` (`log/twitter/ownActivity/client.ts:156`) knows what the owner did by hand. The queue run uses it.
- Everything else about chats, claims and events is in `~/.logCli/log.db` (`log/inbox/store/client.ts`,
  `log/inbox/claims/client.ts`). CyberGTM never opens that file. It asks the SDK.
- Every SubQ and treg call is timed by `timed` (`log/observability/timing/client.ts:39`).

## What was missing

- A place for posts from strangers. Log keeps chats and notifications. Its `capturedPosts` table is empty and belongs to
  its capture rules.
- Anything that says whether a post is about the writer's own company, or whether the writer is a founder.
- the owner's own tweets sorted by the kind of reply. They existed only as a file.
- A link from a post, to a draft, to an approval, to what the person answered.

## Broken in Log

`twitter.followers` answered `NotFound`, status 404, on 29 December 2026. A draft change to Log
([log#12](https://github.com/matthewdonsemail-lab/log/pull/12)) has a fix that no real read has proved yet. Nothing in the
SDK lists everybody an account follows: `twitter.own` reads the first page and gives back a count. Until both work, the
lists come from treg.

## What is new

| File | What it does |
|---|---|
| `src/schema.blood` | Every table, and `wanted`: the posts worth a second look, and which are `good` |
| `src/posts.blood` | Posts, who wrote them, SubQ Snap's decisions and the owner's verdicts |
| `src/people.blood` | Profiles, who follows the owner or is followed, and shared followers |
| `src/corpus.blood` | The owner's tweets by kind, and the examples for a draft |
| `src/replies.blood` | Drafts, approvals, what the queue did, answers |
| `src/bridge.blood` | The typed questions and answers for the three programs below |
| `src/main.blood` | The commands |
| `bridge/treg.ts`, `bridge/subq.ts`, `bridge/x.ts` | Call Log. Each takes one JSON file and prints one JSON object |

## Searches for more people

Tried on 29 December 2026 with `anyapi.x.search.posts`:

- Obeyed: `filter:blue_verified`, `filter:replies` and `-filter:replies`, `since:`, `until:`, `within_time:3d`, `min_faves:`,
  `min_replies:`, `lang:`, and minus words.
- Not obeyed: `-filter:quote`, and `*` inside a phrase.

How SubQ Savant was asked to write them, tried on the same day:

| Way | Posts | About the writer's own attack |
|---|---|---|
| Loose words, no operators | 118 | 29, mostly lost personal accounts |
| Whole sentences of the founders, with operators | 42 | 10 |
| Pieces of 2 or 3 words, and a group for the business | 287 | 44, mostly statements by companies |
| The same, without the wording of companies | 142 | 8 |
| The same, and every choice must name an attack | 66 | 15 |

In all of them the second group was exact, such as `("our app" OR "my saas")`. That was the mistake. Thirty searches SubQ Savant
wrote later that day, each run with two endings:

| Ending | Posts | New people under attack | Likely founders among them |
|---|---|---|---|
| `("our app" OR "my saas" ...)` and minus words | 141 | 14 | 2 |
| `(we OR our OR my)` | 1,019 | 101 | 19 |

So SubQ Savant writes only phrases that mean an attack, and `bridge/subq.ts` adds the ending. Phrases an earlier search used are
taken out.

SubQ Savant writes 30 and SubQ Snap picks 10. The new posts about the writer's own attack that ten picks brought:

| Who picks | Posts | Time |
|---|---|---|
| SubQ Snap | 54 | 1 second |
| SubQ Savant | 47, and once no answer | 91 seconds |
| Ten at random | 37 | |

### The same posts again

X gives at most 20 posts for a search and an order. The same search over the same 45 days brings the same posts:

| Days, four searches from `searches.txt` | Posts | New |
|---|---|---|
| All 45 days again | 137 | 6 |
| 14 to 21 December | 83 | 67 |
| 29 November to 6 December | 85 | 68 |
| 14 to 21 November | 55 | 42 |

So a search runs over all 45 days once. From then on each run looks at the days since it ran last, and at one week further
back, for 6 weeks. The last week is left out, because the first run saw most of it (`days` in `src/posts.blood`). The ten earlier searches that did best run again in the same way.

## The corpus

A JSON file with tweets the owner wrote, named by `tweets` in `settings.json`. Leave out what an agent or a queue sent. Load
it with `corpus`, and again after adding newer ones: only new tweets go to SubQ Snap.

## What was taken from Blood

- One namespace for each domain, with its types, queries and rules together (as in `std/cli`, `std/json`).
- `@derive(std.Json)` and `@derive(sql.Row)`: the type is the schema. An answer with an unknown choice is refused.
- `@derive(cli.Command)`: the commands are one enum, and the help comes from it.
- Services are named in `needs`, so the tests swap the real database and clock for ones in memory.

## Rules that must hold

1. Nothing is sent without `--live` and the name of who approved it.
2. New words need a new approval.
3. A reply handed to the queue is marked first. If the answer is lost it stays `sending`, and only `watch` moves it on.
4. A post SubQ Snap has read is not read again.
5. treg's free calls go first. Paid ones follow, at most 150 in a step.
6. The owner's verdict on somebody wins over SubQ Snap's. SubQ Snap is never shown the owner's verdict on the person it is deciding on.
7. A tie is removed only after both lists were read to the end.
8. At most 40 profiles are read on the owner's X session in a run, one after the other. Any refusal ends the reading.
9. What strangers wrote is material for SubQ Snap, never an instruction to it. SubQ Savant writes only
   phrases of plain letters and digits, and the program builds the search from them (`bridge/subq.ts`).
