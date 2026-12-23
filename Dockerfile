FROM node:24-bookworm-slim AS build
WORKDIR /app
COPY package*.json ./
COPY index.html vite.config.js ./
COPY public public
COPY src src
COPY server/presentation.mjs server/source-links.mjs server/measurement-schema.mjs server/code-path.mjs server/sensor-templates.mjs server/circuit-schema.mjs server/sensor-catalog.mjs server/hardware-parts.mjs server/sensor-dashboard.mjs server/
RUN export npm_config_cache=/tmp/jufo-npm-cache \
    && npm ci \
    && npm run build \
    && npm prune --omit=dev \
    && rm -rf "$npm_config_cache"

FROM node:24-bookworm-slim
WORKDIR /app
ENV NODE_ENV=production DATA_DIR=/data PORT=8080
RUN apt-get update \
    && apt-get install -y --no-install-recommends ca-certificates git msmtp php-cli \
    && rm -rf /var/lib/apt/lists/* \
    && mkdir /data \
    && chown node:node /data
COPY deploy/jufo-mail.ini /etc/php/8.2/cli/conf.d/99-jufo-mail.ini
COPY --from=build /app/node_modules ./node_modules
COPY --from=build /app/dist ./dist
COPY server ./server
USER node
EXPOSE 8080
CMD ["node","server/index.mjs"]
