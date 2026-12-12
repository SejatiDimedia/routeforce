# Multi-stage production build for RouteForce Field Client PWA

# Stage 1: Build Vite React App
FROM node:20-alpine AS builder

WORKDIR /app

# Install dependencies with lockfile caching
COPY package*.json ./
RUN npm ci --prefer-offline

# Copy source files and build
COPY . .
ARG VITE_PUBLIC_DEMO=false
RUN npm run build

# Stage 2: Serve with Nginx Alpine
FROM nginx:1.27-alpine

# Remove default nginx html files
RUN rm -rf /usr/share/nginx/html/*

# Copy custom nginx configuration
COPY nginx.conf /etc/nginx/conf.d/default.conf

# Copy production build artifacts from builder
COPY --from=builder /app/dist /usr/share/nginx/html

EXPOSE 80

CMD ["nginx", "-g", "daemon off;"]
