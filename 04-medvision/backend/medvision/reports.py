"""Structured radiology-style report: schema, template drafting, Markdown and PDF export."""

from __future__ import annotations

from datetime import datetime
from pathlib import Path
from typing import Any, Literal

from fpdf import FPDF
from pydantic import BaseModel, Field

from .config import DISCLAIMER, PDF_FONT_CANDIDATES
from .store import TZ, now_iso
from .tasks import TASKS

ARCH_NAMES = {"resnet18": "ResNet-18", "convnext_atto": "ConvNeXt-Atto", "efficientnet_b0": "EfficientNet-B0"}


class ExamInfo(BaseModel):
    study_id: str
    accession: str
    patient_id: str
    sex: str
    age: str
    modality: str
    modality_zh: str
    body_part: str
    exam_time: str
    model: str


class Confidence(BaseModel):
    level: Literal["高", "中", "低"]
    top_label: str
    probability: float
    neighbor_agreement: float | None = None
    model_auc: float


class ReportDraft(BaseModel):
    """What the language model writes (typed, schema-constrained)."""

    findings: str = Field(
        description="影像所见：2-4 句中文，引用分类概率、Grad-CAM 显著区域位置与面积、相似病例一致率"
    )
    impression: str = Field(description="印象：1-2 句中文结论，措辞谨慎")
    recommendations: list[str] = Field(description="2-4 条简短中文建议", min_length=1, max_length=5)


class StructuredReport(BaseModel):
    exam: ExamInfo
    findings: str
    impression: str
    confidence: Confidence
    recommendations: list[str]
    critical: bool
    author: str
    generated_by: Literal["agent", "template", "edited"]
    status: Literal["draft", "final"] = "draft"
    signed_by: str | None = None
    signed_at: str | None = None
    updated_at: str = Field(default_factory=now_iso)
    disclaimer: str = DISCLAIMER


def exam_info(study: dict[str, Any], analysis: dict[str, Any]) -> ExamInfo:
    task = TASKS[analysis["task"]]
    p = study["patient"]
    return ExamInfo(
        study_id=study["id"],
        accession=study["accession"],
        patient_id=p.get("id", "—"),
        sex=p.get("sex", "—"),
        age=p.get("age", "—"),
        modality=task.modality,
        modality_zh=task.modality_zh,
        body_part=task.body_part,
        exam_time=study["created_at"][:16].replace("T", " "),
        model=f"{ARCH_NAMES.get(task.arch, task.arch)} · {task.dataset.split(' (')[0]}",
    )


def confidence(analysis: dict[str, Any]) -> Confidence:
    top = analysis["top"]
    return Confidence(
        level=analysis["confidence_level"],
        top_label=top["zh"],
        probability=top["prob"],
        neighbor_agreement=analysis.get("neighbor_agreement"),
        model_auc=analysis["model"]["test_auc"],
    )


def template_draft(analysis: dict[str, Any]) -> ReportDraft:
    """Deterministic rule-based draft (used for seeding and as offline fallback)."""
    task = TASKS[analysis["task"]]
    top = analysis["top"]
    region = analysis["region"]
    vote = analysis.get("neighbor_vote") or {}
    n_nb = sum(vote.values()) or 1
    same = vote.get(top["key"], 0)
    arch = ARCH_NAMES.get(task.arch, task.arch)
    findings = (
        f"AI 模型（{arch}）判读为「{top['zh']}」，概率 {top['prob'] * 100:.1f}%。"
        f"Grad-CAM 显著区域位于{region['description']}，约占图像面积 {region['area_pct']:.1f}%，呈{region['focality']}分布"
    )
    findings += f"，与“{top['note']}”的典型表现相符。" if top.get("note") else "。"
    findings += (
        f"特征空间检索 {n_nb} 例最相似病例中 {same} 例为「{top['zh']}」（一致率 {same / n_nb * 100:.0f}%）。"
    )
    sev = top["severity"]
    level = analysis["confidence_level"]
    if sev == "normal":
        impression = f"{top['zh']}：未见明确异常征象（AI 置信度{level}）。"
        recs = ["结合临床病史，常规随访", "由具备资质的医师复核确认"]
    elif sev == "benign":
        impression = f"倾向「{top['zh']}」，为良性病变可能（AI 置信度{level}）。"
        recs = ["建议定期随访观察病灶变化", "如有增大或形态改变，进一步检查", "由具备资质的医师复核确认"]
    else:
        impression = f"提示「{top['zh']}」可能（AI 置信度{level}），建议进一步评估。"
        recs = {
            "pneumonia": [
                "结合发热、咳嗽等临床症状及血常规、CRP",
                "必要时行胸部 CT 明确病变范围",
                "放射科医师优先复核",
            ],
            "brain": ["建议行增强 MRI 多序列进一步评估", "神经外科/神经肿瘤专科会诊", "放射科医师优先复核"],
            "derma": [
                "建议皮肤科专科就诊，必要时活检病理确认",
                "记录病灶 ABCDE 特征并短期随访",
                "皮肤科医师优先复核",
            ],
            "blood": [
                "复查外周血涂片并人工镜检确认",
                "结合血常规及临床表现，必要时骨髓检查",
                "检验科医师复核",
            ],
        }[task.key]
    if level == "低":
        recs.insert(0, "AI 置信度较低，结果仅作参考，务必人工判读")
    return ReportDraft(findings=findings, impression=impression, recommendations=recs)


