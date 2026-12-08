package httpapi

import (
	"net/http"

	"github.com/go-chi/chi/v5"

	"campusbite/api/internal/domain"
	"campusbite/api/internal/service"
	"campusbite/api/internal/store"
)

func (s *Server) profile(w http.ResponseWriter, r *http.Request) {
	ctx := r.Context()
	uid := claims(r).UserID
	u, err := s.App.Store.UserByID(ctx, uid)
	if err != nil {
		s.fail(w, r, err)
		return
	}
	orders, coupons, favs, err := s.App.Store.StudentStats(ctx, uid)
	if err != nil {
		s.fail(w, r, err)
		return
	}
	writeJSON(w, http.StatusOK, map[string]any{"user": u, "stats": map[string]int{"orders": orders, "coupons": coupons, "favorites": favs}})
}

func (s *Server) myCoupons(w http.ResponseWriter, r *http.Request) {
	list, err := s.App.Store.UserCoupons(r.Context(), claims(r).UserID, false)
	if err != nil {
		s.fail(w, r, err)
		return
	}
	writeJSON(w, http.StatusOK, nonNil(list))
}

func (s *Server) myFavorites(w http.ResponseWriter, r *http.Request) {
	ids, err := s.App.Store.Favorites(r.Context(), claims(r).UserID)
	if err != nil {
		s.fail(w, r, err)
		return
	}
	shops, err := s.App.Shops(r.Context())
	if err != nil {
		s.fail(w, r, err)
		return
	}
	byID := map[int64]store.Merchant{}
	for _, sh := range shops {
		byID[sh.ID] = sh
	}
	out := []store.Merchant{}
	for _, id := range ids {
		if sh, ok := byID[id]; ok {
			out = append(out, sh)
		}
	}
	writeJSON(w, http.StatusOK, out)
}

func (s *Server) setFavorite(on bool) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		id, err := pathID(r, "merchantID")
		if err != nil {
			s.fail(w, r, err)
			return
		}
		if err := s.App.Store.SetFavorite(r.Context(), claims(r).UserID, id, on); err != nil {
			s.fail(w, r, err)
			return
		}
		writeJSON(w, http.StatusOK, map[string]bool{"favorite": on})
	}
}

func (s *Server) wallet(w http.ResponseWriter, r *http.Request) {
	uid := claims(r).UserID
	u, err := s.App.Store.UserByID(r.Context(), uid)
	if err != nil {
		s.fail(w, r, err)
		return
	}
	txns, err := s.App.Store.WalletTxns(r.Context(), uid, 30)
	if err != nil {
		s.fail(w, r, err)
		return
	}
	writeJSON(w, http.StatusOK, map[string]any{"balance_cents": u.BalanceCents, "transactions": nonNil(txns)})
}

func (s *Server) topUp(w http.ResponseWriter, r *http.Request) {
	var in struct {
		AmountCents int `json:"amount_cents"`
	}
	if err := decode(r, &in); err != nil {
		s.fail(w, r, err)
		return
	}
	if in.AmountCents < 100 || in.AmountCents > 50000 {
		writeError(w, &service.Error{Status: http.StatusBadRequest, Msg: "单次充值 ¥1 – ¥500"})
		return
	}
	bal, err := s.App.Store.TopUp(r.Context(), claims(r).UserID, in.AmountCents)
	if err != nil {
		s.fail(w, r, err)
		return
	}
	writeJSON(w, http.StatusOK, map[string]int{"balance_cents": bal})
}

func (s *Server) getCart(w http.ResponseWriter, r *http.Request) {
	cart, err := s.App.GetCart(r.Context(), claims(r).UserID)
	if err != nil {
		s.fail(w, r, err)
		return
	}
	writeJSON(w, http.StatusOK, cart)
}

func (s *Server) addCartItem(w http.ResponseWriter, r *http.Request) {
	var in service.AddToCartInput
	if err := decode(r, &in); err != nil {
		s.fail(w, r, err)
		return
	}
	cart, line, err := s.App.AddToCart(r.Context(), claims(r).UserID, in)
	if err != nil {
		s.fail(w, r, err)
		return
	}
	writeJSON(w, http.StatusOK, map[string]any{"cart": cart, "line": line})
}

func (s *Server) updateCartItem(w http.ResponseWriter, r *http.Request) {
	var in struct {
		Qty int `json:"qty"`
	}
	if err := decode(r, &in); err != nil {
		s.fail(w, r, err)
		return
	}
	cart, err := s.App.UpdateCartLine(r.Context(), claims(r).UserID, chi.URLParam(r, "lineID"), in.Qty)
	if err != nil {
		s.fail(w, r, err)
		return
	}
	writeJSON(w, http.StatusOK, cart)
}

