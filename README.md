# Granary

Granary is a Mac menu-bar app for dictation and meeting notes, built on AssemblyAI's [Blurt](https://github.com/AssemblyAI/blurt) (MIT). Hold the dictation key and speak: Blurt's pill appears, and the cleaned-up text is pasted where you type. Record a meeting and Granary writes a speaker-labelled transcript, structured notes, and an index you can search across every meeting.

Everything runs on an OpenAI-compatible endpoint you choose, Mistral by default: `voxtral-mini-transcribe-3` for dictation and meetings, `mistral-small-latest` for cleanup, `mistral-medium-latest` for meeting notes. AssemblyAI stays selectable for dictation.

**The way back:** the [v0.3.0 tag](https://github.com/mallochio/granary/tree/v0.3.0) and [release](https://github.com/mallochio/granary/releases/tag/v0.3.0) hold the TypeScript CLI, the TUI, chat, social-signal analysis, the old menubar and video capture. The CLI with its notes pipeline, before the Swift port, last exists at commit `46f4caf` on `main`; the visual-frame and presentation analysis at `06284309`.

## Running the app (untested on a real Mac)

Nothing here has run on a real Mac yet. CI compiles the app, runs its unit tests against fake services, and builds it, but no person has dictated or recorded a meeting with it. The app is ad-hoc signed and not notarized.

1. Open the latest green **Dictation app** run under Actions, download the `Granary-<commit>` artifact and unzip it. Or build it on macOS 26 with Xcode 26: `cd dictation && scripts/ci-xcodegen.sh && (cd App/Blurt && xcodegen generate) && open App/Blurt/Blurt.xcodeproj`, then run the Blurt scheme.
2. Run `xattr -dr com.apple.quarantine Granary.app`, move it to /Applications and open it.
3. Grant **Microphone** and **Accessibility** when asked (Accessibility pastes the text). Because the signature is ad-hoc, every new build needs Accessibility granted again: remove the old Granary entry in System Settings › Privacy & Security › Accessibility first. Recording a meeting also asks for **system audio** capture.
4. In setup, paste a Mistral API key under Transcription service.
5. Optional: Settings › Styles › Dictation service › Meeting attendees › **Allow Calendar…**, so recordings are titled after the calendar meeting and its attendees' names are spelled right. The menu bar then offers **Record Meeting** or **Skip** while a calendar meeting is under way.
6. Optional: Settings › General › **Maximum length** caps the time a recording spends capturing audio (3 hours by default). A recording also stops after 15 minutes without speech. The custom endpoint estimates speech from audio level; AssemblyAI uses live words. Granary keeps the audio for transcription and shows why it stopped.
7. In **Meetings**, open a meeting and expand **Transcript** to use **Rename Speaker**. Choose **Export** beside the meeting title to save notes (plain, Obsidian or Notion Markdown, or structured JSON when available) or a timestamped transcript with the displayed names. Exports are local; renaming does not rewrite the speech or existing notes.

Known to be untested:
- dictation and meeting transcription against the live Mistral API, including `context_bias` and diarization;
- notes written by the live notes model;
- the Meetings window, the menu bar's Record/Skip and calendar access;
- reading an existing `~/.granary` library on a real disk;
- switching dictation to AssemblyAI, and everything that touches the Keychain.

## Your old meetings (`~/.granary`)

Granary reads `~/.granary/meetings` in place and never writes, moves or deletes anything there. On launch it indexes those meetings into its own database at `~/Library/Application Support/Granary/memory.db`; new meetings are stored in `~/Library/Application Support/Granary/meetings`, in the same folder layout (`meeting.json`, `analysis/transcript.normalized.json`, `analysis/notes.md`). Speaker-name overrides for both libraries stay in Application Support. The old `~/.granary/memory.db` is not opened.

To check that nothing changed, run this before opening the new app and again after:

```bash copy Copy Check Command
find ~/.granary -type f -exec shasum -a 256 {} + | sort > ~/granary-check-$(date +%s).txt
```

The two files must be identical. In the Meetings window, the number of meetings must equal `ls ~/.granary/meetings | wc -l` (plus any you recorded since), and searching for a phrase from an old meeting must find it.

## How it works

- **Dictation** is Blurt's: the key, the overlay pill, styles, vocabulary, the Library. Granary's `GranaryEndpoint` sends the audio to `{base}/audio/transcriptions` (key terms as Mistral `context_bias`) and cleans it up with `{base}/chat/completions`, using Blurt's instruction or your own prompt.
- **Meetings** use Blurt's Record and meeting auto-record. When a recording stops, `EndpointFileTranscriber` sends it with `diarize=true`; speakers are numbered by first appearance. The calendar event under way gives the title and the attendees, which also go in as vocabulary. Without an AssemblyAI key the live transcript is silent while recording, and the transcript arrives when it stops.
- **Notes** come from the notes model with a JSON schema, retried as plain Markdown when the model refuses the schema. They cover Summary, Decisions, Action Items, Risks & Blockers, Relevant Past Context and Open Questions, cite `[MM:SS]` timestamps, and draw on related passages from past meetings.
- **Search** (`GranaryMeetings`) is SQLite FTS5 on the system SQLite: porter stemming ("delays" finds "delayed"), BM25 scaled into [0, 1] and blended 0.6/0.4 with a term-vector cosine, then MMR reranking.

## Develop

The app and its packages live in `dictation/`, which tracks upstream Blurt with `git subtree` (remote `blurt` = `https://github.com/AssemblyAI/blurt.git`):

```bash
git subtree pull --prefix=dictation blurt main
```

`swift test` in `dictation/` runs the engine, Blurt and Granary tests (macOS). `GranaryMeetings` uses only Foundation and SQLite, so its tests also run on Linux with a Swift toolchain and `libsqlite3-dev`. CI is `.github/workflows/dictation.yml`.
