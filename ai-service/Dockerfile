FROM python:3.11-slim

WORKDIR /app

# Install system runtime dependencies
RUN apt-get update && apt-get install -y --no-install-recommends \
    gcc \
    libpq-dev \
    curl \
    && rm -rf /var/lib/apt/lists/*

COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt

# Copy source code and tests
COPY src/ /app/src/
COPY tests/ /app/tests/

ENV PYTHONPATH=/app/src
ENV PYTHONUNBUFFERED=1
ENV GRPC_PORT=50053

EXPOSE 50053

CMD ["python", "src/server.py"]
