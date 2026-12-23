# Stage 1: Build
# Vite 7 needs Node 20.19+ (node:18 used by the inventory panel is too old here)
FROM node:22 AS builder

WORKDIR /app
COPY package*.json ./
RUN npm ci
COPY . .
# VITE_* values (e.g. VITE_DMS_API_URL) are read from .env at this step and baked into the build
RUN npm run build

# Stage 2: Serve production build
FROM node:22-slim

WORKDIR /app
RUN npm install -g serve
COPY --from=builder /app/dist ./dist

EXPOSE 3000

# serve -s = SPA mode: unknown routes fall back to index.html
CMD ["serve", "-s", "dist", "-l", "3000"]
