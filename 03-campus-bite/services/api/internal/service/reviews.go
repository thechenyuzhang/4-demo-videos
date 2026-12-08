package service

import (
	"context"
	"errors"
	"slices"
	"strings"

	"campusbite/api/internal/realtime"
	"campusbite/api/internal/store"
)

// ReviewTags are the quick tags offered in the review sheet.
var ReviewTags = []string{"味道赞", "分量足", "出餐快", "包装好", "性价比高", "食材新鲜", "辣度刚好", "偏咸", "偏油", "等太久"}

// ReviewInput is a student's review.
type ReviewInput struct {
	Rating  int      `json:"rating"`
	Tags    []string `json:"tags"`
	Content string   `json:"content"`
}

// CreateReview stores a review and notifies the merchant's inbox.
func (a *App) CreateReview(ctx context.Context, uid, orderID int64, in ReviewInput) (store.Review, error) {
	if in.Rating < 1 || in.Rating > 5 {
		return store.Review{}, userErr(400, "请为本单打分")
	}
	content := strings.TrimSpace(in.Content)
	if len([]rune(content)) > 300 {
		return store.Review{}, userErr(400, "评价最多 300 字")
	}
	var tags []string
	for _, t := range in.Tags {
		if slices.Contains(ReviewTags, t) && !slices.Contains(tags, t) {
			tags = append(tags, t)
		}
	}
	r, err := a.Store.CreateReview(ctx, uid, orderID, in.Rating, tags, content, a.Now())
	switch {
	case errors.Is(err, store.ErrNotFound):
		return r, userErr(404, "订单不存在")
	case errors.Is(err, store.ErrNotReviewable):
		return r, userErr(409, "取餐完成后才能评价哦")
	case errors.Is(err, store.ErrAlreadyReviewed):
		return r, userErr(409, "这单已经评价过了")
	case err != nil:
		return r, err
	}
	a.InvalidateMerchants(ctx)
	if u, err := a.Store.UserByID(ctx, uid); err == nil {
		r.UserName, r.UserAvatar = u.Name, u.Avatar
	}
	if o, err := a.Store.GetOrder(ctx, orderID); err == nil {
		var names []string
		for _, it := range o.Items {
			names = append(names, it.Name)
		}
		r.Items = strings.Join(names, "、")
	}
	a.Bus.Publish(ctx, realtime.MerchantTopic(r.MerchantID), "review.created", r)
	return r, nil
}

// ReplyReview stores a merchant reply and notifies the student.
func (a *App) ReplyReview(ctx context.Context, merchantID, reviewID int64, reply string) (store.Review, error) {
	reply = strings.TrimSpace(reply)
	if reply == "" || len([]rune(reply)) > 200 {
		return store.Review{}, userErr(400, "回复内容需在 1–200 字之间")
	}
	r, err := a.Store.ReplyReview(ctx, merchantID, reviewID, reply, a.Now())
	if errors.Is(err, store.ErrNotFound) {
		return r, userErr(404, "评价不存在")
	}
	if err != nil {
		return r, err
	}
	a.Bus.Publish(ctx, realtime.UserTopic(r.UserID), "review.replied", r)
	return r, nil
}

// Reorder copies the items of a past order back into the cart.
func (a *App) Reorder(ctx context.Context, uid, orderID int64) (Cart, []string, error) {
	o, err := a.Store.GetOrder(ctx, orderID)
	if err != nil || o.UserID != uid {
		return Cart{}, nil, userErr(404, "订单不存在")
	}
	var skipped []string
	added := 0
	for _, it := range o.Items {
		if it.DishID == nil {
			skipped = append(skipped, it.Name)
			continue
		}
		if _, _, err := a.AddToCart(ctx, uid, AddToCartInput{DishID: *it.DishID, Qty: it.Qty, Options: it.Options}); err != nil {
			skipped = append(skipped, it.Name)
			continue
		}
		added++
	}
	if added == 0 {
		return Cart{}, skipped, userErr(409, "这单的菜品都已售罄或下架啦")
	}
	cart, err := a.GetCart(ctx, uid)
	return cart, skipped, err
}
