# site-kit

The repository for [`aeo-site-kit`](packages/kit/README.md): the shared engine behind Astro marketing sites that are built to rank in search and to be quoted by AI engines.

- **The package** lives in `packages/kit/`. Its README is the full guide: install, API, gates and versioning.
- **New sites** start from the separate `site-starter` template repo, which depends on this package.
- **Changes** are recorded in [CHANGELOG.md](CHANGELOG.md). Each version lists its breaking changes and numbered migration steps, which sites apply with their `/upgrade-kit` command.

## Developing

```sh
npm install
```

Then use the scripts in `packages/kit/package.json` to build and test the package.

**To try a change against a real site** before releasing:

1. Build the package.
2. In the site, run `npm install ../site-kit/packages/kit`.
3. Build and check the site.
4. Switch the site back to a released version before it opens a pull request.

## Releasing

1. Update `CHANGELOG.md`. Every breaking change needs migration steps.
2. Bump the version in `packages/kit/package.json`, commit, and push a matching tag (for example `v0.2.0`).
3. The Release workflow builds, tests and stages the version on npm. Nothing is public yet.
4. A maintainer approves it on npmjs.com (account settings, Staged Packages) with 2FA. Only then does it go live.

The workflow authenticates with npm trusted publishing, so no npm token is stored in GitHub. Sites receive the new version as a Dependabot pull request.

## License

MIT. See [LICENSE](LICENSE).
