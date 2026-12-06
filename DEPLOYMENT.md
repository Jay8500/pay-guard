# Deploying Pay Guard

There are two parts:

| Part | Where it goes | How it gets there |
| --- | --- | --- |
| `apps/dashboard` (docs and dashboard) | **pay.spreadapps.in** on Netlify | Netlify's GitHub link builds every push to `main` using `netlify.toml` |
| `packages/pay-guard` (the npm package) | **npm** as `@spreadapps/pay-guard` | Push a `v*` tag; `.github/workflows/publish-npm.yml` publishes it |

## 1. GitHub

```bash
cd d:/freelance/pay-guard
git add -A
git status            # keys/ must NOT be listed
git commit -m "Pay Guard 0.1.0"
git branch -M main
git remote add origin https://github.com/Jay8500/pay-guard.git   # create the empty repo first
git push -u origin main
```

CI (`ci.yml`) runs the tests on Node 18, 20, 22 and 24, builds everything, and fails if a private key is ever committed.

## 2. Netlify (pay.spreadapps.in)

1. Netlify → **Add new site → Import from Git** → pick `Jay8500/pay-guard`. The build settings come from `netlify.toml`:
   - build command: `npm run build:dashboard`
   - publish directory: `apps/dashboard/dist/dashboard/browser`
2. **Site configuration → General → Site details → Change site name**: `spreadapps-pay`.
3. Turn off the "Made with Netlify" badge (same as every Spread Apps site).
4. **Domain management → Add a domain**: `pay.spreadapps.in`.
5. At your DNS provider, add a record:

   | Type | Name | Value |
   | --- | --- | --- |
   | CNAME | `pay` | `spreadapps-pay.netlify.app` |

6. Wait for Netlify to issue the HTTPS certificate (usually a few minutes).

No environment variables are needed. The site is fully static.
To skip a deploy for a commit, put `[skip netlify]` in the commit message.

## 3. npm

**One-time setup, using trusted publishing (no token stored in GitHub):**

1. Publish the very first version by hand, because npm needs the package to exist before you can link it:
   ```bash
   npm login
   npm run build:package
   npm publish -w @spreadapps/pay-guard --access public
   ```
   If the `@spreadapps` scope does not exist yet, create the org at npmjs.com → **Add Organization** (free for public packages).
2. npmjs.com → package **@spreadapps/pay-guard → Settings → Trusted publisher → GitHub Actions**:
   - owner `Jay8500`
   - repo `pay-guard`
   - workflow `publish-npm.yml`

**Each later release:**

```bash
npm version patch -w @spreadapps/pay-guard     # bumps packages/pay-guard/package.json
# also bump packages/pay-guard/src/version.ts to the same number
git commit -am "pay-guard 0.1.1" && git tag v0.1.1 && git push --follow-tags
```

The workflow checks that the tag matches the version, runs the tests, and publishes with provenance.

## 4. Pro license keys

The **private key** is at `keys/pay-guard.private.pem`. It is git-ignored.

> **Back it up now** (password manager or an encrypted drive). If you lose it, you cannot issue new keys. If it leaks, anyone can make Pro keys.
> Rotating means: run keygen again, then publish a new package version and dashboard with the new public key. Old keys stop working.

Issue a key after someone pays:

```bash
npm run license:issue -- --email buyer@example.com --days 31     # monthly
npm run license:issue -- --email buyer@example.com --lifetime    # lifetime
node packages/pay-guard/scripts/generate-license.js verify SPREAD-PRO-...   # check a key
```

Send the `SPREAD-PRO-…` key to the buyer. They add it in two places:
- on their server: `createPayGuard({ licenseKey: process.env.PAY_GUARD_LICENSE, … })`
- in the dashboard: **Activate Pro**

The key pair already exists. Only run `npm run license:keygen -- --force` when rotating. It writes a new private key and prints the public key. You then have to paste that public key into `packages/pay-guard/src/license-key.ts` and `apps/dashboard/src/app/shared/site.ts` yourself.
