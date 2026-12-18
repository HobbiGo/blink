import { S3Client, GetObjectCommand, PutObjectCommand } from "@aws-sdk/client-s3";
import { Pool } from "pg";
import { createWriteStream, createReadStream } from "node:fs";
import { mkdtemp, stat, rm, readFile, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pipeline } from "node:stream/promises";
import { spawn } from "node:child_process";
import { createServer } from "node:http";

const required = ["DATABASE_URL", "R2_ACCOUNT_ID", "R2_ACCESS_KEY_ID", "R2_SECRET_ACCESS_KEY", "R2_BUCKET_NAME"];
for (const key of required) if (!process.env[key]) throw new Error(`Missing required environment variable: ${key}`);

const accountId = process.env.R2_ACCOUNT_ID;
const bucket = process.env.R2_BUCKET_NAME;
const pollMs = Math.max(1000, Number(process.env.MEDIA_WORKER_POLL_MS || 4000));
const pool = new Pool({ connectionString: process.env.DATABASE_URL, ssl: { rejectUnauthorized: true }, max: 2 });
const s3 = new S3Client({
  region: process.env.R2_REGION || "auto",
  endpoint: process.env.R2_ENDPOINT || `https://${accountId}.r2.cloudflarestorage.com`,
  credentials: { accessKeyId: process.env.R2_ACCESS_KEY_ID, secretAccessKey: process.env.R2_SECRET_ACCESS_KEY },
});

function run(command, args) {
  return new Promise((resolve, reject) => {
    const child = spawn(command, args, { stdio: ["ignore", "pipe", "pipe"] });
    let stdout = "";
    let stderr = "";
    child.stdout.on("data", chunk => { stdout += chunk.toString(); });
    child.stderr.on("data", chunk => { stderr += chunk.toString(); });
    child.on("error", reject);
    child.on("close", code => code === 0 ? resolve(stdout) : reject(new Error(`${command} exited ${code}: ${stderr.slice(-3000)}`)));
  });
}

function runCapture(command, args) {
  return new Promise((resolve, reject) => {
    const child = spawn(command, args, { stdio: ["ignore", "pipe", "pipe"] });
    let stdout = "";
    let stderr = "";
    child.stdout.on("data", chunk => { stdout += chunk.toString(); });
    child.stderr.on("data", chunk => { stderr += chunk.toString(); });
    child.on("error", reject);
    child.on("close", code => code === 0 ? resolve({ stdout, stderr }) : reject(new Error(`${command} exited ${code}: ${stderr.slice(-3000)}`)));
  });
}

async function claimJob() {
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const result = await client.query(
      `WITH candidate AS (
         SELECT id FROM media_processing_jobs
         WHERE (status='queued' AND available_at<=now())
            OR (status='processing' AND locked_at < now() - interval '15 minutes')
         ORDER BY available_at ASC, created_at ASC
         FOR UPDATE SKIP LOCKED LIMIT 1
       )
       UPDATE media_processing_jobs j
       SET status='processing', locked_at=now(), attempts=j.attempts+1, updated_at=now()
       FROM candidate c WHERE j.id=c.id
       RETURNING j.id,j.media_id,j.job_type,j.attempts,j.max_attempts`,
    );
    await client.query("COMMIT");
    return result.rows[0] || null;
  } catch (error) {
    await client.query("ROLLBACK").catch(() => undefined);
    throw error;
  } finally {
    client.release();
  }
}

async function getMedia(mediaId) {
  const result = await pool.query(
    "SELECT id,user_id,object_key,mime_type,media_type,size_bytes FROM media_assets WHERE id=$1 LIMIT 1",
    [mediaId],
  );
  if (!result.rows[0]) throw new Error("Source media record no longer exists.");
  return result.rows[0];
}

async function downloadSource(objectKey, target) {
  const result = await s3.send(new GetObjectCommand({ Bucket: bucket, Key: objectKey }));
  if (!result.Body) throw new Error("R2 returned an empty object body.");
  await pipeline(result.Body, createWriteStream(target));
}

