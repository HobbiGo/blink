# BLIN9

**Connect Beyond Boundaries.**

BLIN9 is a social platform for people to share stories, photos, videos, and live moments through personal accounts.

## Product areas

- **Feed** — Publish and discover text, photo, and video posts.
- **Creator Studio** — Create and edit posts, organize media, and save drafts.
- **Live Studio** — Host and watch live video with audience interaction.
- **Clips** — Discover short-form video.
- **Discover** — Find creators and public content.
- **Profile** — Personal identity, profile details, and published posts.
- **Chat** — Private conversations.

BLIN9 is focused on personal social accounts. Company-account publishing, Circle, and Hub are not part of the current product direction. Legacy backend modules and database structures are retained until their dependencies and data-retention requirements have been audited; they must not be removed as part of a visual-only cleanup.

## Technology

- Next.js and React
- Neon PostgreSQL
- Cloudflare R2 for private media storage
- LiveKit for real-time video
- Server-side authentication and authorization

## Development and release safety

- Use Preview deployments and the Neon Preview database for validation.
- Do not apply Preview migrations to Production.
- Do not merge a branch with a large or divergent history without reviewing its exact commit and file scope.
- A passing CI build does not replace authenticated browser, upload, publishing, and live-stream tests.
- Preserve existing user accounts, published posts, and media objects.

## Project status

The social-only direction and creator workflows are under Preview validation. Treat each feature as incomplete until its authenticated end-to-end test passes.
