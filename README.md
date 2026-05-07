# Granary

A macOS meeting assistant with video capture & social signal analysis — forked from [OpenOats](https://github.com/yazinsai/OpenOats).

<p align="center">
  <a href="https://github.com/mallochio/granary/releases/latest">
    <img src="https://img.shields.io/badge/Download_for_Mac-DMG-black?style=for-the-badge&logo=apple&logoColor=white" alt="Download for Mac" />
  </a>
</p>

Granary extends OpenOats with:
- **Video capture** — record screen or webcam alongside audio during meetings
- **Multi-speaker diarization** — powered by FluidAudio's LS-EEND
- **Video segmentation** — automatic per-speaker clip extraction
- **Social signal analysis** — Interhuman API integration for emotion, engagement, and conversation quality insights
- **Social Dashboard** — visual overview of signals, engagement timeline, and quality scores per speaker

## Features (inherited from OpenOats)

- **Invisible to the other side** — the app window is hidden from screen sharing by default
- **Fully offline transcription** — speech recognition runs entirely on your Mac
- **Runs 100% locally** — pair with Ollama for LLM suggestions and local embeddings
- **Live transcript** — see both sides of the conversation as it happens
- **Knowledge base search** — surface relevant talking points from your notes

## Download

Install via Homebrew:

```bash
brew tap mallochio/granary https://github.com/mallochio/granary
brew install --cask mallochio/granary/granary
```

Or grab the latest DMG from the [Releases page](https://github.com/mallochio/granary/releases/latest).

Or build from source:

```bash
./scripts/build_swift_app.sh
```

## Quick start

1. Open the DMG and drag Granary to Applications
2. Launch the app and grant microphone + system audio recording permissions
3. Open Settings (`Cmd+,`) and pick your providers:
   - **Cloud**: add your OpenRouter and Voyage AI API keys
   - **Local**: select Ollama as your LLM and embedding provider
4. Point it at a folder of `.md` or `.txt` files — that's your knowledge base
5. Click **Idle** to go live

The first run downloads the local speech model (~600 MB).

### Enabling Social Analysis

1. Get an API key from [interhuman.ai](https://interhuman.ai)
2. In Settings, enable Video Capture and Social Analysis
3. Set your Interhuman API key
4. After a meeting ends, Granary automatically segments video by speaker and uploads clips
5. View results in the Social Dashboard

## What you need

- Apple Silicon Mac, macOS 15+
- Xcode 26 / Swift 6.2
- **For cloud mode**: [OpenRouter](https://openrouter.ai/) API key + [Voyage AI](https://www.voyageai.com/) API key
- **For local mode**: [Ollama](https://ollama.com/) running locally
- **For social analysis**: [Interhuman](https://interhuman.ai) API key (unlimited plan)

## Build

```bash
# Full build → sign → install to /Applications
./scripts/build_swift_app.sh

# Dev build only
cd OpenOats && swift build -c debug

# Run tests
cd OpenOats && swift test

# Package DMG
./scripts/make_dmg.sh
```

## Repo layout

```
OpenOats/             SwiftUI app (Swift Package)
scripts/              Build, sign, and package scripts
SPEC.md               Technical specification
HANDOFF.md            Implementation status & integration guide
```

## License

MIT
