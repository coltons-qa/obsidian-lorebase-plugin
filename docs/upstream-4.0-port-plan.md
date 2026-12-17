# Porting upstream 4.0.1 features into the personal fork

Planning doc for bringing selected features from upstream Lorebase 4.0.1 into Colton's personal fork. Written so a fresh Claude session can pick up any task without the original conversation.

Last updated: 2026-12-17.

## How to use this doc

1. Find the first phase that still has unchecked tasks.
2. Pick a task whose owner is you. **Claude** tasks are coding. **Colton** tasks are hands-on exploring. **Both** tasks are conversations: Claude prepares the facts, Colton makes the call, and the decision gets written back into this doc.
3. When a task is done, check it off here and add a line under it saying what was decided or what changed (commit hash for code).
4. A Claude task that starts with "Implement decisions from" can't begin until its discussion task has a written decision.

## Background

### The two codebases

- **The fork:** this repo, branch `personal`. Remote `origin` is coltons-qa/obsidian-lorebase-plugin.
- **Upstream:** remote `upstream`, Murchi1k/obsidian-lorebase-plugin. Tags `4.0.0` and `4.0.1`.
- **Merge base:** `79fe82a`, upstream's 3.0.1 release.
- **Divergence:** the fork is 113 commits ahead and 62 behind. A trial merge produced 57 conflicted files and 291 conflict blocks, worst in `src/main.ts`, `IntegrationService.ts`, `EditModal.ts`, `VideoEditModal.ts` and `GameService.ts`.

### The approach we chose

We do **not** merge upstream. We start from the fork and port the 4.0.1 features Colton wants, by hand, one at a time. The reason is that Colton is keeping two things upstream doesn't have:

- **Kebab-case frontmatter keys:** for example `user-rating`, `integration-id`, `hltb-main`. Upstream 4.0.1 still writes snake_case and camelCase keys such as `userRating` and `integration_id`.
- **The field registry:** `src/fields/registry.ts` and `src/fields/frontmatterIO.ts`. Every field the fork reads or writes goes through it. Upstream has a different system (`libraryFieldCatalog.ts`, `templateFieldAliases.ts`, `TemplateFieldsEditor.ts`).

So every port has to be translated: any new note field must be added to the registry with a kebab-case key, and nothing may write upstream's key names into notes.

### Rules for every coding task

- **Branch:** create a branch off `personal` for each task (for example `port/partial-dates`). Commit or open a PR only when Colton asks.
- **Reading upstream code:** each feature in 4.0.0 is one upstream commit (table below). Use `git show <hash>` to see the change and `git show 4.0.1:<path>` to read a file as released. Don't cherry-pick: the commits sit on top of 3.0.1 code the fork has since rewritten, so adapt the change instead.
- **Checks before calling a task done:** `npm run typecheck` and `npm test`. Port upstream's tests for the feature where they apply, renamed to the fork's keys.
- **Deploying:** `npm run deploy` builds and copies the plugin into the folder named in `.deploy-target`, which is Colton's real iCloud vault ("My Brain"). Don't deploy unless Colton asks. To try a build safely, copy `main.js`, `manifest.json` and `styles.css` into the test vault's plugin folder instead.
- **Secrets:** the real vault's `data.json` holds API keys (`steamSync.apiKey`, provider `apiKey` and `clientSecret` values). Never print them or copy them anywhere outside the vault.

### The test vault

- **Path:** `/Users/colton/Documents/Lorebase 4.0 Test`.
- **What it is:** a separate vault with upstream 4.0.1 installed and copies of the 405 notes from the real vault's `Library/` folder, converted to 4.0.1's key names. The real vault was not changed.
- **What it's for:** Colton explores 4.0.1's features there before deciding what to port. It runs upstream's code, not the fork.
- **Conversion script:** `/private/tmp/claude-501/s/844313763943/scratchpad/convert.py`. It lives in a temporary folder and may be gone; it's only needed to rebuild the test vault from scratch.

### Upstream commits for each feature

All dated 2026-11-26. Line counts leave out the built bundle and translations.

