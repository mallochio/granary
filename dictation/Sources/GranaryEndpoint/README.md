# GranaryEndpoint

Granary's speech provider: dictation on any OpenAI-compatible transcription
endpoint, Mistral's Voxtral by default, beside Blurt's own `BlurtAssemblyAI`.
It conforms to the engine's `TranscriberProtocol` seam (see
[the provider seams](../BlurtEngine/README.md#the-provider-seams)) and, like the
engine, depends on Foundation only.

| Type | What it does |
| --- | --- |
| `EndpointTranscriber` | One dictation: `POST {base}/audio/transcriptions` with the recording as WAV and the key terms, then, while enhanced transcripts are on and a cleanup model is set, `POST {base}/chat/completions` with the cleanup instruction and the transcript. A failed cleanup pastes the verbatim transcript. |
| `EndpointCleanupPrompt` | The cleanup instruction: Blurt's own (`CleanupInstruction`, the text it sends AssemblyAI) unless the user wrote one in Settings, with the active style, continuation and writing-system rules appended either way. |
| `EndpointSettings` | The service choice, the two endpoints' base URLs and models, and the prompt, read from `UserDefaults` at every request. |
| `EndpointKeyStore` | The endpoints' API keys, as Keychain items beside AssemblyAI's. |
| `EndpointKeyCheck` | Checks a pasted key with `GET {base}/models` before it is saved. |

Key terms go to the transcription request as Mistral's `context_bias`, one
field per term, on a `mistral.ai` host, and as a comma-separated `prompt`
elsewhere. The transcription key is reused for the cleanup endpoint only on the
same host, so a key is never sent to a service it wasn't issued for.

The tests (`Tests/GranaryEndpointTests`) run against a fake transport and make
no network calls.
