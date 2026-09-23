# Multi-stage Dockerfile for order-service

# Stage 1: Builder
FROM golang:1.23-alpine AS builder

WORKDIR /app

# Install build dependencies
RUN apk add --no-cache git ca-certificates

# Copy dependency files first for layer caching
COPY go.mod go.sum* ./
RUN go mod download

# Copy application source code
COPY . .

# Ensure all dependencies and checksums are resolved
RUN go mod tidy

# Build static binary
RUN CGO_ENABLED=0 GOOS=linux go build -ldflags="-w -s" -o /bin/order-service ./cmd/main.go

# Stage 2: Runner
FROM alpine:3.20

WORKDIR /app

RUN apk add --no-cache ca-certificates tzdata

COPY --from=builder /bin/order-service /bin/order-service

EXPOSE 50051 8081

ENTRYPOINT ["/bin/order-service"]
