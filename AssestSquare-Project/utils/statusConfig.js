// One chip colour per status (PS12 §13). Never colour alone: label text is always shown.
export const PROPERTY_STATUS = {
  DRAFT: { label: 'Draft', cls: 'bg-gray-100 text-gray-700 ring-gray-300' },
  PENDING_APPROVAL: { label: 'Pending approval', cls: 'bg-amber-50 text-amber-800 ring-amber-300' },
  LIVE: { label: 'Live', cls: 'bg-blue-50 text-blue-700 ring-blue-300' },
  FUNDED: { label: 'Funded', cls: 'bg-emerald-50 text-emerald-700 ring-emerald-300' },
  HOLDING: { label: 'Holding', cls: 'bg-purple-50 text-purple-700 ring-purple-300' },
  SOLD: { label: 'Sold', cls: 'bg-navy text-white ring-navy' },
  REJECTED: { label: 'Rejected', cls: 'bg-red-50 text-red-700 ring-red-300' },
  CANCELLED: { label: 'Cancelled', cls: 'bg-white text-red-700 ring-red-300' },
};

export const KYC_STATUS = {
  NOT_SUBMITTED: { label: 'Not submitted', cls: 'bg-gray-100 text-gray-700 ring-gray-300' },
  PENDING: { label: 'Pending review', cls: 'bg-amber-50 text-amber-800 ring-amber-300' },
  APPROVED: { label: 'Approved', cls: 'bg-emerald-50 text-emerald-700 ring-emerald-300' },
  REJECTED: { label: 'Rejected', cls: 'bg-red-50 text-red-700 ring-red-300' },
};

export const WITHDRAWAL_STATUS = {
  PENDING: KYC_STATUS.PENDING,
  APPROVED: KYC_STATUS.APPROVED,
  REJECTED: KYC_STATUS.REJECTED,
};

export const PROPERTY_TYPES = ['APARTMENT', 'VILLA', 'COMMERCIAL', 'PLOT', 'WAREHOUSE'];
export const typeLabel = (t) => (t ? t.charAt(0) + t.slice(1).toLowerCase() : '');

// Set to true once Person 1 adds minFunding/maxFunding to GET /properties (see README).
export const FEATURES = { fundingFilter: false };
