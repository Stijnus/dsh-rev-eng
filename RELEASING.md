# Releasing

Releases start by pushing a `v*` tag; `.github/workflows/release.yml` tests the
commit and publishes it to npm with a provenance attestation. The tag also
triggers `.github/workflows/github-release.yml`, which creates the GitHub
Release.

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

## Checklist

1. `git status --porcelain` is empty and `git rev-parse --abbrev-ref HEAD` is
   `main`; `npm test`, `node scripts/lint-skills.mjs` and
   `npm run check:market` pass.
2. The version in `package.json` and the `CHANGELOG.md` entry agree, and the
   README's static npm badge (`npm-v<version>`), pinned install example
   (`dsh-rev-eng@<version>`) and the update-section comment name the same
   version. The GitHub Release body is that changelog section rendered by
   `scripts/release-notes.mjs`, so write it for release readers.
3. `git tag -a "v<version>" -m "<version>"`, push `main`, then push the tag.
4. Verify the publish: `npm view dsh-rev-eng@<version> version` and
   `npm view dsh-rev-eng@<version> dist.attestations`.
5. Confirm the GitHub Release exists for the tag.
6. Update `market-index.json` in this repository and the sibling entry in
   `Stijnus/dsh-composer-predictions/market-index.json` with the new version and
   its exact publish time (`npm view dsh-rev-eng time --json`), then update the
   version row in that repository's README. Commit each as
   `market: record the <version> publish time`.
