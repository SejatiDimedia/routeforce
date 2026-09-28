import sys
import os

# Add src to sys.path
sys.path.insert(0, os.path.abspath(os.path.join(os.path.dirname(__file__), "..", "src")))

from engine.risk_scorer import (
    CreditDecision,
    CreditRiskScorer,
    RiskTier,
    StoreCreditProfile,
)


def test_low_risk_store_approved():
    profile = StoreCreditProfile(
        store_id="store-tokoberkah-1",
        credit_limit=50000000.0,
        current_balance=10000000.0,
        overdue_invoices_count=0,
        max_days_past_due=0.0,
        total_paid_orders_count=12,
        order_amount=5000000.0,
    )
    res = CreditRiskScorer.evaluate(profile)

    assert res.risk_tier == RiskTier.LOW
    assert res.risk_score >= 75.0
    assert res.decision == CreditDecision.APPROVE
    assert "APPROVED" in res.reasoning
    assert res.remaining_credit == 35000000.0


def test_high_risk_store_multiple_overdue():
    profile = StoreCreditProfile(
        store_id="store-warungmacet-2",
        credit_limit=20000000.0,
        current_balance=15000000.0,
        overdue_invoices_count=2,
        max_days_past_due=21.0,
        total_paid_orders_count=2,
        order_amount=3000000.0,
    )
    res = CreditRiskScorer.evaluate(profile)

    assert res.risk_tier == RiskTier.HIGH
    assert res.decision == CreditDecision.FORCE_COD
    assert "REJECTED FOR TEMPO" in res.reasoning


def test_medium_risk_near_limit_requires_supervisor():
    profile = StoreCreditProfile(
        store_id="store-tokomaju-3",
        credit_limit=10000000.0,
        current_balance=8000000.0,
        overdue_invoices_count=0,
        max_days_past_due=0.0,
        total_paid_orders_count=4,
        order_amount=2500000.0,  # total 10.5M > 10M limit (105% utilization)
    )
    res = CreditRiskScorer.evaluate(profile)

    assert res.decision == CreditDecision.SUPERVISOR_APPROVAL_REQUIRED
    assert "REQUIRES SUPERVISOR REVIEW" in res.reasoning


def test_zero_credit_limit_store():
    profile = StoreCreditProfile(
        store_id="store-warungbaru-4",
        credit_limit=0.0,
        current_balance=0.0,
        overdue_invoices_count=0,
        max_days_past_due=0.0,
        total_paid_orders_count=0,
        order_amount=1500000.0,
    )
    res = CreditRiskScorer.evaluate(profile)

    assert res.decision == CreditDecision.FORCE_COD
    assert "zero credit limit" in res.reasoning.lower()


if __name__ == "__main__":
    test_low_risk_store_approved()
    test_high_risk_store_multiple_overdue()
    test_medium_risk_near_limit_requires_supervisor()
    test_zero_credit_limit_store()
    print("All Python risk scorer unit tests PASSED successfully!")
