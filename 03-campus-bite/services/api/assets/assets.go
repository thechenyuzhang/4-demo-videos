// Package assets embeds the generated food photography and shop banners so the
// API container is fully self-contained (no volume or CDN needed for the demo).
package assets

import "embed"

// FS holds images/{dishes,shops,banners}/*.webp.
//
//go:embed all:images
var FS embed.FS
