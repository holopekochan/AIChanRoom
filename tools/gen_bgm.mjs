#!/usr/bin/env node
import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";

const API_KEY = process.env.GEMINI_API_KEY || process.env.GOOGLE_API_KEY;
if (!API_KEY) {
  console.error("Missing GEMINI_API_KEY");
  process.exit(1);
}

const OUT_DIR = path.resolve("public/assets/music");
fs.mkdirSync(OUT_DIR, { recursive: true });

const TRACKS = [
  {
    id: "wood",
    bpm: 86,
    prompt: "Cozy wooden house afternoon, warm fingerstyle acoustic guitar, gentle celesta music box, peaceful slice of life anime room BGM, instrumental",
  },
  {
    id: "loft",
    bpm: 92,
    prompt: "Sunny modern Tokyo loft jazzhop, warm Rhodes electric piano chords, mellow upright bass, soft brushed drums, relaxing anime lounge BGM, instrumental",
  },
  {
    id: "apartment",
    bpm: 84,
    prompt: "Cozy sunlit apartment lofi study beats, soft bell melody, warm electric piano, gentle vinyl texture, cute anime slice of life BGM, instrumental",
  },
  {
    id: "study",
    bpm: 88,
    prompt: "Whimsical magical library chamber music, gentle harp arpeggios, celesta, warm acoustic strings, cozy fantasy anime study BGM, instrumental",
  },
];

const TARGET_SECONDS = 26;
const TARGET_BYTES = 48000 * 2 * 2 * TARGET_SECONDS;

function generateTrack(track) {
  return new Promise((resolve, reject) => {
    const url = `wss://generativelanguage.googleapis.com/ws/google.ai.generativelanguage.v1alpha.GenerativeService.BidiGenerateMusic?key=${encodeURIComponent(API_KEY)}`;
    const ws = new WebSocket(url);
    const chunks = [];
    let bytes = 0;
    let setupDone = false;
    let settled = false;

    const finish = (err) => {
      if (settled) return;
      settled = true;
      try {
        ws.close();
      } catch {}
      if (err) return reject(err);
      const rawPath = `/tmp/lyria_${track.id}.pcm`;
      const outPath = path.join(OUT_DIR, `${track.id}.mp3`);
      fs.writeFileSync(rawPath, Buffer.concat(chunks).subarray(0, TARGET_BYTES));
      execFileSync(
        "ffmpeg",
        [
          "-y",
          "-f", "s16le",
          "-ar", "48000",
          "-ac", "2",
          "-i", rawPath,
          "-af", `afade=t=in:st=0:d=1.2,afade=t=out:st=${TARGET_SECONDS - 1.5}:d=1.5`,
          "-b:a", "128k",
          outPath,
        ],
        { stdio: "ignore" },
      );
      fs.unlinkSync(rawPath);
      const kb = Math.round(fs.statSync(outPath).size / 1024);
      console.log(`Generated ${outPath} (${kb} KB)`);
      resolve(outPath);
    };

    const timer = setTimeout(() => {
      if (bytes > 48000 * 2 * 2 * 10) finish();
      else finish(new Error(`Timeout generating ${track.id} (got ${bytes} bytes)`));
    }, 45000);

    ws.onopen = () => {
      ws.send(JSON.stringify({ setup: { model: "models/lyria-realtime-exp" } }));
    };

    ws.onmessage = async (ev) => {
      const raw = ev.data instanceof Blob ? await ev.data.text() : String(ev.data);
      let msg;
      try {
        msg = JSON.parse(raw);
      } catch {
        return;
      }
      if (msg.error) {
        clearTimeout(timer);
        return finish(new Error(`Lyria error (${track.id}): ${msg.error.message || JSON.stringify(msg.error)}`));
      }
      if (!setupDone) {
        setupDone = true;
        ws.send(JSON.stringify({ clientContent: { weightedPrompts: [{ text: track.prompt, weight: 1.0 }] } }));
        ws.send(JSON.stringify({ musicGenerationConfig: { bpm: track.bpm, density: 0.45, brightness: 0.52 } }));
        ws.send(JSON.stringify({ playbackControl: "PLAY" }));
      }
      const audioChunks = msg.serverContent?.audioChunks ?? (msg.audioChunk ? [msg.audioChunk] : []);
      for (const ch of audioChunks) {
        const b64 = ch?.data ?? ch;
        if (typeof b64 === "string" && b64.length > 0) {
          const buf = Buffer.from(b64, "base64");
          chunks.push(buf);
          bytes += buf.length;
        }
      }
      if (bytes >= TARGET_BYTES) {
        clearTimeout(timer);
        finish();
      }
    };

    ws.onerror = (e) => {
      clearTimeout(timer);
      finish(new Error(`WebSocket error (${track.id}): ${e.message || "connection failed"}`));
    };
  });
}

await Promise.all(TRACKS.map(generateTrack));
