# Memory and Privacy

Granary is built with a local-first philosophy. Your meeting data stays on your machine by default, inside the `GRANARY_HOME` directory (usually `~/.granary/`).

## Local SQLite Database
Granary uses an embedded SQLite database (`memory.db`) to index all processed meetings. When a meeting finishes processing, Granary extracts:
- Transcript segments
- Note sections (Summaries, Decisions, Action Items)
- Social signals

These are saved into the `memory_documents` table and indexed using SQLite's native `FTS5` (Full-Text Search) engine. This means you can run cross-meeting keyword queries entirely offline using `granary memory search`.

## External API Privacy Boundaries

To generate intelligence, Granary *does* send specific chunks of data to external AI providers. You control these via your `.env` configuration.

1. **Mistral Voxtral (Transcription):** The raw extracted `audio.wav` file is uploaded to Mistral's transcription API (`voxtral-mini-latest`) to generate the speaker-diarized text transcript.
2. **Interhuman (Social Analysis):** If enabled, Granary segments the original video into small speaker-specific MP4 clips and uploads them to the Interhuman Signals API to analyze behavior, hesitation, engagement, etc.
3. **OpenRouter (LLM / Notes):** The final generated timeline (text + social signal text tags) and retrieved contextual memory snippets are sent to OpenRouter (default: DeepSeek V4 Flash) to generate the formatted meeting notes and to answer `granary chat` queries.

### Managing Your Data
If you delete a meeting directory from `~/.granary/meetings/<id>`, you must currently also manually drop its references from the local SQLite memory database, though a `granary delete <id>` command is planned for a future release.

Granary does **not** automatically sync your SQLite database or meeting files to any cloud storage provider.
