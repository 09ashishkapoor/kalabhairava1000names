# Deployment

The site is an Astro static site on Cloudflare Pages.
Every merge to `main` deploys to production, and every other branch gets a preview deployment.

## Cloudflare Pages settings

These are the settings now configured for the Cloudflare Pages project (kept here
for audit/rebuild):

| Setting | Value |
| --- | --- |
| Framework preset | Astro |
| Build command | `npm run build` |
| Build output directory | `dist` |
| Node version | `22` (`NODE_VERSION=22`) |
| Environment variable | `HUSKY=0` (skip the local version-bump git hook in CI) |
| Root directory | repository root |

## Post-deploy checks

- [ ] `/` renders the Kalabhairava reader, hero image and names; stats show
      1,000 names.
- [ ] `/names/` lists 10 range links; a range page links all 100 names.
- [ ] A name page loads, e.g. `/names/bhairavaya/` (canonical, description,
      JSON-LD, Devanagari, prev/next).
- [ ] `/108-names-of-kalabhairava/` renders 108 rows.
- [ ] `/1000-names-of-kalabhairava/`, `/kalabhairava-sahasranama-lyrics/`,
      `/kalabhairava-sahasranama-benefits/` load.
- [ ] `/kalabhairava-sahasranama-pdf/` loads and
      `/downloads/kalabhairava-sahasranama-names.pdf` returns the 65-page,
      ~2.4 MB PDF.
- [ ] `/pdf/` and `/info.html` return 301 to the new pages; `www` redirects to
      the apex domain.
- [ ] `/sitemap.xml` returns 946 URLs; `/robots.txt` and `/llms.txt` load.
- [ ] Footer shows the build-rendered version and date (e.g. `V1.5`,
      `November 7, 2026`), not a stale hardcoded value.
- [ ] `/chant/` and `/saved/` load, and `/sw.js` names the new version.
- [ ] After one visit, the reader opens with the connection off.
- [ ] PDF/assets under 25 MiB; no Cloudflare Pages asset limit issues.

## Rollback

1. Cloudflare Pages → Deployments → roll back to the previous production
   deployment (fastest), **or**
2. Revert the merge commit on `main`.

## Version bumping

`.husky/pre-commit` runs `BUMP_VERSION_COMMIT=false npm run bump-version`, which
updates `public/version.json`. That file is rendered into every page footer at
build time, added to every style and script address, and part of the offline
store's name, so a new version replaces the old one on readers' devices.

## Raw local checks

```bash
npm ci
npm run validate
npm run build
npx @playwright/test test    # after build + preview if needed
```
