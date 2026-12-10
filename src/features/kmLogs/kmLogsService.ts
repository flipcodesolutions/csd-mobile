import { api } from '../../core/api/client';
import {
  KmLogsListResponse,
  KmLogsSummaryResponse,
} from './types';

export const kmLogsService = {
  getLogs: async (params?: {
    user_id?: number | string;
    page?: number;
    per_page?: number;
    search?: string;
    from_date?: string;
    to_date?: string;
    payment_status?: string;
  }): Promise<KmLogsListResponse> => {
    const cleanParams: Record<string, any> = {};
    if (params?.user_id !== undefined && params.user_id !== '') cleanParams.user_id = params.user_id;
    if (params?.page) cleanParams.page = params.page;
    if (params?.per_page) cleanParams.per_page = params.per_page;
    if (params?.search) cleanParams.search = params.search;
    if (params?.from_date) cleanParams.from_date = params.from_date;
    if (params?.to_date) cleanParams.to_date = params.to_date;
    if (params?.payment_status && params.payment_status !== 'All') {
      cleanParams.payment_status = params.payment_status;
    }

    const res = await api.get('/km-logs', { params: cleanParams });
    return res.data;
  },

  getSummary: async (params?: {
    page?: number;
    per_page?: number;
    search?: string;
    user_id?: number | string;
    status?: string;
  }): Promise<KmLogsSummaryResponse> => {
    const cleanParams: Record<string, any> = {};
    if (params?.page) cleanParams.page = params.page;
    if (params?.per_page) cleanParams.per_page = params.per_page;
    if (params?.search) cleanParams.search = params.search;
    if (params?.user_id) cleanParams.user_id = params.user_id;
    if (params?.status && params.status !== 'All') cleanParams.status = params.status;

    const res = await api.get('/km-logs/summary', { params: cleanParams });
    return res.data;
  },

  updateRate: async (perKmRate: number) => {
    const res = await api.put('/km-logs/rate', { per_km_rate: perKmRate });
    return res.data;
  },

  createLog: async (payload: { date: string; km: number; remark: string }) => {
    const res = await api.post('/km-logs', payload);
    return res.data;
  },

  updateLog: async (
    id: number,
    payload: { date: string; km: number; remark: string },
  ) => {
    const res = await api.put(`/km-logs/${id}`, payload);
    return res.data;
  },

  deleteLog: async (id: number) => {
    const res = await api.delete(`/km-logs/${id}`);
    return res.data;
  },

  payLogs: async (payload: {
    user_id: number;
    payment_type: string;
    payment_date: string;
    reference_no?: string | null;
    remark?: string | null;
    log_ids?: number[];
    from_date?: string;
    to_date?: string;
    search?: string;
  }) => {
    const res = await api.post('/km-logs/pay', payload);
    return res.data;
  },
};
