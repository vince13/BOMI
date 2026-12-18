import type {
  CommerceNotificationChannel,
  CommerceNotificationEventCode,
  CommerceNotificationTemplate,
} from "@bomi/contracts";

export const NOTIFICATION_TEMPLATE_VERSION = "1";

export const ORDER_STATUS_EMAIL_TEMPLATE_CODE = "order_status_email_v1";
export const ORDER_STATUS_SMS_TEMPLATE_CODE = "order_status_sms_v1";

export const NOTIFICATION_EVENT_CODES: readonly CommerceNotificationEventCode[] = [
  "order_placed",
  "status_confirmed",
  "status_preparing",
  "status_ready",
  "status_out_for_delivery",
  "status_completed",
  "status_cancelled",
  "status_rejected",
] as const;

const EVENT_COPY: Record<
  CommerceNotificationEventCode,
  { headline: string; message: string }
> = {
  order_placed: {
    headline: "Order received",
    message:
      "We have received your order {{order_reference}} from {{storefront_name}} and will keep you updated as it progresses.",
  },
  status_confirmed: {
    headline: "Order confirmed",
    message:
      "Your order {{order_reference}} from {{storefront_name}} has been confirmed and is being prepared for the next step.",
  },
  status_preparing: {
    headline: "Order being prepared",
    message:
      "Your order {{order_reference}} from {{storefront_name}} is now being prepared.",
  },
  status_ready: {
    headline: "Order ready",
    message:
      "Your order {{order_reference}} from {{storefront_name}} is ready for the next step.",
  },
  status_out_for_delivery: {
    headline: "Order out for delivery",
    message:
      "Your order {{order_reference}} from {{storefront_name}} is out for delivery.",
  },
  status_completed: {
    headline: "Order completed",
    message: "Your order {{order_reference}} from {{storefront_name}} has been completed.",
  },
  status_cancelled: {
    headline: "Order cancelled",
    message:
      "Your order {{order_reference}} from {{storefront_name}} has been cancelled. Contact the store if you have questions.",
  },
  status_rejected: {
    headline: "Order not accepted",
    message:
      "Your order {{order_reference}} from {{storefront_name}} could not be accepted. Contact the store if you have questions.",
  },
};

const EMAIL_SUBJECT_TEMPLATE = "{{event_headline}} — {{storefront_name}}";

const EMAIL_BODY_TEMPLATE = [
  "Hello,",
  "",
  "{{event_message}}",
  "",
  "Order reference: {{order_reference}}",
  "Track your order: {{tracking_url}}",
  "",
  "Manage order-status notifications: {{opt_out_url}}",
  "{{support_line}}",
  "",
  "This is an automated order-status message from {{storefront_name}}.",
  "Built-in template {{template_code}} version {{template_version}}.",
].join("\n");

const SMS_BODY_TEMPLATE =
  "{{storefront_name}}: {{event_headline}} for {{order_reference}}. Track: {{tracking_url}} Opt out: {{opt_out_url}}";

// Strictly allowlisted built-in variables. Unknown tokens fail rendering/compilation.
const ALLOWED_VARIABLES = new Set([
  "storefront_name",
  "order_reference",
  "event_headline",
  "event_message",
  "tracking_url",
  "opt_out_url",
  "support_line",
  "template_code",
  "template_version",
]);

const TOKEN_PATTERN = /\{\{([a-z_]+)\}\}/g;

export interface NotificationTemplateVariables {
  storefront_name: string;
  order_reference: string;
  event_headline: string;
  event_message: string;
  tracking_url: string;
  opt_out_url: string;
  support_line: string;
  template_code: string;
  template_version: string;
}

function sanitizeValue(value: string): string {
  // Prevent CR/LF header injection and strip control characters from rendered values.
  return value
    .replace(/[\r\n\t]+/g, " ")
    // eslint-disable-next-line no-control-regex -- strip C0/C1 controls from template values
    .replace(/[\u0000-\u001f\u007f]/g, " ")
    .trim();
}

export function renderTemplateText(
  template: string,
  variables: Record<string, string>,
): string {
  const unknown = new Set<string>();
  const rendered = template.replace(TOKEN_PATTERN, (_match, name: string) => {
    if (!ALLOWED_VARIABLES.has(name)) {
      unknown.add(name);
      return "";
    }
    return sanitizeValue(variables[name] ?? "");
  });
  if (unknown.size > 0) {
    throw new Error(`Unknown notification template variables: ${[...unknown].sort().join(",")}`);
  }
  return rendered;
}

const SAMPLE_BASE_VARIABLES = {
  storefront_name: "Sample Store",
  order_reference: "ORD-1A2B3C4D",
  tracking_url: "/store/sample-store?view=tracking&reference=ORD-1A2B3C4D",
  opt_out_url: "/store/sample-store/notifications/opt-out?token=sample-token",
  support_line: "Support: support@example.invalid",
} as const;

