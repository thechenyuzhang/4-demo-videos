package auth

import (
	"net/http/httptest"
	"testing"
	"time"
)

func TestIssueAndParse(t *testing.T) {
	now := time.Now()
	iss := NewIssuer("secret", time.Hour)
	tests := []struct {
		name    string
		token   func() string
		wantErr bool
		wantUID int64
	}{
		{"valid student", func() string { s, _ := iss.Issue(7, RoleStudent, 0, "林小满", now); return s }, false, 7},
		{"valid merchant", func() string { s, _ := iss.Issue(9, RoleMerchant, 3, "店长", now); return s }, false, 9},
		{"expired", func() string { s, _ := iss.Issue(7, RoleStudent, 0, "x", now.Add(-2*time.Hour)); return s }, true, 0},
		{"wrong secret", func() string { s, _ := NewIssuer("other", time.Hour).Issue(7, RoleStudent, 0, "x", now); return s }, true, 0},
		{"garbage", func() string { return "not-a-jwt" }, true, 0},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			c, err := iss.Parse(tt.token())
			if (err != nil) != tt.wantErr {
				t.Fatalf("err = %v, wantErr %v", err, tt.wantErr)
			}
			if err == nil && c.UserID != tt.wantUID {
				t.Fatalf("uid = %d, want %d", c.UserID, tt.wantUID)
			}
		})
	}
}

func TestPassword(t *testing.T) {
	h, err := HashPassword("campus123")
	if err != nil {
		t.Fatal(err)
	}
	for _, tt := range []struct {
		pw   string
		want bool
	}{{"campus123", true}, {"campus124", false}, {"", false}} {
		if got := CheckPassword(h, tt.pw); got != tt.want {
			t.Errorf("CheckPassword(%q) = %v", tt.pw, got)
		}
	}
}

func TestTokenFromRequest(t *testing.T) {
	tests := []struct {
		name, header, url, want string
	}{
		{"bearer header", "Bearer abc", "/x", "abc"},
		{"query param", "", "/ws?token=xyz", "xyz"},
		{"header wins", "Bearer h", "/ws?token=q", "h"},
		{"none", "", "/x", ""},
	}
	for _, tt := range tests {
		r := httptest.NewRequest("GET", tt.url, nil)
		if tt.header != "" {
			r.Header.Set("Authorization", tt.header)
		}
		if got := TokenFromRequest(r); got != tt.want {
			t.Errorf("%s: got %q want %q", tt.name, got, tt.want)
		}
	}
}
