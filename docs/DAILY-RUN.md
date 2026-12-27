# Daily desk run

The daily run is an **OpenCode agent**, not a cron script that writes copy with a
template. The scheduler starts OpenCode, selects the `i80-daily` agent, and that
agent runs the reporting workflow in `AGENT.md`.

| Piece | Value |
| --- | --- |
| Agent | `i80-daily` (`.opencode/agents/i80-daily.md`) |
| Model | `opencode-go/deepseek-v4.1-flash#high` (`opencode run` ignores the agent file's model, so the scripts pass `--model`) |
| Schedule | **launchd on this Mac at 5:30 a.m. America/Chicago** (GitHub Actions is a manual fallback) |
| Runner | `scripts/daily-run.sh` |
| macOS job | `~/Library/LaunchAgents/com.i80things.daily.plist` |
| Logs | `.cache/daily-desk/YYYY-MM-DD.log` and `launchd.log` |
| Lock | `.cache/daily-desk.lock` (one run at a time) |

## Install

Prerequisites:

- OpenCode is installed and authenticated with access to OpenCode Go:
  ```bash
  opencode auth list
  ```
- Node 22 is available at `~/.nvm/versions/node/v22.22.3/bin` (edit the PATH in
  `scripts/daily-run.sh` and the plist if your Node path differs).
- The repo has push access to `GrantWass/i80things`.

Install the launchd job:

```bash
npm run daily:install
```

This creates the plist and bootstraps it. It does **not** run immediately.

Then do the two one-time steps that make a background job actually work on
macOS:

```bash
# Wake the Mac ten minutes before the run.
sudo pmset repeat wakeorpoweron MTWRFSU 05:20:00
```

And grant **Full Disk Access** to `/bin/bash`
(System Settings → Privacy & Security → Full Disk Access → + → ⌘⇧G). Without
it, launchd cannot read a repo under `~/Documents` and the run dies with
`Operation not permitted` — the job looks installed but produces nothing.
Moving the checkout out of `~/Documents` also avoids this.

The Mac is configured not to sleep, so the job does not wrap itself in
`caffeinate`. If that changes, add `/usr/bin/caffeinate -i` to
`ProgramArguments` (and grant it Full Disk Access too).

Verify the job can reach the repo without publishing anything:

```bash
touch .cache/daily-desk/dry-run
launchctl kickstart -k gui/$(id -u)/com.i80things.daily
sleep 5
tail -5 .cache/daily-desk/launchd.log     # expect "DRY RUN: would execute"
rm .cache/daily-desk/dry-run
```

The `dry-run` marker only affects the next kickstart; the 5:30 run is normal.

Why local: the desk is idempotent by content (`scripts/desk-due.mjs` skips a run
when a non-draft story dated today already exists), so a late or repeated
trigger is harmless. GitHub's `schedule` trigger drifted by hours, and the old
clock guard then skipped every run for a week.

## Run manually

```bash
npm run daily
```

Dry run — print the OpenCode command without calling the model:

```bash
DAILY_RUN_DRY=1 npm run daily
```

Draft mode — write stories as `draft: true`, do not commit or push, and leave
the files for review:

```bash
DAILY_RUN_DRAFT=1 npm run daily
```

Focus a run on a specific assignment — useful for filling city hubs or testing:

```bash
DAILY_RUN_DRAFT=1 DAILY_RUN_FOCUS="Write a reported local story for a corridor town that needs coverage, and check every exit number against NDOT before publishing." npm run daily
```

Draft mode selects the separate `i80-daily-draft` agent, whose permissions deny
`git commit` and `git push`. The scheduled job uses **publish mode** by default.
Use draft mode when you want to review a story before it reaches Vercel.

Run from OpenCode's TUI instead:

```text
/daily
```

Or directly:

```bash
opencode run --agent i80-daily \
  --model opencode-go/deepseek-v4.1-flash#high \
  --auto \
  "Run the I-80 Things daily desk for today."
```

## What the runner does

1. Creates a lock so two runs cannot overlap.
2. Pulls the latest `main` if possible.
3. Sweeps the source feeds (`npm run sources -- --hours=24`) and saves the 511
   JSON as preflight context.
4. Starts `opencode run` with the `i80-daily` agent.
5. The agent checks `npm run log` and `npm run cities:coverage`, verifies primary
   sources, writes 1–2 stories, chooses subject-matched images, adds captions
   and credits, runs `npm run images:audit` and `npm run factcheck -- --publish`,
   validates and builds, then runs the read-only `npm run review -- --slug`
   second pass. A `VERDICT: BLOCK` is fixed and re-reviewed before publishing.
6. In publish mode it commits and pushes, then verifies the live article, the
   Instagram JPEG and the city hub. In draft mode it leaves publish-ready
   `draft: true` files and does not commit.
7. After a publish-mode run, it posts the day's lead story to Instagram and the
   Facebook Page (`scripts/social-daily.mjs`). Draft mode never posts.
8. If there is no verified story, the agent skips publishing and reports why.

The agent does **not** make code changes during a news run. It reports a broken
build instead of refactoring.

## Social posting

The runner posts **one story per day** — the newest story whose `date` is today
in America/Chicago — to both platforms. The step:

- waits up to 10 minutes for the Vercel deploy, so the social image URL resolves;
- checks the last 25 posts on each platform and skips a platform when the title
  is already there, so reruns do not duplicate;
- uses `Full story → link in bio` because `/instagram` resolves to the newest
  story;
- skips a platform whose credentials are missing, and exits non-zero only when a
  post actually fails.

Disable it for one run:

```bash
DAILY_SOCIAL=0 npm run daily
```

Post manually, or backfill a specific story:

```bash
npm run social:daily                          # dry run for today
npm run social:daily -- --slug <slug>         # dry run for one story
npm run social:daily -- --slug <slug> --publish
npm run social:daily -- --date 2026-11-06 --publish
npm run social:daily -- --date 2026-11-06 --all --publish  # every story that day
```

Posting goes through the shared `crosspost` command, which holds the Meta login
on this Mac (`studio/posting/README.md`). It needs `NEXT_PUBLIC_SITE_URL` in
`.env.local`. The GitHub Actions run has no login, so it skips the social step.

## Weekly story review

A separate GitHub Actions workflow (`.github/workflows/story-audit.yml`) runs
Mondays at 8 a.m. Central and opens or updates a **Story review — weekly**
issue when a story is past its review cadence.

Local equivalent:

```bash
npm run stories:audit
npm run stories:audit -- --due
npm run stories:audit -- --markdown
```

Cadence is inferred from the story type: crashes, weather and State Patrol
stories get 14 days; road conditions 30 days; general features 90 days; town
guides and explainers 180 days. A due story is not automatically rewritten.
Confirm the facts against the current primary source, update only what changed,
set `updated`, and add a correction note for substantive changes.

## Logs and troubleshooting

```bash
npm run daily:status
tail -f .cache/daily-desk/$(date +%F).log
tail -f .cache/daily-desk/launchd.log
launchctl print gui/$(id -u)/com.i80things.daily
```

Common failures:

- **`opencode: command not found`** — the PATH in the runner/plist does not
  match the Node install. `which opencode` and update both.
- **`Insufficient account funds` or auth error** — run `opencode auth list` and
  make sure OpenCode Go is active.
- **`Operation not permitted`** — macOS is blocking Documents access for the
  background job. Either grant Full Disk Access to `/bin/bash` (System Settings →
  Privacy & Security → Full Disk Access), move the checkout outside a protected
  folder, or run `npm run daily` from a logged-in terminal. Do not disable SIP.
- **No log file** — `launchd` may not have created it yet; run
  `npm run daily` once manually first.

## Change the time

Edit `StartCalendarInterval` in
`~/Library/LaunchAgents/com.i80things.daily.plist`, then:

```bash
launchctl bootout gui/$(id -u)/com.i80things.daily
launchctl bootstrap gui/$(id -u) ~/Library/LaunchAgents/com.i80things.daily.plist
```

launchd uses the Mac's local clock. If the Mac is not on Central time, either set
the Mac to Central or change the hour in the plist.

## Uninstall

```bash
npm run daily:uninstall
```

## Fallback: GitHub Actions (manual only)

The workflow is `.github/workflows/daily.yml`, triggered by `workflow_dispatch`
only. Use it when the Mac is off or travelling.

It is **free on standard Linux runners because this repository is public**. On a
private repository, GitHub Free includes 2,000 Linux minutes per month.

The workflow:

1. Checks out `main` with `contents: write` and configures a git identity.
2. Installs Node 22 and `npm ci`.
3. Runs the source sweep and 511 preflight into `.cache/daily-desk/`.
4. Uses `anomalyco/opencode/github@latest` with the `i80-daily` agent.
5. Uses `concurrency` so two runs cannot overlap.
6. Opens a GitHub issue if the run fails.

Its `schedule` trigger was removed on 2026-11-13: GitHub delivered the runs
seven to eight hours late, so the `hour == 05` guard skipped them while
reporting success. The desk did not publish for a week. If the workflow is ever
put back on a schedule, the guard must be replaced with a content check (the
launchd job already uses `scripts/desk-due.mjs`).
8. A Vercel Cron at **11:47 UTC** calls `/api/cron/daily`; it dispatches the
   workflow only if no successful or active daily-desk run exists that day.
   This is the fallback for GitHub's best-effort scheduler.

### Vercel Cron fallback setup

Add these Vercel production variables:

- `CRON_SECRET` — a long random string. Vercel Cron sends it as a bearer token.
- `GITHUB_DISPATCH_TOKEN` — fine-grained token with **Actions: write** on
  `GrantWass/i80things`. `GITHUB_TOKEN` is used as a fallback only if it has
  that permission.

`vercel.json` schedules `/api/cron/daily` once daily. The route never writes a
story; it only dispatches the normal GitHub workflow.

### Enable it

1. Add the exported OpenCode credentials as a repository secret:
   ```bash
   opencode auth export | gh secret set OPENCODE_AUTH_JSON -R GrantWass/i80things
   ```
   Use a dedicated key with a spend limit. Do not commit it.
2. **Turn off the Mac job first**, so launchd and GitHub do not both publish:
   ```bash
   npm run daily:uninstall
   ```
3. Enable the schedule:
   ```bash
   gh variable set DAILY_ENABLED --body true -R GrantWass/i80things
   ```
4. Test manually before trusting the cron:
   ```bash
   gh workflow run daily.yml -R GrantWass/i80things
   gh run watch -R GrantWass/i80things
   ```
5. Add the Vercel fallback variables above, then verify the route:
   ```bash
   curl -i -H "Authorization: Bearer $CRON_SECRET" \
     https://i80things.vercel.app/api/cron/daily
   ```
   A `skipped` response means a run already exists; `dispatched` means the
   fallback queued one.

Until `DAILY_ENABLED=true`, scheduled runs are skipped. Manual
`workflow_dispatch` runs still work once the secret is present.

**Security caveat:** this is an agent with shell access and a model credential.
Keep the key in a dedicated secret with a spend limit, do not expose it to
pull-request workflows, and do not add `pull_request` triggers to this workflow.
The local launchd job remains the default until you explicitly switch.
