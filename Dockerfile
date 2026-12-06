# Skyline Campus: production image.
# Node 22 is pinned: the code sandbox uses Node 22's --experimental-permission flag,
# and the database uses the built-in node:sqlite module.
FROM node:22-slim

ENV NODE_ENV=production \
    PORT=3100 \
    DB_FILE=/app/data/campus.db

WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --omit=dev && npm cache clean --force

COPY server.js ./
COPY src ./src
COPY public ./public
COPY scripts ./scripts

# Run as the unprivileged "node" user; the SQLite file lives in /app/data.
RUN mkdir -p /app/data && chown -R node:node /app/data
USER node

EXPOSE 3100
HEALTHCHECK --interval=30s --timeout=5s --start-period=40s \
  CMD node -e "fetch('http://127.0.0.1:'+(process.env.PORT||3100)+'/api/status').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"

# On first start with an empty database, demo data for two colleges is seeded automatically.
CMD ["node", "--disable-warning=ExperimentalWarning", "server.js"]
