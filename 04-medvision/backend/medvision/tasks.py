"""Task registry: every modality / classifier the platform knows about.

A *task* couples a dataset, a backbone and a label space. Everything else in the
backend (training, inference, retrieval, the agent and the UI) is driven by this table.
"""

from __future__ import annotations

from dataclasses import dataclass, field
from typing import Literal

Severity = Literal["normal", "benign", "warning", "critical"]


@dataclass(frozen=True)
class ClassSpec:
    key: str
    en: str
    zh: str
    severity: Severity
    note: str = ""


@dataclass(frozen=True)
class TaskSpec:
    key: str
    title_zh: str
    title_en: str
    modality: str  # DICOM-like modality code
    modality_zh: str
    body_part: str
    channels: int  # 1 = grayscale, 3 = colour
    native_size: int  # resolution of the stored dataset images
    input_size: int  # network input resolution
    arch: str  # timm architecture name
    pretrained_tag: str  # timm pretrained tag (ImageNet)
    dataset: str
    dataset_source: str
    license: str
    classes: tuple[ClassSpec, ...]
    epochs: int
    lr: float
    train_limit: int | None = None  # stratified-random training subsample (time budget)
    batch_size: int = 64
    hflip: bool = True
    vflip: bool = False
    max_rotation: float = 10.0
    color_jitter: bool = False
    pad_to_square: bool = False
    feature_layers: tuple[str, ...] = field(default_factory=tuple)
    cam_layer: str = ""
    cam_layer_fine: str = ""

    @property
    def num_classes(self) -> int:
        return len(self.classes)

    @property
    def timm_name(self) -> str:
        return f"{self.arch}.{self.pretrained_tag}"


RESNET_LAYERS = ("layer1", "layer2", "layer3", "layer4")
CONVNEXT_LAYERS = ("stages.0", "stages.1", "stages.2", "stages.3")
EFFNET_LAYERS = ("blocks.1", "blocks.2", "blocks.4", "blocks.6")

