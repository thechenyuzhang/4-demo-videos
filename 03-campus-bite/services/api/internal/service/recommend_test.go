package service

import (
	"testing"

	"campusbite/api/internal/domain"
	"campusbite/api/internal/store"
)

func fixture() ([]store.Dish, map[int64]store.Merchant) {
	shops := map[int64]store.Merchant{
		1: {ID: 1, Name: "川湘小炒", Category: "canteen", IsOpen: true, Rating: 4.8, WaitMinutes: 18},
		2: {ID: 2, Name: "面食坊", Category: "noodles", IsOpen: true, Rating: 4.7, WaitMinutes: 6},
		3: {ID: 3, Name: "清真餐厅", Category: "halal", IsOpen: true, Rating: 4.9, WaitMinutes: 9},
		4: {ID: 4, Name: "轻食沙拉", Category: "light", IsOpen: true, Rating: 4.6, WaitMinutes: 5},
		5: {ID: 5, Name: "夜宵烧烤", Category: "bbq", IsOpen: false, Rating: 4.5, WaitMinutes: 6},
	}
	dishes := []store.Dish{
		{ID: 1, MerchantID: 1, Name: "麻辣香锅", PriceCents: 2600, Spicy: 3, Tags: []string{"招牌"}, MonthlySales: 900},
		{ID: 2, MerchantID: 1, Name: "番茄炒蛋饭", PriceCents: 1200, Spicy: 0, Tags: []string{"素食"}, MonthlySales: 500},
		{ID: 3, MerchantID: 2, Name: "红烧牛肉面", PriceCents: 1600, Spicy: 1, Tags: []string{"招牌"}, MonthlySales: 1200},
		{ID: 4, MerchantID: 2, Name: "葱油拌面", PriceCents: 1000, Spicy: 0, Tags: []string{"素食"}, MonthlySales: 300},
		{ID: 5, MerchantID: 3, Name: "大盘鸡拌面", PriceCents: 2200, Spicy: 2, MonthlySales: 700},
		{ID: 6, MerchantID: 4, Name: "鸡胸藜麦碗", PriceCents: 2800, Spicy: 0, Calories: 480, Tags: []string{"低脂", "高蛋白"}, MonthlySales: 400},
		{ID: 7, MerchantID: 5, Name: "羊肉串", PriceCents: 1500, Spicy: 2, MonthlySales: 2000},
		{ID: 8, MerchantID: 2, Name: "油泼扯面", PriceCents: 1500, Spicy: 2, IsSoldOut: true, MonthlySales: 800},
	}
	return dishes, shops
}

func ids(items []Recommendation) []int64 {
	var out []int64
	for _, it := range items {
		out = append(out, it.Dish.ID)
	}
	return out
}

func TestRecommend(t *testing.T) {
	dishes, shops := fixture()
	tests := []struct {
		name        string
		q           RecommendQuery
		wantFirst   int64
		wantExclude []int64
		wantRelaxed []string
		wantLen     int
	}{
		{"noodles under 20, fast", RecommendQuery{BudgetCents: 2000, Craving: []string{"面"}, MaxWait: 10}, 3, []int64{5, 8}, nil, 2},
		{"spicy lover", RecommendQuery{Spicy: "特辣"}, 1, []int64{7, 8}, nil, 2},
		{"halal only", RecommendQuery{Dietary: []string{"清真"}}, 5, []int64{1, 3}, nil, 1},
		{"low fat", RecommendQuery{Dietary: []string{"低脂"}}, 6, nil, nil, 1},
		{"no spice vegetarian", RecommendQuery{Spicy: "不辣", Dietary: []string{"素食"}}, 4, []int64{1}, nil, 2},
		{"closed shop and sold out excluded", RecommendQuery{Count: 5}, 3, []int64{7, 8}, nil, 5},
		{"impossible wait relaxed", RecommendQuery{MaxWait: 1, Craving: []string{"香锅"}}, 1, nil, []string{"等待时间"}, 1},
		{"impossible budget relaxed", RecommendQuery{BudgetCents: 100}, 3, nil, []string{"预算"}, 3},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			res := Recommend(dishes, shops, tt.q)
			got := ids(res.Items)
			if len(got) != tt.wantLen {
				t.Fatalf("got %v (len %d), want len %d", got, len(got), tt.wantLen)
			}
			if got[0] != tt.wantFirst {
				t.Errorf("first = %d, want %d (all %v)", got[0], tt.wantFirst, got)
			}
			for _, ex := range tt.wantExclude {
				for _, g := range got {
					if g == ex {
						t.Errorf("dish %d should be excluded: %v", ex, got)
					}
				}
			}
			if len(res.Relaxed) != len(tt.wantRelaxed) || (len(tt.wantRelaxed) > 0 && res.Relaxed[0] != tt.wantRelaxed[0]) {
				t.Errorf("relaxed = %v, want %v", res.Relaxed, tt.wantRelaxed)
			}
		})
	}
}

