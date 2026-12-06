# Pay Guard — notes for Claude

npm workspaces monorepo:
- `packages/pay-guard`: the npm package `@spreadapps/pay-guard`.
- `apps/dashboard`: Angular 22, standalone and zoneless, uses signals and Tailwind v4. Deployed to pay.spreadapps.in by Netlify's GitHub link (`netlify.toml`).

## Rules
- The package has **zero runtime dependencies** and supports Node >= 18. Use only `node:` built-ins and global `fetch`. CI fails if `dependencies` is added.
- **Never commit `keys/`** or `*.private.pem`. That is the Pro license signing key. Never print it either.
- Keep the public key in sync in two places: `packages/pay-guard/src/license-key.ts` and `apps/dashboard/src/app/shared/site.ts`.
- Keep the version in sync too: `packages/pay-guard/package.json` and `src/version.ts`.
- Anything stored or returned by diagnostics must go through `maskPayload`. Only the in-memory replay map holds raw bodies, with a 1 h TTL.
- Dashboard types come from the package source through the path alias `@pay/types`, so don't duplicate them.
- Visible text: "Spread Apps" (two words), simple English, no "Founder" titles. Emails only from `@mail.spreadapps.in`.
- Don't deploy, publish to npm, or create GitHub repos or Netlify sites unless the user asks.

## Commands
`npm test` · `npm run lint` · `npm run build` · `npm run dev:dashboard` · `npm run license:issue -- --email x --days 31`
