# Three images from one file: --target api, web or migrate. Build from the top folder.
# The base image is fixed by its digest. To update the system in it, put in a newer digest.
FROM node:26-alpine@sha256:5f34ae846dc28d3666d2929d94301a3cf79ca946c36f467525ee869dfb171e33 AS base
WORKDIR /app
ENV NEXT_TELEMETRY_DISABLED=1 CI=true
RUN npm install --global pnpm@12.30.1

FROM base AS packages
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml tsconfig.base.json ./
COPY apps/api/package.json apps/api/
COPY apps/web/package.json apps/web/
COPY packages/contracts/package.json packages/contracts/
COPY packages/database/package.json packages/database/
# Downloads are kept between builds and shared by the installs below.

FROM packages AS build
RUN --mount=type=cache,id=pnpm,target=/pnpm pnpm install --store-dir /pnpm/store --cache-dir /pnpm/cache --frozen-lockfile
COPY apps apps
COPY packages packages
RUN pnpm db:generate && pnpm build && rm -rf apps/web/.next/cache

FROM packages AS api-packages
RUN --mount=type=cache,id=pnpm,target=/pnpm pnpm install --store-dir /pnpm/store --cache-dir /pnpm/cache --frozen-lockfile --prod --filter "@sentineldesk/api..."

FROM packages AS web-packages
RUN --mount=type=cache,id=pnpm,target=/pnpm pnpm install --store-dir /pnpm/store --cache-dir /pnpm/cache --frozen-lockfile --prod --filter "@sentineldesk/web..."

# Prisma's command line is a development package, so this one is not --prod.
FROM packages AS database-packages
RUN --mount=type=cache,id=pnpm,target=/pnpm pnpm install --store-dir /pnpm/store --cache-dir /pnpm/cache --frozen-lockfile --filter @sentineldesk/database

# Only Node and the app: no package manager that could fetch something else.
FROM node:26-alpine@sha256:5f34ae846dc28d3666d2929d94301a3cf79ca946c36f467525ee869dfb171e33 AS run
RUN rm -rf /usr/local/lib/node_modules /usr/local/bin/npm /usr/local/bin/npx
WORKDIR /app
ENV NODE_ENV=production NEXT_TELEMETRY_DISABLED=1
USER node

FROM run AS api
COPY --from=api-packages /app ./
COPY --from=build /app/packages/contracts/src packages/contracts/src
COPY --from=build /app/packages/database/src packages/database/src
COPY apps/api/src apps/api/src
WORKDIR /app/apps/api
CMD ["node", "--import", "tsx", "src/server.ts"]

FROM run AS web
COPY --from=web-packages /app ./
COPY --from=build /app/packages/contracts/src packages/contracts/src
COPY --from=build /app/apps/web/.next apps/web/.next
COPY apps/web/public apps/web/public
COPY apps/web/server.mjs apps/web/next.config.ts apps/web/
WORKDIR /app/apps/web
CMD ["node", "server.mjs"]

FROM run AS migrate
COPY --from=database-packages /app ./
COPY packages/database/prisma.config.ts packages/database/
COPY packages/database/prisma packages/database/prisma
WORKDIR /app/packages/database
CMD ["node_modules/.bin/prisma", "migrate", "deploy"]
