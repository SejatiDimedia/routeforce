"""
OpenTelemetry Tracing setup for Python ai-service.
Exports spans to Jaeger / OpenTelemetry Collector via OTLP gRPC.
"""
import os
from opentelemetry import trace
from opentelemetry.exporter.otlp.proto.grpc.trace_exporter import OTLPSpanExporter
from opentelemetry.sdk.resources import Resource, SERVICE_NAME, DEPLOYMENT_ENVIRONMENT
from opentelemetry.sdk.trace import TracerProvider
from opentelemetry.sdk.trace.export import BatchSpanProcessor
from opentelemetry.trace.propagation.tracecontext import TraceContextTextMapPropagator
from opentelemetry.propagate import set_global_textmap


def init_tracer():
    service_name = os.getenv("OTEL_SERVICE_NAME", "ai-service")
    endpoint = os.getenv("OTEL_EXPORTER_OTLP_ENDPOINT", "localhost:4317")
    enabled = os.getenv("OTEL_ENABLED", "true").lower() == "true"
    env = os.getenv("APP_ENV", "production")

    if not enabled or not endpoint:
        print(f"[{service_name}] OpenTelemetry tracing disabled.")
        return trace.get_tracer(service_name)

    resource = Resource.create(
        {
            SERVICE_NAME: service_name,
            DEPLOYMENT_ENVIRONMENT: env,
            "service.version": "1.0.0",
        }
    )

    provider = TracerProvider(resource=resource)

    try:
        otlp_exporter = OTLPSpanExporter(endpoint=endpoint, insecure=True)
        span_processor = BatchSpanProcessor(otlp_exporter)
        provider.add_span_processor(span_processor)
        print(f"[{service_name}] OTLP Exporter connected to {endpoint}")
    except Exception as e:
        print(f"[{service_name}] Warning: failed to configure OTLP exporter to {endpoint}: {e}")

    trace.set_tracer_provider(provider)
    set_global_textmap(TraceContextTextMapPropagator())

    return trace.get_tracer(service_name)
