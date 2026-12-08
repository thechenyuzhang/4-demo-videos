#!/usr/bin/env bash
# Validate every deploy artefact locally — no cluster, no cloud, no registry.
#   deploy/validate.sh            (tools are picked up from PATH or ../.tools/bin)
# Checks: docker compose config · kustomize render + kubeconform (strict) ·
#         helm lint + helm template | kubeconform · actionlint
set -euo pipefail
cd "$(dirname "$0")/.."
export PATH="$PWD/.tools/bin:$PATH"
K8S_VERSION="${K8S_VERSION:-1.33.0}"
CRD_SCHEMAS='https://raw.githubusercontent.com/datreeio/CRDs-catalog/main/{{.Group}}/{{.ResourceKind}}_{{.ResourceAPIVersion}}.json'
kc() { kubeconform -strict -summary -kubernetes-version "$K8S_VERSION" -schema-location default -schema-location "$CRD_SCHEMAS" "$@"; }
step() { printf '\n\033[1;36m▶ %s\033[0m\n' "$*"; }

step "docker compose (deps + app profile)"
docker compose -p campusbite -f deploy/docker-compose.yml config -q
docker compose -p campusbite -f deploy/docker-compose.yml --profile app config -q
echo "compose OK"

for target in overlays/staging overlays/production addons/monitoring addons/dev-dependencies; do
  step "kustomize + kubeconform: deploy/k8s/$target"
  kubectl kustomize "deploy/k8s/$target" | kc -
done
step "kubeconform: secret.example.yaml"
kc deploy/k8s/base/secret.example.yaml

if command -v helm >/dev/null 2>&1; then
  step "helm lint"
  helm lint deploy/helm/campusbite
  helm lint deploy/helm/campusbite -f deploy/helm/campusbite/values-production.yaml
  step "helm template + kubeconform (default values)"
  helm template campusbite deploy/helm/campusbite --namespace campusbite | kc -
  step "helm template + kubeconform (production values + monitoring)"
  helm template campusbite deploy/helm/campusbite --namespace campusbite \
    -f deploy/helm/campusbite/values-production.yaml --set serviceMonitor.enabled=true | kc -
else
  echo "helm not found — skipping chart validation"
fi

if command -v actionlint >/dev/null 2>&1; then
  step "actionlint"
  actionlint .github/workflows/*.yml
  echo "actionlint OK"
fi
printf '\n\033[1;32m✔ all deploy artefacts valid\033[0m\n'
