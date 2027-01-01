# Releasing

> **Shared release pipeline (current).** `.github/workflows/release.yml` is a
> thin caller of the reusable workflow in
> [`Stijnus/dsh-plugin-workflows`](https://github.com/Stijnus/dsh-plugin-workflows).
> A `v*` tag validates the tag, installs, typechecks/builds/tests, publishes to
> npm with provenance, creates the GitHub Release with the exact npm tarball and
> SHA-256, records the publish time in `market-index.json` (this repository and
> the suite index) and purges jsDelivr. **The market-index update is automatic**
> — no manual edit or commit is needed after npm confirms the version.
> `workflow_dispatch` is a dry run; set `sync_index=true` to refresh the indexes
> for an already published version. Trusted-publishing setup and the release
> steps below remain valid unless they mention a separate `github-release.yml`
> or a manual market-index update.

Releases start by pushing a `v*` tag; the shared release workflow tests the
commit, runs skill lint and the review-surface check, publishes it to npm with
a provenance attestation, creates the GitHub Release from the CHANGELOG section
(with the verified npm tarball and checksum), and updates the market indexes.

## Trusted publishing

The workflow authenticates with npm trusted publishing (OIDC); no npm token is
stored in GitHub. The package must list this repository and workflow as a
trusted publisher on npm:

- Provider: GitHub Actions
- Repository: `Stijnus/dsh-rev-eng`
- Workflow filename: `release.yml`
- Allowed action: `npm publish`
- Environment: none

To create or recreate that relationship, sign in to npm with 2FA and run:

```sh
npm trust github dsh-rev-eng \
  --repo Stijnus/dsh-rev-eng \
  --file release.yml \
  --allow-publish
```

`npm trust list dsh-rev-eng` shows the configured entries.

## Release notes

`.github/workflows/github-release.yml` creates the GitHub Release for the tag
and uses the tag's `CHANGELOG.md` section as its body. GitHub's
`--generate-notes` lists merged pull requests only, and this repository releases
direct commits, so that flag produced just a compare link.

`scripts/release-notes.mjs` renders the body: it extracts the section whose
heading is `## [<version>]`, wraps it in `## What's Changed`, and appends the
`v<previous-tag>...v<version>` compare link. Preview it after bumping
`package.json` and before creating the tag:

```sh
# the latest tag is still the previous release
node scripts/release-notes.mjs \
  --version "$(node -p "require('./package.json').version")" \
  --previous-tag "$(git describe --tags --abbrev=0)" \
  --repository Stijnus/dsh-rev-eng
```

After tagging, pass
`--previous-tag "$(git describe --tags --abbrev=0 v<version>^)"`. Use
`--changelog <path>` to read another changelog or `--output <path>` to write the
body to a file. The script exits 1 when the changelog has no section for the
version; the workflow turns that into a warning and falls back to
`--generate-notes`, so add the section before tagging. The script is
development-only and is excluded from the npm tarball.

The workflow never replaces an existing Release: when one already exists for the
tag, it exits without touching the body. Correct a published body with
`gh release edit v<version> --notes-file <file>`.

## Checklist

1. `git status --porcelain` is empty and `git rev-parse --abbrev-ref HEAD` is
   `main`; `npm test`, `node scripts/lint-skills.mjs` and
   `npm run check:market` pass.
2. The version in `package.json` and the `CHANGELOG.md` entry agree, and the
   README's static npm badge (`npm-v<version>`), pinned install example
   (`dsh-rev-eng@<version>`) and the update-section comment name the same
   version. Write the changelog section for release readers: it becomes the
   GitHub Release body (see [Release notes](#release-notes)).
3. Preview the release body with `scripts/release-notes.mjs` and fix the
   changelog until it reads well.
4. `git tag -a "v<version>" -m "<version>"`, push `main`, then push the tag.
5. Verify the publish: `npm view dsh-rev-eng@<version> version` and
   `npm view dsh-rev-eng@<version> dist.attestations`.
6. The shared workflow creates the GitHub Release with the release-notes body
   and attaches the npm tarball + SHA-256; confirm the Release exists for the
   tag.
7. The shared workflow updates `market-index.json` here and the sibling entry
   in `Stijnus/dsh-composer-predictions/market-index.json` from the exact npm
   publish time; no manual index commit is needed.