def build_report(
    study: dict[str, Any],
    analysis: dict[str, Any],
    draft: ReportDraft,
    author: str,
    generated_by: Literal["agent", "template", "edited"],
) -> StructuredReport:
    return StructuredReport(
        exam=exam_info(study, analysis),
        findings=draft.findings.strip(),
        impression=draft.impression.strip(),
        confidence=confidence(analysis),
        recommendations=[r.strip() for r in draft.recommendations if r.strip()][:5],
        critical=analysis["flag"] == "critical",
        author=author,
        generated_by=generated_by,
    )


# ---------------------------------------------------------------------- export
def to_markdown(r: StructuredReport) -> str:
    e, c = r.exam, r.confidence
    agree = f"{c.neighbor_agreement * 100:.0f}%" if c.neighbor_agreement is not None else "—"
    lines = [
        "# 智影 MedVision · AI 辅助影像报告",
        "",
        f"> {r.disclaimer}",
        "",
        "## 检查信息",
        "",
        "| 项目 | 内容 |",
        "|---|---|",
        f"| 检查号 | {e.study_id} / {e.accession} |",
        f"| 患者 | {e.patient_id} · {e.sex} · {e.age} |",
        f"| 检查类型 | {e.modality_zh}（{e.modality} · {e.body_part}） |",
        f"| 检查时间 | {e.exam_time} |",
        f"| AI 模型 | {e.model} |",
        "",
        "## 影像所见 Findings",
        "",
        r.findings,
        "",
        "## 印象 Impression",
        "",
        f"**{r.impression}**" + ("  ⚠ 危急/重要发现" if r.critical else ""),
        "",
        "## 置信度",
        "",
        f"- 等级：**{c.level}** · 首位判读：{c.top_label}（{c.probability * 100:.1f}%）",
        f"- 相似病例一致率：{agree} · 模型测试集 macro AUC：{c.model_auc:.3f}",
        "",
        "## 建议",
        "",
        *[f"{i}. {rec}" for i, rec in enumerate(r.recommendations, 1)],
        "",
        "---",
        "",
        f"报告状态：{'已签发' if r.status == 'final' else '草稿'} · 起草：{r.author}"
        + (f" · 签发：{r.signed_by} {r.signed_at}" if r.signed_by else "")
        + f" · 更新于 {r.updated_at}",
        "",
    ]
    return "\n".join(lines)


def _font_path() -> str | None:
    for cand in PDF_FONT_CANDIDATES:
        if cand and Path(cand).exists():
            return cand
    return None


