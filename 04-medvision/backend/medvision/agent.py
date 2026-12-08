"""Vision Agent — Pydantic AI agent on local Ollama with typed tools over the imaging engine."""

from __future__ import annotations

import os
import time
import uuid
from collections.abc import AsyncIterator
from dataclasses import dataclass, field
from typing import Any, Literal

import anyio
import numpy as np
from pydantic_ai import Agent, NativeOutput, RunContext
from pydantic_ai.messages import (
    FunctionToolCallEvent,
    FunctionToolResultEvent,
    ModelMessage,
    PartDeltaEvent,
    PartStartEvent,
    TextPart,
    TextPartDelta,
)
from pydantic_ai.models.ollama import OllamaModel
from pydantic_ai.providers.ollama import OllamaProvider
from pydantic_ai.run import AgentRunResultEvent
from pydantic_ai.usage import UsageLimits

from .config import AGENT_MAX_TOKENS, DISCLAIMER, OLLAMA_BASE_URL, OLLAMA_CHAT_MODEL
from .reports import ARCH_NAMES, ReportDraft, StructuredReport, build_report, template_draft
from .service import NotFound, Service
from .tasks import TASKS

os.environ.setdefault("PYDANTIC_AI_NO_BANNER", "1")

_model = OllamaModel(OLLAMA_CHAT_MODEL, provider=OllamaProvider(base_url=f"{OLLAMA_BASE_URL}/v1"))


@dataclass
class AgentDeps:
    service: Service
    study_id: str
    compare_id: str | None = None
    report: StructuredReport | None = None
    tool_started: dict[str, float] = field(default_factory=dict)


INSTRUCTIONS = """你是「智影 MedVision」的医学影像分析智能体 Vision Agent，用于科研教学演示。
工作规则：
1. 先调用工具获取证据，再回答；绝不编造概率、病灶位置或病例数。
2. 用户询问“有什么异常/诊断/分析/看一下这张片子”时：同时调用 classify_image、explain_with_gradcam、find_similar_cases，拿到结果后调用 draft_report 生成结构化报告，最后给出结论。
3. 用户要求“生成/起草报告”时：调用 draft_report（它会自动汇总证据）。
4. 询问模型是否可靠、准确率、训练数据时调用 get_model_card；需要与其他检查对比时调用 compare_studies（不确定检查号可先调用 list_studies）。
5. 最终回答用简体中文，3-5 句，不超过 180 字，引用关键数字（概率、显著区域及面积、相似病例一致率），语气专业谨慎，不使用 Markdown 表格。
6. 结尾单独一行注明：仅供科研教学演示，非临床诊断。"""

agent = Agent(
    _model,
    deps_type=AgentDeps,
    instructions=INSTRUCTIONS,
    model_settings={"temperature": 0.2, "max_tokens": AGENT_MAX_TOKENS},
    retries=2,
    name="vision_agent",
)

report_writer = Agent(
    _model,
    output_type=NativeOutput(ReportDraft),
    instructions=(
        "你是放射科报告助手。根据给定的 AI 证据（JSON）撰写结构化影像报告草稿。"
        "findings 写 2-4 句客观描述，必须引用证据中的概率、显著区域位置与面积占比、相似病例一致率；"
        "impression 写 1-2 句谨慎结论；recommendations 给 2-4 条简短可执行建议。只能使用证据中的事实。"
    ),
    model_settings={"temperature": 0.2, "max_tokens": 700},
    name="report_writer",
)


@agent.instructions
def current_study(ctx: RunContext[AgentDeps]) -> str:
    try:
        st = ctx.deps.service.get(ctx.deps.study_id)
    except NotFound:
        return "当前没有绑定检查。"
    p = st["patient"]
    a = st.get("analysis")
    mod = f"，模态 {a['modality_zh']}（{a['task_title']}）" if a else "，尚未分析"
    extra = f"。对比目标检查：{ctx.deps.compare_id}" if ctx.deps.compare_id else ""
    return f"当前检查：{st['id']}（患者 {p.get('id')} {p.get('sex')} {p.get('age')}{mod}，状态 {st['status_zh']}）{extra}。"


async def _analysis(deps: AgentDeps, study_id: str | None = None) -> tuple[dict[str, Any], dict[str, Any]]:
    sid = study_id or deps.study_id
    analysis = await anyio.to_thread.run_sync(deps.service.ensure_analysis, sid)
    return deps.service.get(sid), analysis


