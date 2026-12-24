import { PriceBreakdown } from '../../core/utils/priceBreakdown';

export interface DealPaymentReceipt {
  id: number;
  deal_id: number;
  receipt_number?: string;
  receipt_no?: string;
  invoice_no?: string;
  invoice_number?: string;
  payment_date?: string;
  created_at?: string;
  payment_type: string;
  payment_mode: string;
  transaction_reference?: string;
  payment_reference?: string;
  utr?: string;
  bank_name?: string;
  received_by?: string;
  amount: number;
  status: 'cleared' | 'pending' | 'rejected' | string;
  approval_stage?: 'accountant_pending' | 'admin_pending' | 'approved' | 'rejected' | string;
  approval_action_note?: string;
  notes?: string;
}

export interface DealItem {
  id?: number;
  deal_id?: number;
  description: string;
  hsn_code?: string;
  hsn?: string;
  quantity: number;
  rate: number;
  amount: number;
}

export interface Deal {
  id: number;
  deal_number: string;
  lead_id?: number;
  customer_name: string;
  customer_phone?: string;
  customer_email?: string;
  customer_city?: string;
  city?: string;
  state?: string;
  customer_address?: string;
  brand_name?: string;
  model_name?: string;
  variant_name?: string;
  model_variant?: string;
  vehicle_spec?: string;
  color?: string;
  vin_chassis_number?: string;
  vin?: string;
  engine_number?: string;
  registration_number?: string;
  rto_no?: string;
  has_insurance?: boolean | string;
  insurance?: any;
  insurance_company?: string;
  policy_number?: string;
  total_amount: number;
  discount_amount?: number;
  cash_discount?: number;
  accessories_discount?: string | number;
  other_discount?: number;
  discount_approval_status?: 'pending' | 'approved' | 'rejected' | 'none' | string;
  raw_status?: string;
  latest_discount_approval?: {
    id?: number;
    status?: string;
    cash_discount?: number;
    accessories_discount?: string | number;
    other_discount?: number;
    requested_discount?: number;
    proposed_price?: number;
    remarks?: string;
  } | null;
  price_breakdown?: Record<string, number> | null;
  pending_price_breakdown?: Record<string, number> | null;
  price_revision_status?: 'none' | 'pending_manager' | 'pending_admin' | 'approved' | 'rejected' | string;
  price_revision_requested_by?: string | null;
  price_revision_manager_id?: number | string | null;
  price_revision_reason?: string;
  price_revision_action_at?: string | null;
  net_amount: number;
  total_paid?: number;
  paid_amount?: number;
  balance_due?: number;
  balance_amount?: number;
  deal_status: string; // 'booking_confirmed' | 'chassis_allocated' | 'payment_received' | 'rto_processing' | 'in_transit' | 'pdi_completed' | 'delivery_ready' | 'delivered' | 'cancelled'
  delivery_stage?: string;
  payment_status: 'fully_paid' | 'partial' | 'partially_paid' | 'pending' | string;
  booking_date?: string;
  expected_delivery_date?: string;
  actual_delivery_date?: string;
  notes?: string;
  sales_executive_name?: string;
  created_at?: string;
  deleted_at?: string | null;
  payments?: DealPaymentReceipt[];
  items?: DealItem[];
  lead?: any;
}

export interface DealStats {
  total_deals: number;
  total_gross_value: number;
  total_collected: number;
  total_pending_balance: number;
}

export interface DealFilterParams {
  page?: number;
  per_page?: number;
  search?: string;
  deal_status?: string;
  stage?: string;
  payment_status?: string;
  price_revision_status?: string;
  from_date?: string;
  to_date?: string;
  trash?: boolean;
}

export interface UpdateDealPayload {
  deal_status?: string;
  color?: string;
  vin_chassis_number?: string;
  engine_number?: string;
  registration_number?: string;
  expected_delivery_date?: string;
  notes?: string;
  cash_discount?: number;
  accessories_discount?: string | number;
  other_discount?: number;
  discount_amount?: number;
  price_breakdown?: PriceBreakdown;
  total_amount?: number;
  price_revision_reason?: string;
  has_insurance?: boolean | string;
  insurance_company?: string;
  policy_number?: string;
  insurance_type?: string;
  policy_start_date?: string;
  policy_expiry_date?: string;
  insurance_premium?: number;
}

export interface CreateDealPaymentPayload {
  deal_id: number;
  invoice_number?: string;
  payment_date: string;
  payment_type: string;
  payment_mode: string;
  amount: number;
  received_by: string;
  transaction_reference?: string;
  payment_reference?: string;
  bank_name?: string;
  remarks?: string;
  notes?: string;
  items?: {
    description: string;
    hsn?: string;
    quantity: number;
    rate: number;
    amount: number;
  }[];
}

export interface RefundCancelPayload {
  refund_amount: number;
  cancellation_fee?: number;
  payment_mode: string; // 'UPI' | 'NEFT/RTGS' | 'IMPS' | 'CHEQUE' | 'CASH'
  transaction_reference?: string;
  bank_name?: string;
  reason?: string;
  notes?: string;
}

export interface RefundCancelResponse {
  status: boolean;
  message?: string;
  data?: {
    deal?: any;
    refund_payment?: any;
    voucher?: any;
  };
}

