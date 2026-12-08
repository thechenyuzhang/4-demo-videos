// Package apispec embeds the OpenAPI document served at /openapi.yaml.
package apispec

import _ "embed"

// OpenAPI is the OpenAPI 3.1 description of the CampusBite API.
//
//go:embed openapi.yaml
var OpenAPI []byte
