/** Braintree Drop-in UI, loaded from Braintree's CDN on first use. */
const DROPIN_VERSION = "1.48.0";
const DROPIN_SRC = `https://js.braintreegateway.com/web/dropin/${DROPIN_VERSION}/js/dropin.min.js`;

let scriptPromise = null;

export function loadBraintreeDropin() {
  if (typeof window === "undefined") return Promise.reject(new Error("no window"));
  if (window.braintree?.dropin) return Promise.resolve(window.braintree.dropin);
  if (!scriptPromise) {
    scriptPromise = new Promise((resolve, reject) => {
      const script = document.createElement("script");
      script.src = DROPIN_SRC;
      script.async = true;
      script.onload = () =>
        window.braintree?.dropin ? resolve(window.braintree.dropin) : reject(new Error("dropin missing"));
      script.onerror = () => reject(new Error("dropin load failed"));
      document.head.appendChild(script);
    }).catch((err) => {
      scriptPromise = null;
      throw err;
    });
  }
  return scriptPromise;
}

export function dropinPaymentLabel(payload) {
  const details = payload?.details ?? {};
  if (details.lastFour) return `${details.cardType || "信用卡"} •••• ${details.lastFour}`;
  if (payload?.type === "PayPalAccount") return "PayPal";
  return payload?.type === "CreditCard" ? "信用卡" : payload?.type || "信用卡";
}
