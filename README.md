# Cypher Clash

A free 1v1 third-person browser shooter (desktop + mobile), built with Three.js and deployed as a Cloudflare Worker.

Live: https://cypher-clash.cianop101.workers.dev

- 11 original, fictional MCs, each with their own finisher cinematic
- 4 weapons with 7 attachment slots (muzzle, mag, sight, stock, under, laser, wrap)
- Crew shop and armory with in-game cash, saved in localStorage
- Bot opponent with easy / normal / hard difficulty, best of 3 rounds (first to 3 KOs)
- Claimable unique player tag + leaderboard (Worker API on Workers KV)

## Develop

    npm install
    npm run dev        # http://localhost:5173

## Deploy

    npm run deploy     # vite build → embed dist/ into the Worker → wrangler deploy

`scripts/embed-assets.mjs` inlines the built site into the Worker script, so a deploy is a single script upload.
The `TAGS` KV namespace id is in `wrangler.jsonc`.