@agent.tool
async def classify_image(ctx: RunContext[AgentDeps], study_id: str | None = None) -> dict[str, Any]:
    """对检查影像做模态路由 + 专科模型分类，返回各类别概率。study_id 省略时为当前检查。"""
    study, a = await _analysis(ctx.deps, study_id)
    return {
        "study_id": study["id"],
        "modality": f"{a['modality_zh']}（自动路由置信度 {a['router_conf'] * 100:.1f}%）",
        "model": f"{ARCH_NAMES.get(a['model']['arch'], a['model']['arch'])}，测试集准确率 {a['model']['test_acc'] * 100:.1f}%",
        "top": f"{a['top']['zh']} {a['top']['prob'] * 100:.1f}%",
        "probabilities": {p["zh"]: round(p["prob"], 4) for p in a["probs"]},
        "flag": {"critical": "重要发现", "warning": "需关注", "normal": "未见异常"}.get(a["flag"], a["flag"]),
        "inference_ms": a["latency"]["inference_ms"],
    }


@agent.tool
async def explain_with_gradcam(
    ctx: RunContext[AgentDeps], study_id: str | None = None, layer: Literal["deep", "fine"] = "deep"
) -> dict[str, Any]:
    """Grad-CAM 可解释性：返回模型关注的显著区域（位置、质心、面积占比、分布形态）。"""
    study, a = await _analysis(ctx.deps, study_id)
    r = a["region"]
    return {
        "study_id": study["id"],
        "target_class": a["top"]["zh"],
        "layer": a["cam_layers"][layer]["layer"] + f"（{a['cam_layers'][layer]['grid']}）",
        "salient_region": r["description"],
        "area_pct": r["area_pct"],
        "centroid_xy": r["centroid"],
        "bbox_xyxy": r["bbox"],
        "distribution": f"{r['focality']}，{r['components']} 个连通区域",
    }


@agent.tool
async def find_similar_cases(ctx: RunContext[AgentDeps], k: int = 5) -> dict[str, Any]:
    """在测试集特征空间（倒数第二层 embedding，余弦相似度）检索最相似的 k 个已确诊病例。"""
    study, a = await _analysis(ctx.deps)
    emb = await anyio.to_thread.run_sync(ctx.deps.service.embedding, study["id"])
    k = int(min(max(k, 3), 10))
    neighbors, vote, agreement = ctx.deps.service.engine.similar(a["task"], emb, k=k)
    classes = {c.key: c.zh for c in TASKS[a["task"]].classes}
    return {
        "cases": [f"#{n['case']} {n['label_zh']}（相似度 {n['similarity']:.3f}）" for n in neighbors],
        "label_votes": {classes[key]: v for key, v in vote.items()},
        "agreement_with_top_prediction": f"{vote.get(a['top']['key'], 0)}/{len(neighbors)}",
        "top_agreement": agreement,
    }


@agent.tool
async def get_model_card(ctx: RunContext[AgentDeps], task: str | None = None) -> dict[str, Any]:
    """返回模型卡：架构、参数量、训练数据、测试集准确率 / macro AUC、各类别召回率与推理延迟。task 可选 pneumonia/brain/derma/blood。"""
    if task not in TASKS:
        _, a = await _analysis(ctx.deps)
        task = a["task"]
    m = ctx.deps.service.engine.tasks[task].metrics
    spec = TASKS[task]
    return {
        "task": spec.title_zh,
        "architecture": f"{ARCH_NAMES.get(spec.arch, spec.arch)}（ImageNet 预训练微调，{m['params'] / 1e6:.2f}M 参数）",
        "dataset": f"{m['dataset']['name']}，训练 {m['dataset']['train']} / 验证 {m['dataset']['val']} / 测试 {m['dataset']['test']}",
        "test_accuracy": m["test"]["acc"],
        "test_macro_auc": m["test"]["auc_macro"],
        "recall_by_class": {
            c.zh: pc["recall"] for c, pc in zip(spec.classes, m["test"]["per_class"], strict=True)
        },
        "latency_ms_mps": m["latency"]["mps_ms"],
        "limitations": "公开数据集训练，分辨率有限、人群与设备分布单一，未经临床验证。",
    }


