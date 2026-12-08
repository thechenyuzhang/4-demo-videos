// Package ai implements the "AI 帮我点" ordering assistant: a tool-calling
// loop built on CloudWeGo Eino (ChatModel + InvokableTool) against a local
// Ollama model. Tool results are streamed to the client as rich cards.
package ai

import (
	"context"
	"errors"
	"fmt"
	"io"
	"log/slog"
	"strings"
	"time"

	"github.com/cloudwego/eino-ext/components/model/ollama"
	"github.com/cloudwego/eino/components/model"
	"github.com/cloudwego/eino/components/tool"
	"github.com/cloudwego/eino/schema"
	ollamaapi "github.com/eino-contrib/ollama/api"

	"campusbite/api/internal/metrics"
	"campusbite/api/internal/service"
	"campusbite/api/internal/store"
)

// NumCtx is the context window requested from Ollama (matches qwen3:4b-instruct-8k).
const NumCtx = 8192

// Config configures the assistant.
type Config struct {
	BaseURL  string
	Model    string
	MaxSteps int
}

// Assistant runs conversations.
type Assistant struct {
	app     *service.App
	model   *ollama.ChatModel
	cfg     Config
	log     *slog.Logger
	metrics *metrics.Metrics
}

// New builds the Eino Ollama chat model.
func New(ctx context.Context, app *service.App, cfg Config, log *slog.Logger, m *metrics.Metrics) (*Assistant, error) {
	keep := 30 * time.Minute
	cm, err := ollama.NewChatModel(ctx, &ollama.ChatModelConfig{
		BaseURL:   cfg.BaseURL,
		Model:     cfg.Model,
		Timeout:   90 * time.Second,
		KeepAlive: &keep,
		// NumCtx must match the -8k tag (num_ctx 8192): every client on the shared
		// Ollama uses the same context size so they all hit one loaded runner.
		Options: &ollama.Options{Runner: ollamaapi.Runner{NumCtx: NumCtx}, Temperature: 0.3, NumPredict: 320, TopP: 0.9},
	})
	if err != nil {
		return nil, err
	}
	if cfg.MaxSteps <= 0 {
		cfg.MaxSteps = 5
	}
	return &Assistant{app: app, model: cm, cfg: cfg, log: log, metrics: m}, nil
}

// Message is one turn of the conversation sent by the client.
type Message struct {
	Role    string  `json:"role"`
	Content string  `json:"content"`
	DishIDs []int64 `json:"dish_ids,omitempty"`
}

// Event is streamed to the client as one NDJSON line.
type Event map[string]any

// Emitter writes an event to the client.
type Emitter func(Event) error

// Ping checks that Ollama answers.
func (a *Assistant) Ping(ctx context.Context) error {
	ctx, cancel := context.WithTimeout(ctx, 2*time.Second)
	defer cancel()
	req, _ := newRequest(ctx, strings.TrimRight(a.cfg.BaseURL, "/")+"/api/version")
	resp, err := httpClient.Do(req)
	if err != nil {
		return err
	}
	_ = resp.Body.Close()
	if resp.StatusCode != 200 {
		return fmt.Errorf("ollama status %d", resp.StatusCode)
	}
	return nil
}

// ModelName returns the configured model.
func (a *Assistant) ModelName() string { return a.cfg.Model }

// Chat runs one assistant turn: it streams text deltas, tool activity and
// result cards through emit until the model produces a final answer.
func (a *Assistant) Chat(ctx context.Context, user store.User, history []Message, emit Emitter) error {
	start := time.Now()
	outcome := "ok"
	defer func() {
		a.metrics.AIRequests.WithLabelValues(outcome).Inc()
		a.metrics.AIDuration.Observe(time.Since(start).Seconds())
	}()

	tk := &toolkit{app: a.app, user: user, emit: emit, metrics: a.metrics}
	tools, err := tk.tools()
	if err != nil {
		outcome = "error"
		return err
	}
	byName := map[string]tool.InvokableTool{}
	var infos []*schema.ToolInfo
	for _, t := range tools {
		info, err := t.Info(ctx)
		if err != nil {
			outcome = "error"
			return err
		}
		byName[info.Name] = t
		infos = append(infos, info)
	}
	withTools, err := a.model.WithTools(infos)
	if err != nil {
		outcome = "error"
		return err
	}

	msgs, err := a.buildMessages(ctx, user, history)
	if err != nil {
		outcome = "error"
		return err
	}

	for step := 0; step < a.cfg.MaxSteps; step++ {
		cm := withTools
		if step == a.cfg.MaxSteps-1 {
			cm = a.model // last step: force a plain answer
		}
		reply, err := a.stream(ctx, cm, msgs, emit)
		if err != nil {
			outcome = "error"
			return friendly(err)
		}
		msgs = append(msgs, reply)
		if len(reply.ToolCalls) == 0 {
			return nil
		}
		for _, tc := range reply.ToolCalls {
			t, ok := byName[tc.Function.Name]
			result := ""
			if !ok {
				result = `{"error":"unknown tool"}`
			} else {
				a.metrics.AIToolCalls.WithLabelValues(tc.Function.Name).Inc()
				_ = emit(Event{"type": "tool", "name": tc.Function.Name, "label": toolLabel(tc.Function.Name), "args": tc.Function.Arguments})
				result, err = t.InvokableRun(ctx, tc.Function.Arguments)
				if err != nil {
					a.log.Warn("ai tool failed", "tool", tc.Function.Name, "err", err)
					result = fmt.Sprintf(`{"error":%q}`, err.Error())
				}
			}
			a.log.Debug("ai tool", "tool", tc.Function.Name, "args", tc.Function.Arguments, "result", truncate(result, 300))
			msgs = append(msgs, schema.ToolMessage(result, tc.ID, schema.WithToolName(tc.Function.Name)))
		}
	}
	return nil
}

