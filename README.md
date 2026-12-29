# CyberGTM

Finds founders on X who are dealing with an attack on their own company right now, so you can offer them help.

**Written in [Blood](package.blood). Built on [Log](https://github.com/matthewdonsemail-lab/log), treg and SubQ.**

## How it works

```mermaid
flowchart LR
  A[Search X<br/>for attack terms] --> B[SubQ picks founders<br/>whose own business was hit]
  B --> C[SubQ Savant writes new searches<br/>in the words those founders use]
  C --> A
  B --> D[Count the followers<br/>they share with you]
  D --> E[Ranked list, with reasons]
```

1. **Search.** The searches in `searches.txt` run on X.
2. **Pick.** SubQ reads each post and its writer's profile, and keeps founders whose own company, site or app was attacked.
3. **Look alike.** Savant reads the good posts and writes new searches from how those founders word it. Better use of X's search operators here is still being tested.
4. **Rank.** People you follow, people who follow you and shared followers count for more. So do recent attacks.

Your own verdict on a person always wins over SubQ's.

## What each part does

| Part | Job |
|---|---|
| Blood (`src/`) | The program: database, steps, ranking pool, drafts and tests |
| [Log](https://github.com/matthewdonsemail-lab/log) | Your X session: reads profiles, one at a time, and stops when X refuses |
| treg | The data calls: X search and follower lists |
| SubQ | Sorts posts and people, writes new searches and ranks the result |
| TypeScript (`bridge/`) | The small bridge from Blood to Log, treg and SubQ |

## Commands

| Command | What it does |
|---|---|
| `cybergtm find` | Runs all the steps and prints the ranked list |
| `cybergtm list` | Shows the list again. `list --bad` shows who was turned down |
| `cybergtm judge <handle> good` or `bad` | Your own verdict on somebody |
| `cybergtm circle` | Reads who follows you and whom you follow |
| `cybergtm brief <post id>` | One post, next to replies of yours that suit it |
| `cybergtm draft <post id> "<words>"` | Checks a reply against your voice and keeps it as a draft |

## Setup

You need Blood, Bun, and Log set up with your own X account, treg and SubQ. Log keeps the keys, so none belong in this repo. Put your X handle in `src/main.blood`, where it says `your_handle`.

What it finds stays on your computer in `data/`, which Git ignores.
