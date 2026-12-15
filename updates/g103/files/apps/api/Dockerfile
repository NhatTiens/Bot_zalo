FROM node:22-bookworm-slim AS base
RUN apt-get update && apt-get install -y --no-install-recommends openssl ca-certificates && rm -rf /var/lib/apt/lists/*
WORKDIR /app
FROM base AS build
COPY package.json package-lock.json ./
COPY prisma ./prisma
COPY prisma.config.ts ./prisma.config.ts
RUN npm ci && npm run generate
COPY tsconfig.json ./
COPY src ./src
COPY scripts ./scripts
RUN npm run build && chown -R node:node /app
FROM build AS migrator
USER node
CMD ["npm","run","migrate"]
FROM build AS production-deps
RUN npm prune --omit=dev --ignore-scripts
FROM base AS runtime
COPY --from=production-deps --chown=node:node /app/node_modules ./node_modules
COPY --from=build --chown=node:node /app/dist ./dist
COPY --from=build --chown=node:node /app/package.json ./package.json
USER node
EXPOSE 3000
CMD ["npm","start"]