| Feature | Commit | Size |
|---|---|---|
| Partial dates | `9e8d8c0` | 7 files, +362 / −19 |
| Card scroll jumps fix | `93849c5` | 18 files, +1436 / −166 |
| Provider request fixes | `7769ff9` | 27 files, +2032 / −468 |
| Preserve title part edits | `b5fb83c` | 20 files, +2715 / −382 |
| Credential store (added within "Reorganize settings") | `7823056` | large; port only `src/services/CredentialStore.ts` and its wiring |
| Guard Secret Storage | `d1e466b` | 1 file |
| Network handling (timeouts, cancellation) | `cac7f8d` | 21 files, +131 / −80 |
| Guard Obsidian APIs | `37a9652` | 11 files, +71 / −35 |
| Window timers | `d853f21` | 4 files |
| Pop-out timers | `ad42b8d` | 8 files |
| Async button errors | `c872a7d` | 12 files, +63 / −34 |
| Safer editor rendering | `06f3128` | 6 files |
| Obsidian DOM helpers | `b2e05d1` | 26 files |
| CSS compatibility | `00fdc06` | 14 files |
| UI style cleanup | `fe0b913` | 47 files |
| Tighter data types | `89262d8` | 37 files |
| Settings refresh fix | `6db64d3` | 3 files |
| Community scores | `42c0987` | 3 files, +124 / −51 |
| Steam imports | `f8204bc` | 13 files, +1321 / −805 |
| PlayStation trophies | `c6dd790` | 24 files, +1955 |
| Catalog providers (Open Library, Comic Vine and others) | `c7666a9` | 14 files, +1014 |
| Cast filmographies | `9fb0d60` | 11 files, +1131 |
| Episode tracking | `3e338aa` | 15 files, +1314 |
| Title priority | `3206de8` | 7 files, +177 |
| Bookshelf view | `4d87286` | 3 files, +217 |
| Custom groups | `92e92aa` | 11 files, +1690 |
| Release calendar | `dd1af02` | 19 files, +1878 |
| Editors | `28dff6a` | see commit |
| Single add flow | `ed0198f` | see commit |
| Card layout previews | `cf7b2bb` | see commit |
| Statistics | `0b060ce` | see commit |
| Settings reorganization | `7823056` | see commit |
| Search and filters | `4264573` | see commit |

## Colton's triage

