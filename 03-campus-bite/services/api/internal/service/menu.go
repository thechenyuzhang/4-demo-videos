package service

import (
	"context"
	"errors"
	"strings"

	"campusbite/api/internal/realtime"
	"campusbite/api/internal/store"
)

// MenuChange is broadcast to every client when a merchant edits the menu so
// prices / sold-out flags update instantly in the student app.
type MenuChange struct {
	MerchantID int64       `json:"merchant_id"`
	Dish       *store.Dish `json:"dish,omitempty"`
	DeletedID  int64       `json:"deleted_id,omitempty"`
	Structure  bool        `json:"structure,omitempty"`
}

func (a *App) menuChanged(ctx context.Context, ch MenuChange) {
	a.InvalidateMenu(ctx, ch.MerchantID)
	a.Bus.Publish(ctx, realtime.BroadcastTopic, "menu.updated", ch)
}

// CreateDish adds a dish to the merchant's menu.
func (a *App) CreateDish(ctx context.Context, merchantID int64, in store.DishInput) (store.Dish, error) {
	if err := in.Validate(true); err != nil {
		return store.Dish{}, userErr(400, "%s", err.Error())
	}
	d, err := a.Store.CreateDish(ctx, merchantID, in)
	if err != nil {
		return d, err
	}
	a.menuChanged(ctx, MenuChange{MerchantID: merchantID, Dish: &d, Structure: true})
	return d, nil
}

// UpdateDish patches a dish (price, sold-out, …).
func (a *App) UpdateDish(ctx context.Context, merchantID, id int64, in store.DishInput) (store.Dish, error) {
	if err := in.Validate(false); err != nil {
		return store.Dish{}, userErr(400, "%s", err.Error())
	}
	d, err := a.Store.UpdateDish(ctx, merchantID, id, in)
	if errors.Is(err, store.ErrNotFound) {
		return d, userErr(404, "菜品不存在")
	}
	if err != nil {
		return d, err
	}
	a.menuChanged(ctx, MenuChange{MerchantID: merchantID, Dish: &d, Structure: in.CategoryID != nil || in.Sort != nil})
	return d, nil
}

// DeleteDish removes a dish.
func (a *App) DeleteDish(ctx context.Context, merchantID, id int64) error {
	err := a.Store.DeleteDish(ctx, merchantID, id)
	if errors.Is(err, store.ErrNotFound) {
		return userErr(404, "菜品不存在")
	}
	if err != nil {
		return err
	}
	a.menuChanged(ctx, MenuChange{MerchantID: merchantID, DeletedID: id, Structure: true})
	return nil
}

// CategoryInput creates or renames a menu category.
type CategoryInput struct {
	Name *string `json:"name"`
	Icon *string `json:"icon"`
}

// CreateCategory adds a menu category.
func (a *App) CreateCategory(ctx context.Context, merchantID int64, in CategoryInput) (store.Category, error) {
	if in.Name == nil || strings.TrimSpace(*in.Name) == "" {
		return store.Category{}, userErr(400, "分类名称不能为空")
	}
	icon := ""
	if in.Icon != nil {
		icon = *in.Icon
	}
	c, err := a.Store.CreateCategory(ctx, merchantID, strings.TrimSpace(*in.Name), icon)
	if err == nil {
		a.menuChanged(ctx, MenuChange{MerchantID: merchantID, Structure: true})
	}
	return c, err
}

// UpdateCategory renames a category.
func (a *App) UpdateCategory(ctx context.Context, merchantID, id int64, in CategoryInput) error {
	err := a.Store.UpdateCategory(ctx, merchantID, id, in.Name, in.Icon)
	if errors.Is(err, store.ErrNotFound) {
		return userErr(404, "分类不存在")
	}
	if err == nil {
		a.menuChanged(ctx, MenuChange{MerchantID: merchantID, Structure: true})
	}
	return err
}

// DeleteCategory removes a category.
func (a *App) DeleteCategory(ctx context.Context, merchantID, id int64) error {
	err := a.Store.DeleteCategory(ctx, merchantID, id)
	if errors.Is(err, store.ErrNotFound) {
		return userErr(404, "分类不存在")
	}
	if err == nil {
		a.menuChanged(ctx, MenuChange{MerchantID: merchantID, Structure: true})
	}
	return err
}
