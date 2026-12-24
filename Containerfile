# MIG/UAT image for vfseu-cfs: the compiled Express backend with the NER model. Build context is
# the repo root (the pipeline has no separate context); sources come from modern-repo/, an npm
# workspace with one lockfile. No .env or secret enters the image; runtime settings come from
# Parameter Store at deploy time.
#
# Debian (glibc) base, not Alpine: onnxruntime-node 1.21.0 ships glibc-only Linux binaries, and on
# Alpine the model would fail to load and the backend would silently run regex-only (DEC-031).
# The frontend is not in the image yet: it has no screens (GAP-002) and the backend serves no
# static files. Add a web stage and static serving when the UI exists.
ARG NODE_IMAGE=docker.io/library/node:22-bookworm-slim@sha256:c88745c2d38bc82ba20d2bdfdb18423b1d2b8968dbcfc6dbae140044ed14b31e

# NER model (DEC-025), downloaded and checksum-verified; the repo copy is git-ignored.
FROM ${NODE_IMAGE} AS model
WORKDIR /fetch
COPY modern-repo/backend/scripts/fetch-model.mjs ./
RUN node fetch-model.mjs /model/Xenova/bert-base-multilingual-cased-ner-hrl

# Build with all backend dependencies. CPU-only ONNX runtime: no GPU binary download.
FROM ${NODE_IMAGE} AS api-build
ENV ONNXRUNTIME_NODE_INSTALL_CUDA=skip
WORKDIR /src
COPY modern-repo/package.json modern-repo/package-lock.json ./
COPY modern-repo/backend/package.json ./backend/
COPY modern-repo/frontend/package.json ./frontend/
RUN npm ci --workspace backend
COPY modern-repo/tsconfig.base.json ./
COPY modern-repo/backend/ ./backend/
RUN npm run build --workspace backend

# Production dependencies only.
FROM ${NODE_IMAGE} AS api-deps
ENV ONNXRUNTIME_NODE_INSTALL_CUDA=skip
WORKDIR /src
COPY modern-repo/package.json modern-repo/package-lock.json ./
COPY modern-repo/backend/package.json ./backend/
COPY modern-repo/frontend/package.json ./frontend/
RUN npm ci --workspace backend --omit=dev

FROM ${NODE_IMAGE}
WORKDIR /app
ENV NODE_ENV=production PORT=3114
COPY --from=api-deps /src/node_modules ./node_modules
COPY --from=api-build /src/backend/package.json ./package.json
COPY --from=api-build /src/backend/dist ./dist
COPY --from=api-build /src/backend/assets/fonts ./assets/fonts
COPY --from=model /model ./assets/models
USER node
EXPOSE 3114
CMD ["node", "dist/server.js"]
