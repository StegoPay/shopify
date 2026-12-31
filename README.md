# Crypto payments for Shopify

> **Beta.** Tested end to end against StegoPay in test mode on a Shopify development store, not yet with real money. Start in test mode and tell us what breaks.

Lets a Shopify store take crypto through StegoPay's hosted checkout. Non-custodial: the money goes to wallets whose keys are on the merchant's own server (their StegoPay signer). StegoPay keeps only the store's Admin API token, encrypted.

## How it works

Shopify's App Store won't list an app that takes payment outside Shopify's checkout, and real payment gateways need Shopify's Payments Partner programme. So, like BTCPay Server, every store gets **its own custom app** (custom distribution: one store per app):

1. At checkout the buyer picks the manual payment method **Cryptocurrency**. Shopify creates the order as "Payment pending".
2. On the Thank-you page (and later on the Order status page) the **Complete payment** block asks our backend for a checkout link. It sends the order id and confirmation number with Shopify's session token.
3. The backend (the Shopify connector in StegoPay's engine, `engine/shopify.py`) reads the order through the Admin API. If it was placed with "Cryptocurrency" and is unpaid, it returns a hosted-checkout link for the amount due, priced in US dollars.
4. When the payment is paid in full, the backend marks the order paid with `orderMarkAsPaid`, once.

Buyers only ever see "Cryptocurrency" and "Complete payment", plus the store's name on the checkout page.

| Payment | Shopify order |
|---|---|
| paid in full | **Paid** (`orderMarkAsPaid`), tag `crypto-paid`, a line in the order note |
| paid in full after the 30-minute price window | Paid. If late payments are turned off for the store: tag `crypto-check` and a note, left unpaid |
| paid, but the order total changed since | tag `crypto-check` and a note with both amounts, left unpaid |
| paid for an order that was already paid (paid twice) | tag `crypto-check` and a note to refund the extra payment |
| paid for a cancelled order | tag `crypto-check` and a note |
| ended short | tag `crypto-underpaid` and a note. A later full payment still marks it paid |
| link expired, nothing paid | nothing. The buyer can start again from the Order status page |

Notes are added under whatever the order note already says. Every decision is made from the payment as StegoPay recorded it, and the order is read again before it is marked paid, so a retry can't mark it twice.

Other currencies are converted to US dollars with the European Central Bank's daily rate (frankfurter.dev), cached for an hour. The amount is the order's amount due in the currency the buyer saw.

**Refunds** are not automatic: send them from your wallet, then refund the order in Shopify.

**Needs:** Basic Shopify plan or higher (Thank-you and Order status blocks aren't Plus-only). The Order status block needs the new customer accounts.

## What the merchant does (about 5 minutes)

1. Open the install link we send and click **Install**. Shopify opens a page that says **Connected**.
2. In Shopify admin, go to **Settings › Payments**. Under **Manual payment methods**, click **Add manual payment method › Create custom payment method**.
   - **Custom payment method name:** `Cryptocurrency`. The name must contain "Cryptocurrency".
   - **Additional details:** "Pay with USDT, USDC, BTC and more after placing your order. Powered by StegoPay." (Keep or drop the last sentence as you like.)
   - **Payment instructions:** "Click Complete payment on the next page to pay."
   - Click **Activate**.
3. Go to **Settings › Checkout › Customize**. In the page menu at the top, pick **Thank you**, click **Add app block** and choose **Complete payment**. Then pick **Order status**, add **Complete payment (order status)**, and click **Save**.
4. Place a test order with **Cryptocurrency**. Test-mode stores pay with simulated coins.

## What StegoPay does for each new store (operator)

All of this happens in StegoPay's Dev Dashboard organisation (dev.shopify.com, signed in as hello@stegopay.com). The merchant never needs a Shopify Partner account.

1. **Apps › Create app › Start from Dev Dashboard**. Name it "Crypto payments" and click **Create**.
2. Open the app, then **Settings**:
   - Copy the **Client ID** and **Client secret**.
   - **Access requests › Network access › Enable network access**. This is granted at once.
   - **Access requests › Protected customer data access › Manage**. Select **Customer data** with the reason "Find the order the buyer is paying for and mark it paid", then **Request access**. Level 1 is enough: we read no names, emails, addresses or phone numbers. Without this approval Shopify refuses the order's status-page link; payments still work, but after paying the buyer isn't sent back to their order page.
   - **IP allowlist**: assign the org's network policy that allows the engine's outbound IP. Create the policy once (**Create policy › Add rule › IP address**) and add each new app to it. This is required for custom apps installed outside our organisation since 1 Jan 2027.
3. Connect the store to the merchant's StegoPay account (test or live tenant id):
   ```
   SHOPIFY_CLIENT_SECRET=… python -m engine.admin shopify-add TENANT_ID store.myshopify.com CLIENT_ID
   ```
   The merchant can do the same with their own API key: `POST /v1/shopify/shops {shop, client_id, client_secret}`.
4. Release the app config and both extensions:
   ```
   scripts/new-store.sh store CLIENT_ID          # writes shopify.app.store.toml
   npx shopify app deploy --config store --allow-updates
   ```
   The first time, run `npx shopify auth login` once. It opens a browser login.
5. On the app's **Home**, **Distribution › Select distribution method › Custom distribution**. Enter the store's `myshopify.com` domain, click **Generate link** and send the link to the merchant. Choosing custom distribution can't be undone. For one of our own development stores, skip this step and use **Installs › Install app** instead.

`python -m engine.admin shopify-list` shows every connected store, its status and any orders it failed to update.

## Repo layout

| path | what |
|---|---|
| `shopify.app.toml.example` | app config template: URLs, scopes `read_orders,write_orders`, webhooks |
| `extensions/complete-payment` | Thank-you page block (`purchase.thank-you.block.render`), checkout UI extension |
| `extensions/complete-payment-account` | Order status page block (`customer-account.order-status.block.render`), customer account UI extension |
| `scripts/new-store.sh` | writes one store's `shopify.app.<store>.toml` (gitignored) |
| `tests/` | `npm test`: the extensions' request and retry logic, plus copy rules |

Both extensions are Preact with Polaris web components on API version 2026-10. `src/link.js`, `src/Panel.jsx` and the words are kept identical in both, and the tests check that.

## Backend endpoints (in the engine)

| endpoint | for |
|---|---|
| `GET /shopify/app` | app URL: checks Shopify's HMAC, then sends the merchant to approve the scopes |
| `GET /shopify/auth/callback` | redirect URL: swaps the code for an expiring offline token (`expiring=1`) and stores it encrypted |
| `POST /shopify/v1/order` | the extensions: session-token auth (HS256 with the app secret), returns `pay` / `confirming` / `paid` / `wait` / `none` |
| `POST /shopify/webhooks` | `app/uninstalled` (forgets the tokens) and the privacy topics (HMAC-checked) |

## License

MIT. See [LICENSE](LICENSE).
