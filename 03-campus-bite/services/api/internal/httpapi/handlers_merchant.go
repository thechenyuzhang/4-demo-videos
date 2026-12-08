package httpapi

import (
	"net/http"
	"time"

	"github.com/go-chi/chi/v5"

	"campusbite/api/internal/domain"
	"campusbite/api/internal/service"
	"campusbite/api/internal/store"
)

func mid(r *http.Request) int64 { return claims(r).MerchantID }

func (s *Server) merchantStore(w http.ResponseWriter, r *http.Request) {
	shop, err := s.App.Shop(r.Context(), mid(r))
	if err != nil {
		s.fail(w, r, err)
		return
	}
	writeJSON(w, http.StatusOK, shop)
}

func (s *Server) updateStore(w http.ResponseWriter, r *http.Request) {
	var in store.StoreSettings
	if err := decode(r, &in); err != nil {
		s.fail(w, r, err)
		return
	}
	shop, err := s.App.UpdateStore(r.Context(), mid(r), in)
	if err != nil {
		s.fail(w, r, err)
		return
	}
	writeJSON(w, http.StatusOK, shop)
}

func (s *Server) merchantOrders(w http.ResponseWriter, r *http.Request) {
	since := store.StartOfDay(time.Now())
	f := store.OrderFilter{MerchantID: mid(r), Since: &since, Limit: queryInt(r, "limit", 120)}
	if r.URL.Query().Get("scope") == "active" {
		for _, st := range domain.ActiveStatuses {
			f.Statuses = append(f.Statuses, string(st))
		}
		f.Since = nil
	}
	orders, err := s.App.Store.ListOrders(r.Context(), f)
	if err != nil {
		s.fail(w, r, err)
		return
	}
	queue, err := s.App.Store.KitchenQueue(r.Context(), mid(r))
	if err == nil {
		pos := map[int64]int{}
		for i, k := range queue {
			pos[k.ID] = i + 1
		}
		for i := range orders {
			orders[i].QueuePosition = pos[orders[i].ID]
			orders[i].QueueTotal = len(queue)
		}
	}
	writeJSON(w, http.StatusOK, nonNil(orders))
}

func (s *Server) merchantTransition(w http.ResponseWriter, r *http.Request) {
	id, err := pathID(r, "id")
	if err != nil {
		s.fail(w, r, err)
		return
	}
	action := domain.Action(chi.URLParam(r, "action"))
	switch action {
	case domain.ActionAccept, domain.ActionStart, domain.ActionReady, domain.ActionComplete, domain.ActionReject:
	default:
		writeError(w, &service.Error{Status: http.StatusBadRequest, Msg: "未知操作"})
		return
	}
	var in struct {
		Reason string `json:"reason"`
	}
	if r.ContentLength > 0 {
		if err := decode(r, &in); err != nil {
			s.fail(w, r, err)
			return
		}
	}
	o, err := s.App.Transition(r.Context(), id, action, domain.ActorMerchant, mid(r), 0, in.Reason)
	if err != nil {
		s.fail(w, r, err)
		return
	}
	writeJSON(w, http.StatusOK, o)
}

func (s *Server) merchantMenu(w http.ResponseWriter, r *http.Request) {
	menu, err := s.App.Store.Menu(r.Context(), mid(r))
	if err != nil {
		s.fail(w, r, err)
		return
	}
	writeJSON(w, http.StatusOK, menu)
}

func (s *Server) createDish(w http.ResponseWriter, r *http.Request) {
	var in store.DishInput
	if err := decode(r, &in); err != nil {
		s.fail(w, r, err)
		return
	}
	d, err := s.App.CreateDish(r.Context(), mid(r), in)
	if err != nil {
		s.fail(w, r, err)
		return
	}
	writeJSON(w, http.StatusCreated, d)
}

func (s *Server) updateDish(w http.ResponseWriter, r *http.Request) {
	id, err := pathID(r, "id")
	if err != nil {
		s.fail(w, r, err)
		return
	}
	var in store.DishInput
	if err := decode(r, &in); err != nil {
		s.fail(w, r, err)
		return
	}
	d, err := s.App.UpdateDish(r.Context(), mid(r), id, in)
	if err != nil {
		s.fail(w, r, err)
		return
	}
	writeJSON(w, http.StatusOK, d)
}

func (s *Server) deleteDish(w http.ResponseWriter, r *http.Request) {
	id, err := pathID(r, "id")
	if err != nil {
		s.fail(w, r, err)
		return
	}
	if err := s.App.DeleteDish(r.Context(), mid(r), id); err != nil {
		s.fail(w, r, err)
		return
	}
	w.WriteHeader(http.StatusNoContent)
}

func (s *Server) createCategory(w http.ResponseWriter, r *http.Request) {
	var in service.CategoryInput
	if err := decode(r, &in); err != nil {
		s.fail(w, r, err)
		return
	}
	c, err := s.App.CreateCategory(r.Context(), mid(r), in)
	if err != nil {
		s.fail(w, r, err)
		return
	}
	writeJSON(w, http.StatusCreated, c)
}

func (s *Server) updateCategory(w http.ResponseWriter, r *http.Request) {
	id, err := pathID(r, "id")
	if err != nil {
		s.fail(w, r, err)
		return
	}
	var in service.CategoryInput
	if err := decode(r, &in); err != nil {
		s.fail(w, r, err)
		return
	}
	if err := s.App.UpdateCategory(r.Context(), mid(r), id, in); err != nil {
		s.fail(w, r, err)
		return
	}
	w.WriteHeader(http.StatusNoContent)
}

func (s *Server) deleteCategory(w http.ResponseWriter, r *http.Request) {
	id, err := pathID(r, "id")
	if err != nil {
		s.fail(w, r, err)
		return
	}
	if err := s.App.DeleteCategory(r.Context(), mid(r), id); err != nil {
		s.fail(w, r, err)
		return
	}
	w.WriteHeader(http.StatusNoContent)
}

func (s *Server) analytics(w http.ResponseWriter, r *http.Request) {
	a, err := s.App.Store.MerchantAnalytics(r.Context(), mid(r), time.Now())
	if err != nil {
		s.fail(w, r, err)
		return
	}
	writeJSON(w, http.StatusOK, a)
}

func (s *Server) merchantReviews(w http.ResponseWriter, r *http.Request) {
	f := store.ReviewFilter{MerchantID: mid(r), Unreplied: r.URL.Query().Get("filter") == "unreplied", Limit: queryInt(r, "limit", 50)}
	list, err := s.App.Store.ListReviews(r.Context(), f)
	if err != nil {
		s.fail(w, r, err)
		return
	}
	sum, err := s.App.Store.SummarizeReviews(r.Context(), mid(r))
	if err != nil {
		s.fail(w, r, err)
		return
	}
	writeJSON(w, http.StatusOK, map[string]any{"summary": sum, "reviews": nonNil(list)})
}

func (s *Server) replyReview(w http.ResponseWriter, r *http.Request) {
	id, err := pathID(r, "id")
	if err != nil {
		s.fail(w, r, err)
		return
	}
	var in struct {
		Reply string `json:"reply"`
	}
	if err := decode(r, &in); err != nil {
		s.fail(w, r, err)
		return
	}
	rev, err := s.App.ReplyReview(r.Context(), mid(r), id, in.Reply)
	if err != nil {
		s.fail(w, r, err)
		return
	}
	writeJSON(w, http.StatusOK, rev)
}
