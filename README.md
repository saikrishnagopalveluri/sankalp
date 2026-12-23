# Sankalp

A voice-first New Year resolution coach for India. Say a resolution out loud in your own language, and Sankalp turns it into a small, realistic plan and checks in with you every day.

Built for the Sarvam Year-End Hackathon by Team DOT.

## How it works

1. You speak your resolution (any of 11+ Indian languages).
2. **Sarvam Saaras** (speech to text) transcribes it and detects the language.
3. **Sarvam-105B** (the LLM) replies as a warm, practical coach: it makes the resolution concrete, gives one small first step, and suggests a daily check-in. It answers in your language.
4. **Sarvam Bulbul** (text to speech) reads the reply back in a natural voice.
5. You save the resolution and tap once a day to keep it. Your streak builds up, stored on your device.

So the whole loop, listening, thinking, and speaking, runs on Sarvam.

## Sarvam products used

- Saaras v4 (`/speech-to-text`) for speech to text with auto language detection
- Sarvam-105B (`/v2/chat/completions`) for the coaching replies
- Bulbul v4-flash (`/text-to-speech`) for the spoken replies, with a per-language voice (and a v3 fallback for Malayalam and Odia)

## The key stays safe

The Sarvam API key is **never** in this repo and never sent to the browser. A small Cloudflare Worker (`src/worker.js`) holds it as a Worker secret and makes the Sarvam calls on the server. The browser only talks to `/api/stt`, `/api/coach`, and `/api/tts`.

## Run it locally

```
npm install -g wrangler        # if you do not have it
echo "SARVAM_API_KEY=your-key-here" > .dev.vars
wrangler dev
```

Then open the local URL it prints. Get a key from https://dashboard.sarvam.ai.

`.dev.vars` is gitignored, so your key does not get committed.

## Deploy (Cloudflare Workers, free tier)

```
wrangler deploy
wrangler secret put SARVAM_API_KEY     # paste your key when prompted
```

The app serves the page and the API from the same Worker, so there is nothing else to host.

## Languages

Speech in: Hindi, Bengali, Tamil, Telugu, Kannada, Malayalam, Marathi, Gujarati, Punjabi, Odia, English, and more (Saaras covers 23). Spoken replies: the 11 languages Bulbul supports. If you speak a language Bulbul does not voice yet, the reply still shows as text.

## Hackathon checklist (for the team)

- Commit to this repo daily during the event.
- Post a short demo video daily and tag @SarvamAI.
- Never paste the API key into a commit, an issue, or a post. It belongs only in `.dev.vars` (local) and `wrangler secret` (deployed).
