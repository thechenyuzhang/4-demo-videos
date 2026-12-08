# syntax=docker/dockerfile:1.7
# CampusBite API — multi-stage build → distroless static image (~20 MB, non-root).
# The binary embeds SQL migrations, the OpenAPI spec and all food photography.

ARG GO_VERSION=1.26

FROM --platform=$BUILDPLATFORM golang:${GO_VERSION}-alpine AS build
WORKDIR /src
ENV CGO_ENABLED=0 GOFLAGS=-trimpath
COPY go.mod go.sum ./
RUN --mount=type=cache,target=/go/pkg/mod go mod download
COPY . .
ARG TARGETOS=linux
ARG TARGETARCH
RUN --mount=type=cache,target=/go/pkg/mod \
    --mount=type=cache,target=/root/.cache/go-build \
    GOOS=$TARGETOS GOARCH=$TARGETARCH go build -ldflags="-s -w" -o /out/campusbite-api ./cmd/campusbite-api

FROM gcr.io/distroless/static-debian12:nonroot
ARG APP_VERSION=1.0.0
ARG GIT_COMMIT=dev
LABEL org.opencontainers.image.title="campusbite-api" \
      org.opencontainers.image.description="食刻 CampusBite · Go API (REST + WebSocket + AI assistant)" \
      org.opencontainers.image.version="${APP_VERSION}" \
      org.opencontainers.image.revision="${GIT_COMMIT}" \
      org.opencontainers.image.source="https://github.com/campusbite/campusbite"
ENV APP_VERSION=${APP_VERSION} \
    GIT_COMMIT=${GIT_COMMIT} \
    API_ADDR=:4302 \
    TZ=Asia/Shanghai
COPY --from=build /out/campusbite-api /campusbite-api
# numeric UID so Kubernetes runAsNonRoot can verify it (distroless "nonroot")
USER 65532:65532
EXPOSE 4302
HEALTHCHECK --interval=15s --timeout=4s --start-period=20s --retries=3 CMD ["/campusbite-api", "healthcheck"]
ENTRYPOINT ["/campusbite-api"]
CMD ["serve"]
