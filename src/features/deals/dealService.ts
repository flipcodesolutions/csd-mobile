import { api, getApiBaseUrl, getAuthToken } from '../../core/api/client';
import { PriceBreakdown } from '../../core/utils/priceBreakdown';
import { saveTextFileAndNotify } from '../../core/utils/fileDownloader';
import { createA4PdfDocument } from '../../core/utils/simplePdfGenerator';
import ReactNativeBlobUtil from 'react-native-blob-util';
import { Platform } from 'react-native';
import {
  hasAccessoriesValue,
  normalizeAccessoriesDiscount,
  parseAccessoriesNumeric,
} from '../../core/utils/followUpOptions';
import { parseQuotationItemsToBreakdown } from '../../core/utils/priceBreakdown';
import {
  CreateDealPaymentPayload,
  Deal,
  DealFilterParams,
  DealStats,
  RefundCancelPayload,
  RefundCancelResponse,
  UpdateDealPayload,
} from './types';

export const normalizeDeal = (d: any): Deal => {
  if (!d || typeof d !== 'object') return d;
  const totalAmount = Number(d.total_amount ?? d.total ?? 0);
  const cashDiscount = Number(d.cash_discount ?? 0);
  const accessoriesDiscount = normalizeAccessoriesDiscount(d.accessories_discount);
  const accessoriesNumeric = parseAccessoriesNumeric(accessoriesDiscount);
  const otherDiscount = Number(d.other_discount ?? 0);
  const breakdownSum = cashDiscount + accessoriesNumeric + otherDiscount;
  const discountAmount =
    breakdownSum > 0 ? breakdownSum : Number(d.discount_amount ?? 0);
  const rawStatus = String(
    d.deal_status || d.stage || d.delivery_stage || ''
  ).toLowerCase();

  let approvalStatus = String(d.discount_approval_status || '').toLowerCase();
  if (!approvalStatus) {
    if (d.latest_discount_approval?.status) {
      approvalStatus = String(d.latest_discount_approval.status).toLowerCase();
    } else if (rawStatus === 'discount_pending') {
      approvalStatus = 'pending';
    } else if (rawStatus === 'discount_rejected') {
      approvalStatus = 'rejected';
    } else if (discountAmount > 0 || hasAccessoriesValue(accessoriesDiscount)) {
      approvalStatus = 'approved';
    } else {
      approvalStatus = 'none';
    }
  }

  const netAmount =
    d.net_amount !== undefined &&
      d.net_amount !== null &&
      approvalStatus !== 'rejected'
      ? Number(d.net_amount)
      : Math.max(
        0,
        totalAmount - (approvalStatus === 'rejected' ? 0 : discountAmount)
      );

  const totalPaid = Number(d.total_paid ?? d.paid_amount ?? 0);
  const balanceDue =
    d.balance_due !== undefined &&
      d.balance_due !== null &&
      approvalStatus !== 'rejected'
      ? Number(d.balance_due)
      : Math.max(0, netAmount - totalPaid);

  const normalizedStage =
    rawStatus === 'discount_pending' || rawStatus === 'discount_rejected'
      ? 'booking_confirmed'
      : d.deal_status || d.stage || d.delivery_stage || 'booking_confirmed';

  return {
    ...d,
    total_amount: totalAmount,
    cash_discount: cashDiscount,
    accessories_discount: accessoriesDiscount,
    other_discount: otherDiscount,
    discount_amount: discountAmount,
    net_amount: netAmount,
    total_paid: totalPaid,
    balance_due: balanceDue,
    deal_status: normalizedStage,
    delivery_stage: normalizedStage,
    discount_approval_status: approvalStatus,
    raw_status: d.deal_status,
    price_breakdown:
      d.price_breakdown && typeof d.price_breakdown === 'object'
        ? d.price_breakdown
        : d.quotation && Array.isArray(d.quotation.items) && d.quotation.items.length > 0
        ? parseQuotationItemsToBreakdown(d.quotation)
        : null,
    pending_price_breakdown: d.pending_price_breakdown || null,
    price_revision_status: d.price_revision_status || 'none',
    price_revision_requested_by: d.price_revision_requested_by || null,
    price_revision_manager_id: d.price_revision_manager_id || null,
    price_revision_reason: d.price_revision_reason || '',
    price_revision_action_at: d.price_revision_action_at || null,
    has_insurance:
      String(normalizedStage).toLowerCase() === 'cancelled' &&
      (!Array.isArray(d.insurances) || d.insurances.length === 0)
        ? 'No'
        : d.has_insurance === true ||
          d.has_insurance === 1 ||
          d.has_insurance === 'Yes' ||
          d.insurance === 'Yes' ||
          d.insurance === true ||
          (Array.isArray(d.insurances) && d.insurances.length > 0)
        ? 'Yes'
        : 'No',
  };
};