func (a *Assistant) stream(ctx context.Context, cm model.BaseChatModel, msgs []*schema.Message, emit Emitter) (*schema.Message, error) {
	sr, err := cm.Stream(ctx, msgs)
	if err != nil {
		return nil, err
	}
	defer sr.Close()
	var chunks []*schema.Message
	for {
		chunk, err := sr.Recv()
		if errors.Is(err, io.EOF) {
			break
		}
		if err != nil {
			return nil, err
		}
		if chunk.Content != "" {
			if err := emit(Event{"type": "text", "delta": chunk.Content}); err != nil {
				return nil, err
			}
		}
		chunks = append(chunks, chunk)
	}
	if len(chunks) == 0 {
		return schema.AssistantMessage("", nil), nil
	}
	return schema.ConcatMessages(chunks)
}

func (a *Assistant) buildMessages(ctx context.Context, user store.User, history []Message) ([]*schema.Message, error) {
	now := a.app.Now()
	shops, err := a.app.Shops(ctx)
	if err != nil {
		return nil, err
	}
	var shopNames []string
	for _, s := range shops {
		state := fmt.Sprintf("等待约%d分钟", s.WaitMinutes)
		if !s.IsOpen {
			state = "休息中"
		}
		shopNames = append(shopNames, fmt.Sprintf("%s(%s)", s.Name, state))
	}
	system := fmt.Sprintf(`你是「食刻 CampusBite」校园点餐 App 的 AI 点餐助手「小刻」。
现在是%s %s（%s）。同学：%s，校园卡余额 ¥%.2f。在营店铺：%s。
规则：
1. 菜品、价格、等待时间只能来自工具结果，禁止编造菜名或价格。
2. 用户说口味、预算、赶时间、忌口（清真/素食/低脂）时调用 recommend；找具体菜或店时调用 search_menu；问排队、多久能吃上时调用 estimate_wait。
3. 用户明确要点某道菜（"要/来一份/就它/加购物车"）时调用 add_to_cart，dish_id 取自工具结果或对话中的 #编号，辣度/加料/规格/甜度/冰量写进 preferences。
4. 用简体中文，口语、亲切、简短（80 字以内），可用 1 个 emoji。卡片会展示菜品详情，你只需点出推荐理由。
5. 加购成功后提醒同学去购物车结算。`,
		weekday(now), now.Format("15:04"), mealPeriod(now), user.Name, float64(user.BalanceCents)/100, strings.Join(shopNames, "、"))
	msgs := []*schema.Message{schema.SystemMessage(system)}

	if len(history) > 12 {
		history = history[len(history)-12:]
	}
	var ids []int64
	for _, m := range history {
		ids = append(ids, m.DishIDs...)
	}
	dishes := map[int64]store.Dish{}
	if len(ids) > 0 {
		if dishes, err = a.app.Store.GetDishes(ctx, ids); err != nil {
			return nil, err
		}
	}
	for _, m := range history {
		content := strings.TrimSpace(m.Content)
		switch m.Role {
		case "user":
			if content != "" {
				msgs = append(msgs, schema.UserMessage(truncate(content, 400)))
			}
		case "assistant":
			var shown []string
			for _, id := range m.DishIDs {
				if d, ok := dishes[id]; ok {
					shown = append(shown, fmt.Sprintf("#%d %s ¥%.1f（%s）", d.ID, d.Name, float64(d.PriceCents)/100, d.MerchantName))
				}
			}
			if len(shown) > 0 {
				content += "\n[已展示菜品：" + strings.Join(shown, "；") + "]"
			}
			if content != "" {
				msgs = append(msgs, schema.AssistantMessage(truncate(content, 600), nil))
			}
		}
	}
	return msgs, nil
}

func friendly(err error) error {
	msg := err.Error()
	if strings.Contains(msg, "connection refused") || strings.Contains(msg, "no such host") || strings.Contains(msg, "dial tcp") {
		return errors.New("AI 助手暂时离线：请确认本地 Ollama 服务已启动")
	}
	if strings.Contains(msg, "not found") && strings.Contains(msg, "model") {
		return errors.New("AI 模型未安装：请先运行 tools/ollama/setup.sh 创建 qwen3:4b-instruct-8k")
	}
	if errors.Is(err, context.DeadlineExceeded) {
		return errors.New("AI 助手响应超时，请稍后再试")
	}
	return fmt.Errorf("AI 助手出错了：%s", truncate(msg, 120))
}

func toolLabel(name string) string {
	switch name {
	case "search_menu":
		return "正在搜索全校菜单"
	case "recommend":
		return "正在按你的口味和预算挑菜"
	case "add_to_cart":
		return "正在加入购物车"
	case "estimate_wait":
		return "正在查看各窗口排队情况"
	}
	return "正在处理"
}

func weekday(t time.Time) string {
	return []string{"周日", "周一", "周二", "周三", "周四", "周五", "周六"}[t.Weekday()]
}

func mealPeriod(t time.Time) string {
	switch h := t.Hour(); {
	case h < 10:
		return "早餐时段"
	case h < 14:
		return "午餐高峰"
	case h < 17:
		return "下午茶时段"
	case h < 21:
		return "晚餐时段"
	default:
		return "夜宵时段"
	}
}

func truncate(s string, n int) string {
	r := []rune(s)
	if len(r) <= n {
		return s
	}
	return string(r[:n]) + "…"
}