func (s *Server) deleteCartItem(w http.ResponseWriter, r *http.Request) {
	cart, err := s.App.UpdateCartLine(r.Context(), claims(r).UserID, chi.URLParam(r, "lineID"), 0)
	if err != nil {
		s.fail(w, r, err)
		return
	}
	writeJSON(w, http.StatusOK, cart)
}

func (s *Server) clearCart(w http.ResponseWriter, r *http.Request) {
	cart, err := s.App.ClearCart(r.Context(), claims(r).UserID, int64(queryInt(r, "merchant_id", 0)))
	if err != nil {
		s.fail(w, r, err)
		return
	}
	writeJSON(w, http.StatusOK, cart)
}

func (s *Server) checkout(w http.ResponseWriter, r *http.Request) {
	p, err := s.App.Checkout(r.Context(), claims(r).UserID, int64(queryInt(r, "merchant_id", 0)))
	if err != nil {
		s.fail(w, r, err)
		return
	}
	writeJSON(w, http.StatusOK, p)
}

func (s *Server) placeOrder(w http.ResponseWriter, r *http.Request) {
	var in service.PlaceOrderInput
	if err := decode(r, &in); err != nil {
		s.fail(w, r, err)
		return
	}
	o, err := s.App.PlaceOrder(r.Context(), claims(r).UserID, in)
	if err != nil {
		s.fail(w, r, err)
		return
	}
	writeJSON(w, http.StatusCreated, o)
}

func (s *Server) myOrders(w http.ResponseWriter, r *http.Request) {
	f := store.OrderFilter{UserID: claims(r).UserID, Limit: queryInt(r, "limit", 30)}
	switch r.URL.Query().Get("status") {
	case "active":
		for _, st := range domain.ActiveStatuses {
			f.Statuses = append(f.Statuses, string(st))
		}
	case "history":
		f.Statuses = []string{"completed", "rejected", "cancelled"}
	}
	orders, err := s.App.Store.ListOrders(r.Context(), f)
	if err != nil {
		s.fail(w, r, err)
		return
	}
	for i := range orders {
		if !domain.OrderStatus(orders[i].Status).IsTerminal() {
			if v, err := s.App.OrderView(r.Context(), orders[i].ID); err == nil {
				orders[i] = v
			}
		}
	}
	writeJSON(w, http.StatusOK, nonNil(orders))
}

func (s *Server) ownOrder(w http.ResponseWriter, r *http.Request) (store.Order, bool) {
	id, err := pathID(r, "id")
	if err != nil {
		s.fail(w, r, err)
		return store.Order{}, false
	}
	o, err := s.App.OrderView(r.Context(), id)
	if err != nil || o.UserID != claims(r).UserID {
		writeError(w, &service.Error{Status: http.StatusNotFound, Msg: "订单不存在"})
		return store.Order{}, false
	}
	return o, true
}

func (s *Server) myOrder(w http.ResponseWriter, r *http.Request) {
	if o, ok := s.ownOrder(w, r); ok {
		writeJSON(w, http.StatusOK, o)
	}
}

func (s *Server) studentTransition(action domain.Action) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		id, err := pathID(r, "id")
		if err != nil {
			s.fail(w, r, err)
			return
		}
		reason := ""
		if action == domain.ActionCancel {
			reason = "同学主动取消"
		}
		o, err := s.App.Transition(r.Context(), id, action, domain.ActorStudent, 0, claims(r).UserID, reason)
		if err != nil {
			s.fail(w, r, err)
			return
		}
		writeJSON(w, http.StatusOK, o)
	}
}

func (s *Server) cancelOrder(w http.ResponseWriter, r *http.Request) {
	s.studentTransition(domain.ActionCancel)(w, r)
}

func (s *Server) confirmPickup(w http.ResponseWriter, r *http.Request) {
	s.studentTransition(domain.ActionComplete)(w, r)
}

func (s *Server) reorder(w http.ResponseWriter, r *http.Request) {
	id, err := pathID(r, "id")
	if err != nil {
		s.fail(w, r, err)
		return
	}
	cart, skipped, err := s.App.Reorder(r.Context(), claims(r).UserID, id)
	if err != nil {
		s.fail(w, r, err)
		return
	}
	writeJSON(w, http.StatusOK, map[string]any{"cart": cart, "skipped": nonNil(skipped)})
}

func (s *Server) reviewOrder(w http.ResponseWriter, r *http.Request) {
	id, err := pathID(r, "id")
	if err != nil {
		s.fail(w, r, err)
		return
	}
	var in service.ReviewInput
	if err := decode(r, &in); err != nil {
		s.fail(w, r, err)
		return
	}
	rev, err := s.App.CreateReview(r.Context(), claims(r).UserID, id, in)
	if err != nil {
		s.fail(w, r, err)
		return
	}
	writeJSON(w, http.StatusCreated, rev)
}

func (s *Server) reviewTags(w http.ResponseWriter, r *http.Request) {
	writeJSON(w, http.StatusOK, service.ReviewTags)
}
