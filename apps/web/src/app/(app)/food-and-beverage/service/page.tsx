import { loadFbWorkspace } from "../../../../lib/fb-workspace.server";
import {
  evidenceToOptions,
  ledgerAccountsToOptions,
  serviceOrdersToOptions,
} from "../../../../lib/entity-options";
import { FbPageIntro } from "../../../../components/fb/FbPageIntro";
import { FbContentSection } from "../../../../components/fb/FbContentSection";
import { FbRecordPanel } from "../../../../components/fb/FbRecordPanel";
import { DataTable } from "../../../../components/DataTable";
import { ApiForm } from "../../../../components/ApiForm";
import { JournalForm } from "../../../../components/JournalForm";
import { Callout } from "../../../../components/Callout";
import { StickyRecordJump } from "../../../../components/StickyRecordJump";

export const dynamic = "force-dynamic";

export default async function FbServicePage() {
  const ws = await loadFbWorkspace();
  const orderOpts = ws.orders.ok ? serviceOrdersToOptions(ws.orders.data) : [];
  const accountOpts = ws.accounts.ok ? ledgerAccountsToOptions(ws.accounts.data) : [];
  const evidenceOpts = ws.evidence.ok ? evidenceToOptions(ws.evidence.data) : [];

  const ordersWithStatus = ws.orders.ok
    ? {
        ok: true as const,
        data: ws.orders.data.map((row) => {
          const settled = ws.settlements.ok
            ? ws.settlements.data.some((s) => String(s.order_id) === String(row.id))
            : false;
          return { ...row, settlement_status: settled ? "Settled" : "Open" };
        }),
      }
    : ws.orders;

  const canRecord =
    ws.service || ws.dispatchAllowed || ws.returnAllowed || ws.settlementAllowed;

  return (
    <main className={canRecord ? "pb-24 lg:pb-0" : undefined}>
      <FbPageIntro
        title="Service & orders"
        description="Record customer orders, add products to each order, then settle revenue through the shared ledger. Amounts are entered here — there is no POS link in this release."
      />
      {!ws.service ? (
        <Callout tone="warn" title="Read-only for orders">
          <code className="text-xs">food_and_beverage.record_service</code> is required to create
          orders and lines.
        </Callout>
      ) : null}
      <FbContentSection
        title="Orders"
        description="Open and settled service orders, with line items."
      >
        <DataTable
          title="Service orders"
          className="mt-0"
          result={ordersWithStatus}
          columns={[
            { key: "description", label: "Order" },
            { key: "amount", label: "Amount" },
            { key: "currency_code", label: "Currency" },
            { key: "settlement_status", label: "Settlement" },
            { key: "created_at", label: "Created" },
          ]}
          testId="fb-service-orders-table"
        />
        <DataTable
          title="Order lines"
          className="mt-0"
          result={ws.display.orderLines}
          columns={[
            { key: "order_label", label: "Order" },
            { key: "product_label", label: "Product" },
            { key: "quantity", label: "Qty" },
          ]}
          testId="fb-order-lines-table"
          empty="No lines yet. Add products to an order below."
        />
      </FbContentSection>
      <FbContentSection title="Settlement & fulfilment">
        <DataTable
          title="Settlements"
          className="mt-0"
          result={ws.display.settlements}
          columns={[
            { key: "order_label", label: "Order" },
            { key: "amount", label: "Amount" },
            { key: "journal_id", label: "Journal ref" },
          ]}
          empty="No settlements yet. Settle an open order when finance permissions allow."
        />
        <DataTable
          title="Dispatches"
          className="mt-0"
          result={ws.display.dispatches}
          columns={[
            { key: "order_label", label: "Order" },
            { key: "description", label: "Description" },
            { key: "created_at", label: "Recorded" },
          ]}
          empty="No dispatches recorded yet."
          testId="fb-dispatches-table"
        />
        <DataTable
          title="Returns"
          className="mt-0"
          result={ws.display.returns}
          columns={[
            { key: "order_label", label: "Order" },
            { key: "reason", label: "Reason" },
            { key: "created_at", label: "Recorded" },
          ]}
          empty="No returns recorded yet."
          testId="fb-returns-table"
        />
      </FbContentSection>
      {canRecord ? (
        <FbRecordPanel description="Each step is checked on the server. Pick the right business scope before saving.">
          {ws.service && (
            <>
              <ApiForm
                title="Create service order"
                endpoint="/api/bomi/food-and-beverage/service-orders"
                nodes={ws.nodes}
                fields={[
                  { name: "description", label: "Order description", required: true },
                  {
                    name: "amount",
                    label: "Amount",
                    required: true,
                    type: "number",
                    min: "0.0001",
                    step: "0.0001",
                  },
                  { name: "currencyCode", label: "Currency (ISO)", required: true },
                  {
                    name: "evidenceObjectId",
                    label: "Supporting evidence (optional)",
                    type: "entity",
                    entityOptions: evidenceOpts,
                  },
                ]}
                submitLabel="Create order"
                testId="form-fb-create-order"
              />
              <ApiForm
                title="Add order line"
                endpoint="/api/bomi/food-and-beverage/service-lines"
                nodes={ws.nodes}
                fields={[
                  {
                    name: "orderId",
                    label: "Service order",
                    required: true,
                    type: "remoteEntity",
                    remoteListKind: "fb-service-orders",
                  },
                  {
                    name: "productId",
                    label: "Product",
                    required: true,
                    type: "remoteEntity",
                    remoteListKind: "fb-products",
                  },
                  {
                    name: "quantity",
                    label: "Quantity",
                    required: true,
                    type: "number",
                    min: "0.0001",
                    step: "0.0001",
                  },
                ]}
                submitLabel="Add line"
              />
            </>
          )}
          {ws.dispatchAllowed && (
            <ApiForm
              title="Record dispatch (fulfilment note)"
              endpoint="/api/bomi/food-and-beverage/dispatches"
              nodes={ws.nodes}
              fields={[
                {
                  name: "orderId",
                  label: "Service order",
                  required: true,
                  type: "remoteEntity",
                  remoteListKind: "fb-service-orders",
                },
                { name: "description", label: "Dispatch description", required: true },
              ]}
              submitLabel="Record dispatch"
              testId="form-fb-record-dispatch"
            />
          )}
          {ws.returnAllowed && (
            <ApiForm
              title="Record return"
              endpoint="/api/bomi/food-and-beverage/returns"
              nodes={ws.nodes}
              fields={[
                {
                  name: "orderId",
                  label: "Service order",
                  required: true,
                  type: "remoteEntity",
                  remoteListKind: "fb-service-orders",
                },
                { name: "reason", label: "Return reason", required: true },
              ]}
              submitLabel="Record return"
              testId="form-fb-record-return"
            />
          )}
          {ws.settlementAllowed && (
            <JournalForm
              title="Settle service order (shared ledger)"
              endpoint="/api/bomi/food-and-beverage/settlements"
              nodes={ws.nodes}
              ordered
              orderedOrderOptions={orderOpts}
              ledgerAccountOptions={accountOpts}
            />
          )}
        </FbRecordPanel>
      ) : null}
      {canRecord ? <StickyRecordJump label="Record order or settlement" /> : null}
    </main>
  );
}