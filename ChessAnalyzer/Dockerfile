FROM node:22-alpine AS engine
RUN apk add --no-cache build-base bash curl wget coreutils
COPY build-stockfish.sh /stockfish-source/build-stockfish.sh
RUN sh /stockfish-source/build-stockfish.sh

FROM node:22-alpine AS web
WORKDIR /app/web
COPY web/package*.json ./
RUN npm ci --no-fund --no-audit
COPY web/ ./
COPY shared/ ../shared/
RUN npm run build

FROM node:22-alpine
RUN apk add --no-cache tzdata libstdc++ libgcc
ENV NODE_ENV=production PORT=8080 DATA_DIR=/data TZ=Europe/Stockholm STOCKFISH_PATH=/usr/local/bin/stockfish
WORKDIR /app/server
COPY server/package*.json ./
RUN npm ci --omit=dev --no-fund --no-audit && npm cache clean --force
COPY --from=engine /usr/local/bin/stockfish /usr/local/bin/stockfish
COPY --from=engine /stockfish-source /usr/share/doc/stockfish
RUN ldd /usr/local/bin/stockfish && stockfish compiler
COPY shared/ ../shared/
COPY server/src/ ./src/
COPY --from=web /app/web/dist ../web/dist
VOLUME /data
EXPOSE 8080
HEALTHCHECK --interval=30s --timeout=5s --start-period=10s CMD wget -qO- http://127.0.0.1:8080/api/health || exit 1
CMD ["node","--disable-warning=ExperimentalWarning","src/index.js"]
