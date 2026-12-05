export type RazorpayPaymentResult = {
  razorpay_payment_id: string;
  razorpay_order_id: string;
  razorpay_signature: string;
};

export type RazorpayCheckoutOptions = {
  key: string;
  amount: number;
  currency: string;
  order_id: string;
  name: string;
  description?: string;
  image?: string;
  prefill?: { name?: string; email?: string; contact?: string };
  notes?: Record<string, string>;
  theme?: { color?: string };
  handler: (result: RazorpayPaymentResult) => void | Promise<void>;
  modal?: { ondismiss?: () => void; escape?: boolean; backdropclose?: boolean };
};

export type RazorpayInstance = {
  open: () => void;
  close: () => void;
  on: (event: "payment.failed", callback: (response: unknown) => void) => void;
};

type RazorpayConstructor = new (options: RazorpayCheckoutOptions) => RazorpayInstance;

declare global {
  interface Window {
    Razorpay?: RazorpayConstructor;
  }
}

let checkoutPromise: Promise<void> | null = null;

/**
 * Loads Razorpay's checkout script on demand. The key always comes from the
 * backend create-order response; it is never read from a public env variable.
 */
export function loadRazorpayCheckout(): Promise<void> {
  if (typeof window === "undefined") {
    return Promise.reject(new Error("Razorpay checkout can only be loaded in the browser."));
  }
  if (window.Razorpay) return Promise.resolve();
  if (checkoutPromise) return checkoutPromise;

  checkoutPromise = new Promise<void>((resolve, reject) => {
    const existing = document.querySelector<HTMLScriptElement>(
      'script[data-campusflow-razorpay="true"]',
    );
    if (existing) {
      existing.addEventListener("load", () => resolve(), { once: true });
      existing.addEventListener("error", () => reject(new Error("Failed to load Razorpay checkout.")), {
        once: true,
      });
      return;
    }

    const script = document.createElement("script");
    script.src = "https://checkout.razorpay.com/v1/checkout.js";
    script.async = true;
    script.dataset.campusflowRazorpay = "true";
    script.onload = () => {
      if (window.Razorpay) resolve();
      else reject(new Error("Razorpay checkout is unavailable."));
    };
    script.onerror = () => {
      checkoutPromise = null;
      reject(new Error("Failed to load Razorpay checkout. Check your connection and try again."));
    };
    document.body.appendChild(script);
  });

  return checkoutPromise;
}

export function openRazorpayCheckout(options: RazorpayCheckoutOptions): RazorpayInstance {
  if (!window.Razorpay) throw new Error("Razorpay checkout has not been loaded.");
  const instance = new window.Razorpay(options);
  instance.open();
  return instance;
}
