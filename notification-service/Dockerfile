# Multi-stage production build for RouteForce Notification Service

# Stage 1: Build NestJS Application
FROM node:20-alpine AS builder

WORKDIR /app

# Install dependencies with lockfile caching
COPY package*.json ./
RUN npm ci

# Copy source and build TypeScript
COPY . .
RUN npm run build

# Stage 2: Production Runner
FROM node:20-alpine AS runner

WORKDIR /app

ENV NODE_ENV=production

# Install only production dependencies for smaller image footprint
COPY package*.json ./
RUN npm ci --omit=dev

# Copy compiled files from builder stage
COPY --from=builder /app/dist ./dist

EXPOSE 3002

CMD ["node", "dist/main"]
