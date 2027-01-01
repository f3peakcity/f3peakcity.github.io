# F3 Peak City Website Runbook

For deploying, fixing and updating the site. To set up a local copy, make a change or open a pull request, see the [README](../README.md).

## Deployment

Merging a pull request into `main` starts the [Deploy f3peakcity.com](https://github.com/f3peakcity/f3peakcity.github.io/actions/workflows/hugo.yml) workflow, which builds the site with Hugo and publishes it to GitHub Pages. It usually takes about a minute.

`main` is protected, so every change goes through a pull request with one approval. The exception is the Slack_Data_Collector pipeline, which commits the files in `static/stats/data/` straight to `main` each day. Each of those commits also deploys the site.

If a newer deploy starts while one is running, GitHub cancels the older one. The newer one includes both changes, so a cancelled run is fine when a later one succeeded.

**After merging:** check that the workflow succeeded, then open the page you changed on <https://f3peakcity.com>.

**To redeploy without a change:** open the workflow in the Actions tab and choose **Run workflow**, or:

```bash
gh workflow run hugo.yml -R f3peakcity/f3peakcity.github.io
```

**To undo a change:** open its pull request on GitHub, choose **Revert**, and merge the new pull request.

## Troubleshooting

### A change isn't on the live site

1. Check that the pull request was merged.
2. Check the workflow run for build errors.
3. Hard-refresh the page (`Cmd+Shift+R` on Mac, `Ctrl+F5` on Windows).
4. For a stats page, check that the `?v=` on its CSS and JS links was changed ([scripts/README-stats.md](../scripts/README-stats.md)).

### The build fails

Run a full build locally with the same Hugo version as the deploy (`HUGO_VERSION` in `.github/workflows/hugo.yml`):

```bash
hugo version
hugo
```

### Port 1313 is already in use

```bash
hugo server -D -p 1314
```

### Changes don't show up locally

Stop the server (`Ctrl+C`) and restart it:

```bash
hugo server -D --disableFastRender
```

### The theme module won't download

Check that Go is installed (`go version`), then clear the module cache and build again:

```bash
hugo mod clean
hugo
```

## Theme

The site uses a [fork of Beautiful Hugo](https://github.com/f3peakcity/beautifulhugo) as a [Hugo module](https://gohugo.io/hugo-modules/). `go.mod` sets its version.

### Test theme changes locally

Use either one:

- Add a [replace section](https://gohugo.io/hugo-modules/use-modules/#make-and-test-changes-in-a-module) to `config.toml` that points to your local clone of the fork. Don't commit it.
- Run `hugo mod vendor` to copy the theme into `_vendor/` (ignored by git) and edit it there. Delete `_vendor/` when you're done, because Hugo uses it instead of the version in `go.mod`.

### Update the theme

1. Make the change in the [fork](https://github.com/f3peakcity/beautifulhugo) and [create a release](https://docs.github.com/en/repositories/releasing-projects-on-github/managing-releases-in-a-repository), named like `v0.0.13`.
2. In this repo, on a new branch, point to that release:
   ```bash
   hugo mod get github.com/f3peakcity/beautifulhugo@v0.0.13
   hugo mod tidy
   ```
3. Build and check the site, then commit `go.mod` and `go.sum` and open a pull request.

## Need help?

Ask Wahoo or Clockwork on Slack, or [open an issue](https://github.com/f3peakcity/f3peakcity.github.io/issues).
