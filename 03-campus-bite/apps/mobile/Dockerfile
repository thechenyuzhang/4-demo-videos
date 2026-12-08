# syntax=docker/dockerfile:1.7
# 食刻 CampusBite · student app (Expo) — web export served by nginx.
# Build context is the project root (03-campus-bite/), see deploy/docker-compose.yml:
#   docker build -f apps/mobile/Dockerfile -t campusbite/mobile-web:local .
# EXPO_PUBLIC_API_URL is inlined at build time (Expo); the runtime /config.js
# (API_URL env at container start) wins when the app reads window.__CAMPUSBITE_CONFIG__.

FROM node:24-slim AS build
WORKDIR /app
ENV CI=1 EXPO_NO_TELEMETRY=1
COPY apps/mobile/package.json apps/mobile/package-lock.json ./
RUN --mount=type=cache,target=/root/.npm npm ci --no-audit --no-fund
COPY apps/mobile/ ./
ARG EXPO_PUBLIC_API_URL=""
ENV EXPO_PUBLIC_API_URL=${EXPO_PUBLIC_API_URL}
# Drop any dev placeholder: the runtime one is rendered to /tmp/runtime/config.js.
RUN npx expo export --platform web --output-dir dist && rm -f dist/config.js

FROM nginxinc/nginx-unprivileged:1.29-alpine AS runtime
LABEL org.opencontainers.image.title="campusbite-mobile-web" \
      org.opencontainers.image.description="食刻 CampusBite 学生端 (Expo web export served by nginx)"
COPY deploy/docker/web/nginx.conf /etc/nginx/conf.d/default.conf
COPY deploy/docker/web/security-headers.conf /etc/nginx/snippets/security-headers.conf
COPY deploy/docker/web/config.js.template /etc/campusbite/config.js.template
COPY --chmod=0755 deploy/docker/web/40-campusbite-config.sh /docker-entrypoint.d/40-campusbite-config.sh
COPY --from=build /app/dist /usr/share/nginx/html
USER 101
EXPOSE 8080
HEALTHCHECK --interval=10s --timeout=3s --retries=5 CMD wget -qO- http://127.0.0.1:8080/healthz >/dev/null || exit 1
