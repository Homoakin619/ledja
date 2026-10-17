# Build from the repo root:  docker build -f apps/api/Dockerfile -t ledger-api .
FROM node:22-alpine AS build
WORKDIR /app
COPY package.json package-lock.json ./
COPY apps/api/package.json apps/api/
RUN npm ci --workspace=@ledger/api --include-workspace-root=false
COPY apps/api apps/api
RUN npm run build --workspace=@ledger/api

FROM node:22-alpine
ENV NODE_ENV=production
WORKDIR /app
COPY package.json package-lock.json ./
COPY apps/api/package.json apps/api/
RUN npm ci --omit=dev --workspace=@ledger/api --include-workspace-root=false && npm cache clean --force
COPY --from=build /app/apps/api/dist apps/api/dist
WORKDIR /app/apps/api
USER node
EXPOSE 4000
# Env comes from the platform (MONGODB_URI, JWT_SECRET, SMTP_*, WEB_URL, CORS_ORIGINS).
CMD ["node", "dist/server.js"]
