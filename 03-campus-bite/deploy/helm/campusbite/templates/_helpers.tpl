{{/* Chart name. */}}
{{- define "campusbite.name" -}}
{{- default .Chart.Name .Values.nameOverride | trunc 63 | trimSuffix "-" -}}
{{- end -}}

{{/* Fully qualified release name. */}}
{{- define "campusbite.fullname" -}}
{{- if .Values.fullnameOverride -}}
{{- .Values.fullnameOverride | trunc 63 | trimSuffix "-" -}}
{{- else if contains (include "campusbite.name" .) .Release.Name -}}
{{- .Release.Name | trunc 63 | trimSuffix "-" -}}
{{- else -}}
{{- printf "%s-%s" .Release.Name (include "campusbite.name" .) | trunc 63 | trimSuffix "-" -}}
{{- end -}}
{{- end -}}

{{/* Labels shared by every object (combine with selectorLabels on workloads). */}}
{{- define "campusbite.commonLabels" -}}
helm.sh/chart: {{ printf "%s-%s" .Chart.Name .Chart.Version | replace "+" "_" }}
app.kubernetes.io/part-of: campusbite
app.kubernetes.io/version: {{ .Chart.AppVersion | quote }}
app.kubernetes.io/managed-by: {{ .Release.Service }}
{{- end -}}

{{/* Common labels for objects without component selector labels. */}}
{{- define "campusbite.labels" -}}
{{ include "campusbite.commonLabels" . }}
app.kubernetes.io/instance: {{ .Release.Name }}
{{- end -}}

{{/* Selector labels for a component: include "campusbite.selectorLabels" (dict "ctx" . "component" "api") */}}
{{- define "campusbite.selectorLabels" -}}
app.kubernetes.io/name: {{ include "campusbite.name" .ctx }}-{{ .component }}
app.kubernetes.io/instance: {{ .ctx.Release.Name }}
{{- end -}}

{{/* Image reference: include "campusbite.image" (dict "ctx" . "image" .Values.api.image) */}}
{{- define "campusbite.image" -}}
{{- $tag := .image.tag | default .ctx.Values.image.tag | default .ctx.Chart.AppVersion -}}
{{- printf "%s/%s:%s" .ctx.Values.global.imageRegistry .image.repository $tag -}}
{{- end -}}

{{/* Name of the Secret holding DATABASE_URL / REDIS_URL / JWT_SECRET / ADMIN_TOKEN. */}}
{{- define "campusbite.secretName" -}}
{{- if .Values.secret.create -}}
{{- printf "%s-secrets" (include "campusbite.fullname" .) -}}
{{- else -}}
{{- .Values.existingSecret -}}
{{- end -}}
{{- end -}}

{{- define "campusbite.validate" -}}
{{- if and (not .Values.existingSecret) (not .Values.secret.create) -}}
{{- fail "Set existingSecret=<name> (recommended) or secret.create=true with secret.values" -}}
{{- end -}}
{{- if not (has .Values.migrations.mode (list "hook" "initContainer")) -}}
{{- fail "migrations.mode must be hook or initContainer" -}}
{{- end -}}
{{- end -}}