async function probe(filePath) {
  const output = await run("ffprobe", [
    "-v", "error",
    "-show_entries", "stream=codec_type,width,height:format=duration",
    "-of", "json", filePath,
  ]);
  const parsed = JSON.parse(output);
  const streams = Array.isArray(parsed.streams) ? parsed.streams : [];
  const videoStream = streams.find(stream => stream.codec_type === "video") || {};
  return {
    width: Number.isFinite(Number(videoStream.width)) ? Number(videoStream.width) : null,
    height: Number.isFinite(Number(videoStream.height)) ? Number(videoStream.height) : null,
    hasAudio: streams.some(stream => stream.codec_type === "audio"),
    durationMs: Number.isFinite(Number(parsed.format?.duration)) ? Math.max(0, Math.round(Number(parsed.format.duration) * 1000)) : null,
  };
}

async function putVariant(media, localPath, variantKey, mimeType, metadata) {
  const fileStat = await stat(localPath);
  const objectKey = `variants/${media.user_id}/${media.id}/${variantKey}`;
  await s3.send(new PutObjectCommand({
    Bucket: bucket, Key: objectKey, Body: createReadStream(localPath),
    ContentLength: fileStat.size, ContentType: mimeType, CacheControl: "private, no-store",
  }));
  await pool.query(
    `INSERT INTO media_asset_variants
     (media_id,variant_key,object_key,mime_type,size_bytes,width,height,duration_ms,status,updated_at)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,'ready',now())
     ON CONFLICT (media_id,variant_key)
     DO UPDATE SET object_key=EXCLUDED.object_key,mime_type=EXCLUDED.mime_type,
       size_bytes=EXCLUDED.size_bytes,width=EXCLUDED.width,height=EXCLUDED.height,
       duration_ms=EXCLUDED.duration_ms,status='ready',updated_at=now()`,
    [media.id, variantKey, objectKey, mimeType, fileStat.size, metadata.width, metadata.height, metadata.durationMs],
  );
}


function vttTime(seconds) {
  const totalMs = Math.max(0, Math.round(Number(seconds || 0) * 1000));
  const hours = Math.floor(totalMs / 3600000);
  const minutes = Math.floor((totalMs % 3600000) / 60000);
  const secs = Math.floor((totalMs % 60000) / 1000);
  const millis = totalMs % 1000;
  return `${String(hours).padStart(2, "0")}:${String(minutes).padStart(2, "0")}:${String(secs).padStart(2, "0")}.${String(millis).padStart(3, "0")}`;
}

async function createTranscript(sourcePath, media, directory, metadata) {
  const apiKey = process.env.OPENAI_API_KEY;
  if (!apiKey) throw new Error("OPENAI_API_KEY is required for automatic captions.");
  const audioPath = join(directory, "transcription-audio.mp3");
  await run("ffmpeg", [
    "-y", "-threads", "1", "-i", sourcePath, "-vn", "-ac", "1", "-ar", "16000",
    "-b:a", "48k", audioPath,
  ]);
  const audioStat = await stat(audioPath);
  if (audioStat.size > 25 * 1024 * 1024) throw new Error("Extracted audio exceeds the 25 MB speech-to-text limit.");
  const audioBytes = await readFile(audioPath);
  const form = new FormData();
  form.append("file", new Blob([new Uint8Array(audioBytes)], { type: "audio/mpeg" }), "blin9-audio.mp3");
  form.append("model", process.env.OPENAI_TRANSCRIPTION_MODEL || "whisper-1");
  form.append("response_format", "verbose_json");
  form.append("timestamp_granularities[]", "segment");
  const response = await fetch("https://api.openai.com/v1/audio/transcriptions", {
    method: "POST",
    headers: { Authorization: `Bearer ${apiKey}` },
    body: form,
    signal: AbortSignal.timeout(180000),
  });
  if (!response.ok) {
    const detail = (await response.text()).slice(0, 1200);
    throw new Error(`Speech-to-text provider returned ${response.status}: ${detail}`);
  }
  const result = await response.json();
  const segments = Array.isArray(result.segments) ? result.segments : [];
  const cues = segments.map((segment, index) => {
    const start = Number(segment.start);
    const end = Number(segment.end);
    const text = String(segment.text || "").replace(/-->/g, "→").replace(/[\r\n]+/g, " ").trim();
    if (!Number.isFinite(start) || !Number.isFinite(end) || end <= start || !text) return "";
    return `${index + 1}\n${vttTime(start)} --> ${vttTime(end)}\n${text}`;
  }).filter(Boolean);
  if (cues.length === 0 && typeof result.text === "string" && result.text.trim()) {
    cues.push(`1\n${vttTime(0)} --> ${vttTime((metadata.durationMs || 5000) / 1000)}\n${result.text.trim().replace(/[\r\n]+/g, " ")}`);
  }
  if (cues.length === 0) throw new Error("Speech-to-text returned no caption segments.");
  const vttPath = join(directory, "captions.vtt");
  await writeFile(vttPath, `WEBVTT\n\n${cues.join("\n\n")}\n`, "utf8");
  await putVariant(media, vttPath, "captions-vtt", "text/vtt; charset=utf-8", metadata);
}

