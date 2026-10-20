"""
Python gRPC Server for AI Store Credit Risk Engine.
Listens on port 50053 and evaluates real-time credit risk for RouteForce stores.
"""
import os
import signal
import sys
import time
from concurrent import futures
from datetime import datetime, timezone

import grpc
from opentelemetry import trace
from opentelemetry.instrumentation.grpc import GrpcInstrumentorServer

# Local imports
from proto import ai_service_pb2, ai_service_pb2_grpc
from engine.risk_scorer import (
    CreditDecision,
    CreditRiskScorer,
    RiskTier,
    StoreCreditProfile,
)
from db.store_repository import StorePostgresRepository
from telemetry.tracer import init_tracer


class AIServiceImpl(ai_service_pb2_grpc.AIServiceServicer):
    def __init__(self, repo: StorePostgresRepository, tracer: trace.Tracer):
        self.repo = repo
        self.tracer = tracer

    def EvaluateCreditRisk(self, request, context):
        store_id = request.store_id
        order_amount = request.order_amount

        with self.tracer.start_as_current_span("ai.EvaluateCreditRisk") as span:
            span.set_attribute("store.id", store_id)
            span.set_attribute("order.amount", order_amount)

            print(f"[AIService] Evaluating credit risk for store={store_id}, amount=IDR {order_amount:,.2f}")

            # 1. Fetch store profile from PostgreSQL
            try:
                profile = self.repo.get_store_credit_profile(store_id, order_amount)
            except Exception as e:
                print(f"[AIService] Database error during credit profile fetch: {e}")
                # Fallback to conservative evaluation if DB fails
                profile = StoreCreditProfile(
                    store_id=store_id,
                    credit_limit=0.0,
                    current_balance=0.0,
                    overdue_invoices_count=0,
                    max_days_past_due=0.0,
                    total_paid_orders_count=0,
                    order_amount=order_amount,
                )

            if not profile:
                print(f"[AIService] Store {store_id} not found, defaulting to FORCE_COD")
                return ai_service_pb2.EvaluateCreditRiskResponse(
                    store_id=store_id,
                    risk_score=0.0,
                    risk_tier=ai_service_pb2.RiskTier.HIGH,
                    decision=ai_service_pb2.CreditDecision.FORCE_COD,
                    credit_limit=0.0,
                    current_balance=0.0,
                    remaining_credit=0.0,
                    overdue_invoices_count=0,
                    max_days_past_due=0.0,
                    reasoning="Store not found in records; must pay Cash on Delivery (COD).",
                    evaluated_at=datetime.now(timezone.utc).isoformat(),
                )

            # 2. Evaluate using AI risk engine
            result = CreditRiskScorer.evaluate(profile)

            # 3. Map Python Enums to Protobuf Enums
            pb_tier_map = {
                RiskTier.LOW: ai_service_pb2.RiskTier.LOW,
                RiskTier.MEDIUM: ai_service_pb2.RiskTier.MEDIUM,
                RiskTier.HIGH: ai_service_pb2.RiskTier.HIGH,
            }
            pb_decision_map = {
                CreditDecision.APPROVE: ai_service_pb2.CreditDecision.APPROVE,
                CreditDecision.SUPERVISOR_APPROVAL_REQUIRED: ai_service_pb2.CreditDecision.SUPERVISOR_APPROVAL_REQUIRED,
                CreditDecision.FORCE_COD: ai_service_pb2.CreditDecision.FORCE_COD,
            }

            pb_tier = pb_tier_map.get(result.risk_tier, ai_service_pb2.RiskTier.RISK_TIER_UNSPECIFIED)
            pb_decision = pb_decision_map.get(result.decision, ai_service_pb2.CreditDecision.CREDIT_DECISION_UNSPECIFIED)

            span.set_attribute("ai.risk_score", result.risk_score)
            span.set_attribute("ai.risk_tier", result.risk_tier.value)
            span.set_attribute("ai.decision", result.decision.value)

            print(
                f"[AIService] Evaluation complete: store={store_id}, "
                f"score={result.risk_score}, tier={result.risk_tier.value}, decision={result.decision.value}"
            )

            return ai_service_pb2.EvaluateCreditRiskResponse(
                store_id=result.store_id,
                risk_score=result.risk_score,
                risk_tier=pb_tier,
                decision=pb_decision,
                credit_limit=result.credit_limit,
                current_balance=result.current_balance,
                remaining_credit=result.remaining_credit,
                overdue_invoices_count=result.overdue_invoices_count,
                max_days_past_due=result.max_days_past_due,
                reasoning=result.reasoning,
                evaluated_at=datetime.now(timezone.utc).isoformat(),
            )


def serve():
    port = os.getenv("GRPC_PORT", "50053")
    tracer = init_tracer()
    repo = StorePostgresRepository()

    # Instrument gRPC Server with OpenTelemetry
    grpc_server_instrumentor = GrpcInstrumentorServer()
    grpc_server_instrumentor.instrument()

    # Create gRPC Server
    server = grpc.server(futures.ThreadPoolExecutor(max_workers=10))
    ai_service_pb2_grpc.add_AIServiceServicer_to_server(AIServiceImpl(repo, tracer), server)

    server_address = f"[::]:{port}"
    server.add_insecure_port(server_address)
    server.start()

    print(f"============================================================")
    print(f"🚀 RouteForce AI Store Credit Risk Engine (Python gRPC)")
    print(f"   Listening on: {server_address}")
    print(f"============================================================")

    def handle_shutdown(signum, frame):
        print("\n[AIService] Shutting down gRPC server gracefully...")
        server.stop(grace=3)
        sys.exit(0)

    signal.signal(signal.SIGINT, handle_shutdown)
    signal.signal(signal.SIGTERM, handle_shutdown)

    server.wait_for_termination()


if __name__ == "__main__":
    serve()
