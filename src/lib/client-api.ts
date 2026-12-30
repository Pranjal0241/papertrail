import type { OrderAction } from "@/lib/orders";

/** Small fetch wrapper for JSON API calls made from client components. */

export type ApiResult<T> =
  | { ok: true; data: T }
  | { ok: false; status: number; code: string; message: string };

export async function postJson<T = unknown>(url: string, body: unknown): Promise<ApiResult<T>> {
  try {
    const response = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    const payload: unknown = await response.json().catch(() => null);

    if (!response.ok) {
      const error = (payload as { error?: { code?: string; message?: string } } | null)?.error;
      return {
        ok: false,
        status: response.status,
        code: error?.code ?? "REQUEST_FAILED",
        message: error?.message ?? "The request failed. Please try again.",
      };
    }

    return { ok: true, data: payload as T };
  } catch {
    return {
      ok: false,
      status: 0,
      code: "NETWORK_ERROR",
      message: "Couldn't reach the server. Check your connection and try again.",
    };
  }
}

export interface TransitionRequest {
  action: OrderAction;
  actor: string;
  reason?: string;
  /** The stage the screen was showing; the server rejects the move if the order changed. */
  expectedStage: string;
}

export function postTransition(reference: string, body: TransitionRequest): Promise<ApiResult<unknown>> {
  return postJson(`/api/orders/${encodeURIComponent(reference)}/transitions`, body);
}
