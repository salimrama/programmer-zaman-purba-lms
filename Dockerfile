FROM node:20-bookworm-slim AS base
WORKDIR /app
ENV NEXT_TELEMETRY_DISABLED=1

RUN apt-get update \
  && apt-get install -y --no-install-recommends openssl ca-certificates \
  && rm -rf /var/lib/apt/lists/* /var/cache/apt/archives/*

FROM base AS deps
COPY package.json package-lock.json ./
RUN npm ci --no-audit --no-fund \
  && npm cache clean --force

FROM base AS prod-deps
COPY package.json package-lock.json ./
RUN npm ci --omit=dev --no-audit --no-fund \
  && npm cache clean --force

FROM deps AS seed-tools
RUN mkdir -p /opt/seed-tools/node_modules \
  && cp -a node_modules/tsx /opt/seed-tools/node_modules/tsx \
  && cp -a node_modules/esbuild /opt/seed-tools/node_modules/esbuild \
  && cp -a node_modules/@esbuild /opt/seed-tools/node_modules/@esbuild

FROM base AS builder
COPY --from=deps /app/node_modules ./node_modules
COPY . .
RUN npm run build \
  && rm -rf .next/cache .next/dev

FROM base AS runner
WORKDIR /app
RUN apt-get update \
  && apt-get install -y --no-install-recommends \
    chromium \
    libnss3 \
    libatk1.0-0 \
    libatk-bridge2.0-0 \
    libcups2 \
    libdrm2 \
    libxkbcommon0 \
    libxcomposite1 \
    libxdamage1 \
    libxfixes3 \
    libxrandr2 \
    libgbm1 \
    libasound2 \
    libpango-1.0-0 \
    libcairo2 \
    libreoffice-impress \
    libreoffice-writer \
    fonts-dejavu-core \
    fonts-liberation \
  && rm -rf /var/lib/apt/lists/* /var/cache/apt/archives/*

ENV NODE_ENV=production
ENV NEXT_TELEMETRY_DISABLED=1
ENV STORAGE_ROOT=/app/storage
ENV CHROMIUM_EXECUTABLE_PATH=/usr/bin/chromium
ENV AUTO_DB_PUSH=false
ENV AUTO_SEED=false
ENV AUTO_SEED_IF_EMPTY=true

COPY --from=prod-deps --chown=node:node /app/node_modules ./node_modules
COPY --from=seed-tools --chown=node:node /opt/seed-tools/node_modules /opt/seed-tools/node_modules
COPY --from=builder --chown=node:node /app/.next ./.next
COPY --from=builder --chown=node:node /app/public ./public
COPY --from=builder --chown=node:node /app/assets ./assets
COPY --from=builder --chown=node:node /app/prisma ./prisma
COPY --from=builder --chown=node:node /app/src/generated/prisma ./src/generated/prisma
COPY --from=builder --chown=node:node /app/src/lib/db.ts ./src/lib/db.ts
COPY --from=builder --chown=node:node /app/src/lib/sequence.ts ./src/lib/sequence.ts
COPY --from=builder --chown=node:node /app/src/lib/storage.ts ./src/lib/storage.ts
COPY --from=builder --chown=node:node /app/src/lib/slide-converter/libreoffice.ts ./src/lib/slide-converter/libreoffice.ts
COPY --from=builder --chown=node:node /app/scripts/docker-entrypoint.sh ./scripts/docker-entrypoint.sh
COPY --from=builder --chown=node:node /app/prisma7.config.ts ./prisma7.config.ts
COPY --from=builder --chown=node:node /app/next.config.ts ./next.config.ts
COPY --from=builder --chown=node:node /app/tsconfig.json ./tsconfig.json
COPY --from=builder --chown=node:node /app/package.json ./package.json
COPY --from=builder --chown=node:node /app/package-lock.json ./package-lock.json

RUN ln -s /opt/seed-tools/node_modules/tsx/dist/cli.mjs /app/node_modules/.bin/tsx \
  && chown -h node:node /app/node_modules/.bin/tsx \
  && chmod +x /app/scripts/docker-entrypoint.sh \
  && mkdir -p /app/storage/articles /app/storage/avatars /app/storage/certificates /app/storage/proofs /app/storage/slides /app/storage/templates /app/storage/videos \
  && chown -R node:node /app/storage

USER node

EXPOSE 3000

ENTRYPOINT ["/app/scripts/docker-entrypoint.sh"]
CMD ["node", "node_modules/next/dist/bin/next", "start"]
