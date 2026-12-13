FROM node:24-bookworm-slim AS build
WORKDIR /app
ENV NEXT_TELEMETRY_DISABLED=1
COPY web/package*.json ./
RUN npm ci --no-fund --no-audit
COPY web/tsconfig.json web/next.config.ts web/instrumentation.ts web/postcss.config.mjs ./
COPY web/app ./app
COPY web/components ./components
COPY web/lib ./lib
RUN npm run build

FROM node:24-bookworm-slim
WORKDIR /app
ENV NODE_ENV=production NEXT_TELEMETRY_DISABLED=1 HOSTNAME=0.0.0.0 PORT=3000 VIBEASO_DATA_DIR=/data
RUN mkdir -p /data && chown node:node /data
COPY --from=build /app/.next/standalone ./
COPY --from=build /app/.next/static ./.next/static
COPY LICENSE ./
USER node
EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=5s --start-period=15s CMD ["node","-e","fetch('http://127.0.0.1:3000/healthz').then(r=>process.exit(r.status===200?0:1))"]
CMD ["node","server.js"]
