# Granary Provider Setup

Granary relies on external AI providers for transcription, LLMs, and social analysis. You can run granary in `--demo` mode to skip these, but for real meeting processing you'll need to set up API keys.

Copy `.env.example` to `.env` in your `GRANARY_HOME` (default `~/.granary/`) or export these variables in your shell.

## Required Environment Variables

### 1. LLM Provider: OpenRouter
Granary uses OpenRouter for meeting notes and chat. The default model is **[DeepSeek V4 Flash](https://openrouter.ai/deepseek/deepseek-v4-flash)** (`deepseek/deepseek-v4-flash`) for fast, cost-efficient completions.

- **`GRANARY_LLM_PROVIDER=openrouter`**
- **`OPENROUTER_API_KEY=<your-key>`**: Get a key from [OpenRouter](https://openrouter.ai/).
- **`OPENROUTER_MODEL=deepseek/deepseek-v4-flash`**: (Optional) Override the model ID. OpenRouter also offers a free tier at `deepseek/deepseek-v4-flash:free` if you prefer zero per-token cost (rate limits may apply).

### 2. Transcription Provider: Mistral Voxtral Mini
Granary uses [Mistral's Voxtral Mini](https://docs.mistral.ai/studio-api/audio/speech_to_text) (`voxtral-mini-latest`) for speaker-diarized speech-to-text.

- **`GRANARY_TRANSCRIPTION_PROVIDER=mistral`**
- **`MISTRAL_API_KEY=<your-key>`**: Get a key from [Mistral AI](https://console.mistral.ai/).
- **`MISTRAL_TRANSCRIPTION_MODEL=voxtral-mini-latest`**: (Optional) Override the transcription model ID.

### 3. Social Analysis Provider: Interhuman (Optional)
If you want deep social intelligence (emotion, hesitation, engagement tracking), you can use Interhuman.

- **`GRANARY_SOCIAL_PROVIDER=interhuman`**
- **`INTERHUMAN_API_KEY=<your-key>`**: Get a key from [Interhuman](http://interhuman.ai/).

## Verifying Your Setup
Run `granary doctor` to verify your environment variables are configured correctly.

```bash
granary doctor
```

If it reports `ok` for all providers, you are ready to process your first real meeting!

## Processing options

```bash
granary process <meeting-id>              # full pipeline
granary process <meeting-id> --demo       # local demo providers
granary process <meeting-id> --from social   # resume from social analysis (requires transcript)
granary logs <meeting-id>                 # view processing-log.jsonl
granary list                              # list imported meetings
granary config set llm.model deepseek/deepseek-v4-flash
```
