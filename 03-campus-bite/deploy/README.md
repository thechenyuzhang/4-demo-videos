# 食刻 CampusBite · Deploy / 部署

Everything here is validated **locally** (`deploy/validate.sh`): no cluster, no registry, no cloud account needed.
所有部署产物均可在本地校验，无需集群、镜像仓库或云账号。

```mermaid
flowchart LR
  subgraph Clients
    S[学生端 Expo app<br/>iOS / Android / Web]
    M[商家中心 React SPA]
  end
  subgraph K8s["Kubernetes · namespace campusbite"]
    I[Ingress-NGINX<br/>TLS · cert-manager]
    W1[campusbite-mobile-web<br/>nginx :8080]
    W2[campusbite-merchant<br/>nginx :8080]
    A[campusbite-api ×N<br/>Go :4302 · HPA 2–10]
    J[[migrate<br/>init container / Helm hook]]
  end
  PG[(PostgreSQL 17<br/>managed in prod)]
  R[(Redis 7<br/>cache · cart · rate limit · pub/sub)]
  O[Ollama · qwen3:4b-instruct-8k<br/>local LLM]
  P[Prometheus<br/>ServiceMonitor + rules]
  S -->|HTTPS + WSS| I
  M -->|HTTPS + WSS| I
  I --> W1 & W2
  I -->|/api · /api/v1/ws| A
  A --> PG
  A <-->|cb:events:* pub/sub| R
  A -->|Eino tool calls| O
  J --> PG
  P -->|/metrics| A
```

## Layout / 目录

| Path | What |
|---|---|
| `../services/api/Dockerfile` | Go → `distroless/static:nonroot` (≈33 MB, uid 65532, `HEALTHCHECK` via `campusbite-api healthcheck`) |
| `../apps/merchant/Dockerfile` | Vite build → `nginx-unprivileged` :8080 (≈55 MB, uid 101) |
| `../apps/mobile/Dockerfile` | Expo web export (`expo export --platform web`) → same nginx runtime :8080 (uid 101) |
| `docker/web/` | Shared nginx runtime: SPA fallback, gzip, immutable `/assets` + `/_expo`, `/healthz`, runtime `/config.js` |
| `docker-compose.yml` | Postgres + Redis (dev default) · `api` / `merchant` / `mobile-web` under the `app` profile |
| `k8s/base` | Namespace (PSS *restricted*), ConfigMaps, Deployments, Services, HPA, PDBs, Ingress (+ WebSocket/stream ingress), NetworkPolicies |
| `k8s/overlays/{staging,production}` | Hosts, tags, replicas, resources, HPA bounds |
| `k8s/addons/monitoring` | `ServiceMonitor` + `PrometheusRule` (needs Prometheus Operator CRDs) |
| `k8s/addons/dev-dependencies` | In-cluster Postgres/Redis for kind/minikube **only** |
| `helm/campusbite` | Same stack as a Helm chart (migration hook Job, `helm test`) |
| `../.github/workflows/{ci,cd}.yml` | CI (test · lint · build · manifests · images) and gated CD |

## 1. Local / 本地

```bash
# Dependencies only (what ./dev.sh uses)
docker compose -f deploy/docker-compose.yml up -d
# Whole stack in containers (stop the dev servers first: same ports 4300/4301/4302)
docker compose -f deploy/docker-compose.yml --profile app up --build
```

The web images read the API URL **at container start**: `API_URL` → `/config.js` →
`window.__CAMPUSBITE_CONFIG__.apiUrl`, so one image runs in every environment.
前端镜像在启动时由环境变量 `API_URL` 生成 `/config.js`，同一镜像可用于所有环境。

## 2. Try it on kind / minikube / 本地集群体验

```bash
kind create cluster --name campusbite
for i in api merchant; do docker tag campusbite/$i:local ghcr.io/campusbite/campusbite-$i:1.0.0; done
kind load docker-image --name campusbite ghcr.io/campusbite/campusbite-api:1.0.0 ghcr.io/campusbite/campusbite-merchant:1.0.0

kubectl apply -f deploy/k8s/base/namespace.yaml
kubectl -n campusbite create secret generic campusbite-secrets \
  --from-literal=POSTGRES_PASSWORD=devpass \
  --from-literal=DATABASE_URL='postgres://campusbite:devpass@postgres:5432/campusbite?sslmode=disable' \
  --from-literal=REDIS_URL='redis://redis:6379/0' \
  --from-literal=JWT_SECRET="$(openssl rand -hex 32)" --from-literal=ADMIN_TOKEN="$(openssl rand -hex 16)"
kubectl apply -k deploy/k8s/addons/dev-dependencies
kubectl apply -k deploy/k8s/base
kubectl -n campusbite rollout status deploy/campusbite-api
kubectl -n campusbite exec deploy/campusbite-api -c api -- /campusbite-api seed   # demo data (wipes!)
kubectl -n campusbite port-forward svc/campusbite-api 4302:80
```

