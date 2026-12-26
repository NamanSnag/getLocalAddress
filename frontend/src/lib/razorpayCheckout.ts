export const RAZORPAY_CHECKOUT_SCRIPT_URL =
  "https://checkout.razorpay.com/v1/checkout.js";

export interface RazorpaySuccessPayload {
  razorpay_order_id: string;
  razorpay_payment_id: string;
  razorpay_signature: string;
}

export interface RazorpayFailureEvent {
  error?: {
    description?: string;
    reason?: string;
  };
}

export interface RazorpayInstance {
  open: () => void;
  on: (
    eventName: "payment.failed",
    handler: (event: RazorpayFailureEvent) => void
  ) => void;
}

export interface RazorpayConstructor {
  new (options: Record<string, unknown>): RazorpayInstance;
}

declare global {
  interface Window {
    Razorpay?: RazorpayConstructor;
  }
}

export interface OpenRazorpayCheckoutParams {
  keyId: string;
  orderId: string;
  amountPaise: number;
  currency: "INR";
  registrationId: string;
  onSuccess: (payload: RazorpaySuccessPayload) => void;
  onFailure?: (message: string) => void;
  onDismiss?: () => void;
}

export interface RazorpayCheckoutDeps {
  loadScript?: () => Promise<void>;
  getRazorpayConstructor?: () => RazorpayConstructor | undefined;
}

let scriptLoadPromise: Promise<void> | null = null;

export function loadRazorpayScript(): Promise<void> {
  if (typeof window === "undefined") {
    return Promise.reject(
      new Error("Razorpay Checkout can only open in a browser.")
    );
  }
  if (window.Razorpay) {
    return Promise.resolve();
  }
  if (scriptLoadPromise) {
    return scriptLoadPromise;
  }

  scriptLoadPromise = new Promise<void>((resolve, reject) => {
    const script = document.createElement("script");
    script.src = RAZORPAY_CHECKOUT_SCRIPT_URL;
    script.async = true;
    script.onload = () => resolve();
    script.onerror = () => {
      scriptLoadPromise = null;
      reject(new Error("Unable to load Razorpay Checkout script."));
    };
    document.head.appendChild(script);
  });

  return scriptLoadPromise;
}

export async function openRazorpayCheckout(
  params: OpenRazorpayCheckoutParams,
  deps: RazorpayCheckoutDeps = {}
): Promise<void> {
  const loadScript = deps.loadScript ?? loadRazorpayScript;
  const getCtor =
    deps.getRazorpayConstructor ??
    (() => (typeof window !== "undefined" ? window.Razorpay : undefined));

  await loadScript();

  const RazorpayCtor = getCtor();
  if (!RazorpayCtor) {
    throw new Error("Razorpay Checkout is unavailable right now.");
  }

  const instance = new RazorpayCtor({
    key: params.keyId,
    amount: params.amountPaise,
    currency: params.currency,
    name: "Get Local Address",
    description: `Registration ${params.registrationId}`,
    order_id: params.orderId,
    notes: {
      registrationId: params.registrationId,
    },
    handler: (response: RazorpaySuccessPayload) => {
      params.onSuccess(response);
    },
    modal: {
      ondismiss: () => {
        params.onDismiss?.();
      },
    },
  });

  instance.on("payment.failed", (event) => {
    const reason =
      event?.error?.description ||
      "Payment was not completed. You can retry safely.";
    params.onFailure?.(reason);
  });

  instance.open();
}
