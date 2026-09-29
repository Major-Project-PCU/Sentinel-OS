# Contributing to SentinelOS

Thanks for helping. This page is the short version. The details live in the docs.

## Before you start

1. Set up your machine: [Development setup](docs/development/setup.md).
2. Learn the layout: [Project structure](docs/development/project-structure.md).
3. Read the [Security model](docs/security/security-model.md). It contains rules that apply to every change.

## Workflow

1. Switch to your feature branch (see the [Git workflow](docs/development/git-workflow.md)). Never commit unfinished work to `main`.
2. Make one focused change.
3. Run the full check:

```powershell
npx tsc --noEmit
npm test
cd src-tauri
cargo test
cargo check
cd ..
```

4. Commit with a clear message: `type: short summary` where type is `feat`, `fix`, `test`, `docs`, `refactor` or `chore`.
5. Push and open a pull request into `develop`. Describe what changed and how you tested it. Add screenshots for interface changes.
6. Someone else reviews and merges.

## Standards

- **Small steps.** Each change leaves the app building and the tests passing.
- **Tests.** New logic gets tests, including odd input.
- **Read-only by default.** Anything that changes the system needs a design discussion, user confirmation and an audit log.
- **No invented data.** Show "Not available" rather than a guess.
- **Careful language.** "Suspicious" is not "malicious". See the [security language](docs/security/security-model.md#security-language).
- **Plain writing.** Short sentences, sentence case, active verbs, no em dashes.
- **Dependencies.** Justify every new one. Never run `npm audit fix --force` blindly.
- **Comments.** Only when the reason is not obvious from the code.
- **Docs.** Update the relevant guide and the [IPC reference](docs/architecture/ipc-reference.md) when behaviour changes.

## Adding a feature

Follow the guided example: [Adding a feature](docs/development/adding-a-feature.md).

## Reporting bugs

Open an issue with:

- What you did, what you expected and what happened.
- The exact error text.
- Your Windows version and how you ran the app.

Do not post screenshots containing private paths, usernames or IP addresses.

For security problems, follow [SECURITY.md](SECURITY.md) instead of opening a public issue.
