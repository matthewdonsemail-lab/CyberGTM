---
title: "How to run CyberGTM"
tags: [cybergtm, setup, guide]
status: active
created: 2026-12-29
---

# How to run CyberGTM

From an empty Windows PC to a ranked list of founders, and then to a reply. Steps 1 to 3 are done once.

## 1. Install what it needs

| What | Where to get it | Check that it works |
|---|---|---|
| PowerShell 7 | `winget install Microsoft.PowerShell` | `pwsh --version` |
| Bun | [bun.sh](https://bun.sh) | `bun --version` |
| Clang 16 or newer | `winget install LLVM.LLVM` | `& "$env:ProgramFiles\LLVM\bin\clang.exe" --version` |
| Visual Studio Build Tools, with "Desktop development with C++" | [Microsoft](https://visualstudio.microsoft.com/downloads/) | Step 3 |
| Blood 0.0.26 | [Blood on Windows](https://github.com/anomalyco/blood/blob/HEAD/docs/windows-bootstrap.md#install-it) | Step 3 |
| Log | [Log's install guide](https://github.com/matthewdonsemail-lab/log/blob/main/docs/install.md) | `log --help` |
| treg | [treg.to](https://treg.to) | `treg balance` |

Put Log and CyberGTM next to each other, in folders named `log` and `CyberGTM`:

```powershell
git clone https://github.com/matthewdonsemail-lab/log.git
```

```powershell
git clone https://github.com/matthewdonsemail-lab/CyberGTM.git
```

Then, in the `log` folder:

```powershell
bun install
```

```powershell
bun link
```

## 2. Sign in

Every key stays with Log or treg. None goes in this folder.

1. **X.** Log asks for the session of your X account and checks it with X.
   [Where to find it](https://github.com/matthewdonsemail-lab/log/blob/main/docs/accounts.md#2-sign-it-in).

   ```powershell
   log twitter cookies save --account your_x_handle
   ```

   ```powershell
   log twitter session check --account your_x_handle
   ```

   The second one must say `loggedIn`.

2. **SubQ.** One key serves both SubQ Snap and SubQ Savant.

   ```powershell
   log credentials save --provider subq
   ```

3. **treg.** Sign in, and look at the balance. A run used about $0.05 to $0.15.

   ```powershell
   treg login
   ```

   ```powershell
   treg balance
   ```

## 3. Build it

In the `CyberGTM` folder:

```powershell
bun install
```

```powershell
Copy-Item settings.example.json settings.json
```

```powershell
.\scripts\blood.ps1 build -o cybergtm.exe
```

The last one ends with `ok: built`. Now open `settings.json`:

| Setting | What to put there |
|---|---|
| `account` | Your X handle without the @, the same as in step 2 |
| `seed_post` | The id of a post by somebody you would like to reach: the number at the end of its link. SubQ Savant learns from it. May stay empty |
| `tweets` | A file with tweets you wrote, for step 5. The finder works without it |

## 4. Find people

```powershell
.\cybergtm.exe find
```

This takes 5 to 15 minutes. It prints how far it is, and ends with the ranked list. Run one at a time, and leave an hour
between two runs: X limits how many profiles your account may read.

What you see, in this order:

1. `386 posts came back from 13 searches, 62 of them new`: the searches in `searches.txt` and the earlier ones that did best.
2. `20 of 20 profiles read, 41 still waiting`: the rest are read in the next run.
3. `SubQ Savant wrote 30 new searches, and SubQ Snap picked 10`, with the ten below it.
4. The same steps for what those ten found, and then the list.

To see the list again without searching:

```powershell
.\cybergtm.exe list
```

Say who is right and who is wrong. SubQ Snap learns from it and looks at everybody again:

```powershell
.\cybergtm.exe judge ada_example good
```

```powershell
.\cybergtm.exe judge bob_example bad
```

`.\cybergtm.exe list --bad` shows everybody who was turned down. Look there for people it got wrong.

## 5. Reply

A post id is the number at the end of the link in the list.

1. **Load your own tweets**, once. `tweets` in `settings.json` names a JSON file like this one, with tweets only you wrote:

   ```json
   [{ "id": "1", "date": "2026-12-01", "kind": "reply", "views": 100, "likes": 3, "score": 3.0, "text": "What you wrote", "url": "https://example.com/1" }]
   ```

   `kind` is `reply` for replies: only those are shown as examples. `score` puts the best first, for example the likes.

   ```powershell
   .\cybergtm.exe corpus
   ```

2. **See the post next to replies of yours that suit it:**

   ```powershell
   .\cybergtm.exe brief 1234567890
   ```

3. **Write the reply.** Log checks that it sounds like you. Below the score it needs, it is refused: write it again.

   ```powershell
   .\cybergtm.exe draft 1234567890 "your words"
   ```

4. **Approve it by name:**

   ```powershell
   .\cybergtm.exe approve 1234567890 --by yourname
   ```

5. **Look at the plan.** This sends nothing:

   ```powershell
   .\cybergtm.exe send --by yourname
   ```

6. **Send.** This posts on X from your account. Leave the window open until the last reply is out:

   ```powershell
   .\cybergtm.exe send --by yourname --live
   ```

7. **See who answered:**

   ```powershell
   .\cybergtm.exe watch
   ```

## When something goes wrong

| What it says | What to do |
|---|---|
| `Copy settings.example.json to settings.json and fill it in first.` | Step 3 |
| `Blood was not found`, or Clang, the C++ library or the Windows SDK | Install it, step 1 |
| `log stopped reading profiles: rateLimited` | X's limit. Wait an hour, then run `decide`: it goes on without searching again |
| `log stopped reading profiles: governorBlocked` | Log pauses after a refusal from X, and says for how long. Wait, then run `decide` |
| `log's X session was busy with another call for a minute` | Another program is using your X account through Log. Run `decide` later |
| `Another cybergtm command has the database. Run this again when it ends.` | Only one command runs at a time. Let `find` finish |
| `providerOutOfCredit`, or treg refuses a call | Top up SubQ, or run `treg topup` |
| `treg: could not reach https://treg.to` | The run goes on without that part. The next `find` does it again |
| `0 good fits` | Run `find` again later, or widen `searches.txt` |

## Change what it looks for

- **Searches:** one on each line in `searches.txt`. End them with `(we OR our OR my)`. An exact ending such as
  `("our app" OR "my app")` finds almost nobody. [What was measured](../plans/WORKFLOW.md#searches-for-more-people).
- **What counts as a good fit:** `QUESTIONS` in `bridge/subq.ts`. SubQ Snap reads those words.
- **How many profiles in a run:** `MOST_PROFILES` in `src/main.blood`, used twice in a run. Build again after a change.

Test before you commit:

```powershell
.\scripts\blood.ps1 test
```

## Get a newer version

```powershell
git pull
```

```powershell
.\scripts\blood.ps1 build -o cybergtm.exe
```

Your people and drafts stay in `data/`, and the database updates itself.
