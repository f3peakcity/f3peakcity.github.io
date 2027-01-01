# Stats dashboard — metric definitions

How the numbers on <https://f3peakcity.com/stats/> are computed. The pages live in
`static/stats/`; paths here like `assets/js/` and `data/` are inside that folder.
Every page except Who to Q reads the same `data/raw.json` (+ `data/meta.json`,
whose `generated_at` is the footer's "Last refreshed" time, shown in Eastern by `f3FormatRefreshed`) and
aggregate in the browser. `stats-json.yml` in f3peakcity/Slack_Data_Collector
builds it after every ledger export from that repo's per-year
ledger files `data/ledger/master_YYYY.csv` (every year), after checking the
current year against the Master Data sheet's Raw tab. Pages never read the
sheet, which holds only the current year: if `raw.json` is missing or
malformed, the page shows its error state.

## What counts as a post

**This differs by page. It is the single most common source of "that number
looks wrong" reports, so check here first.**

| Page | Counting | Why |
|---|---|---|
| `leaderboard.html` (#112) | One post per PAX per **calendar day**, from AUG 2026 on | A monthly challenge; a day is a day |
| `pax.html`, `pax-detail.html` | One post per **raw record** | Per-PAX totals and averages |
| `pax-detail.html` "#112 by day" calendar | **Same as the leaderboard** (it calls `lbDayPostCredit`) | Explains a PAX's leaderboard number day by day |
| `ao.html` | One record per **AO per day** | Headcount at a location |
| `fng.html` | One record per **raw record** | First-post tracking |
| `who2q.html` | One record per event, **1st F events only** (#204) | Who is available to Q at a workout; 2nd/3rd F events (Dante's Peak QSource) don't count. NeighborUp is kept |

### The last 12 months

Totals, averages and favorites on the landing, AO, PAX, FNG and PAX detail pages,
and first-time Qs on Leadership, cover the **last 12 months: this calendar month
and the 11 before it** (`f3Last12Months` in `data.js`). In January 2027 that is
February 1, 2026 on. Whole months keep totals equal to the month-by-month charts.
Each month the oldest month drops off, so totals step down a little on the 1st.
The page heading shows the start date.

Two exceptions:

- The landing page's **headline number** is every post on record (since January
  2025; attendance before August 2025 is incomplete).
- The **#112 leaderboard** runs by calendar year. See *One year at a time*.

Shorter trailing windows (PC Regulars, last 3 weeks, trajectory, Core PAX, weekly
trend, Q load, FNG follow-ups, Q per posts) set their own range. Load every year
with `f3LoadRawRows()`, pass all rows to those functions, and narrow totals with
`f3Last12Rows(rows, now)`.

### The #112 rule

The challenge is **12 posts plus at least one Peak City Q in a calendar month**.

A calendar day is worth **one post**, however many attendance records it
carries. **Saturdays are the exception**: a Saturday workout plus a qualifying
second AO earns an extra post for each distinct qualifying AO.

Qualifying second-post AOs (`LB_SECOND_POST_SITES` in `assets/js/leaderboard.js`):

- NeighborUp — WWCM was removed from this list when it merged into NeighborUp
  (see [Site-name migrations](#site-name-migrations) below); a `WWCM` row would
  be rewritten before this list is ever checked, so it needs no separate entry.
- Peak City Dads — the name Dads workouts are logged under.
- F3 Dads — *no `Site` rows use this name yet; listed in case a backblast does.*

Two regular AOs on one Saturday morning is still a single post — the second
post must be one of the AOs above.

Q records are counted **per record**, not per day. #112 only asks whether a PAX
led at least one workout in the month, so day-grouping them would change
nothing but the habit-card tooltip.

### One year at a time

The leaderboard scores one season (calendar year) at a time (`lbBuildRows`), so it
rolls over on January 1 with no edit. Streaks start fresh in January. PC Regular
status still reads every year.

A 2027 / 2026 switch picks the season, back to `LB_FIRST_SEASON` (2026). The page
opens on this year, or on last year's final standings until someone has posted
this year (`lbSeasons`). A finished season is scored as of December 31, PC
Regulars included, and ranked by months completed. Slack_Data_Collector's `leaderboard112.py` ports
these rules and its parity test runs this file, so change both together.

### The rule is forward-looking

`LB_DAY_CREDIT_FROM = '2026-08'`. Months before it keep the original
one-post-per-record count, so nobody loses a #112 month they had already
finished under the old counting.

August was chosen as the cutoff because it revokes **zero** completions while
still correcting the month that surfaced the bug. Applying the rule retroactively
across all of 2026 would have stripped five already-earned completions
(Cataracts, Sooey, Iceman, Rooney in JAN; Hitchhiker in JULY).

**If this rule ever changes again, re-run that zero-revocation check before
picking a new cutoff.** Compare completion counts before and after against the
published sheet; the totals should hold.

## Who to Q (`who2q.html`)

The one stats page that doesn't read the Raw sheet tab. It reads
`data/who2q.json`, built daily from Slack_Data_Collector's F3 Nation BigQuery
snapshot by `scripts/who2q_export.py` (the job runs in that repo).
**Full documentation: [`README-who2q.md`](README-who2q.md).**

For each AO it shows:

- **Current Site Qs** with tenure, from the **Site Q roster** tab of the
  [Peak City Q Sheet](https://docs.google.com/spreadsheets/d/13aEBXExY-04Lq8cCtnqIeOhaxSDh0CGuUPY9vrYW8Io/edit?gid=1809974440).
  Site Qs keep that tab current: fill End Date when a term ends and add the
  successor's row.
- **Site Q candidates:** 40%+ attendance there and at least one Q there over
  26 weeks, not a current Site Q anywhere; past Site Qs listed last.
- **Regulars here:** every regular (30%+ over 12 weeks) with days since he last
  Q'd there; a dash (no Q on record: BigQuery starts ~Aug 2025) first, then the
  longest gap.
- **PC Regulars to ask:** PC Regulars from anywhere in the region (same rule as
  the PAX page) who aren't regulars there and haven't Q'd there in 182+ days, or
  ever. Most posts there (26 weeks) first.
- **Who carries the Qs:** every Q there in 26 weeks, by man, most first; regular
  or visitor; headline "25 Qs from 22 men".
- **Overdue for a Q** (no Q there in 60+ days).
- Every list shows its top 15 rows and "Showing 15 of N" (`WHO2Q_MAX_ROWS` in
  `assets/js/who2q.js`); the export writes them in full.

The PC Regular rule is in code (`PC_REGULAR_*` in `scripts/who2q_compute.py`), as
is the 15-row limit. Every other threshold, alias and exception is in
`scripts/who2q_config.json`:
`ao_aliases` and `name_aliases` for spellings, `site_q_user_ids` for two men
with one name (Sputnik), and `visiting_q_windows` for takeovers, whose `keep`
list counts Peak City men who Q'd that week (Santa Maria).

## Potential Cotters (`pax.html`)

A Cotter is a man who comes back after time away. The PAX page's collapsible
**Potential Cotters** list is the regulars we haven't seen lately, so someone
can reach out and welcome them back. Most recently gone first.

- **Was a regular:** 8+ posts **at Peak City AOs** in the 90 days before his last
  post. #downrange and Shield Lock don't count here: men whose posts are mostly
  out of region are usually another region's PAX.
- **Gone quiet:** no post **anywhere** (any AO, #downrange included) in 21+ days.
  A regular who's traveling and posting downrange isn't on the list.
- **Drops off** after about 6 months away (182 days).
- Shows his last date and AO, and his home AO (where he posted most in that
  window) when it differs. Not tied to the PC Regulars toggle.
- Thresholds are the `PAX_COTTER_*` constants in `assets/js/pax.js`.

### Keeping someone off the list

**Currently excluded** (`F3_COTTER_EXCLUDED_LC`):

| Name | Why |
|---|---|
| Hook | Home region isn't Peak City |
| Pet Sounds | Home region isn't Peak City |

For any reason (moved, injured, stepped away on purpose, asked not to be listed):

1. In `assets/js/data.js`, add his name **in lowercase** with a short reason to
   `F3_COTTER_EXCLUDED_LC`:

   ```js
   const F3_COTTER_EXCLUDED_LC = {
     'new name': 'moved to Charlotte, 2026-10',
   };
   ```

2. Bump `?v=` on every stats page (`data.js` is shared; see [Cache busting](#cache-busting)).
3. Run the tests and open a pull request. To put him back, delete the line.

## New Guy Journey (`fng.html`)

Built from attendance alone. Each rate counts only FNGs old enough to have
reached that step, so last week's FNG is never a "no" on the 30-day return.
Only posts **after** the FNG-tagged post count as coming back.

- **Came back within 7 / 30 days**: a post within N days of the FNG post.
- **Established**: 4+ posts (counting the first) within 30 days.
- **Still posting after 60 days**: any post 60+ days after the first.
- **Has Q'd**: a Q on record: the only contribution step the data can see.
- **Last seen** (All FNGs table): for FNGs with 2+ posts, days since their
  most recent post; rust at 21+ days (`FNG_FADED_DAYS`, shared with the
  *came back, then faded* list). One-post FNGs show a dash.
- **Days to / posts before first Q** (All FNGs table, blank until he has
  led): days from the FNG post to his first Q, and how many counted posts
  (the first included) came before it. Takeover Qs (`f3IsVisitingQ`) and
  #downrange / Shield Lock records don't count. The summary under the journey
  shows the share of the page's FNGs (the last 12 months) who have Q'd, and the
  median days and posts to first Q among those who have.
- **Retention by cohort** (`fngCohorts`): one row per month of first post
  (the last 12 months). Checkpoints: *back within
  30 days* (same rule as above), *reached 10+ posts* (the Regular rule), and
  *active in the last 30 days* (latest post, #downrange / Shield Lock excluded).
  Each checkpoint counts only FNGs 30+ days past their first post; a cohort
  with none yet shows "too soon" instead of 0%, and a mixed month's percentage
  uses only its mature men.
- **Follow-ups**: *no second post* (first post 7–60 days ago), *came back,
  then faded* (2–3 posts, none in 21 days, first post within 120 days),
  *ready to Q* (10+ posts, no Q on record, first post in the last 365 days).
  These lists cover every FNG on record; the rest of the page is FNGs whose
  first post was in the last 12 months.

### One FNG count

The headline FNG number on the landing, AO and FNG pages and the Year in Review is
the same: first posts at any Peak City workout, convergences and special events
included, `#downrange` and Shield Lock left out (`f3RegionFngs` in `data.js`).
FNG numbers **by AO** can add up to less, because a convergence isn't an AO.

## Year in Review (`year-in-review.html`)

One finished year (`<main data-year>`), computed by `yrBuild` from `raw.json`, so
late corrections to that year show up. Counts follow the other pages: posts and
PAX as on the PAX page, Qs as on Leadership, FNGs as on FNG Stats, #112 as on the
leaderboard's final standings. *Biggest mornings* counts each man once per day,
because a convergence can be logged under two AOs. `YR_DAY_NOTES` in
`year-in-review.js` names a morning that needs its own words (Jan 8, 2026: the
convergence ruck for Floppy Crust).

For the next year: change `data-year` and the year in the page's text and meta
tags, and the banner on `index.html`.

## PAX detail: give and take (`pax-detail.html`)

"Contribute as much as you take." Two reads per man, region-wide:

- **Since last Q:** whole weeks since his most recent Q, with the date.
  "Never" means no Q on record in any year (records start Jan 2025).
- **Q per posts:** Qs vs posts over the trailing 26 weeks
  (`PAX_DETAIL_BALANCE_WEEKS`), against a goal of 1 Q per 12 posts
  (`PAX_DETAIL_POSTS_PER_Q`). **On track** = `Qs x 12 >= posts`; otherwise
  **Due to Q** (rust). Same benchmark for everyone.
- Counted like Leadership: takeover Qs (`f3IsVisitingQ`) and Q rows at `#downrange` / Shield Lock are excluded from Qs; `#downrange` / Shield Lock rows also drop out of posts, but a takeover post still counts as a post. Not shown on the
  Leadership page (yet).

## PAX detail: #112 by day (`pax-detail.html`)

The calendar for troubleshooting "why am I at 11 posts?" (Slack_Data_Collector#97).

- One cell per day, colored by **credited** #112 posts: no post, posted,
  2+ (a Saturday double-down, "×2"), and a gold ring for a Q. The month's tally
  (posts of `POST_GOAL`, Qs, complete) equals the leaderboard for that PAX.
- Tap, hover or focus a day to list **every** row: Site, Role, Source
  (`SourceFile`: BigQuery / Slack / Manual), and "Counts" or "Not counted:
  <reason>". A red dot marks days with uncounted rows (duplicates, `#downrange`
  copies, a second AO on a weekday). `#downrange` shows as "Downrange";
  the real region and AO aren't in the data (Slack_Data_Collector#96).
- **It reuses `leaderboard.js`**, which pax-detail.html now loads (`lbInit()`
  only runs where `#leaderboard-table` exists). Change credit rules there,
  never in pax-detail.js. `test/pax-detail.test.js` checks every PAX × month in
  `data/raw.json` against `lbMonthlyPostCredit`.
- Opens on the current month, with arrows back to the leaderboard's first season.

## Leadership (`leadership.html`)

Q records at Peak City sites only (`#downrange` and Shield Lock excluded).
Records start Jan 2025, so a "first Q" is the first **on record**.

- **Unique Qs / concentration**: last 90 days; concentration is the share of
  Q-led workouts led by the busiest 20% of Qs.
- **Q'd again in 60 days**: of first-time Qs from the last 12 months who are 60+ days
  past that first Q, the share who led again within 60 days.
- **Pipeline**: PC Regulars → have Q'd → Q'd in 90 days → regular Q (3+ in 90).
- **Ready to Q**: PC Regulars with no Q on record.
- **PC Regulars / All PAX toggle**: PC Regulars counts only regulars' Qs
  and uses PC Regulars as the base; All PAX counts every Q and uses anyone who
  posted in the last 90 days.
- **Q load by AO** (also on the AO cards): share of an AO's last-90-day
  Q-led workouts led by its two busiest Qs. Rust at 50%+, gold at 40%+,
  uncolored under 6 Q-led workouts (`F3_Q_LOAD_*` in `data.js`).

### Not an FNG (mis-tags)

The FNG tag is the Q's guess, so the site derives it on read (`f3DeriveFng` in
`data.js`, run by the one loader every page uses). An FNG tag counts only on a
man's **earliest record in the whole ledger**: the minimum `Date` across all
years and every Site, matched by trimmed, lowercased `Name`. An FNG row dated
later reads as `P`; a same-day FNG row stays FNG. The sheet, ledger and
`raw.json` are not changed.

To fix a mis-tag (a placeholder name, a regular re-tagged), make sure the name
alias exists in Slack_Data_Collector (RUNBOOK, "FNG placeholder names") so the
placeholder joins his real history. Nothing else is needed here.

A man whose real first post was never logged keeps his first *logged* row as
his FNG row; that is the best the data can show.

#### Finding candidates

A likely false FNG is a man whose FNG tag comes **after** earlier posts under
the same name. Don't add those automatically. Check each one first: Blindside
was tagged a week after his first post, and he is a genuine FNG whose tag was
simply late. Fixing the tag at the source (the Slack/BigQuery import, see the
Slack_Data_Collector repo) is better still, when it's possible.

### Takeovers (visiting Qs)

When another region takes over our workouts, their men's Q records are real
posts but not Peak City leadership. `F3_VISITING_Q_WINDOWS` in `data.js`
lists those date ranges; `f3IsVisitingQ` keeps their Qs out of every Q-depth
metric (Leadership page, AO unique Qs, bench strength, Q load). Men whose only
Qs came during a takeover are treated as visitors and kept off the pipeline
and bench. Attendance, PAX totals and #112 still count those posts.

- **2026-09-22 to 2026-09-25**: South Cary (SCary) takeover. Exception
  (`keep`): Santa Maria, a Peak City man whose 9/23 Q at 7th Inning Stretch counts.

A window's `keep` lists Peak City men (lowercase names) who Q'd during it; their
Qs still count. The Who to Q export keeps the same men by user id in
`scripts/who2q_config.json`.

Add a line for each future takeover.

## `#downrange` next to another AO on the same day

Out-of-region workouts are stored as `#downrange`, without the real AO name. The
import used to add that row even when the same workout was already logged under
its AO, so one workout became two posts. It now skips those copies
([Slack_Data_Collector#48][issue], closed October 2026).

If the copy arrives first, a cleanup after each import removes it, and the 2026
leftovers were removed on 2027-01-01 ([Slack_Data_Collector#162][162]). 24
person-days in 2026 still have a `#downrange` row and a row at another AO: 20 before
August and 4 since. A man can really post twice in a day, and copies that couldn't
be proven were left alone. `pax.html`, `pax-detail.html` and the Year in Review
count both rows; the #112 leaderboard counts one post a day from
August 2026 on.

[issue]: https://github.com/f3peakcity/Slack_Data_Collector/issues/48
[162]: https://github.com/f3peakcity/Slack_Data_Collector/issues/162

## Site-name migrations

When a real-world AO renames or merges, older rows can still
carry the old name. Rather than editing history in the sheet, `data.js`'s
`f3CanonicalSite` rewrites known old names to their current one for every
page, right after parsing — so a rename only needs one entry, in one place.

- **WWCM → NeighborUp** — Western Wake Crisis Ministry merged into NeighborUp
  in Aug 2026. The ledger's old rows now say `NeighborUp` too; the entry stays
  so a late `WWCM` row is still read correctly.
- **"Neighbor Up" → NeighborUp** — a hand-typed spelling with a space (one row,
  2026-10-03) that otherwise showed up as a second AO. Also folded in
  `F3_SITE_ALIASES_LC`. Fix the row in the sheet when you can; the alias just
  keeps the pages right in the meantime.

## Special events / CSAUPs

One-off events like `#ohnocho` (Oct 10, 2026), The Odyssey (logged as
`Odyssey` on 2025-11-01, `The Odyssey` on 2026-10-31), PM2HR (`PM2HR (Pilot
Mountain to Hanging Rock)`, 2026-09-19) and the BRR relay teams (`BRR - 6 Pack
No Abs` etc., 2025-09-05/06) are real posts but not AOs. They're listed in
`data.js`: exact spellings in `F3_SPECIAL_EVENT_SITES_LC` (lowercased), and
recurring events whose Site carries a team/edition suffix as whole-word
prefixes in `F3_SPECIAL_EVENT_PREFIXES_LC` (`brr`, `pm2hr`):

- **Attendance:** they count like any workout — #112, PC Regulars, PAX totals,
  Favorite AO inputs, FNG first posts. Same as before.
- **AO charts and cards** (`ao.html`, Popular AO on `pax.html`, Q load on
  `leadership.html`): hidden by default via `f3IsRealAo`. The AO page has an
  **AOs only / + Special events** toggle to show them; colors are assigned with
  them included, so toggling never recolors an AO.
- **PAX detail:** shown, but only for the PAX who went — no 0-post row for
  everyone else.

New event: add its `Site` spelling(s) to `F3_SPECIAL_EVENT_SITES_LC` (or a
prefix to `F3_SPECIAL_EVENT_PREFIXES_LC`) and the data-tip on `ao.html`'s
toggle. CSAUP/Convergence-tagged Peak City events get their Site from the
event name in Slack_Data_Collector (RUNBOOK "Region events"), so add the
new name here when one first appears.

## Other definitions

- **PC Regular** — 26+ posts in the trailing 26 weeks, *or* 3+ posts in the
  trailing 3 weeks. Excludes `#downrange` and Shield Lock.
- **PC Regulars over time** (`pax.html`) — month-end PC Regular count for the
  current year, with the **still-regular rate** (% of last month's regulars
  who are still regular) and new/lost counts. Each month is the same rule run
  *as of* that month end (`f3PcRegularMap(rows, asOf)` ignores posts after
  `asOf`); the current month runs through today. The year comes from today's
  date. It uses every year's rows, so a January window reaches back into the
  prior year. A month is starred `*` and
  footnoted as **partial** when its 26-week window starts before the first
  record (January 2025), so no month from 2026 on is. Not tied
  to the PC Regulars toggle. Logic: `paxRegularTrend` in `pax.js`.
- **Active Streakers** — consecutive months completing #112. During the first
  13 days of a month the count runs through the prior month, so a new month
  does not show everyone at zero.

## Tests

Run from the repo root:

```bash
node static/stats/test/leaderboard.test.js     # #112 counting rules
node static/stats/test/ao.test.js
node static/stats/test/pax.test.js
node static/stats/test/fng.test.js
node static/stats/test/pax-detail.test.js
node static/stats/test/data.test.js
node static/stats/test/who2q.test.js
node static/stats/test/leadership.test.js

# or all at once:
for f in static/stats/test/*.test.js; do node "$f"; done
```

Browser tests need a server and headless Chrome — see the header comment in
`test/browser/ao-daily-chart.test.js`.

`test/fixtures/jockey-aug-2026.csv` holds real published records
and backs the regression test for the August 2026 count.

## Cache busting

Stats pages pin their assets with a `?v=` token. **Bump it on the affected page
whenever its CSS or JS changes**, or returning visitors get a stale asset against
new markup.

Bump it on **every** stats HTML page in one shot (the token lives on the same
lines of all of them), e.g. `perl -0pi -e 's/\?v=OLD/?v=NEW/g' static/stats/*.html`,
with a date token plus a letter (`20261018d`). When several branches are open
at once, bump it **once, last**, or stack the PRs; independent bumps conflict
on every page.

## Design system

Every page links one stylesheet, `assets/css/stats.css` (from a
September 2026 design). No Tabler/Bootstrap. The top half is that design; the
**EXTENSIONS** section holds features kept beyond it (tone scale, AO cards,
habit cards, posting rhythm, sortable headers, status states).

The main Hugo site loads this file too, then adds `static/css/site.css`. When
you change the colors, fonts, header, footer, labels, page heads or `.dash`/`.row`
lists, check a main site page as well.

Rules worth keeping:

- **Three fonts, fixed roles.** Barlow Condensed for numbers and headings,
  Lora for sentences, Open Sans for labels. Every small caps label is `.label`;
  don't add new label sizes.
- **Lines, not boxes.** 4px ink under the page head, 2px ink under section heads,
  1px tan (`--rule`) between items. No card shadows or rounded corners.
- **Spacing.** 24px gutter (`--gutter`), 56px between sections. Two half-width
  sections go in a `.pair`, which stacks on narrow screens.
- **One green per view.** One `.kpi--accent` per page, one green bar per chart
  (`f3HighlightAt`). Everything else is ink. The AO daily chart is the one
  multi-color exception (20+ stacked AOs).
- **Charts go through `data.js`.** `f3ApexOptions` (base theme),
  `f3RankedBarOptions` (horizontal, high to low), `f3ColumnOptions` (days,
  months, buckets). Don't hand-roll Apex options.
- **Explanations are ⓘ info-dots.** `f3InfoDot(tip)` in JS, or the same
  `<button class="info-dot" data-tip="…">` in HTML. One shared popover opens on
  hover, keyboard focus or tap; no Bootstrap. Dense data cells (heat cells,
  rhythm squares, Who to Q rows) keep native `title` hover text instead.
- **Data loads through `f3LoadRawRows()`.** It reads `data/raw.json`, fills the
  `.f3-as-of` footer span, checks for the `Date, Name, Site, Role` columns and
  applies `f3CanonicalSite`. There is no fallback: a missing or wrong-shaped file
  throws, so pages show an error instead of an empty page.
  Loading/error/empty states come from `f3ShowLoading/f3ShowError/f3ShowEmpty`.
- **Tables fit; they don't scroll.** Headers wrap (`f3ThLabel` keeps the last
  word, ⓘ and sort arrow together), text cells wrap, `.num`/`.nowrap` cells
  don't. Under 800px, `.table--stack` tables turn each row into a card, with
  labels copied from the headers by `f3StackLabels` (call it after every body
  render). The #112 year grid is the one exception: 12 month cells scroll
  sideways on phones.
