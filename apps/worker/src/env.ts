export interface Env {
  DB: D1Database;
  /** Comma-separated origins; `*` or unset = allow any (dev). localhost is always allowed. */
  ALLOWED_ORIGINS?: string;
  /** Public web app origin, used for return_url and share links. */
  APP_URL?: string;
  /** HMAC secret for signed entitlement tokens (wrangler secret). */
  LICENSE_SIGNING_SECRET?: string;

  // Dodo Payments
  DODO_API_KEY?: string;
  /** Standard Webhooks signing secret (`whsec_...`). */
  DODO_WEBHOOK_SECRET?: string;
  DODO_PRODUCT_DAY_PASS?: string;
  DODO_PRODUCT_PRO_MONTHLY?: string;
  DODO_PRODUCT_PRO_ANNUAL?: string;
  /** `test` → test.dodopayments.com, anything else → live.dodopayments.com. */
  DODO_ENV?: string;

  // Razorpay
  RAZORPAY_KEY_ID?: string;
  RAZORPAY_KEY_SECRET?: string;
  RAZORPAY_WEBHOOK_SECRET?: string;

  /** Optional: email license keys after purchase. */
  RESEND_API_KEY?: string;
  RESEND_FROM?: string;
}
