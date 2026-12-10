import { isSuperAdminRole } from '../../core/utils/roleUtils';

export interface CustomerLead {
  id: number;
  name: string;
  phone: string;
  email?: string;
  city?: string;
  home_town?: string;
  posting?: string;
  state?: string;
  birth_date?: string;
  birthday?: string;
  anniversary_date?: string;
  vehicle_segment: '2 Wheeler' | '4 Wheeler';
  brand_id?: number;
  brand_name?: string;
  brand?: { id?: number; name?: string };
  model_id?: number;
  model_name?: string;
  model?: { id?: number; name?: string; brand_id?: number };
  variant_id?: number;
  variant_name?: string;
  variant?: { id?: number; name?: string; price?: number; csd_price?: number; ex_showroom_price?: number };
  model_variant: string;
  priority: 'Hot' | 'Warm' | 'Cold';
  purchase_timeline?: string;
  budget?: string | number;
  source_id?: number;
  source_name?: string;
  source?: { id?: number; title?: string; name?: string };
  lead_source?: string;
  status_id?: number;
  status_name?: string;
  lead_status?: string;
  assigned_to?: number;
  assigned_user_name?: string;
  discount_approval_status?: string;
  requested_discount?: number | string;
  approved_discount?: number | string;
  demanded_discount?: number | string;
  discount_amount?: number | string;
  notes?: string;
  is_converted?: boolean;
  created_at?: string;
  follow_ups?: Array<{
    id: number;
    follow_up_date: string;
    notes: string;
    status: string;
    created_at?: string;
  }>;
}

export const LEAD_STATUS_OPTIONS = [
  'New',
  'Follow-up',
  'Quotation Sent',
  'Booking Done',
  'Drop',
  'Lost',
] as const;

export const PURCHASE_TIMELINE_OPTIONS = [
  'Immediate (< 7 Days)',
  '15-30 Days',
  'Exploring / Later',
] as const;

export const INSURANCE_TYPE_OPTIONS = [
  'Third Party',
  'Own Damage (OD)',
  'Zero Depreciation (Bumper to Bumper)',
] as const;

export const REMINDER_DAYS_OPTIONS = [
  '15 Days Before Expiry',
  '30 Days Before Expiry',
  '45 Days Before Expiry',
  '60 Days Before Expiry',
] as const;

export interface BrandItem {
  id: number;
  name: string;
  vehicle_type?: string | string[];
  vehicle_segment?: string | string[];
  segment?: string | string[];
}

export interface ModelItem {
  id: number;
  brand_id: number;
  name: string;
  vehicle_type?: string | string[];
  vehicle_segment?: string | string[];
  segment?: string | string[];
}

/**
 * Matches a brand or model against the chosen vehicle segment ('2 Wheeler' | '4 Wheeler').
 * Returns true if the item has no segment metadata attached.
 */
export function matchesVehicleSegment(
  item: { vehicle_type?: any; vehicle_segment?: any; segment?: any } | null | undefined,
  segment?: string | null,
): boolean {
  if (!segment || !item) return true;
  let vt = item.vehicle_type ?? item.vehicle_segment ?? item.segment;
  if (!vt || (Array.isArray(vt) && vt.length === 0)) return true;

  if (typeof vt === 'string' && vt.trim().startsWith('[')) {
    try {
      vt = JSON.parse(vt);
    } catch {
      // Keep raw string
    }
  }

  const segNormalized = String(segment).toLowerCase().trim();
  const isTwo = segNormalized.includes('2') || segNormalized.includes('bike');
  const isFour = segNormalized.includes('4') || segNormalized.includes('car');

  const checkToken = (token: any): boolean => {
    const s = String(token || '').toLowerCase().trim();
    if (!s) return false;
    if (s === segNormalized) return true;
    if (isTwo && (s.includes('2') || s.includes('bike'))) return true;
    if (isFour && (s.includes('4') || s.includes('car'))) return true;
    return false;
  };

  return Array.isArray(vt) ? vt.some(checkToken) : checkToken(vt);
}

export interface VariantItem {
  id: number;
  model_id: number;
  name: string;
  price?: string | number;
  ex_showroom_price?: string | number;
  csd_price?: string | number;
  gujarat_rto?: string | number;
  bh_rto?: string | number;
  crtm?: string | number;
  insurance?: string | number;
  accessories?: string | number;
  amc?: string | number;
  ms_rewards?: string | number;
  service_charge?: string | number;
  model_difference?: string | number;
  transportation?: string | number;
}

export interface SourceItem {
  id: number;
  title?: string;
  name?: string;
}

export interface StatusItem {
  id: number;
  name: string;
}

export interface UserItem {
  id: number;
  name: string;
  role?: string;
  role_name?: string;
}

/**
 * Checks whether a lead's status represents a confirmed booking / converted deal
 * (excluding Deal Lost / Lost).
 */
export function isLeadBookingDone(lead: any): boolean {
  if (!lead) return false;
  if (lead.is_converted) return true;
  const statusObj = lead.status;
  const statusFromObj =
    typeof statusObj === 'string' ? statusObj : statusObj?.name;
  const lower = String(
    lead.status_name || lead.lead_status || statusFromObj || '',
  )
    .toLowerCase()
    .trim();
  if (!lower || lower.includes('lost')) return false;
  return (
    lower.includes('book') ||
    lower.includes('won') ||
    lower.includes('deal & booking') ||
    lower.includes('deal_won') ||
    lower === 'converted' ||
    lower === 'delivered'
  );
}

/**
 * Picks the Admin / Super Admin user as the default lead assignee, falling back
 * to the first user only if no Admin user is present.
 */
export function findDefaultAdminUser<
  T extends { name?: string; role?: any; role_name?: string },
>(users: T[]): T | undefined {
  if (!Array.isArray(users) || users.length === 0) return undefined;
  return (
    users.find((u) => {
      const rawRole = u.role_name || u.role;
      return rawRole ? isSuperAdminRole(rawRole) : false;
    }) ||
    users.find((u) => /\badmin\b/i.test(u.name || '')) ||
    users.find((u) => /admin/i.test(u.name || '')) ||
    users[0]
  );
}
