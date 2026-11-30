FROM node:22-alpine
RUN apk add --no-cache git
WORKDIR /app
COPY server.js carteira.js /app/base/
COPY public /app/base/public
COPY start.sh /app/start.sh
ENV NODE_ENV=production PORT=3000 DATA_DIR=/data NODE_NO_WARNINGS=1
EXPOSE 3000
VOLUME ["/data"]
HEALTHCHECK --interval=30s --timeout=5s CMD wget -qO- http://127.0.0.1:3000/api/estado >/dev/null || exit 1
CMD ["/app/start.sh"]
