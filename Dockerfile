FROM node:20-alpine AS base
WORKDIR /app
COPY package*.json ./

# Development — includes devDependencies (nodemon, node-pg-migrate)
FROM base AS development
RUN npm ci
COPY . .
EXPOSE 3000
CMD ["npm", "run", "dev"]

# Production — lean image, non-root user
FROM base AS production
RUN npm ci --omit=dev && npm cache clean --force
COPY . .
RUN addgroup -S appgroup && adduser -S appuser -G appgroup
USER appuser
EXPOSE 3000
CMD ["node", "src/server.js"]