`campusbite-mobile-web` stays in `ImagePullBackOff` until its image is built and loaded the same way.
kind's default CNI does not enforce NetworkPolicies; on Calico/Cilium the policies in `base` and the
dev addon already allow API → Postgres/Redis and ingress-nginx → pods.

## 3. Overlays & Helm

```bash
kubectl apply -k deploy/k8s/overlays/staging       # namespace campusbite-staging
kubectl apply -k deploy/k8s/overlays/production

helm upgrade --install campusbite deploy/helm/campusbite -n campusbite --create-namespace \
  -f deploy/helm/campusbite/values-production.yaml --set image.tag=<git-sha>
helm test campusbite -n campusbite
```

Kustomize and Helm render the same topology; pick one per cluster. Kustomize runs
migrations in an init container, Helm in a `pre-install,pre-upgrade` hook Job
(`migrations.mode=initContainer` switches it). Goose takes a Postgres advisory lock,
so concurrent replicas never race.

## 4. Secrets / 密钥

`campusbite-secrets` holds `DATABASE_URL`, `REDIS_URL`, `JWT_SECRET`, `ADMIN_TOKEN`
(+ `POSTGRES_PASSWORD` for the dev addon). It is **never committed**:
`k8s/base/secret.example.yaml` is a template only and is not in the kustomization.
In production create it with External Secrets Operator (AWS Secrets Manager / Vault)
or Sealed Secrets; Helm uses `existingSecret` (`secret.create=true` is for dev only).
`ADMIN_TOKEN` + `DEMO_MODE=false` keep `/api/v1/admin/reset` disabled in prod.

## 5. Scaling & realtime / 扩缩容与实时

* API is stateless: carts, rate limits and the menu cache live in Redis, and WebSocket
  events fan out through Redis pub/sub (`cb:events:*`), so **no sticky sessions** — any
  replica can serve any client. HPA scales on CPU 70 % / memory 80 % (2–10, prod 3–20).
* `campusbite-api-realtime` Ingress gives `/api/v1/ws` and the NDJSON `/api/v1/ai/chat`
  stream 1 h timeouts and `proxy-buffering: off`.
* `GOMEMLIMIT` is set from the memory limit; Go ≥ 1.25 sizes `GOMAXPROCS` from the CPU limit.
* PDBs keep ≥ 1 API pod (prod ≥ 2) during node drains; topology spread across zones/nodes.

## 6. Probes & graceful shutdown / 探针与优雅停机

| Probe | Endpoint | Purpose |
|---|---|---|
| startup | `/healthz` | up to 60 s for first boot |
| liveness | `/healthz` | process alive |
| readiness | `/readyz` | Postgres + Redis reachable; **503 while draining** |

SIGTERM → `preStop` sleep 3 s (endpoints update) → `/readyz` fails → `SHUTDOWN_DRAIN_DELAY`
5 s → `http.Server.Shutdown` (≤ `SHUTDOWN_TIMEOUT` 20 s) → exit; within
`terminationGracePeriodSeconds: 35`. WebSocket clients reconnect to another replica.

## 7. Security / 安全

Non-root numeric UIDs, `readOnlyRootFilesystem` (only `/tmp` and nginx cache are
emptyDirs), all capabilities dropped, `seccompProfile: RuntimeDefault`, no service-account
token, Pod Security *restricted* namespace, default-deny ingress NetworkPolicies.

## 8. Observability / 可观测性

`/metrics` (Prometheus): HTTP RED metrics by route, WebSocket clients, published events,
orders and status transitions, AI turns/tool calls, cache hit ratio, rate-limit rejections,
`campusbite_build_info`. `k8s/addons/monitoring` adds a `ServiceMonitor` and alerts
(5xx ratio, p95 latency, no realtime clients). JSON logs go to stdout; the merchant
console's 云原生运维 page reads `/api/v1/ops/status` (pod, runtime, dependency latency).

## 9. CI/CD

* **ci.yml** — Go vet/test (`-race`, real Postgres + Redis services), migrate + seed smoke,
  golangci-lint; merchant & mobile typecheck/lint/build; `deploy/validate.sh`; Docker builds
  (no push). Path-filtered to `03-campus-bite/**`.
* **cd.yml** — only when repo variable `CD_ENABLED=true`: build multi-arch images with SBOM
  + provenance → GHCR, `helm upgrade` staging + `helm test`, production behind a
  required-reviewer environment. Tag `campusbite-v*` or run manually.
* GitHub only runs workflows from the repository root: copy them to `.github/workflows/`
  if this folder is not the repo root (paths already assume `03-campus-bite/`).

## 10. Validate / 校验

```bash
deploy/validate.sh   # compose config · kustomize | kubeconform -strict · helm lint/template | kubeconform · actionlint
```
