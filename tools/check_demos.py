"""Validate the recording index with the Python standard library."""
import json
import re
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
PROJECTS = ("01-vibe-social", "02-lumen-research", "03-campus-bite", "04-medvision")


def check_project(name):
    project = ROOT / name
    for path in ("README.md", "setup.sh", "dev.sh", "demo/demo.mjs"):
        if not (project / path).is_file():
            raise FileNotFoundError(project / path)
    voice = json.loads((project / "demo/voiceover.json").read_text(encoding="utf-8"))
    if voice["video"] != name or not voice["beats"]:
        raise ValueError(f"{name}: voiceover mismatch")

    videos = ROOT / "videos"
    with (videos / f"{name}.mp4").open("rb") as stream:
        if stream.read(8)[4:8] != b"ftyp":
            raise ValueError(f"{name}: expected an MP4 header")
    with (videos / "posters" / f"{name}.jpg").open("rb") as stream:
        if stream.read(2) != b"\xff\xd8":
            raise ValueError(f"{name}: expected a JPEG poster")

    chapters = (videos / f"{name}.chapters.txt").read_text(encoding="utf-8").splitlines()
    if not chapters:
        raise ValueError(f"{name}: empty chapter list")
    last = -1
    for number, line in enumerate(chapters, 1):
        match = re.fullmatch(r"(\d+):([0-5]\d)\s+\S.*", line)
        if not match:
            raise ValueError(f"{name}: malformed chapter {number}")
        position = 60 * int(match[1]) + int(match[2])
        if (number == 1 and position != 0) or position <= last:
            raise ValueError(f"{name}: unexpected time at chapter {number}")
        last = position
    print(f"{name}: {len(chapters)} chapter markers, {len(voice['beats'])} narration cues")


if __name__ == "__main__":
    for project_name in PROJECTS:
        check_project(project_name)
