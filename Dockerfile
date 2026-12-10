# syntax=docker/dockerfile:1.7
# ==============================================================================
# Prioritize — Production Multi-Stage Container (Cloud Run)
#
# Runtime choice: Node.js 22 LTS (node:22-bookworm-slim, supported through Apr 2027).
# Node 20 is EOL (Apr 2026) and is NOT used. Node 22 matches the project's verified
# runtime (v22.23.x), @types/node (^22.14.0), and esbuild target (--target=node22).
# Dependencies are installed reproducibly from bun.lock without introducing a second lockfile.
# ==============================================================================

FROM oven/bun:1-slim AS bun-bin

# --- Stage 1: Full build (React/Vite frontend + esbuild Express server) ---
FROM node:22-bookworm-slim AS builder
WORKDIR /app

COPY --from=bun-bin /usr/local/bin/bun /usr/local/bin/bun

COPY package.json bun.lock ./
RUN bun install --frozen-lockfile

COPY index.html tsconfig.json vite.config.ts server.ts firebase-applet-config.json ./
COPY public ./public
COPY src ./src
COPY server ./server
COPY drizzle ./drizzle
COPY scripts ./scripts

RUN rm -rf dist dist-server && npm run build:client && npm run build:server

# --- Stage 2: Production-only node_modules ---
FROM node:22-bookworm-slim AS prod-deps
WORKDIR /app

COPY --from=bun-bin /usr/local/bin/bun /usr/local/bin/bun

COPY package.json bun.lock ./
RUN bun install --frozen-lockfile --production

# --- Stage 3: Minimal non-root Cloud Run runtime image ---
FROM node:22-bookworm-slim AS runner
WORKDIR /app

ENV NODE_ENV=production \
    PORT=8080

# Copy only runtime artifacts (never secrets, tests, or dev tools)
COPY --from=prod-deps --chown=node:node /app/node_modules ./node_modules
COPY --from=builder --chown=node:node /app/package.json ./package.json
COPY --from=builder --chown=node:node /app/firebase-applet-config.json ./firebase-applet-config.json
COPY --from=builder --chown=node:node /app/dist ./dist
COPY --from=builder --chown=node:node /app/dist-server ./dist-server

USER node
EXPOSE 8080

CMD ["node", "dist-server/server.mjs"]

# --- Optional Stage 4: Controlled Database Migration Job image (--target migrator) ---
# Used exclusively by Cloud Run Jobs (`npm run db:migrate`); never executed by the web container.
FROM node:22-bookworm-slim AS migrator
WORKDIR /app

ENV NODE_ENV=production

COPY --from=builder --chown=node:node /app/node_modules ./node_modules
COPY --from=builder --chown=node:node /app/package.json ./package.json
COPY --from=builder --chown=node:node /app/drizzle ./drizzle
COPY --from=builder --chown=node:node /app/scripts ./scripts
COPY --from=builder --chown=node:node /app/src/db ./src/db

USER node

CMD ["npm", "run", "db:migrate"]
