import { api } from '../../core/api/client';
import { dealService } from '../deals/dealService';
import { CreateDealPaymentPayload, Deal } from '../deals/types';
import { CreateInvoicePayload, InvoiceRecord, InvoiceStats } from './types';

export const invoiceService = {
  /**
   * Fetch invoice statistics from backend analytics endpoint with fallback
   */
  getStats: async (): Promise<{ status: boolean; data?: InvoiceStats }> => {
    try {
      const response = await api.get('/invoices/stats');
      if (response?.data?.data || response?.data) {
        return {
          status: true,
          data: response.data.data || response.data,
        };
      }
      return { status: false };
    } catch (err) {
      console.log('Error fetching invoice stats from /invoices/stats, fallback to local compute:', err);
      return { status: false };
    }
  },

  /**
   * Fetch deals with payments list
   */
  getDeals: async (params: any = {}): Promise<{ status: boolean; data: Deal[] }> => {
    const res: any = await dealService.getAll({ page: 1, per_page: 200, ...params });
    const extract = (r: any): Deal[] => {
      const items = r?.data?.data || r?.data || [];
      return Array.isArray(items) ? items : [];
    };
    let allItems = extract(res);
    const pagination = res?.pagination || res?.data?.pagination || res?.meta || res?.data;
    const lastPage = Number(pagination?.last_page || 1);
    if (lastPage > 1 && !params?.page) {
      const rest = await Promise.all(
        Array.from({ length: lastPage - 1 }, (_, i) => i + 2).map((p) =>
          dealService.getAll({ per_page: 200, ...params, page: p }).catch(() => null),
        ),
      );
      rest.forEach((r) => {
        if (r) allItems = [...allItems, ...extract(r)];
      });
    }
    const seen = new Set<number>();
    const unique = allItems.filter((d) => {
      if (!d?.id || seen.has(d.id)) return false;
      seen.add(d.id);
      return true;
    });
    return {
      status: true,
      data: unique,
    };
  },

  /**
   * Record payment and generate official invoice
   */
  createInvoice: async (payload: CreateInvoicePayload) => {
    const dealPaymentPayload: CreateDealPaymentPayload = {
      deal_id: payload.deal_id,
      amount: payload.amount,
      payment_type: payload.payment_type,
      payment_mode: payload.payment_mode,
      payment_date: payload.payment_date,
      invoice_number: payload.invoice_no,
      transaction_reference: payload.transaction_reference,
      bank_name: payload.bank_name,
      received_by: payload.received_by || 'Admin User',
      remarks: payload.remarks || payload.notes,
      notes: payload.notes || payload.remarks,
      items: (payload.items || []).map((it) => ({
        description: it.description,
        hsn: it.hsn || it.hsn_code || '998313',
        quantity: it.quantity || 1,
        rate: it.rate || payload.amount,
        amount: it.amount || payload.amount,
      })),
    };

    return await dealService.addPayment(dealPaymentPayload);
  },

  /**
   * Download Invoice / Receipt PDF
   */
  downloadInvoicePdf: async (dealId: number, invoiceNo?: string) => {
    return await dealService.downloadReceiptPdf(dealId, invoiceNo);
  },
};

/**
 * Converts a deal payment + parent deal + lead record into the canonical InvoiceRecord
 * expected by PrintableInvoiceModal.
 */
export function buildInvoiceRecordFromPayment(
  p: any,
  activeDeal: any,
  lead?: any,
): InvoiceRecord {
  const amt = Number(p?.amount || 0);
  const invDate =
    p?.payment_date ||
    (p?.created_at ? String(p.created_at).split('T')[0] : new Date().toISOString().split('T')[0]);
  const invNo =
    p?.receipt_number ||
    p?.invoice_number ||
    p?.invoice_no ||
    `DAL-INV-${p?.id || Date.now()}`;
  const dealId = Number(p?.deal_id || activeDeal?.id || 0);
  const dealTotal = Number(activeDeal?.net_amount || activeDeal?.total_amount || amt);
  const dealPaid = Number(activeDeal?.total_paid ?? activeDeal?.paid_amount ?? amt);
  const dealBalance = Number(
    activeDeal?.balance_due !== undefined
      ? activeDeal.balance_due
      : Math.max(0, dealTotal - dealPaid),
  );
  const vehicleModel =
    activeDeal?.vehicle_name ||
    activeDeal?.model_variant ||
    activeDeal?.model_name ||
    lead?.model_variant ||
    `${lead?.brand_name || ''} ${lead?.model_name || ''}`.trim() ||
    'Vehicle';
  const installmentTitle =
    p?.payment_type || p?.type || 'Installment Payment';

  return {
    id: p?.id || invNo,
    payment_id: p?.id,
    deal_id: dealId,
    deal_number: activeDeal?.deal_number || `DEAL-${dealId}`,
    invoice_no: invNo,
    payment_date: invDate,
    time: p?.created_at
      ? new Date(p.created_at).toLocaleTimeString('en-US', {
          hour: '2-digit',
          minute: '2-digit',
        })
      : '',
    created_at: p?.created_at,
    payment_type: installmentTitle,
    payment_mode: String(p?.payment_mode || p?.mode || 'UPI').toUpperCase(),
    transaction_reference:
      p?.transaction_reference || p?.utr_number || p?.reference || p?.reference_no || '',
    bank_name: p?.bank_name || '',
    received_by: p?.received_by || '',
    amount: amt,
    status: p?.status === 'cleared' ? 'Paid' : p?.status || 'Paid',
    notes: p?.notes,
    customer_name: activeDeal?.customer_name || lead?.name || 'Customer',
    customer_phone: activeDeal?.customer_phone || lead?.phone || '',
    customer_email: activeDeal?.customer_email || lead?.email || '',
    customer_city:
      activeDeal?.customer_city || activeDeal?.city || lead?.home_town || lead?.city || '',
    vehicle_model: vehicleModel,
    color: activeDeal?.color || 'Standard',
    vin: activeDeal?.vin_chassis_number || activeDeal?.vin || '',
    registration_number: activeDeal?.registration_number || '',
    has_insurance: activeDeal?.has_insurance,
    deal_status: activeDeal?.deal_status || activeDeal?.status,
    deal_total_amount: dealTotal,
    deal_paid_amount: dealPaid,
    deal_balance_due: dealBalance,
    items: [
      {
        description: vehicleModel
          ? `${installmentTitle} for ${vehicleModel}`
          : installmentTitle,
        hsn: '998313',
        quantity: 1,
        rate: amt,
        amount: amt,
      },
    ],
    parent_deal: activeDeal || undefined,
  };
}

