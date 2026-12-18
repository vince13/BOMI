import type {
  CommercePaymentExceptionInput,
  CommercePaymentReconcileInput,
} from "@bomi/validation";
import { ApiException } from "../../../api/api-exception";
import type { SessionQueryClient } from "../../../infrastructure/database/authorised-session";
import { isoRequired, recordAudit, requireCommercePermission } from "./commerce-common";
import { mapPaymentDatabaseError } from "./payment-errors";

export async function listOpenLateSuccessReviews(client: SessionQueryClient, businessId: string) {
  await requireCommercePermission(client, "commerce.payment.operate", businessId);
  const rows = await client.query<{
    id: string;
    order_id: string;
    payment_intent_id: string;
    provider_event_id: string | null;
    status: string;
    created_at: unknown;
  }>(
    `SELECT review.id, review.order_id, review.payment_intent_id,
            review.provider_event_id, review.status, review.created_at
       FROM commerce_payment_late_success_review AS review
       JOIN commerce_orders AS customer_order
         ON customer_order.tenant_id = review.tenant_id
        AND customer_order.id = review.order_id
      WHERE review.tenant_id = bomi.current_tenant_id()
        AND customer_order.business_id = $1::uuid
        AND review.status = 'open'
      ORDER BY review.created_at DESC
      LIMIT 100`,
    [businessId],
  );
  return {
    items: rows.rows.map((row) => ({
      id: row.id,
      orderId: row.order_id,
      paymentIntentId: row.payment_intent_id,
      providerEventId: row.provider_event_id,
      status: row.status,
      createdAt: isoRequired(row.created_at),
    })),
  };
}

export async function reconcileOrderPayment(
  client: SessionQueryClient,
  body: CommercePaymentReconcileInput,
) {
  const order = await client.query<{ id: string; business_id: string; payment_status: string }>(
    `SELECT id, business_id, payment_status
       FROM commerce_orders
      WHERE id = $1::uuid AND tenant_id = bomi.current_tenant_id()`,
    [body.orderId],
  );
  if (!order.rows[0]) {
    throw new ApiException(404, "order_not_found", "Order was not found.");
  }
  await requireCommercePermission(client, "commerce.payment.operate", order.rows[0].business_id);
  if (body.markPaid) {
    await client.query("SELECT set_config('bomi.payment_status_mutation', 'authorized', true)");
    await client.query(
      `UPDATE commerce_orders
          SET payment_status = 'paid', updated_at = now()
        WHERE id = $1::uuid AND tenant_id = bomi.current_tenant_id()`,
      [body.orderId],
    );
    await client.query("SELECT set_config('bomi.payment_status_mutation', '', true)");
  }
  if (body.reviewId) {
    await client.query(
      `UPDATE commerce_payment_late_success_review
          SET status = 'resolved',
              resolved_at = now(),
              resolver_user_account_id = NULLIF(current_setting('bomi.user_account_id', true), '')::uuid
        WHERE id = $1::uuid AND tenant_id = bomi.current_tenant_id()`,
      [body.reviewId],
    );
  }
  await recordAudit(client, {
    action: "commerce.payment.reconciled",
    objectType: "commerce_order",
    objectId: body.orderId,
    payload: { markPaid: body.markPaid ?? false, reviewId: body.reviewId ?? null, reason: body.reason },
  });
  return { orderId: body.orderId, paymentStatus: body.markPaid ? "paid" : order.rows[0].payment_status };
}

export async function applyPaymentException(
  client: SessionQueryClient,
  body: CommercePaymentExceptionInput,
) {
  const order = await client.query<{
    id: string;
    business_id: string;
    payment_status: string;
    status: string;
  }>(
    `SELECT id, business_id, payment_status, status
       FROM commerce_orders
      WHERE id = $1::uuid AND tenant_id = bomi.current_tenant_id()`,
    [body.orderId],
  );
  if (!order.rows[0]) {
    throw new ApiException(404, "order_not_found", "Order was not found.");
  }
  await requireCommercePermission(client, "commerce.payment.exception", order.rows[0].business_id);
  try {
    await client.query("SELECT set_config('bomi.payment_status_mutation', 'authorized', true)");
    await client.query(
      `UPDATE commerce_orders
          SET payment_status = $2, updated_at = now()
        WHERE id = $1::uuid AND tenant_id = bomi.current_tenant_id()`,
      [body.orderId, body.paymentStatus],
    );
    await client.query("SELECT set_config('bomi.payment_status_mutation', '', true)");
  } catch (error) {
    throw mapPaymentDatabaseError(error);
  }
  await recordAudit(client, {
    action: "commerce.payment.exception_applied",
    objectType: "commerce_order",
    objectId: body.orderId,
    payload: {
      reason: body.reason,
      paymentIntentId: body.paymentIntentId ?? null,
      beforePaymentStatus: order.rows[0].payment_status,
      afterPaymentStatus: body.paymentStatus,
      beforeFulfilmentStatus: order.rows[0].status,
      fulfilmentStatusOverride: body.allowFulfilmentAdvance ?? false,
    },
  });
  return {
    orderId: body.orderId,
    paymentStatus: body.paymentStatus,
    exception: true,
  };
}