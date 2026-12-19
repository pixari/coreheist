# CoreHeist: the client, playtest notes and the match server, on one port.
# Coolify: build pack "Dockerfile", port 3000, persistent volume on /data, env NOTES_TOKEN.
# WebSockets go through the same port (Coolify's proxy passes them on by default).

FROM node:22-alpine AS build
WORKDIR /app
RUN corepack enable
ARG SOURCE_COMMIT
ENV SOURCE_COMMIT=${SOURCE_COMMIT}
COPY . .
RUN pnpm install --frozen-lockfile && pnpm --filter @coreheist/client build
# Keep only what the server needs at run time.
RUN rm -rf node_modules apps/*/node_modules packages/*/node_modules \
  && CI=true pnpm install --prod --frozen-lockfile

FROM node:22-alpine
WORKDIR /app
# Build arguments end with their stage: declare it again so the running server knows its commit.
ARG SOURCE_COMMIT
ENV SOURCE_COMMIT=${SOURCE_COMMIT}
COPY --from=build /app /app
ENV NODE_ENV=production PORT=3000 STATIC_DIR=/app/apps/client/dist NOTES_DIR=/data BEHIND_PROXY=1
RUN mkdir -p /data && chown node:node /data
USER node
VOLUME /data
EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=3s CMD wget -qO- http://127.0.0.1:3000/api/health || exit 1
CMD ["node", "apps/client/server/serve.ts"]
