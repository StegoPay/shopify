// Shared by both extensions (kept identical; tests/link.test.mjs checks). No Shopify globals here, so it runs in Node.
//
// The backend answers POST /shopify/v1/order with one of:
//   {state: "pay", url, test?}  unpaid order placed with the "Cryptocurrency" method: show "Complete payment"
//   {state: "confirming"}       money seen, waiting for confirmations
//   {state: "paid"}             nothing left to pay
//   {state: "wait"}             the order isn't created yet (Thank-you page): ask again shortly
//   {state: "none"}             paid another way, or cancelled: show nothing

export const STATES = ['pay', 'confirming', 'paid', 'wait', 'none'];

export async function askBackend({backend, token, orderId, confirmation, fetchImpl = fetch}) {
  let res;
  try {
    res = await fetchImpl(`${backend}/shopify/v1/order`, {
      method: 'POST',
      headers: {Authorization: `Bearer ${token}`, 'Content-Type': 'application/json'},
      body: JSON.stringify({order_id: orderId, confirmation_number: confirmation}),
    });
  } catch (e) {
    return {state: 'error'};
  }
  if (!res.ok) return {state: res.status === 404 ? 'none' : 'error'};
  let body;
  try {
    body = await res.json();
  } catch (e) {
    return {state: 'error'};
  }
  if (!body || !STATES.includes(body.state)) return {state: 'error'};
  if (body.state === 'pay' && !(typeof body.url === 'string' && body.url.startsWith('https://'))) {
    return {state: 'error'};
  }
  return body;
}

// Milliseconds until the next check, or null to stop. `n` counts checks made so far.
export function nextCheck(state, n) {
  if (state === 'wait') return n < 15 ? 2000 : null;          // the order usually exists within seconds
  if (state === 'error') return n < 5 ? 5000 * n : null;
  if (state === 'pay' || state === 'confirming') return n < 180 ? 20000 : null;   // the buyer pays in another tab
  return null;                                                  // paid, none
}