func TestRecommendDiversity(t *testing.T) {
	dishes, shops := fixture()
	extra := []store.Dish{
		{ID: 20, MerchantID: 2, Name: "炸酱面", PriceCents: 1400, MonthlySales: 1100},
		{ID: 21, MerchantID: 2, Name: "西红柿鸡蛋面", PriceCents: 1300, MonthlySales: 1000},
	}
	res := Recommend(append(dishes, extra...), shops, RecommendQuery{Craving: []string{"面"}, Count: 5})
	per := map[int64]int{}
	for _, it := range res.Items {
		per[it.Dish.MerchantID]++
	}
	if per[2] > 2 {
		t.Fatalf("shop 2 appears %d times; max 2", per[2])
	}
}

func TestMatchPreferences(t *testing.T) {
	groups := []domain.OptionGroup{
		{Name: "辣度", Type: "single", Choices: []domain.OptionChoice{{Name: "不辣"}, {Name: "微辣"}, {Name: "特辣"}}},
		{Name: "加料", Type: "multi", Max: 2, Choices: []domain.OptionChoice{{Name: "加蛋"}, {Name: "加肉"}, {Name: "加面"}}},
		{Name: "规格", Type: "single", Choices: []domain.OptionChoice{{Name: "标准"}, {Name: "大份"}}},
	}
	tests := []struct {
		text string
		want map[string]int
	}{
		{"微辣，加蛋，大份", map[string]int{"辣度": 1, "加料": 1, "规格": 1}},
		{"加蛋加肉加面", map[string]int{"加料": 2}},
		{"", map[string]int{}},
		{"随便", map[string]int{}},
	}
	for _, tt := range tests {
		got := MatchPreferences(groups, tt.text)
		if len(got) != len(tt.want) {
			t.Errorf("%q: got %v want %v", tt.text, got, tt.want)
			continue
		}
		for g, n := range tt.want {
			if len(got[g]) != n {
				t.Errorf("%q: group %s got %v", tt.text, g, got[g])
			}
		}
	}
}

func TestMatchPreferencesSynonyms(t *testing.T) {
	chili := []domain.OptionGroup{
		{Name: "辣子", Type: "single", Choices: []domain.OptionChoice{{Name: "不加辣"}, {Name: "少辣"}, {Name: "正常辣"}, {Name: "多辣"}}},
		{Name: "加料", Type: "multi", Max: 3, Choices: []domain.OptionChoice{{Name: "加面"}, {Name: "加卤蛋"}, {Name: "加牛肉"}}},
	}
	tests := []struct{ text, group, want string }{
		{"微辣", "辣子", "少辣"},
		{"不要辣", "辣子", "不加辣"},
		{"中辣", "辣子", "正常辣"},
		{"特辣 加蛋", "辣子", "多辣"},
		{"特辣 加蛋", "加料", "加卤蛋"},
	}
	for _, tt := range tests {
		got := MatchPreferences(chili, tt.text)
		if len(got[tt.group]) != 1 || got[tt.group][0] != tt.want {
			t.Errorf("%q: %s = %v, want %s", tt.text, tt.group, got[tt.group], tt.want)
		}
	}
}

func TestPickupSlots(t *testing.T) {
	now := mustTime("2026-09-01T11:52:00+08:00")
	slots := pickupSlots(now, 12)
	if slots[0].Value != "" || len(slots) != 7 {
		t.Fatalf("unexpected slots %+v", slots)
	}
	if slots[1].Label != "12:15" {
		t.Errorf("first scheduled slot = %s, want 12:15", slots[1].Label)
	}
}
