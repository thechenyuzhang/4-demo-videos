package httpapi

import (
	"context"
	"encoding/json"
	"net/http"
	"time"

	"github.com/coder/websocket"

	"campusbite/api/internal/ai"
	"campusbite/api/internal/auth"
	"campusbite/api/internal/realtime"
	"campusbite/api/internal/service"
)

// websocket upgrades the connection and streams realtime events. Students get
// their own order/cart/wallet events, merchants get their shop's order board;
// everybody receives broadcast menu/shop updates.
func (s *Server) websocket(w http.ResponseWriter, r *http.Request) {
	c := claims(r)
	topics := []string{realtime.BroadcastTopic}
	hello := map[string]any{"role": "guest"}
	if c != nil {
		switch c.Role {
		case auth.RoleStudent:
			topics = append(topics, realtime.UserTopic(c.UserID))
		case auth.RoleMerchant:
			topics = append(topics, realtime.MerchantTopic(c.MerchantID))
		}
		hello = map[string]any{"role": c.Role, "user_id": c.UserID, "merchant_id": c.MerchantID}
	}
	conn, err := websocket.Accept(w, r, &websocket.AcceptOptions{InsecureSkipVerify: true, CompressionMode: websocket.CompressionDisabled})
	if err != nil {
		return
	}
	defer conn.CloseNow()

	client := s.Hub.Register(topics...)
	defer s.Hub.Unregister(client)

	ctx, cancel := context.WithCancel(r.Context())
	defer cancel()
	// Reader: we do not expect client messages, but must read to process control frames.
	go func() {
		defer cancel()
		for {
			if _, _, err := conn.Read(ctx); err != nil {
				return
			}
		}
	}()

	first, _ := json.Marshal(realtime.Event{Type: "hello", Topic: "self", Data: hello, TS: time.Now().UnixMilli()})
	if err := writeWS(ctx, conn, first); err != nil {
		return
	}
	ping := time.NewTicker(25 * time.Second)
	defer ping.Stop()
	for {
		select {
		case <-ctx.Done():
			conn.Close(websocket.StatusNormalClosure, "bye")
			return
		case <-client.Closed():
			conn.Close(websocket.StatusTryAgainLater, "server going away")
			return
		case msg := <-client.Send:
			if err := writeWS(ctx, conn, msg); err != nil {
				return
			}
		case <-ping.C:
			pctx, pcancel := context.WithTimeout(ctx, 10*time.Second)
			err := conn.Ping(pctx)
			pcancel()
			if err != nil {
				return
			}
		}
	}
}

func writeWS(ctx context.Context, conn *websocket.Conn, msg []byte) error {
	wctx, cancel := context.WithTimeout(ctx, 5*time.Second)
	defer cancel()
	return conn.Write(wctx, websocket.MessageText, msg)
}

type aiChatReq struct {
	Messages []ai.Message `json:"messages"`
}

// aiChat streams one assistant turn as NDJSON (one JSON event per line).
func (s *Server) aiChat(w http.ResponseWriter, r *http.Request) {
	var in aiChatReq
	if err := decode(r, &in); err != nil {
		s.fail(w, r, err)
		return
	}
	if len(in.Messages) == 0 || in.Messages[len(in.Messages)-1].Role != "user" {
		writeError(w, &service.Error{Status: http.StatusBadRequest, Msg: "请输入你想吃什么"})
		return
	}
	user, err := s.App.Store.UserByID(r.Context(), claims(r).UserID)
	if err != nil {
		s.fail(w, r, err)
		return
	}
	w.Header().Set("Content-Type", "application/x-ndjson; charset=utf-8")
	w.Header().Set("Cache-Control", "no-cache")
	w.Header().Set("X-Accel-Buffering", "no")
	w.WriteHeader(http.StatusOK)
	rc := http.NewResponseController(w)
	enc := json.NewEncoder(w)
	emit := func(ev ai.Event) error {
		if err := enc.Encode(ev); err != nil {
			return err
		}
		return rc.Flush()
	}
	ctx, cancel := context.WithTimeout(r.Context(), 150*time.Second)
	defer cancel()
	if err := s.AI.Chat(ctx, user, in.Messages, emit); err != nil {
		s.Log.Warn("ai chat failed", "err", err)
		_ = emit(ai.Event{"type": "error", "message": err.Error()})
	}
	_ = emit(ai.Event{"type": "done"})
}