TASKS: dict[str, TaskSpec] = {
    "pneumonia": TaskSpec(
        key="pneumonia",
        title_zh="胸部 X 光 · 肺炎筛查",
        title_en="Chest X-ray · Pneumonia",
        modality="DX",
        modality_zh="胸部X光",
        body_part="CHEST",
        channels=1,
        native_size=224,
        input_size=224,
        arch="resnet18",
        pretrained_tag="a1_in1k",
        dataset="PneumoniaMNIST (MedMNIST v3, 224×224)",
        dataset_source="Kermany et al., Cell 2018 · MedMNIST+",
        license="CC BY 4.0",
        classes=(
            ClassSpec("normal", "Normal", "正常", "normal", "双肺未见明确实变影"),
            ClassSpec("pneumonia", "Pneumonia", "肺炎", "critical", "肺野内可见斑片状/实变样高密度影"),
        ),
        epochs=12,
        lr=6e-4,
        hflip=False,
        max_rotation=8.0,
        feature_layers=RESNET_LAYERS,
        cam_layer="layer4",
        cam_layer_fine="layer3",
    ),
    "brain": TaskSpec(
        key="brain",
        title_zh="脑部 MRI · 肿瘤分型",
        title_en="Brain MRI · Tumor",
        modality="MR",
        modality_zh="脑部MRI",
        body_part="BRAIN",
        channels=1,
        native_size=224,
        input_size=224,
        arch="convnext_atto",
        pretrained_tag="d2_in1k",
        dataset="Brain Tumor MRI (Nickparvar, 7,200 张 T1 增强)",
        dataset_source="figshare + SARTAJ + Br35H · HF: BJyotibrat/Masoud-Nickparvar-Brain-Tumor-MRI-Dataset",
        license="CC BY 4.0",
        classes=(
            ClassSpec("glioma", "Glioma", "胶质瘤", "critical", "脑实质内不规则占位，边界欠清"),
            ClassSpec("meningioma", "Meningioma", "脑膜瘤", "warning", "脑外宽基底占位，边界清晰"),
            ClassSpec("notumor", "No tumor", "无肿瘤", "normal", "脑实质信号未见明确异常"),
            ClassSpec("pituitary", "Pituitary tumor", "垂体瘤", "warning", "鞍区/鞍上占位性病变"),
        ),
        epochs=12,
        lr=8e-4,
        hflip=True,
        max_rotation=12.0,
        pad_to_square=True,
        feature_layers=CONVNEXT_LAYERS,
        cam_layer="stages.3",
        cam_layer_fine="stages.2",
    ),
    "derma": TaskSpec(
        key="derma",
        title_zh="皮肤镜 · 皮损分类",
        title_en="Dermatoscopy · Skin lesion",
        modality="XC",
        modality_zh="皮肤镜",
        body_part="SKIN",
        channels=3,
        native_size=128,
        input_size=224,
        arch="efficientnet_b0",
        pretrained_tag="ra_in1k",
        dataset="DermaMNIST (MedMNIST v3, 128×128 → 224)",
        dataset_source="HAM10000 · MedMNIST+",
        license="CC BY-NC 4.0",
        classes=(
            ClassSpec(
                "akiec",
                "Actinic keratosis / IEC",
                "光化性角化病/上皮内癌",
                "warning",
                "鳞屑性红斑，癌前病变可能",
            ),
            ClassSpec("bcc", "Basal cell carcinoma", "基底细胞癌", "critical", "珍珠样边缘、树枝状血管"),
            ClassSpec("bkl", "Benign keratosis", "良性角化样病变", "benign", "脂溢性角化/日光性雀斑样痣"),
            ClassSpec("df", "Dermatofibroma", "皮肤纤维瘤", "benign", "中央白色瘢痕样区，周边色素网"),
            ClassSpec("mel", "Melanoma", "黑色素瘤", "critical", "颜色不均、结构不对称、不规则色素网"),
            ClassSpec("nv", "Melanocytic nevus", "黑色素细胞痣", "normal", "对称、颜色均一的色素网"),
            ClassSpec("vasc", "Vascular lesion", "血管性病变", "benign", "红紫色腔隙样结构"),
        ),
        epochs=6,
        lr=1e-3,
        hflip=True,
        vflip=True,
        max_rotation=30.0,
        color_jitter=True,
        feature_layers=EFFNET_LAYERS,
        cam_layer="bn2",
        cam_layer_fine="blocks.4",
    ),
    "blood": TaskSpec(
        key="blood",
        title_zh="血细胞显微 · 细胞分型",
        title_en="Blood smear · Cell type",
        modality="SM",
        modality_zh="血涂片显微",
        body_part="BLOOD",
        channels=3,
        native_size=128,
        input_size=224,
        arch="convnext_atto",
        pretrained_tag="d2_in1k",
        dataset="BloodMNIST (MedMNIST v3, 128×128 → 224)",
        dataset_source="Acevedo et al., Data in Brief 2020 · MedMNIST+",
        license="CC BY 4.0",
        classes=(
            ClassSpec("basophil", "Basophil", "嗜碱性粒细胞", "normal", "胞质内粗大深紫色颗粒"),
            ClassSpec("eosinophil", "Eosinophil", "嗜酸性粒细胞", "normal", "双叶核，橘红色嗜酸颗粒"),
            ClassSpec("erythroblast", "Erythroblast", "幼红细胞", "warning", "外周血出现有核红细胞需关注"),
            ClassSpec("ig", "Immature granulocyte", "未成熟粒细胞", "warning", "核左移，提示感染或骨髓异常"),
            ClassSpec("lymphocyte", "Lymphocyte", "淋巴细胞", "normal", "圆形核，胞质少"),
            ClassSpec("monocyte", "Monocyte", "单核细胞", "normal", "肾形/折叠核，胞质灰蓝"),
            ClassSpec("neutrophil", "Neutrophil", "中性粒细胞", "normal", "分叶核，淡染颗粒"),
            ClassSpec("platelet", "Platelet", "血小板", "normal", "小而无核的细胞碎片"),
        ),
        epochs=5,
        train_limit=8000,
        lr=1e-3,
        hflip=True,
        vflip=True,
        max_rotation=45.0,
        color_jitter=True,
        feature_layers=CONVNEXT_LAYERS,
        cam_layer="stages.3",
        cam_layer_fine="stages.2",
    ),
}

TASK_ORDER: tuple[str, ...] = ("pneumonia", "brain", "derma", "blood")


def get_task(key: str) -> TaskSpec:
    try:
        return TASKS[key]
    except KeyError as exc:  # pragma: no cover - defensive
        raise KeyError(f"unknown task '{key}', expected one of {', '.join(TASK_ORDER)}") from exc
