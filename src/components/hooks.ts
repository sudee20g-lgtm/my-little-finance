import { useCallback } from 'react';
import { useFinance } from '../context/FinanceContext';
import { formatMoney } from '../lib/money';

export function useMoney() {
  const { data } = useFinance();
  return useCallback(
    (kurus: number, opts?: { compact?: boolean; sign?: boolean }) => formatMoney(kurus, data.settings.currency, opts),
    [data.settings.currency],
  );
}

export function useCategory() {
  const { data } = useFinance();
  return useCallback((id: string | null | undefined) => data.categories.find((c) => c.id === id) ?? null, [data.categories]);
}
