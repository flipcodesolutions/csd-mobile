export interface KmLogPayment {
  id?: number;
  payment_type: string;
  payment_date?: string;
  reference_no?: string | null;
  remark?: string | null;
}

export interface KmLogEntry {
  id: number;
  user_id?: number;
  user_name?: string;
  date: string;
  km: number;
  rate_per_km: number;
  amount: number;
  remark: string;
  payment_status: 'paid' | 'unpaid' | string;
  payment?: KmLogPayment | null;
}

export interface KmLogExecutiveSummaryRow {
  user_id: number;
  user_name: string;
  latest_date?: string;
  total_entries: number;
  total_km: number;
  paid_amount: number;
  unpaid_amount: number;
  unpaid_km?: number;
  overall_status: 'Paid' | 'Partial' | 'Unpaid' | string;
}

export interface KmLogPagination {
  current_page: number;
  last_page: number;
  per_page: number;
  total: number;
}

export interface KmLogExecutiveDetailSummary {
  total_entries: number;
  total_km: number;
  total_amount: number;
  unpaid_count: number;
  unpaid_km: number;
  unpaid_amount: number;
  paid_amount: number;
}

export interface KmLogsListResponse {
  data: KmLogEntry[];
  executive?: { id: number | string; name: string } | null;
  summary?: Partial<KmLogExecutiveDetailSummary>;
  total_km?: number;
  per_km_rate?: number;
  pagination?: KmLogPagination;
}

export interface KmLogsSummaryResponse {
  data: KmLogExecutiveSummaryRow[];
  total_km?: number;
  per_km_rate?: number;
  pagination?: KmLogPagination;
}