export interface ConvertLeadDealPayload {
  lead_id: number;
  total_amount: number;
  price_breakdown?: PriceBreakdown;
  discount_amount?: number;
  cash_discount?: number;
  accessories_discount?: string | number;
  other_discount?: number;
  color?: string;
  vin_chassis_number?: string;
  expected_delivery_date?: string;
  quotation_id?: number;
  sales_executive_id?: number;
  has_insurance?: boolean | string;
  insurance?: string;
  insurance_company?: string;
  policy_number?: string;
  insurance_type?: string;
  policy_start_date?: string;
  policy_expiry_date?: string;
  premium_amount?: number;
  reminder_days_before?: number;
  reminder_date?: string;
  vehicle_number?: string;
  insurance_notes?: string;
  initial_payment?: {
    amount: number;
    payment_type: string;
    payment_mode: string;
    transaction_reference?: string;
    bank_name?: string;
    received_by?: string;
    notes?: string;
  };
  deal_title?: string;
  deal_stage?: string;
  advance_amount?: number;
  balance_amount?: number;
  notes?: string;
}

export const dealApi = {
  getStats: async (): Promise<{ status: boolean; data: DealStats }> => {
    try {
      const response = await api.get('/deals/stats');
      return response.data;
    } catch (err) {
      console.log('dealApi.getStats error:', err);
      return {
        status: false,
        data: {
          total_deals: 0,
          total_gross_value: 0,
          total_collected: 0,
          total_pending_balance: 0,
        },
      };
    }
  },

  getAll: async (params?: DealFilterParams): Promise<{ status: boolean; data: any }> => {
    try {
      const cleanParams: Record<string, any> = {};
      if (params?.page) cleanParams.page = params.page;
      if (params?.per_page) cleanParams.per_page = params.per_page;
      if (params?.search && params.search.trim()) cleanParams.search = params.search.trim();
      if (params?.deal_status && params.deal_status !== 'all') {
        cleanParams.deal_status = params.deal_status;
      }
      if (params?.stage && params.stage !== 'all') {
        cleanParams.stage = params.stage;
      }
      if (params?.payment_status && params.payment_status !== 'all') {
        cleanParams.payment_status = params.payment_status;
      }
      if (params?.price_revision_status) {
        cleanParams.price_revision_status = params.price_revision_status;
      }
      if (params?.from_date) cleanParams.from_date = params.from_date;
      if (params?.to_date) cleanParams.to_date = params.to_date;
      if (params?.trash) cleanParams.trash = 1;

      const response = await api.get('/deals', { params: cleanParams });
      const resData = response.data;
      if (resData?.data && Array.isArray(resData.data)) {
        return { ...resData, data: resData.data.map(normalizeDeal) };
      }
      if (resData?.data?.data && Array.isArray(resData.data.data)) {
        return {
          ...resData,
          data: { ...resData.data, data: resData.data.data.map(normalizeDeal) },
        };
      }
      return resData;
    } catch (error: any) {
      console.log('dealApi.getAll error:', error);
      throw error;
    }
  },

  getById: async (id: number): Promise<{ status: boolean; data: Deal }> => {
    const response = await api.get(`/deals/${id}`);
    const resData = response.data;
    if (resData?.data) {
      return { ...resData, data: normalizeDeal(resData.data) };
    }
    return resData;
  },

  create: async (data: ConvertLeadDealPayload) => {
    const response = await api.post('/deals/convert-lead', data);
    return response.data;
  },

  convertLead: async (data: ConvertLeadDealPayload) => {
    const response = await api.post('/deals/convert-lead', data);
    return response.data;
  },

  update: async (id: number, data: UpdateDealPayload): Promise<{ status: boolean; data: Deal; message?: string }> => {
    const response = await api.put(`/deals/${id}`, data);
    const resData = response.data;
    if (resData?.data) {
      return { ...resData, data: normalizeDeal(resData.data) };
    }
    return resData;
  },

  delete: async (id: number): Promise<{ status: boolean; message?: string }> => {
    const response = await api.delete(`/deals/${id}`);
    return response.data;
  },

  restore: async (id: number): Promise<{ status: boolean; message?: string }> => {
    const response = await api.post(`/deals/${id}/restore`);
    return response.data;
  },

  getPayments: async (dealId: number): Promise<{ status: boolean; data: any }> => {
    try {
      const response = await api.get('/payments', { params: { deal_id: dealId } });
      return response.data;
    } catch (err) {
      console.log('dealApi.getPayments error fallback:', err);
      const res = await api.get(`/deals/${dealId}`);
      return { status: true, data: res.data?.data?.payments || res.data?.payments || [] };
    }
  },

  addPayment: async (data: CreateDealPaymentPayload): Promise<{ status: boolean; data?: any; message?: string }> => {
    // 1. Normalize payment_mode into standard slug: 'cash' | 'cheque' | 'upi' | 'neft_rtgs'
    let mode = 'upi';
    const lowerMode = (data.payment_mode || '').toLowerCase();
    if (lowerMode.includes('cash')) mode = 'cash';
    else if (lowerMode.includes('cheque')) mode = 'cheque';
    else if (lowerMode.includes('neft') || lowerMode.includes('rtgs')) mode = 'neft_rtgs';
    else mode = 'upi';

    // 2. Normalize payment_type into standard slug: 'token_advance' | 'down_payment' | 'part_payment' | 'refund'
    let type = 'part_payment';
    const lowerType = (data.payment_type || '').toLowerCase();
    if (lowerType.includes('token') || lowerType.includes('booking') || lowerType.includes('advance')) type = 'token_advance';
    else if (lowerType.includes('down') || lowerType.includes('margin')) type = 'down_payment';
    else if (lowerType.includes('refund')) type = 'refund';
    else type = 'part_payment';

    // 3. Normalize payment_date to YYYY-MM-DD
    let dateStr = data.payment_date || new Date().toISOString().split('T')[0];
    if (dateStr.includes('/')) {
      const parts = dateStr.split('/');
      if (parts.length === 3) {
        if (parts[2].length === 4) {
          // DD/MM/YYYY -> YYYY-MM-DD
          dateStr = `${parts[2]}-${parts[1].padStart(2, '0')}-${parts[0].padStart(2, '0')}`;
        }
      }
    }

    const refStr = (data.transaction_reference || data.payment_reference || '').trim() ||
      (mode === 'cash' ? 'CASH-RECEIPT' : `UTR-${Date.now().toString().slice(-8)}`);

    const bankStr = (data.bank_name || '').trim() || (mode === 'cash' ? 'Cash Counter' : 'HDFC Bank');
    const receivedBy = mode === 'cash' ? (data.received_by || '').trim() : '';

    const now = new Date();
    const fallbackInvNo = `DAL-/${now.getFullYear()}/${String(now.getMonth() + 1).padStart(2, '0')}/${Math.floor(1000 + Math.random() * 9000)}`;
    const invNo = (data.invoice_number || (data as any).invoice_no || '').trim() || fallbackInvNo;

    const metaParts = [];
    if (invNo) metaParts.push(`Invoice: ${invNo}`);
    if (refStr) metaParts.push(`UTR: ${refStr}`);
    if (bankStr) metaParts.push(`Bank: ${bankStr}`);
    if (receivedBy) metaParts.push(`Received By: ${receivedBy}`);
    const metaStr = metaParts.length > 0 ? ` [${metaParts.join(' • ')}]` : '';
    const fullNotes = `${data.notes || data.remarks || 'Payment recorded'}${metaStr}`;

    const apiPayload: any = {
      deal_id: Number(data.deal_id),
      amount: Number(data.amount),
      payment_type: type,
      payment_mode: mode,
      status: 'cleared',
      payment_status: 'cleared',
      is_cleared: 1,
      payment_date: dateStr,
      invoice_no: invNo,
      invoice_number: invNo,
      transaction_reference: refStr,
      reference_no: refStr,
      reference_number: refStr,
      reference: refStr,
      utr: refStr,
      bank_name: bankStr,
      bank: bankStr,
      received_by: receivedBy,
      received_by_name: receivedBy,
      recorded_by: receivedBy,
      notes: fullNotes,
      remarks: fullNotes,
    };

    console.log('[dealService.addPayment] Submitting payment to /payments:', apiPayload);

    try {
      const response = await api.post('/payments', apiPayload);
      console.log('[dealService.addPayment] /payments success:', response.data);
      const pid = response?.data?.id || response?.data?.data?.id;
      if (pid) {
        try {
          await api.post(`/payments/${pid}/verify`, { action: 'clear' });
        } catch (_) { }
      }
      return response.data;
    } catch (err: any) {
      console.log('[dealService.addPayment] /payments error, attempting fallback /deals/:id/payments:', err?.response?.data || err?.message);
      try {
        const fallback = await api.post(`/deals/${data.deal_id}/payments`, apiPayload);
        console.log('[dealService.addPayment] fallback success:', fallback.data);
        return fallback.data;
      } catch (fallbackErr: any) {
        console.log('[dealService.addPayment] both endpoints failed:', fallbackErr?.response?.data || fallbackErr?.message);
        throw fallbackErr;
      }
    }
  },

  downloadReceiptPdf: async (
    dealId: number,
    receiptNo?: string,
    deal?: Deal | null,
    payments?: any[],
  ): Promise<string> => {
    const safeNo = (receiptNo || `Deal-${dealId}`).replace(/[^a-zA-Z0-9_-]/g, '_');
    const netAmt = Number(deal?.net_amount || deal?.total_amount || 0);
    const paidAmt = Number(deal?.paid_amount || deal?.total_paid || 0);
    const balAmt = Math.max(0, netAmt - paidAmt);
    const fmt = (n: number) => `Rs. ${Number(n || 0).toLocaleString('en-IN')}`;
    const vehicleName =
      deal?.model_variant ||
      `${deal?.brand_name || ''} ${deal?.model_name || ''} ${deal?.variant_name || ''}`.trim() ||
      '-';

    const pdfContent = createA4PdfDocument((ctx) => {
      const bookingDate = deal?.created_at
        ? String(deal.created_at).split('T')[0]
        : deal?.booking_date || new Date().toISOString().split('T')[0];
      const isCancelled = String(deal?.deal_status || '').toLowerCase() === 'cancelled';
      const dueAmt = isCancelled ? 0 : balAmt;
      const hasIns = deal?.has_insurance === 'Yes' || deal?.has_insurance === true;

      // Official Dealership Header with Logo (Matching web #printable-deal-ledger)
      ctx.addLogo(40, 32, 48, 30);
      ctx.addText('DEFENCE AUTOLINK', 297, 44, { size: 18, bold: true, rgb: [0.07, 0.11, 0.15], align: 'center' });
      ctx.addText('Head Office : D/601, 6th Floor, SG Business Hub, Nr. Gota Flyover, S. G. Highway, Gota, Ahmedabad-380060.', 297, 56, { size: 8, rgb: [0.39, 0.45, 0.55], align: 'center' });
      ctx.addText('Email: defenceautolink@gmail.com', 297, 67, { size: 8, rgb: [0.39, 0.45, 0.55], align: 'center' });
      ctx.addText('OFFICIAL VEHICLE DEAL ORDER VOUCHER & PAYMENT RECEIPT', 297, 83, { size: 10.5, bold: true, rgb: [0.06, 0.09, 0.16], align: 'center' });

      ctx.addText(`Deal Reference: ${deal?.deal_number || safeNo}`, 40, 102, { size: 8.5, bold: true });
      ctx.addText(`Booking Date: ${bookingDate}`, 297, 102, { size: 8.5, align: 'center' });
      ctx.addText(`Status: ${isCancelled ? 'Cancelled' : 'Booking Confirmed'}`, 555, 102, { size: 8.5, bold: true, rgb: isCancelled ? [0.86, 0.15, 0.15] : [0.02, 0.59, 0.41], align: 'right' });

      ctx.addLine(40, 110, 555, 110, { lineWidth: 1.2 });

      // Summary Banner (Customer | Vehicle Specification | Deal Value)
      ctx.addRect(40, 120, 515, 68, { fillRgb: [0.97, 0.98, 0.99], strokeRgb: [0.82, 0.85, 0.89] });
      ctx.addText('CUSTOMER', 50, 134, { size: 7.5, bold: true, rgb: [0.39, 0.45, 0.55] });
      ctx.addText(deal?.customer_name || '-', 50, 148, { size: 10.5, bold: true, maxWidthChars: 24 });
      ctx.addText(`${deal?.customer_phone || '-'} • ${deal?.customer_email || 'N/A'}`, 50, 161, { size: 8, rgb: [0.39, 0.45, 0.55], maxWidthChars: 28 });

      ctx.addText('VEHICLE SPECIFICATION', 215, 134, { size: 7.5, bold: true, rgb: [0.39, 0.45, 0.55] });
      ctx.addText(vehicleName, 215, 148, { size: 10, bold: true, rgb: [0.01, 0.52, 0.78], maxWidthChars: 28 });
      ctx.addText(`Color: ${deal?.color || 'Standard'} • VIN: ${deal?.vin_chassis_number || 'Pending'}`, 215, 161, { size: 8, rgb: [0.39, 0.45, 0.55], maxWidthChars: 30 });
      ctx.addText(`Insurance: ${hasIns ? 'Yes' : 'No'}`, 215, 174, { size: 8, bold: true, rgb: hasIns ? [0.02, 0.59, 0.41] : [0.39, 0.45, 0.55] });

      ctx.addText('DEAL VALUE', 545, 134, { size: 7.5, bold: true, rgb: [0.39, 0.45, 0.55], align: 'right' });
      ctx.addText(fmt(netAmt), 545, 149, { size: 11, bold: true, align: 'right' });

      // 3 Financial Cards
      ctx.addRect(40, 198, 165, 38, { fillRgb: [1, 1, 1], strokeRgb: [0.82, 0.85, 0.89] });
      ctx.addText('Total Net Amount', 122, 211, { size: 8, rgb: [0.39, 0.45, 0.55], align: 'center' });
      ctx.addText(fmt(netAmt), 122, 226, { size: 10.5, bold: true, align: 'center' });

      ctx.addRect(215, 198, 165, 38, { fillRgb: [0.92, 0.99, 0.96], strokeRgb: [0.65, 0.92, 0.82] });
      ctx.addText('Total Received', 297, 211, { size: 8, rgb: [0.39, 0.45, 0.55], align: 'center' });
      ctx.addText(fmt(paidAmt), 297, 226, { size: 10.5, bold: true, rgb: [0.02, 0.59, 0.41], align: 'center' });

      ctx.addRect(390, 198, 165, 38, { fillRgb: [1, 0.95, 0.95], strokeRgb: [0.98, 0.78, 0.78] });
      ctx.addText('Balance Due', 472, 211, { size: 8, rgb: [0.39, 0.45, 0.55], align: 'center' });
      ctx.addText(fmt(dueAmt), 472, 226, { size: 10.5, bold: true, rgb: [0.86, 0.15, 0.15], align: 'center' });

      // Payment Receipts Ledger Table (8 Columns matching web)
      ctx.addText('Payment Receipts Ledger', 40, 256, { size: 10, bold: true });
      const tblTop = 264;
      ctx.addRect(40, tblTop, 515, 22, { fillRgb: [0.95, 0.96, 0.98], strokeRgb: [0.8, 0.84, 0.88] });
      ctx.addText('Date', 45, tblTop + 14, { size: 7.5, bold: true });
      ctx.addText('Receipt #', 98, tblTop + 14, { size: 7.5, bold: true });
      ctx.addText('Type', 175, tblTop + 14, { size: 7.5, bold: true });
      ctx.addText('Mode', 240, tblTop + 14, { size: 7.5, bold: true });
      ctx.addText('Ref / UTR', 292, tblTop + 14, { size: 7.5, bold: true });
      ctx.addText('Bank', 362, tblTop + 14, { size: 7.5, bold: true });
      ctx.addText('Received By', 420, tblTop + 14, { size: 7.5, bold: true });
      ctx.addText('Amount', 550, tblTop + 14, { size: 7.5, bold: true, align: 'right' });

      let rowY = tblTop + 22;
      const rows = Array.isArray(payments) ? payments.slice(0, 14) : [];
      if (rows.length === 0) {
        ctx.addRect(40, rowY, 515, 24, { strokeRgb: [0.85, 0.88, 0.92] });
        ctx.addText('No payment transactions recorded yet.', 297, rowY + 15, { size: 8.5, rgb: [0.45, 0.5, 0.58], align: 'center' });
        rowY += 24;
      } else {
        rows.forEach((p) => {
          ctx.addRect(40, rowY, 515, 22, { strokeRgb: [0.85, 0.88, 0.92] });
          ctx.addText(p.payment_date || '-', 45, rowY + 14, { size: 7.5, maxWidthChars: 11 });
          ctx.addText(p.receipt_number || `#REC-${p.id}`, 98, rowY + 14, { size: 7.5, bold: true, rgb: [0.01, 0.52, 0.78], maxWidthChars: 14 });
          ctx.addText((p.payment_type || '-').replace(/_/g, ' ').toUpperCase(), 175, rowY + 14, { size: 7, maxWidthChars: 12 });
          ctx.addText((p.payment_mode || '-').toUpperCase(), 240, rowY + 14, { size: 7, maxWidthChars: 9 });
          ctx.addText(p.transaction_reference || '-', 292, rowY + 14, { size: 7.5, maxWidthChars: 12 });
          ctx.addText(p.bank_name || '-', 362, rowY + 14, { size: 7.5, maxWidthChars: 10 });
          ctx.addText(p.received_by || p.recorded_by_name || p.recorded_by?.name || '-', 420, rowY + 14, { size: 7.5, maxWidthChars: 13 });
          ctx.addText(fmt(Number(p.amount || 0)), 550, rowY + 14, { size: 8, bold: true, rgb: [0.02, 0.59, 0.41], align: 'right' });
          rowY += 22;
        });
      }

      // Official Terms & Seal (Matching web)
      const footY = Math.max(rowY + 34, 700);
      ctx.addLine(40, footY, 555, footY);
      ctx.addText('Terms & Conditions:', 40, footY + 16, { size: 9, bold: true });
      ctx.addText('1. This is an official computer-generated voucher for your booking.', 40, footY + 29, { size: 8, rgb: [0.39, 0.45, 0.55] });
      ctx.addText('2. Token booking amounts are adjusted against final vehicle invoice upon delivery.', 40, footY + 40, { size: 8, rgb: [0.39, 0.45, 0.55] });
      ctx.addText('3. Vehicle allocation is subject to availability and CSD AFD portal approval.', 40, footY + 51, { size: 8, rgb: [0.39, 0.45, 0.55] });

      ctx.addRect(400, footY + 14, 155, 22, { strokeRgb: [0.35, 0.39, 0.16], lineWidth: 1.2, dashed: true });
      ctx.addText('DEFENCE AUTOLINK AUTHORIZED', 477, footY + 28, { size: 7.5, bold: true, rgb: [0.35, 0.39, 0.16], align: 'center' });
      ctx.addText('This document does not require a physical signature.', 477, footY + 48, { size: 7.5, rgb: [0.39, 0.45, 0.55], align: 'center' });
    });

    return saveTextFileAndNotify({
      content: pdfContent,
      fileName: `Deal-Voucher-${safeNo}.pdf`,
      mimeType: 'application/pdf',
      description: 'Deal Order Voucher PDF saved. Tap to open.',
      openAfterDownload: false,
    });
  },

  /**
   * Cancel Deal and process Money Return (Refund)
   * POST /api/deals/{id}/refund-cancel
   */
  refundAndCancel: async (
    dealId: number,
    data: RefundCancelPayload
  ): Promise<RefundCancelResponse> => {
    try {
      const response = await api.post(`/deals/${dealId}/refund-cancel`, data);
      return response.data;
    } catch (error: any) {
      console.log('dealApi.refundAndCancel error:', error?.response?.data || error?.message);
      // Fallback: If 404 on /refund-cancel, try /cancel
      if (error?.response?.status === 404) {
        try {
          const fallbackRes = await api.post(`/deals/${dealId}/cancel`, data);
          return fallbackRes.data;
        } catch (fallbackErr: any) {
          throw fallbackErr;
        }
      }
      throw error;
    }
  },

  approvePriceRevision: async (dealId: number | string) => {
    const response = await api.post(`/deals/${dealId}/price-revision/approve`);
    return response.data;
  },

  rejectPriceRevision: async (dealId: number | string, reason = '') => {
    const response = await api.post(`/deals/${dealId}/price-revision/reject`, {
      reason,
    });
    return response.data;
  },

  getAllPayments: async (params: Record<string, any> = {}) => {
    const response = await api.get('/payments', { params });
    return response.data;
  },

  approveInvoicePayment: async (paymentId: number | string) => {
    const response = await api.post(`/payments/${paymentId}/invoice-approve`);
    return response.data;
  },

  rejectInvoicePayment: async (
    paymentId: number | string,
    reason = 'Invoice rejected',
  ) => {
    const response = await api.post(`/payments/${paymentId}/invoice-reject`, {
      reason,
    });
    return response.data;
  },
};

export const dealService = dealApi;
export default dealService;
