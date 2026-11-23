/**
 * UI fallbacks for the wallet screens that the API does not provide yet
 * (see missing-apis list): top-up captions and extra payment methods. 優惠碼 is inert (no API).
 * Real numbers come from `retrieve_third_party_wallet` (service/wallet/walletApi.js).
 */

/** Design captions per top-up amount; other amounts use `topUpCaption()`. */
export const topUpCaptions = {
  100: "約報價3次",
  300: "約報價10次",
  500: "約16次",
  1000: "約33次",
};

/**
 * Payment method rows from the design. Only cards added through the 新增信用卡 sheet
 * (Braintree Drop-in) can actually pay; these rows have no backend support.
 */
export const paymentMethods = [
  {
    id: "card",
    label: "信用卡",
    detail: "Visa •••• 4242",
    icon: "/icons/payment-method/credit-card.svg",
  },
  {
    id: "fps",
    label: "轉數快 FPS",
    icon: "/icons/payment-method/alipay.svg",
  },
  {
    id: "alipay",
    label: "AlipayHK",
    icon: "/icons/payment-method/fps.svg",
  },
];
