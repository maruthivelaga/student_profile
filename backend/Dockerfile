FROM node:20-alpine AS app

WORKDIR /app

COPY package*.json ./
RUN npm install

COPY . .

RUN npm run build

EXPOSE 6002

# Run only with a read-only private profile mount and host networking on Linux.
# Database connections happen at container runtime, never during image builds.
FROM app AS migration-checks
CMD ["sh", "-c", "node scripts/migration/server.js config-check && node scripts/migration/server.js preflight && node scripts/migration/server.js dry-run"]

# Keep the default image dedicated to normal application startup.
FROM app AS runtime
CMD ["npm", "start"]
