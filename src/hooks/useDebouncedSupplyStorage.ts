import { useEffect, useRef } from 'react';
import { saveSupplyState } from '../store/supplyStore';

type PersistPayload = Parameters<typeof saveSupplyState>[0];

export function useDebouncedSupplyStorage(payload: PersistPayload, delayMs = 250) {
  const latestPayloadRef = useRef<PersistPayload>(payload);
  latestPayloadRef.current = payload;

  useEffect(() => {
    const timer = window.setTimeout(() => {
      saveSupplyState(payload);
    }, delayMs);
    return () => window.clearTimeout(timer);
  }, [payload, delayMs]);

  useEffect(() => {
    const flushState = () => {
      saveSupplyState(latestPayloadRef.current);
    };
    window.addEventListener('beforeunload', flushState);
    return () => {
      flushState();
      window.removeEventListener('beforeunload', flushState);
    };
  }, []);
}
