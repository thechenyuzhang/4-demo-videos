"""Application service layer: studies, analyses, reports, batches, seeding."""

from __future__ import annotations

import hashlib
import json
from datetime import timedelta
from functools import cached_property
from pathlib import Path
from typing import Any

import numpy as np
from PIL import Image

from .config import SAMPLES_DIR
from .engine import Engine
from .imaging import open_image, overlay, thumbnail
from .reports import StructuredReport, build_report, template_draft
from .store import Store, base_time, now_iso
from .tasks import TASKS

# Deterministic demo worklist: (sample id, final status, minutes after 08:30 on the seed day)
# (sample id, worklist status, minutes after 08:30 CST today) — the deterministic demo worklist
SEED_STUDIES: list[tuple[str, str, int]] = [
    ("blood-03", "final", 0),
    ("derma-02", "final", 14),
    ("pneumonia-02", "final", 22),
    ("brain-04", "draft", 31),
    ("pneumonia-07", "analyzed", 47),
    ("derma-08", "draft", 63),
    ("blood-09", "analyzed", 70),
    ("brain-09", "analyzed", 78),
    ("derma-05", "pending", 92),
    ("pneumonia-10", "pending", 104),
]


class NotFound(Exception):
    pass


class Service:
    def __init__(self, engine: Engine, store: Store) -> None:
        self.engine = engine
        self.store = store

    # ------------------------------------------------------------------ samples
    @cached_property
    def samples(self) -> list[dict[str, Any]]:
        path = SAMPLES_DIR / "manifest.json"
        if not path.exists():
            return []
        items = json.loads(path.read_text())
        for s in items:
            s["url"] = f"/api/samples/{s['id']}.png"
            s["task_title"] = TASKS[s["task"]].title_zh
            s["modality"] = TASKS[s["task"]].modality
        return items

    def sample(self, sample_id: str) -> dict[str, Any]:
        for s in self.samples:
            if s["id"] == sample_id:
                return s
        raise NotFound(f"sample {sample_id} not found")

    def sample_path(self, sample_id: str) -> Path:
        return SAMPLES_DIR / self.sample(sample_id)["file"]

    # ------------------------------------------------------------------ studies
    def _new_study(
        self,
        img: Image.Image,
        *,
        source: str,
        filename: str,
        patient: dict[str, Any],
        sample_id: str | None = None,
        ground_truth: str | None = None,
        batch_id: str | None = None,
        created_at: str | None = None,
    ) -> dict[str, Any]:
        seq = self.store.next_seq()
        created = created_at or now_iso()
        study_id = f"ST-{seq:04d}"
        d = self.store.study_dir(study_id)
        img.save(d / "image.png")
        thumbnail(img, 192).save(d / "thumb.png")
        return self.store.create_study(
            {
                "id": study_id,
                "seq": seq,
                "accession": f"ACC{created[:10].replace('-', '')}{seq:04d}",
                "created_at": created,
                "updated_at": created,
                "source": source,
                "sample_id": sample_id,
                "batch_id": batch_id,
                "filename": filename,
                "width": img.size[0],
                "height": img.size[1],
                "channels": 1 if img.mode == "L" else 3,
                "patient_json": json.dumps(patient, ensure_ascii=False),
                "ground_truth": ground_truth,
                "task": None,
                "status": "pending",
                "flag": None,
                "analysis_json": None,
                "report_json": None,
            }
        )

    def create_from_sample(
        self, sample_id: str, batch_id: str | None = None, created_at: str | None = None
    ) -> dict[str, Any]:
        s = self.sample(sample_id)
        with Image.open(self.sample_path(sample_id)) as im:
            img = im.copy()
        return self._new_study(
            img,
            source="batch" if batch_id else "sample",
            filename=Path(s["file"]).name,
            patient=s["patient"],
            sample_id=sample_id,
            ground_truth=s["label"],
            batch_id=batch_id,
            created_at=created_at,
        )

    def create_from_upload(self, data: bytes, filename: str, batch_id: str | None = None) -> dict[str, Any]:
        img = open_image(data)
        digest = hashlib.sha1(data).hexdigest()
        rnd = int(digest[:8], 16)
        patient = {"id": f"ANON-U{digest[:4].upper()}", "sex": "男" if rnd % 2 else "女", "age": "—"}
        return self._new_study(
            img,
            source="batch" if batch_id else "upload",
            filename=filename,
            patient=patient,
            batch_id=batch_id,
        )

    def get(self, study_id: str) -> dict[str, Any]:
        st = self.store.get_study(study_id)
        if st is None:
            raise NotFound(f"study {study_id} not found")
        return st

    def image_path(self, study_id: str) -> Path:
        return self.store.study_dir(study_id) / "image.png"

    def artifact_path(self, study_id: str, name: str) -> Path:
        return self.store.study_dir(study_id) / f"{name}.png"

    # ------------------------------------------------------------------ analysis
    def analyze(self, study_id: str, task: str | None = None) -> dict[str, Any]:
        study = self.get(study_id)
        with Image.open(self.image_path(study_id)) as im:
            img = im.copy()
        if task not in (None, "auto") and task not in self.engine.tasks:
            raise NotFound(f"task {task} not available")
        analysis, artifacts = self.engine.analyze(img, task)
        d = self.store.study_dir(study_id)
        for name, png in artifacts.pngs.items():
            (d / f"{name}.png").write_bytes(png)
        np.save(d / "embedding.npy", artifacts.embedding)
        with Image.open(d / "cam_deep.png") as cam:
            ov = overlay(img, np.asarray(cam))
        ov.thumbnail((640, 640))
        ov.save(d / "cam_overlay.png")
        stamp = now_iso()
        version = hashlib.sha1(stamp.encode()).hexdigest()[:8]
        analysis["artifacts"] = {
            name: f"/api/studies/{study_id}/artifacts/{name}.png?v={version}"
            for name in [*artifacts.pngs, "cam_overlay"]
        }
        analysis["analyzed_at"] = stamp
        gt = study.get("ground_truth")
        if gt and study.get("sample_id"):
            sample_task = self.sample(study["sample_id"])["task"]
            analysis["ground_truth"] = gt if sample_task == analysis["task"] else None
        status = study["status"] if study["status"] in ("draft", "final") else "analyzed"
        self.store.update_study(
            study_id, analysis=analysis, task=analysis["task"], flag=analysis["flag"], status=status
        )
        return analysis

    def ensure_analysis(self, study_id: str) -> dict[str, Any]:
        st = self.get(study_id)
        return st["analysis"] or self.analyze(study_id)

    def embedding(self, study_id: str) -> np.ndarray:
        path = self.store.study_dir(study_id) / "embedding.npy"
        if not path.exists():
            self.analyze(study_id)
        return np.load(path)

    # ------------------------------------------------------------------ reports
    def save_report(self, study_id: str, report: StructuredReport) -> dict[str, Any]:
        status = "final" if report.status == "final" else "draft"
        st = self.store.update_study(study_id, report=report.model_dump(), status=status)
        assert st is not None
        return st

    def template_report(self, study_id: str) -> StructuredReport:
        analysis = self.ensure_analysis(study_id)
        study = self.get(study_id)
        return build_report(
            study, analysis, template_draft(analysis), author="规则模板 · MedVision", generated_by="template"
        )

    # ------------------------------------------------------------------ seed
    def reset_and_seed(self) -> dict[str, Any]:
        self.store.reset()
        anchor = base_time()
        created = []
        for sample_id, status, minutes in SEED_STUDIES:
            try:
                self.sample(sample_id)
            except NotFound:
                continue
            ts = (anchor + timedelta(minutes=minutes)).isoformat(timespec="seconds")
            st = self.create_from_sample(sample_id, created_at=ts)
            if status != "pending":
                self.analyze(st["id"])
            if status in ("draft", "final"):
                rep = self.template_report(st["id"])
                if status == "final":
                    rep.status = "final"
                    rep.signed_by = "李明（主治医师）"
                    rep.signed_at = (anchor + timedelta(minutes=minutes + 25)).strftime("%Y-%m-%d %H:%M")
                self.save_report(st["id"], rep)
            created.append(st["id"])
        return {"studies": created}
