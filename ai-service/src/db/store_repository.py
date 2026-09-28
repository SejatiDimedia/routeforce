"""
Database repository for fetching store credit parameters and payment history from PostgreSQL.
"""
import os
import psycopg2
from psycopg2.extras import RealDictCursor
from typing import Optional
from engine.risk_scorer import StoreCreditProfile


class StorePostgresRepository:
    def __init__(self, db_url: Optional[str] = None):
        self.db_url = db_url or os.getenv(
            "DATABASE_URL",
            "postgres://postgres:postgres@localhost:5432/routeforce?sslmode=disable",
        )

    def _get_connection(self):
        return psycopg2.connect(self.db_url)

    def get_store_credit_profile(self, store_id: str, order_amount: float) -> Optional[StoreCreditProfile]:
        """
        Gathers store credit limit, current outstanding balance, overdue invoices,
        and past payment track record from PostgreSQL.
        """
        conn = None
        try:
            conn = self._get_connection()
            with conn.cursor(cursor_factory=RealDictCursor) as cur:
                # 1. Fetch Store Credit Limit
                cur.execute(
                    "SELECT id, name, COALESCE(credit_limit, 0) as credit_limit FROM store WHERE id = %s",
                    (store_id,),
                )
                store_row = cur.fetchone()
                if not store_row:
                    return None

                credit_limit = float(store_row["credit_limit"])

                # 2. Fetch Outstanding (Unpaid) Orders Balance
                cur.execute(
                    """
                    SELECT 
                        COALESCE(SUM(total_amount), 0) as outstanding_balance,
                        COUNT(id) as unpaid_orders_count
                    FROM "order"
                    WHERE store_id = %s 
                      AND status NOT IN ('cancelled')
                      AND payment_status != 'paid'
                    """,
                    (store_id,),
                )
                balance_row = cur.fetchone()
                current_balance = float(balance_row["outstanding_balance"]) if balance_row else 0.0

                # 3. Fetch Overdue Orders (Past 14 Days Credit Window)
                cur.execute(
                    """
                    SELECT 
                        COUNT(id) as overdue_count,
                        COALESCE(MAX(EXTRACT(EPOCH FROM (NOW() - (created_at + INTERVAL '14 days')))/86400), 0) as max_overdue_days
                    FROM "order"
                    WHERE store_id = %s
                      AND status NOT IN ('cancelled')
                      AND payment_status != 'paid'
                      AND created_at < (NOW() - INTERVAL '14 days')
                    """,
                    (store_id,),
                )
                overdue_row = cur.fetchone()
                overdue_count = int(overdue_row["overdue_count"]) if overdue_row else 0
                max_overdue_days = max(0.0, float(overdue_row["max_overdue_days"])) if overdue_row else 0.0

                # 4. Fetch Settled (Paid) Orders Track Record
                cur.execute(
                    """
                    SELECT COUNT(id) as paid_orders_count
                    FROM "order"
                    WHERE store_id = %s AND payment_status = 'paid'
                    """,
                    (store_id,),
                )
                paid_row = cur.fetchone()
                total_paid_orders_count = int(paid_row["paid_orders_count"]) if paid_row else 0

                return StoreCreditProfile(
                    store_id=store_id,
                    credit_limit=credit_limit,
                    current_balance=current_balance,
                    overdue_invoices_count=overdue_count,
                    max_days_past_due=max_overdue_days,
                    total_paid_orders_count=total_paid_orders_count,
                    order_amount=order_amount,
                )
        except Exception as e:
            print(f"[StorePostgresRepository] Database error: {e}")
            raise e
        finally:
            if conn:
                conn.close()
