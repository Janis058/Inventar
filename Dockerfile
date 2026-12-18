# ── Build stage ────────────────────────────────────────────────────────────────
# node:24-slim (Debian/glibc) matches the Replit environment, so the same
# pnpm overrides apply in both places — no musl/Alpine incompatibilities.
FROM node:24-slim AS builder

RUN corepack enable && corepack prepare pnpm@10.11.0 --activate

WORKDIR /app

# Copy workspace config first for layer caching
COPY package.json pnpm-workspace.yaml pnpm-lock.yaml ./
COPY tsconfig.base.json tsconfig.json ./

# Copy all package manifests (needed for pnpm workspace resolution)
COPY lib/api-spec/package.json ./lib/api-spec/
COPY lib/api-zod/package.json ./lib/api-zod/
COPY lib/api-client-react/package.json ./lib/api-client-react/
COPY lib/db/package.json ./lib/db/
COPY artifacts/api-server/package.json ./artifacts/api-server/
COPY artifacts/lager/package.json ./artifacts/lager/

# Install all dependencies
RUN pnpm install --frozen-lockfile

# Copy source
COPY lib/ ./lib/
COPY artifacts/api-server/ ./artifacts/api-server/
COPY artifacts/lager/ ./artifacts/lager/

# Build API server (esbuild bundles all deps into dist/)
WORKDIR /app/artifacts/api-server
RUN pnpm run build && node --test test/inventar.mjs

# Build frontend
WORKDIR /app/artifacts/lager
ENV BASE_PATH=/
ENV PORT=3000
RUN pnpm run build

# ── Runtime stage ───────────────────────────────────────────────────────────────
# esbuild bundles everything — the runtime image needs no node_modules at all.
FROM node:24-slim AS runtime

WORKDIR /app

# Bundled API server (esbuild output already includes all deps + pino workers)
COPY --from=builder /app/artifacts/api-server/dist ./dist

# Compiled frontend (served as static files by Express in production)
COPY --from=builder /app/artifacts/lager/dist/public ./public

# Persistent data directory (SQLite DB + uploaded images — mount a volume here)
RUN mkdir -p /app/data/images

EXPOSE 8080

ENV NODE_ENV=production
ENV PORT=8080
ENV DB_DIR=/app/data

CMD ["node", "--enable-source-maps", "./dist/index.mjs"]
