FROM node:24-bookworm-slim
WORKDIR /app
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY apps/server/package.json apps/server/package.json
COPY packages/contracts/package.json packages/contracts/package.json
COPY packages/permissions/package.json packages/permissions/package.json
COPY packages/validation/package.json packages/validation/package.json
COPY packages/configuration/package.json packages/configuration/package.json
COPY packages/design-system/package.json packages/design-system/package.json
COPY database/package.json database/package.json
RUN corepack enable && corepack prepare pnpm@10.15.0 --activate && pnpm install --frozen-lockfile
COPY . .
RUN pnpm --filter @bomi/server... build
USER node
EXPOSE 4000
CMD ["node", "apps/server/dist/main.js"]
