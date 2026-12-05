# Starfall on Render: Docker runtime so the Tor daemon ships with the app.
# (The native Node runtime has no root access and cannot install tor.)
FROM node:22-bookworm-slim

RUN apt-get update \
 && apt-get install -y --no-install-recommends tor ca-certificates \
 && rm -rf /var/lib/apt/lists/*

WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --omit=dev

COPY . .

# tor data dir must be writable by the unprivileged runtime user
RUN mkdir -p /app/var/tor && chown -R node:node /app

ENV NODE_ENV=production \
    TOR_BIN=/usr/bin/tor

USER node

EXPOSE 10000
CMD ["npm", "start"]
