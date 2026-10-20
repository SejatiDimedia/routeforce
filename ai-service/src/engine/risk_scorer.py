"""
AI Store Credit Risk Scoring Engine
Calculates real-time credit risk scores (0-100), risk tiers, and automated credit decisions.
"""
from dataclasses import dataclass
from enum import Enum
from typing import Optional


class RiskTier(str, Enum):
    UNSPECIFIED = "RISK_TIER_UNSPECIFIED"
    LOW = "LOW"
    MEDIUM = "MEDIUM"
    HIGH = "HIGH"


class CreditDecision(str, Enum):
    UNSPECIFIED = "CREDIT_DECISION_UNSPECIFIED"
    APPROVE = "APPROVE"
    SUPERVISOR_APPROVAL_REQUIRED = "SUPERVISOR_APPROVAL_REQUIRED"
    FORCE_COD = "FORCE_COD"


@dataclass
class StoreCreditProfile:
    store_id: str
    credit_limit: float
    current_balance: float
    overdue_invoices_count: int
    max_days_past_due: float
    total_paid_orders_count: int
    order_amount: float


@dataclass
class CreditEvaluationResult:
    store_id: str
    risk_score: float
    risk_tier: RiskTier
    decision: CreditDecision
    credit_limit: float
    current_balance: float
    remaining_credit: float
    overdue_invoices_count: int
    max_days_past_due: float
    reasoning: str


class CreditRiskScorer:
    """
    Evaluates credit risk for B2B stores based on credit utilization,
    overdue repayment history, and order reputation.
    """

    @classmethod
    def evaluate(cls, profile: StoreCreditProfile) -> CreditEvaluationResult:
        store_id = profile.store_id
        credit_limit = max(0.0, profile.credit_limit)
        current_balance = max(0.0, profile.current_balance)
        order_amount = max(0.0, profile.order_amount)
        projected_balance = current_balance + order_amount
        remaining_credit = max(0.0, credit_limit - projected_balance)

        # 1. Edge Case: Store has zero credit limit -> strictly Cash on Delivery (COD)
        if credit_limit == 0.0:
            if order_amount > 0:
                return CreditEvaluationResult(
                    store_id=store_id,
                    risk_score=20.0,
                    risk_tier=RiskTier.HIGH,
                    decision=CreditDecision.FORCE_COD,
                    credit_limit=credit_limit,
                    current_balance=current_balance,
                    remaining_credit=0.0,
                    overdue_invoices_count=profile.overdue_invoices_count,
                    max_days_past_due=profile.max_days_past_due,
                    reasoning="Store has zero credit limit; must pay Cash on Delivery (COD).",
                )
            else:
                return CreditEvaluationResult(
                    store_id=store_id,
                    risk_score=100.0,
                    risk_tier=RiskTier.LOW,
                    decision=CreditDecision.APPROVE,
                    credit_limit=credit_limit,
                    current_balance=current_balance,
                    remaining_credit=0.0,
                    overdue_invoices_count=0,
                    max_days_past_due=0.0,
                    reasoning="Zero amount order approved.",
                )

        # 2. Base Score Calculation
        score = 100.0
        reasons = []

        # Factor A: Utilization Ratio
        utilization = projected_balance / credit_limit
        if utilization > 1.2:
            score -= 50.0
            reasons.append(f"Projected balance exceeds limit by {int((utilization - 1.0) * 100)}%")
        elif utilization > 1.0:
            score -= 30.0
            reasons.append(f"Order slightly exceeds credit limit (utilization: {utilization * 100:.1f}%)")
        elif utilization > 0.8:
            score -= 15.0
            reasons.append(f"Elevated credit utilization ({utilization * 100:.1f}%)")
        else:
            reasons.append(f"Healthy credit utilization ({utilization * 100:.1f}%)")

        # Factor B: Overdue Delinquencies
        if profile.overdue_invoices_count > 0:
            overdue_penalty = min(40.0, profile.overdue_invoices_count * 15.0)
            score -= overdue_penalty
            reasons.append(f"{profile.overdue_invoices_count} unpaid overdue invoice(s)")

            if profile.max_days_past_due > 30:
                score -= 25.0
                reasons.append(f"Severe delinquency: {profile.max_days_past_due:.0f} days past due")
            elif profile.max_days_past_due > 14:
                score -= 15.0
                reasons.append(f"Moderate delinquency: {profile.max_days_past_due:.0f} days past due")
            elif profile.max_days_past_due > 0:
                score -= 8.0
                reasons.append(f"Recent overdue: {profile.max_days_past_due:.0f} days past due")
        else:
            reasons.append("Zero overdue invoices")

        # Factor C: Reputation & Payment Track Record
        if profile.total_paid_orders_count >= 10:
            score += 10.0
            reasons.append("Excellent repayment track record (10+ settled orders)")
        elif profile.total_paid_orders_count >= 3:
            score += 5.0
            reasons.append("Good repayment history (3+ settled orders)")
        elif profile.total_paid_orders_count == 0:
            score -= 10.0
            reasons.append("New store without verified repayment track record")

        # Normalize score between 0.0 and 100.0
        normalized_score = max(0.0, min(100.0, round(score, 1)))

        # Determine Risk Tier
        if normalized_score >= 75.0:
            risk_tier = RiskTier.LOW
        elif normalized_score >= 50.0:
            risk_tier = RiskTier.MEDIUM
        else:
            risk_tier = RiskTier.HIGH

        # Determine Decision
        if profile.overdue_invoices_count >= 2 or profile.max_days_past_due > 14 or utilization > 1.25:
            decision = CreditDecision.FORCE_COD
            final_reasoning = f"REJECTED FOR TEMPO: {'; '.join(reasons)}. Must pay Cash on Delivery (COD)."
        elif risk_tier == RiskTier.LOW and utilization <= 1.0:
            decision = CreditDecision.APPROVE
            final_reasoning = f"APPROVED: {'; '.join(reasons)}."
        elif risk_tier == RiskTier.MEDIUM or (utilization > 1.0 and utilization <= 1.25):
            decision = CreditDecision.SUPERVISOR_APPROVAL_REQUIRED
            final_reasoning = f"REQUIRES SUPERVISOR REVIEW: {'; '.join(reasons)}."
        else:
            decision = CreditDecision.FORCE_COD
            final_reasoning = f"REJECTED FOR TEMPO (High Risk): {'; '.join(reasons)}."

        return CreditEvaluationResult(
            store_id=store_id,
            risk_score=normalized_score,
            risk_tier=risk_tier,
            decision=decision,
            credit_limit=credit_limit,
            current_balance=current_balance,
            remaining_credit=remaining_credit,
            overdue_invoices_count=profile.overdue_invoices_count,
            max_days_past_due=profile.max_days_past_due,
            reasoning=final_reasoning,
        )