def to_pdf(r: StructuredReport, image_png: Path | None = None, cam_png: Path | None = None) -> bytes:
    font = _font_path()
    pdf = FPDF(format="A4", unit="mm")
    pdf.set_auto_page_break(auto=True, margin=16)
    pdf.add_page()
    if font:
        pdf.add_font("cjk", fname=font)
        fam = "cjk"
    else:  # pragma: no cover - only without any CJK font on the host
        fam = "helvetica"
    ink, cyan, muted = (15, 23, 42), (8, 145, 178), (100, 116, 139)

    pdf.set_fill_color(5, 7, 13)
    pdf.rect(0, 0, 210, 26, "F")
    pdf.set_text_color(34, 211, 238)
    pdf.set_font(fam, size=16)
    pdf.set_xy(14, 7)
    pdf.cell(0, 8, "智影 MedVision · AI 辅助影像报告")
    pdf.set_font(fam, size=8.5)
    pdf.set_text_color(148, 163, 184)
    pdf.set_xy(14, 15)
    pdf.cell(0, 6, f"{r.exam.study_id} · {r.exam.accession} · 生成于 {datetime.now(TZ):%Y-%m-%d %H:%M}")
    pdf.set_xy(14, 30)

    def heading(text: str) -> None:
        pdf.ln(2)
        pdf.set_font(fam, size=11.5)
        pdf.set_text_color(*cyan)
        pdf.cell(0, 7, text, new_x="LMARGIN", new_y="NEXT")
        pdf.set_draw_color(203, 213, 225)
        pdf.line(pdf.l_margin, pdf.get_y(), 210 - pdf.r_margin, pdf.get_y())
        pdf.ln(1.5)
        pdf.set_text_color(*ink)
        pdf.set_font(fam, size=10)

    pdf.set_left_margin(14)
    pdf.set_right_margin(14)
    e, c = r.exam, r.confidence
    heading("检查信息")
    rows = [
        ("患者", f"{e.patient_id} · {e.sex} · {e.age}"),
        ("检查类型", f"{e.modality_zh}（{e.modality} · {e.body_part}）"),
        ("检查时间", e.exam_time),
        ("AI 模型", e.model),
    ]
    img_top = pdf.get_y()
    for k, v in rows:
        pdf.set_text_color(*muted)
        pdf.cell(24, 6.5, k)
        pdf.set_text_color(*ink)
        pdf.cell(90, 6.5, v, new_x="LMARGIN", new_y="NEXT")
    x_img = 210 - 14 - 2 * 34 - 3
    for j, p in enumerate((image_png, cam_png)):
        if p and p.exists():
            pdf.image(str(p), x=x_img + j * 37, y=img_top, w=34, h=34)
    pdf.set_y(max(pdf.get_y(), img_top + 36))

    heading("影像所见 Findings")
    pdf.multi_cell(0, 6, r.findings, new_x="LMARGIN", new_y="NEXT")
    heading("印象 Impression")
    if r.critical:
        pdf.set_text_color(220, 38, 38)
    pdf.multi_cell(
        0, 6.5, r.impression + ("（重要发现）" if r.critical else ""), new_x="LMARGIN", new_y="NEXT"
    )
    pdf.set_text_color(*ink)
    heading("置信度")
    agree = f"{c.neighbor_agreement * 100:.0f}%" if c.neighbor_agreement is not None else "—"
    pdf.multi_cell(
        0,
        6,
        f"等级：{c.level}　首位判读：{c.top_label}（{c.probability * 100:.1f}%）　"
        f"相似病例一致率：{agree}　模型测试集 macro AUC：{c.model_auc:.3f}",
        new_x="LMARGIN",
        new_y="NEXT",
    )
    heading("建议")
    for i, rec in enumerate(r.recommendations, 1):
        pdf.multi_cell(0, 6, f"{i}. {rec}", new_x="LMARGIN", new_y="NEXT")
    pdf.ln(4)
    pdf.set_font(fam, size=8.5)
    pdf.set_text_color(*muted)
    status = "已签发" if r.status == "final" else "草稿"
    signer = f" · 签发：{r.signed_by} {r.signed_at}" if r.signed_by else ""
    pdf.multi_cell(0, 5, f"报告状态：{status} · 起草：{r.author}{signer}", new_x="LMARGIN", new_y="NEXT")
    pdf.set_text_color(217, 119, 6)
    pdf.multi_cell(
        0, 5, f"【注意】{r.disclaimer}。AI 结果需由具备资质的医师复核。", new_x="LMARGIN", new_y="NEXT"
    )
    return bytes(pdf.output())
