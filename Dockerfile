# CoreHeist prototype: the client and a tiny server for playtest notes.
# Coolify: build pack "Dockerfile", port 3000, persistent volume on /data, env NOTES_TOKEN.

FROM node:22-alpine AS build
WORKDIR /app
RUN corepack enable
ARG SOURCE_COMMIT
ENV SOURCE_COMMIT=${SOURCE_COMMIT}
COPY . .
RUN pnpm install --frozen-lockfile && pnpm --filter @coreheist/client build

FROM node:22-alpine
WORKDIR /app
COPY --from=build /app/apps/client/dist ./dist
COPY apps/client/server/serve.ts ./serve.ts
ENV NODE_ENV=production PORT=3000 STATIC_DIR=/app/dist NOTES_DIR=/data
RUN mkdir -p /data && chown node:node /data
USER node
VOLUME /data
EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=3s CMD wget -qO- http://127.0.0.1:3000/api/health || exit 1
CMD ["node", "serve.ts"]
