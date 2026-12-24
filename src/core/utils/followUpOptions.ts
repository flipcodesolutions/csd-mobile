import { appStorage } from '../storage/storage';

export const FOLLOW_UP_STATUS_OPTIONS = [
  'Interested / Call Back',
  'Quotation Requested',
  'Quotation Sent',
  'Negotiation / Price Discussion',
  'Not Reachable / Busy',
  'Lost to Competitor / Lost of Lead',
  'Booking Done',
  'Delivered',
] as const;

export const MANUAL_FOLLOW_UP_STATUS_OPTIONS = [
  'Interested / Call Back',
  'Quotation Requested',
  'Negotiation / Price Discussion',
  'Not Reachable / Busy',
  'Lost to Competitor / Lost of Lead',
] as const;

export const RECORDING_ELIGIBLE_FOLLOW_UP_STATUSES = [
  'Interested / Call Back',
  'Quotation Requested',
  'Negotiation / Price Discussion',
] as const;

export const isRecordingEligibleStatus = (status?: string | null): boolean =>
  (RECORDING_ELIGIBLE_FOLLOW_UP_STATUSES as readonly string[]).includes(
    String(status || '').trim(),
  );

export const isSystemFollowUpType = (type?: string | null): boolean => {
  const t = String(type || '').toLowerCase();
  return (
    t.includes('quotation') ||
    t.includes('deal converted') ||
    t.includes('cancellation') ||
    t.includes('delivered') ||
    t.includes('system')
  );
};

export const FOLLOW_UP_INQUIRY_SOURCES = [
  { value: 'Telephonic', label: 'Telephonic' },
  { value: 'Walk-in', label: 'Walk-in' },
  { value: 'Reference', label: 'Reference' },
  { value: 'Digital Marketing', label: 'Digital Marketing' },
  { value: 'Event Inquiry', label: 'Event Inquiry' },
  { value: 'Website / Application', label: 'Website / Application' },
] as const;

export const getCurrentTimeHHMM = (): string => {
  const now = new Date();
  const h = String(now.getHours()).padStart(2, '0');
  const m = String(now.getMinutes()).padStart(2, '0');
  return `${h}:${m}`;
};

export const toTimeInputValue = (val?: string | null, fallback: string = ''): string => {
  if (!val) return fallback;
  const s = String(val).trim();
  if (/^\d{2}:\d{2}$/.test(s)) return s;
  const hhmmss = s.match(/^(\d{2}:\d{2}):\d{2}$/);
  if (hhmmss) return hhmmss[1];
  const ampm = s.match(/^(\d{1,2}):(\d{2})\s*(AM|PM)$/i);
  if (ampm) {
    let hh = parseInt(ampm[1], 10);
    const mm = ampm[2];
    const period = ampm[3].toUpperCase();
    if (period === 'PM' && hh < 12) hh += 12;
    if (period === 'AM' && hh === 12) hh = 0;
    return `${String(hh).padStart(2, '0')}:${mm}`;
  }
  return fallback;
};

export const formatReceivedByDisplay = (name?: string | null, roleRaw?: any): string => {
  const cleanName = String(name || '').trim();
  const rawRole =
    typeof roleRaw === 'object' && roleRaw !== null
      ? roleRaw?.title || roleRaw?.name || ''
      : roleRaw || '';
  const roleNorm = String(rawRole).trim().toLowerCase();
  let roleDisplay = '';
  if (roleNorm === 'receptionist' || roleNorm === 'backoffice') {
    roleDisplay = 'Backoffice';
  } else if (rawRole) {
    roleDisplay = String(rawRole)
      .replace(/[_-]+/g, ' ')
      .replace(/\b\w/g, (ch) => ch.toUpperCase());
  }
  if (cleanName && roleDisplay) return `${cleanName} (${roleDisplay})`;
  return cleanName || roleDisplay || '';
};

export const getLoggedInUserReceivedBy = async (): Promise<string> => {
  try {
    const profile = await appStorage.getUserProfile();
    if (!profile) return '';
    return formatReceivedByDisplay(
      profile.name || profile.full_name,
      profile.role_name || profile.role
    );
  } catch {
    return '';
  }
};

export const normalizeAccessoriesDiscount = (val: any): string => {
  const raw = String(val ?? '').trim();
  if (!raw || /^0+(\.0+)?$/.test(raw)) return '0';
  const trailingZero = raw.match(/^(\d+)\.00$/);
  if (trailingZero) return trailingZero[1];
  return raw.slice(0, 255);
};

export const parseAccessoriesNumeric = (val: any): number => {
  const norm = normalizeAccessoriesDiscount(val);
  return /^\d+(\.\d+)?$/.test(norm) ? Math.max(0, Number(norm)) : 0;
};

export const hasAccessoriesValue = (val: any): boolean => {
  const norm = normalizeAccessoriesDiscount(val);
  if (!norm || norm === '0') return false;
  return !/^\d+(\.\d+)?$/.test(norm) || Number(norm) > 0;
};

export const formatAccessoriesDisplay = (val: any): string => {
  const norm = normalizeAccessoriesDiscount(val);
  if (!hasAccessoriesValue(norm)) return '₹0';
  if (/^\d+(\.\d+)?$/.test(norm)) {
    return `₹${Number(norm).toLocaleString('en-IN')}`;
  }
  return norm;
};

export const extractApiErrorMessage = (
  err: any,
  fallback: string = 'Something went wrong. Please try again.'
): string => {
  const data = err?.response?.data;
  if (data?.errors && typeof data.errors === 'object') {
    const firstList = Object.values(data.errors).flat().filter(Boolean);
    if (firstList.length > 0) return String(firstList[0]);
  }
  if (data?.message && data.message !== 'Validation failed') {
    return String(data.message);
  }
  if (data?.error) return String(data.error);
  if (data?.message) return String(data.message);
  if (err?.message) return String(err.message);
  return fallback;
};

export const getApiResponseError = (
  res: any,
  fallback: string = 'Action failed. Please try again.'
): string | null => {
  if (!res || typeof res !== 'object') return null;
  if (res.status === false) {
    if (res.errors && typeof res.errors === 'object') {
      const firstList = Object.values(res.errors).flat().filter(Boolean);
      if (firstList.length > 0) return String(firstList[0]);
    }
    return String(res.message || res.error || fallback);
  }
  return null;
};