async function processJob(job) {
  const media = await getMedia(job.media_id);
  const directory = await mkdtemp(join(tmpdir(), "blin9-media-"));
  const sourcePath = join(directory, `source.${media.mime_type.split("/")[1] || "bin"}`);
  try {
    await downloadSource(media.object_key, sourcePath);
    const metadata = await probe(sourcePath);
    if (media.media_type === "video") {
      if (!metadata.durationMs || metadata.durationMs > 20 * 60 * 1000) {
        throw new Error("Video duration must be measurable and no longer than 20 minutes.");
      }
      if (!metadata.width || !metadata.height || metadata.width > 3840 || metadata.height > 3840 || metadata.width * metadata.height > 8294400) {
        throw new Error("Video dimensions exceed the Preview processor limit of 4K / 8.3 megapixels.");
      }
    }
    if (media.media_type === "image" && metadata.width && metadata.height && metadata.width * metadata.height > 40000000) {
      throw new Error("Image dimensions exceed the Preview processor limit of 40 megapixels.");
    }
    await pool.query(
      "UPDATE media_assets SET width=$2,height=$3,duration_ms=$4,has_audio=$5 WHERE id=$1",
      [media.id, metadata.width, metadata.height, metadata.durationMs, metadata.hasAudio],
    );

    if (job.job_type === "probe") return;

    if (job.job_type === "thumbnail") {
      const outputPath = join(directory, "thumbnail.jpg");
      await run("ffmpeg", ["-y", "-threads", "1", "-i", sourcePath, "-frames:v", "1", "-vf", "scale=640:640:force_original_aspect_ratio=decrease", "-q:v", "4", outputPath]);
      await putVariant(media, outputPath, "thumbnail", "image/jpeg", metadata);
      return;
    }

    if (job.job_type === "transcode") {
      if (media.media_type !== "video") throw new Error("Transcode jobs are only valid for video media.");
      const outputPath = join(directory, "playback.mp4");
      await run("ffmpeg", [
        "-y", "-threads", "1", "-i", sourcePath, "-map", "0:v:0", "-map", "0:a?",
        "-vf", "scale=1280:1280:force_original_aspect_ratio=decrease", "-c:v", "libx264", "-threads", "1", "-pix_fmt", "yuv420p", "-preset", "ultrafast",
        "-crf", "25", "-c:a", "aac", "-b:a", "128k", "-movflags", "+faststart", outputPath,
      ]);
      await putVariant(media, outputPath, "playback-mp4", "video/mp4", metadata);
      return;
    }

    if (job.job_type === "audio-normalize") {
      if (media.media_type !== "audio") throw new Error("Audio normalization jobs are only valid for audio media.");
      const outputPath = join(directory, "audio-playback.mp3");
      await run("ffmpeg", ["-y", "-threads", "1", "-i", sourcePath, "-vn", "-ac", "2", "-ar", "44100", "-c:a", "libmp3lame", "-b:a", "128k", outputPath]);
      await putVariant(media, outputPath, "audio-mp3", "audio/mpeg", metadata);
      return;
    }

    if (job.job_type === "transcribe") {
      if (media.media_type !== "audio" && media.media_type !== "video") throw new Error("Transcription jobs require audio or video media.");
      await createTranscript(sourcePath, media, directory, metadata);
      return;
    }

    if (job.job_type === "auto-cut") {
      if (media.media_type !== "video") throw new Error("Auto Cut is only available for video media.");
      if (!metadata.hasAudio) throw new Error("Auto Cut requires a video with an audio track.");
      const detected = await runCapture("ffmpeg", [
        "-hide_banner", "-i", sourcePath, "-vn", "-af", "silencedetect=noise=-35dB:d=0.45", "-f", "null", "-",
      ]);
      const silenceStarts = [...detected.stderr.matchAll(/silence_start:\s*([0-9.]+)/g)].map(match => Number(match[1]));
      const silenceEnds = [...detected.stderr.matchAll(/silence_end:\s*([0-9.]+)/g)].map(match => Number(match[1]));
      const duration = (metadata.durationMs || 0) / 1000;
      if (!duration) throw new Error("Video duration could not be measured for Auto Cut.");
      const segments = [];
      let cursor = 0;
      for (let index = 0; index < silenceStarts.length; index += 1) {
        const silenceStart = Math.max(cursor, silenceStarts[index]);
        const silenceEnd = Math.min(duration, silenceEnds[index] ?? duration);
        const keepEnd = Math.max(cursor, silenceStart - 0.08);
        if (keepEnd - cursor >= 0.35) segments.push({ start: cursor, end: keepEnd });
        cursor = Math.max(cursor, Math.min(duration, silenceEnd + 0.08));
      }
      if (duration - cursor >= 0.35) segments.push({ start: cursor, end: duration });
      if (segments.length === 0) segments.push({ start: 0, end: duration });
      if (segments.length > 50) throw new Error("Auto Cut found too many speech segments. Use a shorter video.");
      const filters = [];
      for (let index = 0; index < segments.length; index += 1) {
        const segment = segments[index];
        filters.push(`[0:v]trim=start=${segment.start.toFixed(3)}:end=${segment.end.toFixed(3)},setpts=PTS-STARTPTS,scale=1280:1280:force_original_aspect_ratio=decrease,fps=30,format=yuv420p[v${index}]`);
        filters.push(`[0:a]atrim=start=${segment.start.toFixed(3)}:end=${segment.end.toFixed(3)},asetpts=PTS-STARTPTS,aresample=44100[a${index}]`);
      }
      const concatInputs = segments.map((_, index) => `[v${index}][a${index}]`).join("");
      filters.push(`${concatInputs}concat=n=${segments.length}:v=1:a=1[vout][aout]`);
      const outputPath = join(directory, "auto-cut.mp4");
      await run("ffmpeg", [
        "-y", "-threads", "1", "-i", sourcePath,
        "-filter_complex", filters.join(";"), "-map", "[vout]", "-map", "[aout]",
        "-c:v", "libx264", "-threads", "1", "-preset", "ultrafast", "-crf", "25",
        "-c:a", "aac", "-b:a", "128k", "-movflags", "+faststart", outputPath,
      ]);
      const cutMetadata = await probe(outputPath);
      await putVariant(media, outputPath, "auto-cut-mp4", "video/mp4", cutMetadata);
      return;
    }

    throw new Error(`Unsupported media job type: ${job.job_type}`);
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
}

async function finishJob(job) {
  await pool.query(
    "UPDATE media_processing_jobs SET status='succeeded',locked_at=NULL,last_error=NULL,updated_at=now() WHERE id=$1",
    [job.id],
  );
}

async function failJob(job, error) {
  const message = String(error?.message || error).slice(0, 4000);
  const terminal = Number(job.attempts) >= Number(job.max_attempts);
  await pool.query(
    `UPDATE media_processing_jobs
     SET status=$2, locked_at=NULL, last_error=$3,
         available_at=CASE WHEN $2='queued' THEN now() + make_interval(secs => LEAST(300, GREATEST(15, $4 * 15))) ELSE available_at END,
         updated_at=now()
     WHERE id=$1`,
    [job.id, terminal ? "failed" : "queued", message, Number(job.attempts)],
  );
  console.error(`[media-worker] job ${job.id} failed (attempt ${job.attempts}): ${message}`);
}

let lastPollAt = 0;
let lastQueueError = null;
let activeJobId = null;
const workerId = process.env.MEDIA_WORKER_ID || process.env.RENDER_SERVICE_ID || "blin9-preview-media-worker";
const heartbeatIntervalMs = Math.max(15000, pollMs * 3);

async function writeHeartbeat() {
  await pool.query(
    `INSERT INTO public.media_worker_heartbeats(worker_id,last_seen_at,last_error,active_job_id)
     VALUES($1,now(),$2,$3)
     ON CONFLICT(worker_id) DO UPDATE SET
       last_seen_at=now(), last_error=EXCLUDED.last_error,
       active_job_id=EXCLUDED.active_job_id`,
    [workerId, lastQueueError, activeJobId],
  );
}

const server = createServer(async (request, response) => {
  if (request.method === "GET" && (request.url === "/health" || request.url === "/")) {
    try {
      const database = await pool.query("SELECT to_regclass('public.media_processing_jobs') IS NOT NULL AS queue_ready");
      const queueReady = database.rows[0]?.queue_ready === true;
      const pollFresh = activeJobId !== null || (lastPollAt > 0 && Date.now() - lastPollAt < Math.max(30000, pollMs * 6));
      const healthy = queueReady && pollFresh && !lastQueueError;
      response.writeHead(healthy ? 200 : 503, { "content-type": "application/json", "cache-control": "no-store" });
      response.end(JSON.stringify({
        service: "blin9-media-processor",
        status: healthy ? "ok" : "degraded",
        database: queueReady ? "ready" : "missing_queue_table",
        queue: activeJobId ? "processing" : "polling",
        lastPollAt: lastPollAt ? new Date(lastPollAt).toISOString() : null,
        error: lastQueueError,
      }));
    } catch {
      response.writeHead(503, { "content-type": "application/json", "cache-control": "no-store" });
      response.end(JSON.stringify({ service: "blin9-media-processor", status: "degraded", database: "unavailable" }));
    }
    return;
  }
  response.writeHead(404, { "content-type": "application/json" });
  response.end(JSON.stringify({ error: "not_found" }));
});
server.listen(Number(process.env.PORT || 10000), "0.0.0.0", () => {
  console.info("[media-worker] health endpoint listening");
});

let stopping = false;
let queuePromise = null;
let heartbeatTimer = null;

async function shutdown() {
  if (stopping) return;
  console.info("[media-worker] stopping after the current media job");
  stopping = true;
  server.close();
  if (queuePromise) await queuePromise.catch(() => undefined);
  if (heartbeatTimer) clearInterval(heartbeatTimer);
  await pool.end();
  s3.destroy();
  process.exit(0);
}
process.on("SIGTERM", shutdown);
process.on("SIGINT", shutdown);

console.info("[media-worker] started; polling the shared media_processing_jobs queue");
void writeHeartbeat().catch(error => console.error("[media-worker] initial heartbeat failed:", error));
heartbeatTimer = setInterval(() => {
  void writeHeartbeat().catch(error => console.error("[media-worker] heartbeat failed:", error));
}, heartbeatIntervalMs);
heartbeatTimer.unref?.();

async function pollQueue() {
  while (!stopping) {
    try {
      const job = await claimJob();
      lastPollAt = Date.now();
      lastQueueError = null;
      if (!job) {
        await new Promise(resolve => setTimeout(resolve, pollMs));
        continue;
      }
      activeJobId = job.id;
      console.info(`[media-worker] processing ${job.job_type} for ${job.media_id}`);
      try {
        await processJob(job);
        await finishJob(job);
      } catch (error) {
        await failJob(job, error);
      } finally {
        activeJobId = null;
        lastPollAt = Date.now();
      }
    } catch (error) {
      lastPollAt = Date.now();
      lastQueueError = error instanceof Error ? error.message.slice(0, 500) : String(error).slice(0, 500);
      console.error("[media-worker] queue error:", error);
      await new Promise(resolve => setTimeout(resolve, pollMs));
    }
  }
}
queuePromise = pollQueue().catch(error => {
  console.error("[media-worker] fatal queue loop error:", error);
  process.exit(1);
});
