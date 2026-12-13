import { S3Client, GetObjectCommand, PutObjectCommand } from "@aws-sdk/client-s3";
import { Pool } from "pg";
import { createWriteStream, createReadStream } from "node:fs";
import { mkdtemp, stat, rm } from "node:fs/promises";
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
    "-v", "error", "-select_streams", "v:0",
    "-show_entries", "stream=width,height:format=duration",
    "-of", "json", filePath,
  ]);
  const parsed = JSON.parse(output);
  const stream = parsed.streams?.[0] || {};
  return {
    width: Number.isFinite(Number(stream.width)) ? Number(stream.width) : null,
    height: Number.isFinite(Number(stream.height)) ? Number(stream.height) : null,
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

async function processJob(job) {
  const media = await getMedia(job.media_id);
  const directory = await mkdtemp(join(tmpdir(), "blin9-media-"));
  const sourcePath = join(directory, `source.${media.mime_type.split("/")[1] || "bin"}`);
  try {
    await downloadSource(media.object_key, sourcePath);
    const metadata = await probe(sourcePath);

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
        "-y", "-i", sourcePath, "-map", "0:v:0", "-map", "0:a?",
        "-vf", "scale=1280:1280:force_original_aspect_ratio=decrease", "-c:v", "libx264", "-threads", "1", "-pix_fmt", "yuv420p", "-preset", "ultrafast",
        "-crf", "25", "-c:a", "aac", "-b:a", "128k", "-movflags", "+faststart", outputPath,
      ]);
      await putVariant(media, outputPath, "playback-mp4", "video/mp4", metadata);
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

const server = createServer((request, response) => {
  if (request.method === "GET" && (request.url === "/health" || request.url === "/")) {
    response.writeHead(200, { "content-type": "application/json", "cache-control": "no-store" });
    response.end(JSON.stringify({ service: "blin9-media-processor", status: "ok" }));
    return;
  }
  response.writeHead(404, { "content-type": "application/json" });
  response.end(JSON.stringify({ error: "not_found" }));
});
server.listen(Number(process.env.PORT || 10000), "0.0.0.0", () => {
  console.info("[media-worker] health endpoint listening");
});

async function shutdown() {
  console.info("[media-worker] shutting down");
  server.close();
  await pool.end();
  s3.destroy();
  process.exit(0);
}
process.on("SIGTERM", shutdown);
process.on("SIGINT", shutdown);

console.info("[media-worker] started; polling the shared media_processing_jobs queue");
async function pollQueue() {
  while (true) {
    try {
      const job = await claimJob();
      if (!job) {
        await new Promise(resolve => setTimeout(resolve, pollMs));
        continue;
      }
      console.info(`[media-worker] processing ${job.job_type} for ${job.media_id}`);
      try {
        await processJob(job);
        await finishJob(job);
      } catch (error) {
        await failJob(job, error);
      }
    } catch (error) {
      console.error("[media-worker] queue error:", error);
      await new Promise(resolve => setTimeout(resolve, pollMs));
    }
  }
}
pollQueue().catch(error => {
  console.error("[media-worker] fatal queue loop error:", error);
  process.exit(1);
});