Sorted on the triage page (https://claude.ai/artifact/YPPm422TCoi25XCyYVACPV). Colton's notes are quoted as written.

### For sure

- **Partial dates:** enter only a year, or a year and month, or mark a date unknown.
- **General fixes:** Colton's notes:
  - Provider request fixes: "I think we'll need to get even more granular with these and decide if/how to implement them. Obviously i don't need anilist fix since I'm not using it anyway, but others we'll want to make calls on."
  - Restored manga covers: drop ("don't use manga").
  - Card scroll fix: "I want".
  - Preserve title part edits: "let's chat more on this one".
  - Games library showing other types: already fixed in the fork.
- **Platform safety work:** Colton's notes:
  - API keys in Secret Storage: fix.
  - Timeouts and cancellations: discuss.
  - Obsidian API checks: fix.
  - Timers: discuss.
  - Async button errors: fix.
  - Safer rendering: discuss.
  - Mostly for review (DOM helpers, CSS compatibility, UI style cleanup, tighter types): discuss.
  - Deezer IDs and iOS release notes: drop.

### Nice to have

- **More catalog providers:** "open library - probably add. comic vine - probably add, but we'll do this alongside my plan to convert manga into comics in general. vndb - drop. kitsu - drop. music sources - drop."
- **Community scores:** "let's talk about how this differs from what I have".
- **Better Steam imports:** "let's discuss".
- **Cast filmographies:** "I do like the idea of being able to add a new library item directly from the cast page. Let's discuss this more".
- **Editors, single add flow, card layout previews, statistics, reorganized settings, refined search:** "Let's discuss after i explore in the test vault".
- **Episode tracking:** moved here from Don't care, no note.
- **Title priority:** moved here from Don't care, no note.
- **Bookshelf view, release calendar, custom groups, PlayStation trophies:** no note.

### Don't care (not porting)

Alternate titles, posters and trailers gallery, similar titles, template wikilinks, game progress, repeat sessions, reading cycles, discovery notes, custom rating scales, custom statuses, Trakt sync, AniList sync, import tagged notes, Kitsu, particle effects, release highlights, Chinese localization. Also dropped from other items: VNDB, music sources, Deezer, manga cover fixes, the AniList provider fix.

## Phases

Phases run in order. Within a phase, tasks with different owners can run at the same time: Colton's exploring in Phase 1 doesn't block Claude's coding in Phase 2.

### Phase 1: Explore 4.0.1 in the test vault

Owner: **Colton**. Can start now, alongside Phase 2.

- [ ] **Explore the redesigned editors.** Open several notes of each type and use the new editor layout. Try it on a phone too if possible (General, Personal and More tabs). Note what you'd want in the fork's editors.
- [ ] **Explore the single add flow.** Add → search, manual and import tabs.
- [ ] **Explore card layout previews.** Settings → Cards; drag elements, change description lines and grid size.
- [ ] **Explore statistics.** The new dashboard; rearrange and resize blocks.
- [ ] **Explore reorganized settings.** Including the template editor's property renaming and note preview.
- [ ] **Explore search and filters.** Filter conditions, sorting, grouping, saved views, typing an author or developer to filter.
- [ ] **Look at the no-note Nice to have items:** bookshelf view, release calendar, custom groups, episode tracking, title priority. PlayStation trophies needs a PSN account connected in desktop Obsidian. Decide for each: port, drop, or discuss.
- [ ] **Jot down impressions** next to each item in this doc, or on the triage page, before the Phase 5 discussion.

### Phase 2: Clear-cut fixes

Owner: **Claude**. Each task is its own branch. Suggested order is top to bottom.

- [ ] **Move API keys to Secret Storage.**
  - Port `src/services/CredentialStore.ts` (from `4.0.1`) and the guard in `d1e466b`.
  - Wire it into the fork's settings load and save in `src/main.ts`, so `data.json` keeps only `credentialRefs` and the real values live in Obsidian's Secret Storage.
  - Credential paths for the fork: `steamSync.apiKey` plus `integrations.providers.<id>.apiKey` and `.clientSecret`. Drop upstream's AniList, Trakt and Last.fm paths, which the fork doesn't have.
  - Behavior to keep: on Obsidian older than 1.11.4, keys stay in `data.json` as before. Existing plain-text keys migrate on the next save.
  - Secret Storage is per device, so keys may need to be re-entered on other devices (for example iOS) after migration. Colton is fine with that: he plans to rotate all keys after the port and re-enter them everywhere. Make sure an empty key on a device fails with a clear message rather than silently.
  - Port `tests/credentialStore.test.ts`.
- [ ] **Guard Obsidian API calls.** Port `37a9652`: check that a newer Obsidian API exists before using it. Skip the PlayStation and Trakt parts.
- [ ] **Catch async button errors.** Port `c872a7d`: add `src/utils/actionHandler.ts` and use it on settings buttons that run async work. Apply it to the fork's own settings sections, which differ from upstream's.
- [ ] **Fix card scroll jumps.** Port `93849c5`: the virtual grid rewrite plus `SmoothScroll`, `VirtualCardCache`, `cardReflow`, `BackToTop`, `preserveScroll` and the dropdown lifecycle, with their tests. The fork barely changed `src/views/library/VirtualGrid.ts`, so this should port cleanly. `cac7f8d` later touches `VirtualGrid.ts` too; check that diff while you're here.
- [ ] **Add partial dates.** Port `9e8d8c0`: `src/utils/personalDates.ts`, the date picker and completion date modal changes, CSS and tests. Make sure every date field that can hold a partial value is declared in the field registry, and that sorting and the stats window handle year-only and year-month values. Confirm with Colton how an unknown date should be written to frontmatter before writing that part.

### Phase 3: Discussion round one

Owner: **Both**. Claude prepares a short brief for each topic (what upstream changed, how the fork does it today, effort, risk) by reading the commits listed. Colton decides. Write each decision under its task.

- [ ] **Provider request fixes (`7769ff9`).** Break the commit into one item per provider and per shared change: HowLongToBeat (includes the 404 fix), IGDB, OMDb, TVmaze, RAWG, Hardcover, Google Books, Shikimori, shared rate limiting, `enrichment.ts`, `syncSource.ts`. Skip AniList. Note that `IntegrationService.ts` changed about 1,100 lines upstream and is one of the fork's most changed files too.
- [ ] **Preserve title part edits (`b5fb83c`).** Keeps manual edits to TV seasons when refreshing from the source. Upstream built it on its new `TitlePartEditor`; the fork stores seasons in `season-data`. Decide whether to port the behavior without the new editor.
- [ ] **Timeouts and cancellation (`cac7f8d`).** `requestDeadline.ts`, `src/utils/timers.ts`, and abort handling across services.
- [ ] **Timers (`d853f21`, `ad42b8d`).** Window-scoped timers so things work when the library is in a pop-out window. Does Colton use pop-out windows?
- [ ] **Safer rendering (`06f3128`).** Mostly a pop-out window fix; neither codebase uses `innerHTML`.
- [ ] **Mostly-for-review items (`b2e05d1`, `00fdc06`, `fe0b913`, `89262d8`).** Decide whether any are worth adopting as best practice, or skip them all.
- [ ] **Community scores (`42c0987`).** The fork already stores `community-rating`, `community-votes` and `community-rating-provider`. Show what 4.0 adds (mainly the card badge) and how it differs.
- [ ] **Steam imports (`f8204bc`).** The fork already splits library and wishlist, tags new games with `new`, and has its own Steam Sync. 4.0 adds a sync screen inside the Add window, progress with pause and cancel, and per-game playtime and achievement refresh. Decide which parts.
- [ ] **Cast filmographies (`9fb0d60`).** Colton likes adding a library item straight from a cast member's page. Options: port the profile and filmography view, or a lighter version (a TMDB link, or a filmography list with an Add button).
- [ ] **Open Library (`c7666a9`).** Probably add. Confirm which book fields it fills and how it fits next to the fork's existing book providers.

### Phase 4: Implement round one decisions

Owner: **Claude**.

- [ ] **Implement decisions from Phase 3.** One branch per decision that came out as "port". Same rules as Phase 2.

### Phase 5: Discussion round two

Owner: **Both**. Needs Phase 1 done.

- [ ] **Editors (`28dff6a`).** Collides most with the fork's shared editor refactors (`EditModal.ts`, `VideoEditModal.ts`). Likely a redesign in the fork's own code rather than a port.
- [ ] **Single add flow (`ed0198f`).**
- [ ] **Card layout previews (`cf7b2bb`).**
- [ ] **Statistics (`0b060ce`).** Much of it reads 4.0's new fields; list which ones the fork has.
- [ ] **Reorganized settings (`7823056`).** Overlaps with the settings the fork's field registry generates.
- [ ] **Search and filters (`4264573`).**
- [ ] **Episode tracking (`3e338aa`).** Per-episode checkmarks versus the fork's per-season counter. Upstream keeps the counter as an option.
- [ ] **Title priority (`3206de8`).** Small change; would need a registry field such as `priority`.
- [ ] **Bookshelf view, release calendar, custom groups, PlayStation trophies.** Go or no-go on each, from Colton's exploring.

### Phase 6: Implement round two decisions

Owner: **Claude**.

- [ ] **Implement decisions from Phase 5.** Larger features (editors, add flow, statistics, settings) may each need their own plan before coding.

### Parked

- **Comic Vine:** Colton wants to add it together with his separate plan to turn manga into a general comics type. Plan both together when that work starts. Owner: **Both**.

## Decision log

Add one line per decision: date, item, decision, who.
