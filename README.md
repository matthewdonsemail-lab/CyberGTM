# CyberGTM

CyberGTM finds founders on X who say their own company is under cyber attack, ranks them, and helps you reply. People you
share followers with rank higher.

It is written in [Blood](https://github.com/anomalyco/blood), keeps everything in one SQLite file, and is built on **Log**,
**treg** and **SubQ**. Three small TypeScript files in `bridge/` connect Blood to them.

## How it works

```mermaid
flowchart TD
  A[Your searches] -->|treg| B[Posts from X]
  B -->|SubQ Snap| C[Is the writer the one under attack?]
  C -->|Log| D[Read the writer's profile]
  D -->|SubQ Snap| E[A real founder, and a good fit?]
  E -->|first time: SubQ Savant writes 30 new searches, SubQ Snap picks 10| B
  E -->|second time: treg| F[Count the followers you share]
  F -->|SubQ Savant| G[Ranked list, with a reason for each]
  G --> H[You write and approve a reply]
  H -->|Log| I[Sent, spread out over time]
```

1. **Search X.** The searches in `searches.txt` run for the latest and for the top posts of the last 45 days, from accounts
   with a check mark. They find new people and people you already know. A search that ran before looks only at days it has
   not seen: the ones since then, and one older week a run.
2. **Pick.** SubQ Snap keeps the posts whose writer says they are under attack, and guesses who is likely a founder. Log reads
   the profiles of the 20 likeliest. SubQ Snap then decides with the whole person in view: name, bio, website, location,
   followers and post. No list of words in the code decides that.
3. **Search again.** SubQ Savant reads the 20 best posts and writes 30 new searches in the language of those founders, with
   no phrase that ran before. SubQ Snap picks the 10 likeliest to find founders, and those run. Then step 2 happens once more.
   In the next run, the 10 earlier searches that did best join the ones in `searches.txt`.
4. **Count shared followers.** The 1,000 newest followers of each good fit are compared with the people who follow you or
   whom you follow. Somebody with more followers may share more than is shown.
5. **Rank.** SubQ Savant reads the whole pool at once, puts it in order and says why.

A line in the list looks like this. The person is made up:

```text
91  @ada_example, Ada Example, founder, mutual, 1200 followers, 8 shared followers: @bob_example @cleo_example
  Building Example App  https://example.com
  2026-12-28  https://x.com/ada_example/status/1
  > Somebody has been hammering our API since last night. Anyone else seeing this?
  SubQ Savant: Founder; own API attacked; recent; mutual
```

The word after `founder` is the tie to you: `mutual`, `follower`, `following` or `new`.

## Built on Log, treg and SubQ

| | What it does here |
|---|---|
| [Log](https://github.com/matthewdonsemail-lab/log) | Reads profiles on your own X session, checks a reply against your voice, holds the one queue that sends replies, follows, and reads what came back. Its treg and SubQ Snap clients are used too |
| [treg](https://treg.to) | Searches X and reads lists of followers |
| SubQ | **SubQ Snap** decides what a post is about, who wrote it and who is a good fit, and picks the best new searches. **SubQ Savant** writes those searches and ranks the pool |

[plans/WORKFLOW.md](plans/WORKFLOW.md) says which part of Log does which step, and what was measured.

## Commands

| Command | What it does |
|---|---|
| `find` | Everything under "How it works", up to the ranked list |
| `decide` | The same for the posts already found, without searching again |
| `list` | The good fits, the best first, each person once. `--bad`: everybody turned down |
| `judge <handle> good` or `bad` | Your own verdict. It always wins, and SubQ Snap is shown it as an example from then on |
| `circle` | Reads who follows you and whom you follow. `find` does this once a day by itself |
| `corpus` | Loads your own tweets and lets SubQ Snap sort them |
| `brief <post id>` | One post, next to your own replies of the kind that suits it |
| `draft <post id> "<words>"` | Checks a reply against your voice and the house style, and keeps it |
| `drafts` | Every draft and where it stands |
| `approve <post id> --by <name>` | Approves a draft that passed. New words need a new approval |
| `send --by <name>` | Shows when the approved replies would go out. Only `--live` sends them |
| `follow <handle> --by <name>` | Tries a follow. Only `--live` does it |
| `watch` | Reads what became of the replies, who answered and who followed back |

Nothing is sent, posted or followed without `--live` and the name of who approved it.

## Set up

You need:

- Blood 0.0.26 in `~/.blood`, and Clang in `~/.blood/llvm`
- [Bun](https://bun.sh)
- Log in the folder `../log`, with your X account signed in and a SubQ key
- treg, signed in

Link Log once by running `bun link` in `../log`. Then, here:

```powershell
bun install
```

```powershell
Copy-Item settings.example.json settings.json
```

```powershell
.\scripts\blood.ps1 build -o cybergtm.exe
```

```powershell
.\cybergtm.exe find
```

`scripts/blood.ps1` runs Blood on Windows with the libraries it needs. It expects the Visual C++ build tools in
`C:\BuildTools`.

| Setting in `settings.json` | What it is |
|---|---|
| `account` | Your X handle, as Log knows it |
| `seed_post` | The id of a post that shows what to look for. May stay empty |
| `tweets` | A JSON file with your own tweets, for `corpus` |

Keys do not go in this folder. Log finds the SubQ key, and treg keeps its own sign-in. Git ignores `settings.json` and
`data/`, which holds the posts and people that were found.

## Tests

```powershell
.\scripts\blood.ps1 test
```

```powershell
..\log\node_modules\.bin\tsc.exe -p .
```

The tests use a database in memory. They call neither X nor treg nor SubQ.

## Cost

- treg: a free call is asked for first, and paid for when the free ones of the hour are used up. A search costs about
  $0.0004, and a page of 200 followers $0.00033. Each step pays for at most 150 calls.
- SubQ Snap: $0.04 for a million tokens read. A post is sorted once.
- SubQ Savant: $0.10 for a million tokens read, and $0.50 for a million written, its thinking included. A run asks it twice.
- Reading profiles through Log costs nothing.

## What it can miss

- SubQ Snap can be wrong about somebody, above all when their bio is empty or only a link. Look through `list --bad` too.
- A search brings back about 20 posts.
- A run reads at most 40 profiles, one after the other, and takes about 10 minutes. The others wait for the next run. Log
  lets one call at a time onto your X session. When another program holds it for a minute, the reading stops there.
- `list --affiliates` finds nobody yet: Log does not say which organization an account is linked to.
