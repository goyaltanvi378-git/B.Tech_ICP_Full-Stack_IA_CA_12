import { useQuery, useMutation, useQueryClient, keepPreviousData } from '@tanstack/react-query';
import { propertiesApi } from '@/api/properties';
import { investmentsApi } from '@/api/investments';
import { portfolioApi } from '@/api/portfolio';
import { walletApi } from '@/api/wallet';
import { transactionsApi } from '@/api/transactions';
import { notificationsApi } from '@/api/notifications';
import { enquiriesApi } from '@/api/enquiries';

const clean = (o = {}) => Object.fromEntries(Object.entries(o).filter(([, v]) => v !== '' && v != null));

export const useProperties = (params) =>
  useQuery({ queryKey: ['properties', clean(params)], queryFn: () => propertiesApi.list(clean(params)), placeholderData: keepPreviousData });
export const useProperty = (id) =>
  useQuery({ queryKey: ['property', id], queryFn: () => propertiesApi.get(id), enabled: !!id });
export const usePortfolioSummary = () => useQuery({ queryKey: ['portfolio'], queryFn: portfolioApi.summary });
export const useMyInvestments = () => useQuery({ queryKey: ['investments'], queryFn: investmentsApi.mine });
export const useWallet = (enabled = true) => useQuery({ queryKey: ['wallet'], queryFn: walletApi.get, enabled });
export const useTransactions = (params) =>
  useQuery({ queryKey: ['transactions', clean(params)], queryFn: () => transactionsApi.list(clean(params)), placeholderData: keepPreviousData });
export const useNotifications = (params, enabled = true) =>
  useQuery({ queryKey: ['notifications', params], queryFn: () => notificationsApi.list(params), enabled });
export const useEnquiries = () => useQuery({ queryKey: ['enquiries'], queryFn: () => enquiriesApi.list() });

// After any money-moving action refresh everything that shows money.
export const useInvalidateMoney = () => {
  const qc = useQueryClient();
  return () =>
    ['wallet', 'portfolio', 'investments', 'transactions', 'notifications', 'properties', 'property'].forEach((k) =>
      qc.invalidateQueries({ queryKey: [k] })
    );
};

export const useInvest = () => {
  const invalidate = useInvalidateMoney();
  return useMutation({ mutationFn: investmentsApi.create, onSuccess: invalidate });
};
export const useMarkRead = () => {
  const qc = useQueryClient();
  return useMutation({ mutationFn: notificationsApi.markRead, onSuccess: () => qc.invalidateQueries({ queryKey: ['notifications'] }) });
};

// Defensive helpers: backend field names for these responses are not fully specified in PS12 §10.
// Adjust ONLY here once Person 1 confirms the real shape.
export const asList = (data) => (Array.isArray(data) ? data : data?.items ?? []);
export const normalizeInvestment = (inv) => {
  const p = inv.propertyId && typeof inv.propertyId === 'object' ? inv.propertyId : inv.property || {};
  return {
    id: inv._id,
    propertyId: p._id || inv.propertyId,
    title: p.title || 'Property',
    city: p.city,
    image: p.images?.[0]?.url,
    propertyStatus: p.status,
    units: inv.units,
    amount: inv.amount,
    ownershipPct: inv.ownershipPct ?? (p.totalUnits ? (inv.units / p.totalUnits) * 100 : undefined),
    currentValue: inv.currentValue,
    payoutAmount: inv.payoutAmount,
    status: inv.status,
    createdAt: inv.createdAt,
  };
};
