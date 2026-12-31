// Thank-you page (purchase.thank-you.block.render). Shows only when the buyer chose a manual payment method;
// the backend then checks it was the one named "Cryptocurrency" (the extension can't see method names).
import '@shopify/ui-extensions/preact';
import {render} from 'preact';
import {Panel} from './Panel.jsx';

export default async () => {
  render(<Extension />, document.body);
};

function Extension() {
  const options = shopify.selectedPaymentOptions.value || [];
  const manual = options.some((o) => String(o.type || '').toLowerCase() === 'manualpayment');
  const conf = shopify.orderConfirmation.value;
  if (!manual) return null;
  return (
    <Panel
      orderId={conf && conf.order && conf.order.id}
      confirmation={conf && conf.number}
      getToken={() => shopify.sessionToken.get()}
      t={(key) => shopify.i18n.translate(key)}
    />
  );
}
