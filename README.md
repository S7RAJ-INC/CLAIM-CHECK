# CLAIM CHECK

<p align="center">
  <img src="./docs/claim-check-preview.png" alt="CLAIM CHECK website preview" width="100%">
</p>

CLAIM CHECK is a React + TypeScript frontend with an Express API and SQLite storage. Anyone can post a claim with a source, add sources to existing claims, and vote Real / Fake / Unsure. Votes reflect community opinion, not a verified fact-check. The visual design uses black and lime green with coral accents.

Visitors can also create or join topic-specific groups, such as “Climate & Environment” or “Health Research.” Members can chat, share questions, and post claims into their group for focused verification. Group names must describe a specific topic. Group participation is anonymous and tied to a browser-tab session, not a verified account.

Creators can delete their own claims and topic groups from the same browser-tab session that created them. Deleting a claim also removes its sources, votes, and evidence summary. Deleting a group removes its messages and memberships, while its claims remain in the public feed without the group association. Creator identity is session-based, not account-secure; clearing session storage means the creator controls cannot be recovered.

An administrator can enter through the header’s **Admin access** button and enter `MIPL`. After the cloud transition, the page reloads and the header shows **Admin mode**. Admin sessions use an HttpOnly, SameSite cookie that expires after one hour. **This is not secure for a public deployment:** `MIPL` is present in the website code, so any visitor can become an admin and delete claims or topic groups. Use this only for a private demo.

The optional NVIDIA AI research helper supports short conversations about evaluating claims and source quality. It cannot browse the web or verify current events, and it is not a fact-check verdict. Chat messages and conversation context are sent to NVIDIA; do not share private information. AI evidence summaries also send claim/source details to NVIDIA and do not search the web or fetch source URLs.

## Run locally

Requirements: Node.js 22 or later and npm.

```sh
npm install
npm run dev
```

Open the Vite URL printed in the terminal. The Vite development server proxies `/api` requests to the Express API. The SQLite database is created at `data/claim-check.sqlite`.

The root `.env` file is Git-ignored. Add the NVIDIA key and a model available to your NVIDIA API account to enable the chat helper and evidence summaries:

```dotenv
NVIDIA_API_KEY=your-rotated-key
NVIDIA_MODEL=model-name-from-the-NVIDIA-catalog
```

The server loads the NVIDIA values; they are never included in the browser bundle. If either is missing, the rest of the site still works and AI requests return a clear configuration error. Admin access does not require an environment key. Chat requests are limited to 10 per hour per client IP. NVIDIA's OpenAI-compatible endpoint is `https://integrate.api.nvidia.com/v1/chat/completions`.

## Build and run

```sh
npm run build
npm start
```

The Express server serves the built frontend and API on port `3001` by default. Set `PORT` and `DATABASE_PATH` in the server environment to override these defaults.

## CDN delivery

The frontend build emits content-hashed static assets with long-lived immutable cache headers. Public claim and topic-group list/detail GET routes send short shared-cache headers, allowing a reverse-proxy CDN to deliver recently posted content while periodically revalidating it. Group chat messages are polled every five seconds and are not CDN-cached. Writes, votes, health checks, and AI summaries are marked `no-store`.

Configure your CDN/reverse proxy to route the site and `/api/*` to this Express service, respect response cache headers, and cache only public GET requests. Bypass cache for writes and group chat routes. A CDN account and DNS configuration are provider-specific and are not included in this repository.

## Tests

```sh
npm test
npm run build
```

The README screenshot is a static capture of the project. Regenerate it locally with `npm run screenshot:readme` after installing Chromium with `npx playwright install chromium`.

SQLite is suitable for a single-instance learning deployment. Use a managed database and shared rate-limit storage before running multiple app instances. Anonymous duplicate-vote prevention is browser-session based and can be bypassed by clearing session storage or using another browser.
