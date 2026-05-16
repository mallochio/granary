# Granary Recording Guide

> **Note:** Live recording is currently an experimental feature and may not work cleanly across all setups. The most robust path is to use a dedicated recording tool and `granary import <file>`.

Granary can record meeting audio directly using native command-line tools.

## Microphone Recording

To start a new recording, simply run:
```bash
granary record "Meeting Title"
```

This command automatically generates a new meeting ID, creates the required folder structure in your `GRANARY_HOME` directory, and streams your microphone input into an `original.wav` file via `ffmpeg`.

When the meeting is over, press **Ctrl-C** to stop the recording. The meeting will be left in an `imported` state, ready for `granary process`.

## System Audio and Video

**macOS Limitations:** 
Apple's security sandboxing strongly restricts applications from capturing native system audio (e.g. the voices of other people in a Zoom or Google Meet call) out of the box without special Kernel Extensions or Audio Capture Engines. 

By default, `granary record` on macOS uses `avfoundation` to capture the default microphone. 

If you want to capture the full system audio, you will need to install a virtual audio loopback device such as [BlackHole](https://existential.audio/blackhole/) or SoundPusher. You can then list your available FFMPEG capture devices using:
```bash
granary record --list-devices
```
And pass the specific virtual audio device ID into the recording command if manually extending the execution pipeline.

For most robust results today, we recommend using a dedicated meeting recorder bot or screen recording tool, and using `granary import <file.mp4>` to ingest the resulting file.
