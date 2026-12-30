import { ON_HOLD, SERVICES, STAGES, type Stage } from "./config";
import { dueDateFor, type HistoryRecord, type OrderRecord } from "./orders";

/**
 * Customer-facing status page.
 *
 * This module is the privacy boundary. It produces an explicit allow-list of
 * fields — never a raw order row — so internal data (staff names, history,
 * hold reasons, needed-by dates, internal stage codes) cannot leak by accident.
 */

export const CUSTOMER_STEP_LABELS: Record<Stage, string> = {
  RECEIVED: "Order received",
  DOCS_CHECKED: "Documents checked",
  SUBMITTED: "Application submitted",
  ISSUED: "Document issued",
  DELIVERED: "Delivered",
};

const STAGE_COPY: Record<Stage, { headline: string; message: string }> = {
  RECEIVED: {
    headline: "We've received your order",
    message:
      "Your order is in our queue. Next, our team checks your documents before sending your application to the issuing authority.",
  },
  DOCS_CHECKED: {
    headline: "Your documents have been checked",
    message:
      "Everything looks good so far. The next step is submitting your application to the issuing authority.",
  },
  SUBMITTED: {
    headline: "Your application has been submitted",
    message:
      "We're waiting for the issuing authority to issue your document. We'll update this page as soon as they do.",
  },
  ISSUED: {
    headline: "Your document has been issued",
    message: "Your document is ready. The next step is getting it to you.",
  },
  DELIVERED: {
    headline: "Your document has been delivered",
    message: "This order is complete. Thank you for choosing PaperTrail.",
  },
};

/** Deliberately vague: hold reasons are internal free text. */
export const CUSTOMER_HOLD_MESSAGE =
  "Work on your order is paused. Our team will contact you if we need anything from you.";

export interface CustomerStep {
  key: Stage;
  label: string;
  state: "DONE" | "CURRENT" | "UPCOMING";
  /** When this step was reached, only if we actually know. */
  date: string | null;
}

export interface CustomerOrderView {
  reference: string;
  customerName: string;
  serviceLabel: string;
  headline: string;
  message: string;
  steps: CustomerStep[];
  targetDate: string;
  isOnHold: boolean;
  isDelivered: boolean;
  isPastTarget: boolean;
  lastUpdatedOn: string;
}

export function buildCustomerView(
  order: OrderRecord,
  historyAsc: Pick<HistoryRecord, "type" | "toStage" | "occurredOn">[],
  today: string,
): CustomerOrderView {
  const targetDate = dueDateFor(order);
  const isDelivered = order.stage === "DELIVERED";
  const isOnHold = order.stage === ON_HOLD;
  const activeStage: Stage = isOnHold ? (order.heldFrom ?? "RECEIVED") : (order.stage as Stage);
  const activeIndex = STAGES.indexOf(activeStage);

  // Only claim dates we honestly know: the day a step was entered (from
  // history) or the recorded start of the current step.
  const enteredOn: Partial<Record<Stage, string>> = {};
  for (const event of historyAsc) {
    if (event.type === "IMPORTED") {
      enteredOn.RECEIVED ??= order.receivedOn;
      continue;
    }
    if ((event.type === "ADVANCED" || event.type === "RELEASED") && event.toStage) {
      enteredOn[event.toStage as Stage] = event.occurredOn;
    }
  }
  if (!isOnHold) enteredOn[activeStage] = order.stageSince;

  const steps: CustomerStep[] = STAGES.map((stage, index) => {
    let state: CustomerStep["state"];
    if (isDelivered || index < activeIndex) state = "DONE";
    else if (index === activeIndex) state = "CURRENT";
    else state = "UPCOMING";

    return {
      key: stage,
      label: CUSTOMER_STEP_LABELS[stage],
      state,
      date: state === "UPCOMING" ? null : (enteredOn[stage] ?? null),
    };
  });

  let headline: string;
  let message: string;
  if (isOnHold) {
    headline = "Your order is on hold";
    message = `Work on your order is paused at the "${CUSTOMER_STEP_LABELS[activeStage]}" step. ${CUSTOMER_HOLD_MESSAGE}`;
  } else {
    ({ headline, message } = STAGE_COPY[activeStage]);
  }

  return {
    reference: order.reference,
    customerName: order.customerName,
    serviceLabel: SERVICES[order.service].label,
    headline,
    message,
    steps,
    targetDate,
    isOnHold,
    isDelivered,
    isPastTarget: !isDelivered && today > targetDate,
    lastUpdatedOn: order.stageSince,
  };
}
