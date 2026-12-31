// What the buyer sees. Shared by both extensions (kept identical). Never names the payment provider.
import {useEffect, useState} from 'preact/hooks';
import {askBackend, nextCheck} from './link.js';
import {BACKEND} from './backend.js';

export function Panel({orderId, confirmation, getToken, t}) {
  const [answer, setAnswer] = useState({state: 'loading'});

  useEffect(() => {
    if (!orderId || !confirmation) return undefined;
    let stopped = false;
    let timer;
    let n = 0;
    const check = async () => {
      n += 1;
      let token;
      try {
        token = await getToken();          // a fresh session token for every call (they last five minutes)
      } catch (e) {
        token = null;
      }
      const a = token ? await askBackend({backend: BACKEND, token, orderId, confirmation}) : {state: 'error'};
      if (stopped) return;
      setAnswer((old) => (a.state === 'error' && old.state === 'pay' ? old : a));   // keep a working button
      const wait = nextCheck(a.state, n);
      if (wait !== null) timer = setTimeout(check, wait);
    };
    check();
    return () => {
      stopped = true;
      clearTimeout(timer);
    };
  }, [orderId, confirmation]);

  const s = answer.state;
  // Nothing until the backend has said this is a crypto order: buyers who chose another manual method see nothing.
  if (s === 'none' || s === 'loading' || s === 'wait') return null;
  return (
    <s-box padding="base" border="base" borderRadius="base">
      <s-stack direction="block" gap="base">
        {s === 'pay' && (
          <>
            <s-text type="strong">{t('title')}</s-text>
            <s-text>{t('body')}</s-text>
            {answer.test && <s-text color="subdued">{t('test')}</s-text>}
            <s-button href={answer.url} target="_blank" variant="primary">
              {t('button')}
            </s-button>
          </>
        )}
        {s === 'confirming' && <s-text>{t('confirming')}</s-text>}
        {s === 'paid' && <s-text>{t('paid')}</s-text>}
        {s === 'error' && <s-text tone="critical">{t('error')}</s-text>}
      </s-stack>
    </s-box>
  );
}
