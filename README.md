# Four AI applications, four product decisions

[中文演示与运行指南](README.zh-CN.md) · [Shared development conventions](docs/CONVENTIONS.md)

**Start with [Lumen](videos/02-lumen-research.mp4) at 0:54.** A research assistant makes a claim about a paper. How quickly can a reader decide whether the paper supports it?

| 0:54 · Research assistant | 1:20 · Paper reader |
| --- | --- |
| [![Answer with numbered references](02-lumen-research/docs/screenshots/04-agent.png)](02-lumen-research/docs/screenshots/04-agent.png) | [![Citation located in the source PDF](02-lumen-research/docs/screenshots/05-citation.png)](02-lumen-research/docs/screenshots/05-citation.png) |
| Choose one claim and preview the passage behind its numbered reference. | Follow the reference into the PDF. Read the highlighted passage and the sentence on either side. |

The interaction saves a manual search for the quotation. Deciding whether a sentence overstates the evidence still takes a reader.

## Watch the four demos

The recordings have Mandarin narration. The English notes below point to one decision in each demo. Select a poster to open the MP4 or download it if GitHub shows a size warning. Timestamps link to chapter lists.

| Recording | Moment to inspect | Code and stack |
| --- | --- | --- |
| [![Vibe feed](videos/posters/01-vibe-social.jpg)](videos/01-vibe-social.mp4) | **Vibe** · [0:45](videos/01-vibe-social.chapters.txt) · Look for the reason attached to a recommendation. Compare the feed before and after a like. | [Next.js, TypeScript and SQLite](01-vibe-social/README.md) |
| [![Lumen research library](videos/posters/02-lumen-research.jpg)](videos/02-lumen-research.mp4) | **Lumen** · [1:20](videos/02-lumen-research.chapters.txt) · Follow a reference back into the paper reader and inspect the selected passage. | [Spring Boot, Java and Vue](02-lumen-research/README.md) |
| [![CampusBite ordering and merchant views](videos/posters/03-campus-bite.jpg)](videos/03-campus-bite.mp4) | **CampusBite** · [1:34](videos/03-campus-bite.chapters.txt) · Compare the merchant accepting an order with the status shown to the student. | [Go, PostgreSQL, Redis, Expo and React](03-campus-bite/README.md) |
| [![MedVision image viewer](videos/posters/04-medvision.jpg)](videos/04-medvision.mp4) | **MedVision** · [0:53](videos/04-medvision.chapters.txt) · Compare a prediction with its heatmap, then inspect nearby examples in feature space. | [Python, FastAPI, PyTorch and SvelteKit](04-medvision/README.md) |

The videos demonstrate interface behavior under prepared conditions. They do not measure production reliability. MedVision is an educational demonstration with no clinical validation here. CampusBite’s nested workflow files illustrate deployment configuration and are outside the repository’s root Actions directory.

<details>
<summary>Check the recordings offline or start an application</summary>

## Check the archive offline

```sh
python3 tools/check_demos.py
```

Expect four rows with 11, 9, 15 and 9 chapter markers, including the opening and closing segments. The [checker](tools/check_demos.py) verifies file headers, chapter order, project entry points and the association between narration and video. It does not decode the movies or run the applications.

## Running one project

Start with its linked README. The [shared setup](README.zh-CN.md) describes the local Ollama and image services. The recorded environment used Apple Silicon. Dependencies, model weights, external paper lookups and container images can require network access. Review the setup scripts before running them because seeding or resetting can replace local data.

For example, once the Vibe prerequisites are in place, run these commands in a disposable checkout.

```sh
cd 01-vibe-social
./setup.sh
./dev.sh
```

Open `http://localhost:4100`. Use `./dev.sh stop` from the same directory to shut down the demo. For recording and narration, see the [recorder](tools/demo-recorder/) and [voiceover tools](tools/voiceover/). Recheck chapter times after any edit to the footage.

</details>
