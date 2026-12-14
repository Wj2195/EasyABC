# Stripe checkout migration

The proposed storefront calls `create-stripe-payment`; existing ToyyibPay functions and purchase records remain available for historical payments. No schema migration is required. Do not publish the storefront before setup and sandbox validation succeed.

1. Deploy `create-stripe-payment` with JWT verification enabled, and `stripe-webhook` with JWT verification disabled (the handler verifies Stripe's signature).
2. In Supabase EasyABC > Edge Functions > Secrets, set `STRIPE_SECRET_KEY` using a sandbox secret key initially. Never put secret keys in GitHub or frontend code.
3. In the matching Stripe sandbox, create a webhook endpoint at `https://rygtjnzccemtpkjellgs.supabase.co/functions/v1/stripe-webhook`. Subscribe to `checkout.session.completed`, `checkout.session.async_payment_succeeded`, `checkout.session.async_payment_failed`, and `checkout.session.expired`.
4. Set the endpoint signing secret as `STRIPE_WEBHOOK_SECRET` in Supabase secrets.
5. Validate sandbox checkout: exact server-side MYR amount, successful payment unlocks only purchased downloads, cancellation does not unlock, delayed payment remains pending until success, webhook retries do not downgrade paid orders, and checkout expires after one hour. Closing/cancelling the Stripe page alone does not cancel the order; the same session can be reopened until expiry.
6. For launch, configure a live Stripe endpoint and replace both secrets with matching live values, then publish the storefront. Verify a real transaction with the owner before announcing launch.

The browser redirect is never proof of payment. Only signed Stripe webhook events with matching order/session/amount/currency can mark orders paid. Existing downloads still use the current authenticated `get-download` handler.

Checks: `node --test supabase/functions/stripe-webhook/verify.test.mjs`.
