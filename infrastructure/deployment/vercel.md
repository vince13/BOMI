# Vercel

No Vercel project was created.

When the owner wants a preview:

1. Create a Vercel **Pro** team. Do not use Hobby. Vercel's terms limit Hobby to personal, non-commercial use.
2. Import the private GitHub repository.
3. Set the root directory to `apps/web`.
4. Enable inclusion of source files outside that directory so the workspace packages install.
5. Install command: `pnpm install`. Build command: `pnpm --filter @bomi/web build`.
6. Leave server secrets out of this project. The browser build receives only values that are safe to publish, and only when a later package needs them.

`apps/web` is a Next.js application with a web app manifest and a foundation page. Service-worker caching of business data is not part of this package. Offline capture of approved low-risk workflows is a later package, and high-risk approvals will not be granted offline.