@agent.tool
async def list_studies(ctx: RunContext[AgentDeps], limit: int = 8) -> list[dict[str, Any]]:
    """列出最近的检查（检查号、模态、AI 首位判读、状态），用于选择对比对象。"""
    rows = ctx.deps.service.store.list_studies(limit=min(max(limit, 1), 20))
    return [
        {
            "study_id": r["id"],
            "modality": r["analysis"]["modality_zh"] if r["analysis"] else "未分析",
            "top": f"{r['analysis']['top']['zh']} {r['analysis']['top']['prob'] * 100:.0f}%"
            if r["analysis"]
            else "—",
            "status": r["status_zh"],
            "current": r["id"] == ctx.deps.study_id,
        }
        for r in rows
    ]


@agent.tool
async def compare_studies(ctx: RunContext[AgentDeps], other_study_id: str | None = None) -> dict[str, Any]:
    """对比当前检查与另一检查（检查号如 ST-0003）：判读差异、特征余弦相似度、显著区域变化。省略时自动选择最近的同模态检查。"""
    svc = ctx.deps.service
    study, a = await _analysis(ctx.deps)
    other_id = other_study_id or ctx.deps.compare_id
    if not other_id:
        for r in svc.store.list_studies(limit=50):
            if r["id"] != study["id"] and r["analysis"] and r["analysis"]["task"] == a["task"]:
                other_id = r["id"]
                break
    if not other_id:
        return {"error": "没有找到可对比的同模态检查，请先在工作站分析另一张影像。"}
    try:
        other, b = await _analysis(ctx.deps, other_id)
    except NotFound:
        return {"error": f"检查 {other_id} 不存在"}
    out: dict[str, Any] = {
        "current": {
            "study_id": study["id"],
            "modality": a["modality_zh"],
            "top": f"{a['top']['zh']} {a['top']['prob'] * 100:.1f}%",
        },
        "other": {
            "study_id": other["id"],
            "modality": b["modality_zh"],
            "top": f"{b['top']['zh']} {b['top']['prob'] * 100:.1f}%",
        },
    }
    if a["task"] != b["task"]:
        out["note"] = "两项检查模态不同，特征空间不可直接比较，仅对比判读结果。"
        return out
    ea = await anyio.to_thread.run_sync(svc.embedding, study["id"])
    eb = await anyio.to_thread.run_sync(svc.embedding, other["id"])
    pa = {p["zh"]: p["prob"] for p in a["probs"]}
    pb = {p["zh"]: p["prob"] for p in b["probs"]}
    ra, rb = a["region"], b["region"]
    out.update(
        {
            "feature_cosine_similarity": round(float(np.dot(ea, eb)), 4),
            "same_top_label": a["top"]["key"] == b["top"]["key"],
            "probability_delta": {k: round(pa[k] - pb[k], 4) for k in pa},
            "salient_region": {"current": ra["description"], "other": rb["description"]},
            "area_pct": {"current": ra["area_pct"], "other": rb["area_pct"]},
            "centroid_shift": round(
                float(np.hypot(ra["centroid"][0] - rb["centroid"][0], ra["centroid"][1] - rb["centroid"][1])),
                3,
            ),
        }
    )
    return out


@agent.tool
async def draft_report(ctx: RunContext[AgentDeps], focus: str | None = None) -> dict[str, Any]:
    """汇总分类、Grad-CAM、相似病例证据，起草结构化报告（检查信息/影像所见/印象/置信度/建议）并保存为草稿。focus 为可选的关注点。"""
    return await _draft_report(ctx.deps, focus)


async def _draft_report(deps: AgentDeps, focus: str | None = None) -> dict[str, Any]:
    """Body of the ``draft_report`` tool (also invoked directly by the orchestrator, see chat_stream)."""
    svc = deps.service
    study, a = await _analysis(deps)
    zh = {c.key: c.zh for c in TASKS[a["task"]].classes}
    evidence = {
        "检查": f"{a['task_title']}，患者 {study['patient'].get('sex')} {study['patient'].get('age')}",
        "分类概率": {p["zh"]: f"{p['prob'] * 100:.1f}%" for p in a["probs"]},
        "首位判读": a["top"]["zh"],
        "典型表现": a["top"].get("note", ""),
        "GradCAM显著区域": f"{a['region']['description']}，面积 {a['region']['area_pct']}%，{a['region']['focality']}",
        "相似病例": {zh[key]: v for key, v in a["neighbor_vote"].items()},
        "相似病例一致率": f"{(a['neighbor_agreement'] or 0) * 100:.0f}%",
        "AI置信度": a["confidence_level"],
        "严重程度": {"critical": "重要发现", "warning": "需关注", "normal": "未见明显异常", "benign": "良性"}[
            a["top"]["severity"]
        ],
    }
    if focus:
        evidence["用户关注点"] = focus
    try:
        result = await report_writer.run(f"证据：{evidence}")
        draft: ReportDraft = result.output
        author = f"Vision Agent · {OLLAMA_CHAT_MODEL}"
        generated_by: Literal["agent", "template"] = "agent"
    except Exception:  # LLM unavailable/invalid → deterministic fallback keeps the workflow usable
        draft = template_draft(a)
        author = "规则模板 · MedVision（LLM 不可用）"
        generated_by = "template"
    report = build_report(study, a, draft, author=author, generated_by=generated_by)
    await anyio.to_thread.run_sync(svc.save_report, study["id"], report)
    deps.report = report
    return {
        "saved": True,
        "study_id": study["id"],
        "impression": report.impression,
        "confidence": report.confidence.level,
        "recommendations": report.recommendations,
    }


