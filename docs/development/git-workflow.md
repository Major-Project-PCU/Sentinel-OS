# Git workflow

How the team shares code without overwriting each other. If you have never used Git, read the short primer first.

## Git in five sentences

- A **repository** (repo) is the project folder plus its full history.
- A **commit** is a saved snapshot with a message.
- A **branch** is a separate line of commits, so you can work without touching anyone else's code.
- A **pull request** (PR) asks the team to merge your branch into another.
- **Remote** (`origin`) is the copy on GitHub. **Local** is the copy on your PC.

## Branches

```
main            Stable, installable versions only
  `-- develop   Where finished work is combined
        |-- feature/frontend          Ankit: interface and design
        |-- feature/system-core       Aditya: Rust and Windows layer
        |-- feature/security-engine   Gauri: detection and scoring
        `-- feature/ai-database       Anuj: SQLite and the local AI
```

Rules:

1. **Never commit unfinished work to `main`.**
2. Work on your own feature branch.
3. Feature branches merge into `develop` through a pull request.
4. `develop` merges into `main` only when it is stable.

## Everyday commands

Run from the project root.

| Goal | Command |
|---|---|
| See what changed | `git status` |
| See the exact changes | `git diff` |
| Switch branch | `git checkout feature/system-core` |
| Get the latest from GitHub | `git fetch` then `git pull` |
| Stage specific files | `git add src/pages/NetworkMonitor.tsx` |
| Commit | `git commit -m "feat: add network monitor page"` |
| Push your branch | `git push -u origin feature/system-core` |
| See history | `git log --oneline -10` |

Prefer `git add <file>` over `git add .`. Adding everything can sweep in files you did not mean to share, such as a `.env` file with a secret.

## A normal day

```powershell
git checkout feature/system-core
git pull
# ... work, test ...
git status
git add src-tauri/src/network src/pages/NetworkMonitor.tsx
git commit -m "feat: add network connection monitor"
git push -u origin feature/system-core
```

Then open a pull request on GitHub from your branch into `develop`.

## Commit messages

Format: `type: short summary in lowercase`.

| Type | Use for | Example |
|---|---|---|
| `feat` | A new capability | `feat: add process monitoring` |
| `fix` | A bug fix | `fix: handle unavailable process metadata` |
| `test` | Tests only | `test: add connection filter tests` |
| `docs` | Documentation only | `docs: document the IPC commands` |
| `refactor` | Restructure, same behaviour | `refactor: split system module` |
| `chore` | Tooling and config | `chore: remove unused opener plugin` |

Explain **why** in the body when it is not obvious.

## Pull requests

A good PR:

- Does one thing.
- Says what changed and how you tested it.
- Passes the full check (see [Adding a feature](adding-a-feature.md#before-you-commit)).
- Includes screenshots for interface changes.

Someone other than the author reviews it before merging.

## Keeping your branch up to date

If `develop` moved on while you worked:

```powershell
git fetch
git merge origin/develop
```

Git may report a **conflict**, meaning two people edited the same lines. Open the marked files, choose the correct lines, remove the `<<<<<<<`, `=======` and `>>>>>>>` markers, then:

```powershell
git add <the files you fixed>
git commit
```

If you are unsure, ask before choosing. Do not delete the other person's work to make the conflict go away.

## Things you should not do

| Do not | Why |
|---|---|
| `git push --force` | Can erase teammates' commits. |
| `git reset --hard` or `git clean -fd` without checking | Permanently discards uncommitted work. |
| `git commit --no-verify` | Skips safety checks. |
| Commit `node_modules`, `dist` or `src-tauri/target` | Huge generated folders. They are ignored already. |
| Commit passwords, tokens or keys | Git history keeps them forever. |
| Delete the `.git` folder | That is the whole history. |

If you commit a secret by mistake, tell the team immediately. The secret must be treated as leaked and replaced.
