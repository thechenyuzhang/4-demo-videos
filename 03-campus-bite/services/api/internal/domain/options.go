package domain

import (
	"fmt"
	"slices"
	"strings"
)

// OptionChoice is one selectable value inside an option group (e.g. 微辣).
type OptionChoice struct {
	Name       string `json:"name"`
	PriceCents int    `json:"price_cents"`
}

// OptionGroup is a customisation dimension of a dish (辣度 / 加料 / 规格 …).
type OptionGroup struct {
	Name     string         `json:"name"`
	Type     string         `json:"type"` // "single" | "multi"
	Required bool           `json:"required"`
	Max      int            `json:"max,omitempty"`
	Default  string         `json:"default,omitempty"`
	Choices  []OptionChoice `json:"choices"`
}

// Selection maps a group name to the chosen choice names.
type Selection map[string][]string

// OptionError describes why a selection is not acceptable.
type OptionError struct{ Msg string }

func (e *OptionError) Error() string { return e.Msg }

// Normalize validates sel against groups, fills defaults for required single
// groups that were left empty, and returns the cleaned selection plus the
// total price delta of the chosen options.
func Normalize(groups []OptionGroup, sel Selection) (Selection, int, error) {
	out := Selection{}
	delta := 0
	for name := range sel {
		if !slices.ContainsFunc(groups, func(g OptionGroup) bool { return g.Name == name }) {
			return nil, 0, &OptionError{fmt.Sprintf("未知规格「%s」", name)}
		}
	}
	for _, g := range groups {
		picked := dedupe(sel[g.Name])
		if len(picked) == 0 && g.Type == "single" && (g.Required || g.Default != "") {
			def := g.Default
			if def == "" && len(g.Choices) > 0 {
				def = g.Choices[0].Name
			}
			if def != "" {
				picked = []string{def}
			}
		}
		if g.Required && len(picked) == 0 {
			return nil, 0, &OptionError{fmt.Sprintf("请选择「%s」", g.Name)}
		}
		if g.Type == "single" && len(picked) > 1 {
			return nil, 0, &OptionError{fmt.Sprintf("「%s」只能选一项", g.Name)}
		}
		if g.Type == "multi" && g.Max > 0 && len(picked) > g.Max {
			return nil, 0, &OptionError{fmt.Sprintf("「%s」最多选 %d 项", g.Name, g.Max)}
		}
		for _, p := range picked {
			idx := slices.IndexFunc(g.Choices, func(c OptionChoice) bool { return c.Name == p })
			if idx < 0 {
				return nil, 0, &OptionError{fmt.Sprintf("「%s」没有「%s」", g.Name, p)}
			}
			delta += g.Choices[idx].PriceCents
		}
		if len(picked) > 0 {
			out[g.Name] = picked
		}
	}
	return out, delta, nil
}

// Describe renders a selection in group order, e.g. "中辣 / 加蛋 / 大份".
func Describe(groups []OptionGroup, sel Selection) string {
	var parts []string
	for _, g := range groups {
		parts = append(parts, sel[g.Name]...)
	}
	return strings.Join(parts, " / ")
}

// Key returns a stable identity for a selection so identical cart lines merge.
func Key(groups []OptionGroup, sel Selection) string {
	var parts []string
	for _, g := range groups {
		if v := sel[g.Name]; len(v) > 0 {
			c := slices.Clone(v)
			slices.Sort(c)
			parts = append(parts, g.Name+"="+strings.Join(c, "+"))
		}
	}
	return strings.Join(parts, ";")
}

func dedupe(in []string) []string {
	var out []string
	for _, v := range in {
		v = strings.TrimSpace(v)
		if v != "" && !slices.Contains(out, v) {
			out = append(out, v)
		}
	}
	return out
}