function assertVariableAllowlist(): void {
  for (const code of [ORDER_STATUS_EMAIL_TEMPLATE_CODE, ORDER_STATUS_SMS_TEMPLATE_CODE]) {
    for (const eventCode of NOTIFICATION_EVENT_CODES) {
      renderNotificationTemplate({
        templateCode: code,
        eventCode,
        variables: sampleVariables(code, eventCode),
      });
    }
  }
}

assertVariableAllowlist();

export function buildTemplateVariables(input: {
  storefrontName: string;
  orderReference: string;
  eventCode: CommerceNotificationEventCode;
  trackingUrl: string;
  optOutUrl: string;
  supportContact: { email?: string | null; phone?: string | null } | null;
  templateCode: string;
  templateVersion?: string;
}): NotificationTemplateVariables {
  const copy = EVENT_COPY[input.eventCode];
  if (!copy) {
    throw new Error("Unknown notification event code.");
  }
  const supportParts: string[] = [];
  if (input.supportContact?.email) supportParts.push(`Email: ${input.supportContact.email}`);
  if (input.supportContact?.phone) supportParts.push(`Phone: ${input.supportContact.phone}`);
  return {
    storefront_name: input.storefrontName,
    order_reference: input.orderReference,
    event_headline: copy.headline,
    event_message: copy.message,
    tracking_url: input.trackingUrl,
    opt_out_url: input.optOutUrl,
    support_line: supportParts.length > 0 ? `Support: ${supportParts.join(" · ")}` : "",
    template_code: input.templateCode,
    template_version: input.templateVersion ?? NOTIFICATION_TEMPLATE_VERSION,
  };
}

export function renderNotificationTemplate(input: {
  templateCode: string;
  eventCode: CommerceNotificationEventCode;
  variables: Record<string, string> | NotificationTemplateVariables;
}): { subject: string; body: string } {
  const copy = EVENT_COPY[input.eventCode];
  if (!copy) throw new Error("Unknown notification event code.");
  const values: Record<string, string> = {
    event_headline: copy.headline,
    event_message: copy.message,
    ...(input.variables as Record<string, string>),
  };
  if (input.templateCode === ORDER_STATUS_EMAIL_TEMPLATE_CODE) {
    return {
      subject: renderTemplateText(EMAIL_SUBJECT_TEMPLATE, values),
      body: renderTemplateText(EMAIL_BODY_TEMPLATE, values),
    };
  }
  if (input.templateCode === ORDER_STATUS_SMS_TEMPLATE_CODE) {
    return {
      subject: "",
      body: renderTemplateText(SMS_BODY_TEMPLATE, values),
    };
  }
  throw new Error("Unknown built-in notification template.");
}

export function templateCodeForChannel(channel: CommerceNotificationChannel): string {
  return channel === "email" ? ORDER_STATUS_EMAIL_TEMPLATE_CODE : ORDER_STATUS_SMS_TEMPLATE_CODE;
}

export function notificationEventCopy(eventCode: CommerceNotificationEventCode): {
  headline: string;
  message: string;
} {
  return EVENT_COPY[eventCode];
}

export function assertBuiltInTemplateCatalogueValid(): void {
  assertVariableAllowlist();
}

function sampleVariables(templateCode: string, eventCode: CommerceNotificationEventCode) {
  const copy = EVENT_COPY[eventCode];
  return {
    ...SAMPLE_BASE_VARIABLES,
    event_headline: copy.headline,
    event_message: copy.message,
    template_code: templateCode,
    template_version: NOTIFICATION_TEMPLATE_VERSION,
  };
}

/** Read-only built-in template catalogue with synthetic sample previews. No provider call. */
export function builtInTemplateCatalogue(): CommerceNotificationTemplate[] {
  const entries: CommerceNotificationTemplate[] = [];
  for (const channel of ["email", "sms"] as const) {
    const code = templateCodeForChannel(channel);
    for (const eventCode of NOTIFICATION_EVENT_CODES) {
      const copy = EVENT_COPY[eventCode];
      const variables = sampleVariables(code, eventCode);
      const rendered = renderNotificationTemplate({ templateCode: code, eventCode, variables });
      entries.push({
        code,
        eventCode,
        channel,
        version: NOTIFICATION_TEMPLATE_VERSION,
        name: `${copy.headline} (${channel === "email" ? "email" : "mock SMS"})`,
        description: `Built-in ${channel === "email" ? "email" : "SMS"} template for ${eventCode}. Read-only; editing and test sends are deferred.`,
        sampleSubject: rendered.subject,
        sampleBody: rendered.body,
        preview: rendered.subject ? `${rendered.subject}\n\n${rendered.body}` : rendered.body,
      });
    }
  }
  return entries;
}