# ---------------------------------------------------------------------- streaming
_HISTORY: dict[str, list[list[ModelMessage]]] = {}


def reset_history(study_id: str | None = None) -> None:
    if study_id is None:
        _HISTORY.clear()
    else:
        _HISTORY.pop(study_id, None)


def _summarize(name: str, content: Any) -> str:
    if not isinstance(content, dict):
        return f"{len(content)} 条记录" if isinstance(content, list) else str(content)[:80]
    if "error" in content:
        return str(content["error"])
    return {
        "classify_image": lambda c: f"{c.get('top')} · {c.get('modality', '')}",
        "explain_with_gradcam": lambda c: f"{c.get('salient_region')} · 面积 {c.get('area_pct')}%",
        "find_similar_cases": lambda c: (
            f"一致率 {c.get('agreement_with_top_prediction')} · {c.get('label_votes')}"
        ),
        "get_model_card": lambda c: f"准确率 {c.get('test_accuracy')} · AUC {c.get('test_macro_auc')}",
        "compare_studies": lambda c: (
            f"余弦相似度 {c.get('feature_cosine_similarity', '—')} · {c.get('other', {}).get('study_id', '')}"
        ),
        "draft_report": lambda c: f"已保存草稿 · 置信度 {c.get('confidence')}",
    }.get(name, lambda c: str(c)[:80])(content)


ANALYSIS_INTENT = (
    "异常",
    "诊断",
    "分析",
    "看看",
    "看一下",
    "判读",
    "什么问题",
    "有没有",
    "结论",
    "病变",
    "报告",
    "怎么样",
)
REPORT_FOLLOW_UP = (
    "请调用 draft_report 工具，把上述证据整理成结构化报告草稿；完成后只用一句话确认，不要重复报告内容。"
)


async def _run_events(
    deps: AgentDeps,
    prompt: str,
    history: list[ModelMessage],
    state: dict[str, Any],
) -> AsyncIterator[dict[str, Any]]:
    """Stream one agent run as UI events; records new messages + transcript parts in ``state``."""
    text_parts: list[str] = state["text"]
    tools: list[dict[str, Any]] = state["tools"]
    async with agent.run_stream_events(
        prompt, deps=deps, message_history=history, usage_limits=UsageLimits(request_limit=8)
    ) as events:
        async for ev in events:
            if isinstance(ev, PartStartEvent) and isinstance(ev.part, TextPart) and ev.part.content:
                text_parts.append(ev.part.content)
                yield {"type": "text", "delta": ev.part.content}
            elif (
                isinstance(ev, PartDeltaEvent)
                and isinstance(ev.delta, TextPartDelta)
                and ev.delta.content_delta
            ):
                text_parts.append(ev.delta.content_delta)
                yield {"type": "text", "delta": ev.delta.content_delta}
            elif isinstance(ev, FunctionToolCallEvent):
                deps.tool_started[ev.tool_call_id] = time.perf_counter()
                call = {"id": ev.tool_call_id, "name": ev.part.tool_name, "args": ev.part.args_as_dict()}
                tools.append({**call, "status": "running"})
                if text_parts and not "".join(text_parts).endswith("\n"):
                    text_parts.append("\n\n")
                    yield {"type": "text", "delta": "\n\n"}
                yield {"type": "tool_call", **call}
            elif isinstance(ev, FunctionToolResultEvent):
                ms = (
                    time.perf_counter() - deps.tool_started.get(ev.tool_call_id, time.perf_counter())
                ) * 1000
                content = ev.part.content
                payload = {
                    "id": ev.tool_call_id,
                    "name": ev.part.tool_name,
                    "ms": round(ms),
                    "summary": _summarize(ev.part.tool_name, content),
                    "content": content,
                }
                for t in tools:
                    if t["id"] == ev.tool_call_id:
                        t.update(status="done", ms=payload["ms"], summary=payload["summary"], content=content)
                yield {"type": "tool_result", **payload}
                if ev.part.tool_name == "draft_report" and deps.report is not None:
                    yield {"type": "report", "report": deps.report.model_dump()}
            elif isinstance(ev, AgentRunResultEvent):
                state["messages"] = ev.result.new_messages()
                usage = ev.result.usage()
                state["requests"] += usage.requests
                state["output_tokens"] += usage.output_tokens or 0


