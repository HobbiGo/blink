FROM node:22-bookworm-slim

RUN apt-get update \
  && apt-get install -y --no-install-recommends ffmpeg ca-certificates \
  && rm -rf /var/lib/apt/lists/*

WORKDIR /app
COPY workers/media-processor/package.json ./package.json
RUN npm install --omit=dev
COPY workers/media-processor/index.mjs ./index.mjs

CMD ["node", "index.mjs"]
