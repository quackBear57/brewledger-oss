# --- Stage 1: Build Vue 3 Web Console ---
FROM node:20-alpine AS console-builder
WORKDIR /app/platforms/console

# Install Chromium for the prerender step on Alpine
RUN apk add --no-cache chromium
ENV PUPPETEER_EXECUTABLE_PATH=/usr/bin/chromium-browser
ENV PUPPETEER_SKIP_CHROMIUM_DOWNLOAD=true

# Optional: pass at build time if API origin differs from console origin
# ARG VITE_API_BASE_URL
# ENV VITE_API_BASE_URL=${VITE_API_BASE_URL}

COPY platforms/console/package*.json ./
RUN npm ci

COPY platforms/console/ ./
RUN npm run build

# --- Stage 2: API Server + Static Console Runtime ---
FROM node:20-alpine AS runtime
WORKDIR /app/server

# Install production server dependencies
COPY server/package*.json ./
RUN npm ci --omit=dev

# Copy backend source and built console bundle
COPY server/ ./
COPY --from=console-builder /app/platforms/console/dist /app/platforms/console/dist

# Ensure default SQLite / data directory exists
RUN mkdir -p /app/server/data

ENV NODE_ENV=production
ENV PORT=3000
ENV STATIC_DIR=/app/platforms/console/dist
ENV DB_PATH=/app/server/data/database.sqlite

EXPOSE 3000

# Initialize SQLite schema/tables, then start Express server
CMD ["sh", "-c", "node init_db.js && npm start"]