async def _orchestrated_report(deps: AgentDeps, state: dict[str, Any]) -> AsyncIterator[dict[str, Any]]:
    call = {
        "id": f"orchestrator-{uuid.uuid4().hex[:8]}",
        "name": "draft_report",
        "args": {"by": "orchestrator"},
    }
    state["tools"].append({**call, "status": "running"})
    yield {"type": "tool_call", **call}
    t = time.perf_counter()
    content = await _draft_report(deps, None)
    ms = round((time.perf_counter() - t) * 1000)
    summary = _summarize("draft_report", content)
    for tool in state["tools"]:
        if tool["id"] == call["id"]:
            tool.update(status="done", ms=ms, summary=summary, content=content)
    yield {
        "type": "tool_result",
        "id": call["id"],
        "name": "draft_report",
        "ms": ms,
        "summary": summary,
        "content": content,
    }
    if deps.report is not None:
        yield {"type": "report", "report": deps.report.model_dump()}


async def chat_stream(
    service: Service, study_id: str, message: str, compare_id: str | None = None
) -> AsyncIterator[dict[str, Any]]:
    """Run the agent and yield UI events: tool_call / tool_result / text / report / done / error.

    Orchestration policy: for diagnostic questions the agent is expected to end with a
    structured report. If the model answered without calling ``draft_report`` we run one
    follow-up turn that asks it to do so (a real, visible tool call — never a silent fill-in).
    """
    deps = AgentDeps(service=service, study_id=study_id, compare_id=compare_id)
    history = [m for run in _HISTORY.get(study_id, [])[-3:] for m in run]
    t0 = time.perf_counter()
    state: dict[str, Any] = {"text": [], "tools": [], "messages": [], "requests": 0, "output_tokens": 0}
    service.store.add_chat(study_id, "user", {"text": message})
    yield {"type": "start", "model": OLLAMA_CHAT_MODEL, "study_id": study_id}
    try:
        async for event in _run_events(deps, message, history, state):
            yield event
        new_messages = list(state["messages"])
        wants_report = any(k in message for k in ANALYSIS_INTENT)
        if wants_report and deps.report is None:
            state["messages"] = []
            try:
                async for event in _run_events(deps, REPORT_FOLLOW_UP, history + new_messages, state):
                    yield event
                new_messages += state["messages"]
            except Exception:  # the first answer stands; fall through to the orchestrated call
                pass
        if wants_report and deps.report is None:
            # A 4B model occasionally answers without calling the tool even when asked twice. The
            # orchestrator then executes the same draft_report tool itself — shown in the trace.
            async for event in _orchestrated_report(deps, state):
                yield event
        _HISTORY.setdefault(study_id, []).append(new_messages)
        yield {"type": "usage", "requests": state["requests"], "output_tokens": state["output_tokens"]}
    except Exception as exc:  # surface a friendly error; never break the SSE contract
        msg = str(exc)
        if "Connect" in type(exc).__name__ or "connect" in msg.lower():
            msg = f"无法连接本地 Ollama（{OLLAMA_BASE_URL}），请确认 Ollama 已启动并已拉取 {OLLAMA_CHAT_MODEL}。"
        yield {"type": "error", "message": msg[:400]}
        service.store.add_chat(
            study_id,
            "assistant",
            {"text": "".join(state["text"]), "tools": state["tools"], "error": msg[:400]},
        )
        return
    elapsed = round((time.perf_counter() - t0) * 1000)
    service.store.add_chat(
        study_id,
        "assistant",
        {
            "text": "".join(state["text"]),
            "tools": state["tools"],
            "report": deps.report.model_dump() if deps.report else None,
            "ms": elapsed,
        },
    )
    yield {"type": "done", "ms": elapsed, "disclaimer": DISCLAIMER}
