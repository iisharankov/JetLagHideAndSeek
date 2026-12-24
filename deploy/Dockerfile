# Builds the web app, the API and the map-data updater from the repository
# root. Used by deploy/docker-compose.yml (targets `web`, `api`, `updater`).
#
# All three images install the system's updates. `api` and `updater` also drop
# the package managers node's images ship (npm, npx, corepack, yarn): nothing
# uses them at run time, and npm's own packages (tar, undici...) fill security
# scans. OS_UPDATES is a new number on every build (deploy.sh, update-data.sh):
# without it Docker would reuse the old updates while the base image is the same.

FROM node:24-alpine AS build
WORKDIR /app
RUN npm install -g pnpm@10.34.6
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
RUN pnpm install --frozen-lockfile
COPY . .
ARG SITE_URL=https://jetlag.sharankov.com
ARG BASE_PATH=/
ENV SITE_URL=$SITE_URL BASE_PATH=$BASE_PATH
RUN pnpm build && pnpm build:server && pnpm build:datasets

# Static site (plus the basemap file, mounted at /tiles).
FROM nginx:stable-alpine AS web
ARG OS_UPDATES=
RUN echo "OS updates: ${OS_UPDATES}" && apk upgrade --no-cache
COPY deploy/nginx/web.conf /etc/nginx/conf.d/default.conf
COPY --from=build /app/dist /usr/share/nginx/html

# Share links and shared games. Data (SQLite, photos) lives in /data, a
# folder from the host; api-entrypoint.sh makes it writable by the `node`
# user and runs the server as that user.
FROM node:24-alpine AS api
ARG OS_UPDATES=
RUN echo "OS updates: ${OS_UPDATES}" \
    && apk upgrade --no-cache \
    && apk add --no-cache su-exec \
    && rm -rf /usr/local/lib/node_modules /opt/yarn-* \
        /usr/local/bin/npm /usr/local/bin/npx /usr/local/bin/corepack \
        /usr/local/bin/yarn /usr/local/bin/yarnpkg
WORKDIR /app
COPY --from=build /app/server/dist/index.mjs ./index.mjs
COPY deploy/api-entrypoint.sh /usr/local/bin/api-entrypoint
RUN chmod +x /usr/local/bin/api-entrypoint
ENV NODE_ENV=production PORT=8787 DATA_DIR=/data
EXPOSE 8787
ENTRYPOINT ["api-entrypoint"]
CMD ["node", "index.mjs"]

# Downloads map data and builds the reference datasets (see update-data.sh).
FROM node:24-bookworm-slim AS updater
ARG OS_UPDATES=
RUN echo "OS updates: ${OS_UPDATES}" \
    && apt-get update \
    && apt-get upgrade -y \
    && apt-get install -y --no-install-recommends ca-certificates curl jq osmium-tool \
    && rm -rf /var/lib/apt/lists/* \
    && rm -rf /usr/local/lib/node_modules /opt/yarn-* \
        /usr/local/bin/npm /usr/local/bin/npx /usr/local/bin/corepack \
        /usr/local/bin/yarn /usr/local/bin/yarnpkg
ARG PMTILES_VERSION=1.31.2
RUN curl -fsSL "https://github.com/protomaps/go-pmtiles/releases/download/v${PMTILES_VERSION}/go-pmtiles_${PMTILES_VERSION}_Linux_x86_64.tar.gz" \
    | tar -xz -C /usr/local/bin pmtiles
COPY --from=build /app/server/dist/build-datasets.mjs /app/build-datasets.mjs
COPY deploy/update-data.sh /usr/local/bin/update-data
RUN chmod +x /usr/local/bin/update-data
ENTRYPOINT ["update-data"]
