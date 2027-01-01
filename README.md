# f3peakcity.com website ![Deploy Hugo site to Pages](https://github.com/f3peakcity/f3peakcity.github.io/actions/workflows/hugo.yml/badge.svg?branch=main)

The F3 Peak City website is built using Hugo and a fork of the [Beautiful Hugo theme](https://github.com/f3peakcity/beautifulhugo).

The site is published using GitHub pages, available at the following URLs:

- Production: [https://f3peakcity.com/](https://f3peakcity.com/)

## Contributors

Pax with admin rights:

- [Wahoo](https://github.com/mikeyrcamp)
- [Clockwork](https://github.com/artberger)

## Contributing

Depending on what you want to do, you have a few options to contribute.

| What you want to do                         | How to contribute                                                                                                                                         |
| ------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Update content on a page                    | Search this repo for what you want to update and open a pull request.                                                                                     |
| Add a new AO to the Q sheet                 | Contact Wahoo on Slack or open an issue.                                                                                                                  |
| Write a backblast                           | Right now, you can create a new file in `content/backblasts/`, named `YYYY-MM-DD-title.md`, and open a pull request. Copy the front matter from an existing one. In the future, we hope to automate this from the Slack Paxmate. |
| Change the way the website looks or behaves | Open a pull request. You also probably want to build locally to test your changes (see the following **Quick start**).                                    |

## Quick start

1. Install the tools:
   - [Hugo](https://gohugo.io/installation/) **extended** version 0.130.0, the version the deploy uses. `brew install hugo` gives you the latest instead; download 0.130.0 from its [release page](https://github.com/gohugoio/hugo/releases/tag/v0.130.0).
   - [Go](https://go.dev/doc/install), which Hugo uses to download the theme.
2. Clone the repo and create a branch.
   ```
   git clone https://github.com/f3peakcity/f3peakcity.github.io.git
   cd f3peakcity.github.io
   git switch -c my-change
   ```
3. Build the site locally.
   ```
   hugo server -D
   ```
4. Open [http://localhost:1313](http://localhost:1313) in your browser. The site refreshes as you save changes.
5. If you changed the stats pages or `scripts/`, run the tests (Node.js and Python 3):
   ```
   for f in static/stats/test/*.test.js; do node "$f" || break; done
   python3 -m unittest discover -s scripts/tests
   ```
6. Commit, push your branch, and open a pull request.
   ```
   git add path/to/your-file
   git commit -m "Describe your change"
   git push -u origin my-change
   ```

`main` is protected: a pull request needs one approval to merge. Merging publishes the site, usually within a few minutes.

## Operating the site

- **Deploys, troubleshooting and theme updates:** [website runbook](./.github/F3%20Peak%20City%20Website%20Runbook.md)
- **Every January:** the [Year-end rollover](https://github.com/f3peakcity/Slack_Data_Collector/blob/main/RUNBOOK.md#year-end-rollover-102) checklist in Slack_Data_Collector (a private repo; ask an admin for access)

## Differences from standard Hugo and this site

### Taxonomies

- Added `ao` and `pax` taxonomies so that we can organize the backblasts by these (instead of using terms like categories and tags)

### Look and feel

The main site and the stats pages share one design. Colors, fonts, header, footer and page titles come from `static/stats/assets/css/stats.css`, so a change there shows up on both. `static/css/site.css` and `static/js/site.js` add only what the main site needs on top (menus, photo carousel, articles, schedule tables).

The templates in `layouts/` replace the theme's, and its Bootstrap and jQuery are no longer loaded. Two front matter options matter:

- `bigimg`: header photo(s). Use the full-size image; the build makes small WebP copies.
- `wide: true`: a wider page, for embeds like the Q Sheet.

## Updating/Adding AOs

To add or update an AO location make sure to update the following places.

1. Submit a [F3 Nation Map Change Request](https://f3nation.com/map-changes/).
2. Update the link on the [schedule](./content/schedule/index.md).
3. Update the links on the [Q Sheet](https://docs.google.com/spreadsheets/d/13aEBXExY-04Lq8cCtnqIeOhaxSDh0CGuUPY9vrYW8Io/edit?usp=sharing).
4. Add its Site Qs to the **Site Q roster** tab of the Q Sheet. If the AO's name there differs from F3 Nation's, add an `ao_aliases` entry in `scripts/who2q_config.json` (see [scripts/README-who2q.md](./scripts/README-who2q.md)).

## Stats dashboard

The stats pages at [f3peakcity.com/stats](https://f3peakcity.com/stats/) are plain HTML and JavaScript in `static/stats/`. They read `static/stats/data/raw.json`, which the Slack_Data_Collector pipeline rebuilds daily from its per-year attendance ledger (all years, not just the current one); pages never read the Google Sheet directly. Who to Q reads `who2q.json`, built daily from that pipeline's F3 Nation BigQuery snapshot.

- **What each number means, and how to change the lists** (not-an-FNG, Potential Cotters exclusions, takeovers): [scripts/README-stats.md](./scripts/README-stats.md)
- **Who to Q, the Site Q roster and the daily export:** [scripts/README-who2q.md](./scripts/README-who2q.md)
