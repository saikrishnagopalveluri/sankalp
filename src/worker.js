// Sankalp - Cloudflare Worker API proxy for Sarvam AI.
// The Sarvam key lives ONLY as a Worker secret (SARVAM_API_KEY), never in the repo
// and never sent to the browser. The frontend calls these three endpoints:
//   POST /api/stt   (multipart: file)            -> { transcript, language_code }
//   POST /api/coach (json: { messages, language })-> { reply }
//   POST /api/tts   (json: { text, language })    -> { audio }  (base64 wav)

const SARVAM = "https://api.sarvam.ai";

// bulbul:v4-flash speakers, one per supported language.
const TTS_V4 = {
  "hi-IN": "aparna_hi_customer",
  "en-IN": "simran_en_customer",
  "ta-IN": "gokul_ta_narration",
  "te-IN": "kavitha_te_conversation",
  "bn-IN": "arnab_bn_conversation",
  "mr-IN": "ishita_mr_conversational",
  "gu-IN": "pooja_gu_conversational",
  "kn-IN": "chaitra_kn_conversation",
  "pa-IN": "anand_pa_conversation",
};
// v4-flash has no Malayalam or Odia voices, so those fall back to bulbul:v3.
const TTS_V3 = { "ml-IN": "pooja", "od-IN": "pooja" };

// Human-readable names, used only to tell the model which language to reply in.
const LANG_NAME = {
  "hi-IN": "Hindi", "en-IN": "English", "ta-IN": "Tamil", "te-IN": "Telugu",
  "bn-IN": "Bengali", "mr-IN": "Marathi", "gu-IN": "Gujarati", "kn-IN": "Kannada",
  "pa-IN": "Punjabi", "ml-IN": "Malayalam", "od-IN": "Odia", "ur-IN": "Urdu",
  "as-IN": "Assamese", "ne-IN": "Nepali", "sa-IN": "Sanskrit", "kok-IN": "Konkani",
};

function json(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { "content-type": "application/json; charset=utf-8" },
  });
}

function coachSystemPrompt(language) {
  const name = LANG_NAME[language] || "the user's language";
  return [
    "You are Sankalp, a warm and practical New Year resolution coach for people in India.",
    "Your job: help the person turn a resolution into a realistic plan they can actually keep.",
    "",
    "How to reply:",
    `- Always reply in ${name}. Match the language the person used.`,
    "- Keep it short: 2 to 4 sentences, because your reply is read aloud.",
    "- If the resolution is vague, ask one simple question to make it concrete.",
    "- Once it is concrete, give one small first step for today and a simple way to check in daily.",
    "- Be encouraging and down to earth. No lectures, no long lists.",
    "- Do not use em dashes.",
  ].join("\n");
}

async function handleStt(request, key) {
  const inForm = await request.formData();
  const file = inForm.get("file");
  if (!file) return json({ error: "No audio file sent." }, 400);
  const out = new FormData();
  out.append("model", "saaras:v4");
  out.append("mode", "transcribe");
  out.append("file", file, "audio.wav");
  const r = await fetch(`${SARVAM}/speech-to-text`, {
    method: "POST",
    headers: { "api-subscription-key": key },
    body: out,
  });
  const data = await r.json().catch(() => ({}));
  if (!r.ok) return json({ error: sarvamError(data, r.status) }, r.status);
  return json({ transcript: data.transcript || "", language_code: data.language_code || "" });
}

async function handleCoach(request, key) {
  const body = await request.json().catch(() => ({}));
  const messages = Array.isArray(body.messages) ? body.messages : [];
  const language = body.language || "en-IN";
  const payload = {
    model: "sarvam-105b",
    messages: [{ role: "system", content: coachSystemPrompt(language) }, ...messages],
  };
  const r = await fetch(`${SARVAM}/v2/chat/completions`, {
    method: "POST",
    headers: { "api-subscription-key": key, "content-type": "application/json" },
    body: JSON.stringify(payload),
  });
  const data = await r.json().catch(() => ({}));
  if (!r.ok) return json({ error: sarvamError(data, r.status) }, r.status);
  const reply = data?.choices?.[0]?.message?.content?.trim() || "";
  return json({ reply });
}

async function handleTts(request, key) {
  const body = await request.json().catch(() => ({}));
  const language = body.language || "en-IN";
  let text = (body.text || "").slice(0, 2500);
  if (!text) return json({ error: "No text to speak." }, 400);

  let model = "bulbul:v4-flash";
  let speaker = TTS_V4[language];
  if (!speaker && TTS_V3[language]) {
    model = "bulbul:v3";
    speaker = TTS_V3[language];
  }
  // Language not covered by Bulbul at all: tell the frontend so it shows text only.
  if (!speaker) return json({ unsupported: true });

  const r = await fetch(`${SARVAM}/text-to-speech`, {
    method: "POST",
    headers: { "api-subscription-key": key, "content-type": "application/json" },
    body: JSON.stringify({ text, language_code: language, model, speaker }),
  });
  const data = await r.json().catch(() => ({}));
  if (!r.ok) return json({ error: sarvamError(data, r.status) }, r.status);
  const audio = Array.isArray(data.audios) ? data.audios.join("") : "";
  return json({ audio });
}

function sarvamError(data, status) {
  const msg = data?.error?.message || data?.message || `Sarvam returned ${status}.`;
  if (status === 402) return "Sarvam credits are exhausted. Top up the account and try again.";
  if (status === 403) return "Sarvam rejected the API key. Check SARVAM_API_KEY on the Worker.";
  return msg;
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (!url.pathname.startsWith("/api/")) {
      return env.ASSETS.fetch(request);
    }
    if (request.method !== "POST") return json({ error: "Use POST." }, 405);

    const key = env.SARVAM_API_KEY;
    if (!key) {
      return json(
        { error: "SARVAM_API_KEY is not set. Run: wrangler secret put SARVAM_API_KEY" },
        500
      );
    }
    try {
      if (url.pathname === "/api/stt") return await handleStt(request, key);
      if (url.pathname === "/api/coach") return await handleCoach(request, key);
      if (url.pathname === "/api/tts") return await handleTts(request, key);
      return json({ error: "Unknown endpoint." }, 404);
    } catch (e) {
      return json({ error: "Something went wrong talking to Sarvam. Please try again." }, 500);
    }
  },
};
