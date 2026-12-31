// Order status page (customer-account.order-status.block.render): the same button for a buyer who comes back
// later. The backend decides whether the order was placed with the "Cryptocurrency" method.
import '@shopify/ui-extensions/preact';
import {render} from 'preact';
import {Panel} from './Panel.jsx';

export default async () => {
  render(<Extension />, document.body);
};

function Extension() {
  const order = shopify.order.value;
  if (!order || order.cancelledAt) return null;
  return (
    <Panel
      orderId={order.id}
      confirmation={order.confirmationNumber}
      getToken={() => shopify.sessionToken.get()}
      t={(key) => shopify.i18n.translate(key)}
    />
  );
}
