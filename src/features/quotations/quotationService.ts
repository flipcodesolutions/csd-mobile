import { api, getApiBaseUrl, getAuthToken } from '../../core/api/client';
import { downloadAndSaveFile } from '../../core/utils/fileDownloader';
import ReactNativeBlobUtil from 'react-native-blob-util';
import { Platform } from 'react-native';
import {
  EmailQuotationPayload,
  Quotation,
  QuotationFilterParams,
  QuotationFormData,
} from './types';

export const quotationApi = {
  getAll: async (params?: QuotationFilterParams): Promise<{ status: boolean; data: any }> => {
    try {
      const cleanParams: Record<string, any> = {};
      if (params?.page) cleanParams.page = params.page;
      if (params?.per_page) cleanParams.per_page = params.per_page;
      if (params?.search && params.search.trim()) cleanParams.search = params.search.trim();
      if (params?.status && params.status !== 'all') cleanParams.status = params.status;
      if (params?.from_date) cleanParams.from_date = params.from_date;
      if (params?.to_date) cleanParams.to_date = params.to_date;
      if (params?.trash) cleanParams.trash = 1;
      if (params?.lead_id) cleanParams.lead_id = params.lead_id;

      const response = await api.get('/quotations', { params: cleanParams });
      return response.data;
    } catch (error: any) {
      console.log('quotationApi.getAll error:', error);
      throw error;
    }
  },

  getById: async (id: number): Promise<{ status: boolean; data: Quotation }> => {
    const response = await api.get(`/quotations/${id}`);
    return response.data;
  },

  create: async (data: any): Promise<{ status: boolean; data: Quotation; message?: string }> => {
    const response = await api.post('/quotations', data);
    return response.data;
  },

  update: async (id: number, data: any): Promise<{ status: boolean; data: Quotation; message?: string }> => {
    const response = await api.put(`/quotations/${id}`, data);
    return response.data;
  },

  delete: async (id: number): Promise<{ status: boolean; message?: string }> => {
    const response = await api.delete(`/quotations/${id}`);
    return response.data;
  },

  restore: async (id: number): Promise<{ status: boolean; message?: string }> => {
    const response = await api.post(`/quotations/${id}/restore`);
    return response.data;
  },

  forceDelete: async (id: number): Promise<{ status: boolean; message?: string }> => {
    const response = await api.delete(`/quotations/${id}/force`);
    return response.data;
  },

  sendEmail: async (id: number, payload: EmailQuotationPayload): Promise<{ status: boolean; message?: string }> => {
    const response = await api.post(`/quotations/${id}/send`, payload);
    return response.data;
  },

  updateStatus: async (id: number, status: string): Promise<{ status: boolean; message?: string }> => {
    const response = await api.patch(`/quotations/${id}/status`, { status });
    return response.data;
  },

  getLeadQuotation: async (leadId: number): Promise<{ status: boolean; data: any }> => {
    try {
      const response = await api.get(`/leads/${leadId}/quotation`);
      return response.data;
    } catch {
      // Fallback: fetch lead details directly
      const leadRes = await api.get(`/leads/${leadId}`);
      return leadRes.data;
    }
  },

  downloadPdf: async (id: number, quotationNo?: string): Promise<string> => {
    const token = getAuthToken();
    const baseUrl = getApiBaseUrl();
    const downloadUrl = `${baseUrl}/quotations/${id}/pdf`;
    const fileName = `${quotationNo || `Quotation-${id}`}.pdf`;

    return downloadAndSaveFile({
      url: downloadUrl,
      fileName,
      mimeType: 'application/pdf',
      headers: {
        Authorization: `Bearer ${token}`,
        Accept: 'application/pdf',
      },
      openAfterDownload: false,
      description: 'Quotation PDF downloaded. Tap to open.',
    });
  },

  /**
   * Generates clean printable HTML matching the official Defence Autolink layout
   */
  generateHtmlSheet: (data: QuotationFormData): string => {
    const parseAmount = (val: string | number) => {
      const num = parseFloat(String(val || 0).replace(/[^0-9.-]+/g, ''));
      return isNaN(num) ? 0 : num;
    };

    const formatInr = (val: number | string) => {
      const num = typeof val === 'number' ? val : parseAmount(val);
      return '₹ ' + num.toLocaleString('en-IN') + '/-';
    };

    const b = data.breakdown;

    return `
      <!DOCTYPE html>
      <html>
      <head>
        <meta charset="utf-8">
        <meta name="viewport" content="width=device-width, initial-scale=1.0">
        <style>
          * { box-sizing: border-box; margin: 0; padding: 0; font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Arial, sans-serif; }
          body { background: #fff; color: #1e293b; padding: 24px; font-size: 13px; line-height: 1.4; }
          .header { display: flex; justify-content: space-between; align-items: flex-start; margin-bottom: 20px; }
          .logo-box { display: flex; align-items: center; gap: 10px; }
          .logo-badge { background: #1e3a8a; color: #fff; font-weight: bold; font-size: 18px; padding: 8px 12px; border-radius: 4px; }
          .logo-text { font-size: 16px; font-weight: 800; color: #1e3a8a; letter-spacing: 0.5px; }
          .company-info { text-align: right; max-width: 360px; font-size: 11px; color: #475569; }
          .company-name { font-size: 18px; font-weight: 800; color: #b91c1c; margin-bottom: 4px; }
          .meta-row { display: flex; justify-content: space-between; align-items: center; margin-bottom: 12px; font-size: 12px; font-weight: 600; }
          .quote-tag { border: 1.5px solid #b91c1c; color: #b91c1c; padding: 3px 14px; font-weight: 700; font-size: 11px; letter-spacing: 1px; border-radius: 2px; }
          .table-box { width: 100%; border: 1.5px solid #334155; border-collapse: collapse; margin-bottom: 16px; }
          .table-box td, .table-box th { border: 1px solid #64748b; padding: 7px 12px; font-size: 12px; }
          .col-label { font-weight: 700; color: #0f172a; width: 45%; text-transform: uppercase; }
          .col-value { font-weight: 600; text-align: left; }
          .highlight-row { background: #f8fafc; font-weight: 800; font-size: 14px; color: #b91c1c; }
          .footer-section { display: flex; justify-content: space-between; align-items: flex-end; margin-top: 16px; font-size: 11px; }
          .exec-info { color: #334155; }
          .exec-info strong { color: #0284c7; }
          .disclaimer { font-size: 10px; color: #64748b; margin-top: 6px; font-style: italic; }
          .signatory { text-align: right; color: #0f172a; font-weight: 700; }
          .signatory-sub { font-size: 10px; color: #64748b; font-weight: normal; margin-top: 4px; }
        </style>
      </head>
      <body>
        <div class="header">
          <div class="logo-box">
            <div class="logo-badge">DA</div>
            <div class="logo-text">DEFENCE<br>AUTOLINK</div>
          </div>
          <div class="company-info">
            <div class="company-name">DEFENCE AUTOLINK</div>
            <div>D-601, S G BUSINESS HUB, S G HIGHWAY,</div>
            <div>Ahmedabad, Gujarat - 382470</div>
          </div>
        </div>

        <div class="meta-row">
          <div>DATE : ${data.quotationDate || new Date().toLocaleDateString('en-GB')}</div>
          <div class="quote-tag">QUOTATION</div>
        </div>

        <table class="table-box">
          <tr>
            <td class="col-label">CAR: ${data.sheetCarTitle || data.brandName || '-'}</td>
            <td class="col-value"><strong>MODEL:</strong> ${data.sheetModelTitle || data.variantName || '-'}</td>
          </tr>
          <tr>
            <td class="col-label">CSD PRICE</td>
            <td class="col-value">${formatInr(b.csdPrice)}</td>
          </tr>
          ${(() => {
            const rows = [
              Number(b.gjRto || 0) > 0 ? { label: 'GUJARAT RTO', val: b.gjRto } : null,
              Number(b.bhRto || 0) > 0 ? { label: 'BH RTO', val: b.bhRto } : null,
              Number(b.crtm || 0) > 0 ? { label: 'CRTM', val: b.crtm } : null,
            ].filter(Boolean) as Array<{ label: string; val: any }>;
            if (rows.length === 0) rows.push({ label: 'GUJARAT RTO', val: b.gjRto });
            return rows
              .map(
                (r) => `
          <tr>
            <td class="col-label">${r.label}</td>
            <td class="col-value">${formatInr(r.val)}</td>
          </tr>`,
              )
              .join('');
          })()}
          <tr>
            <td class="col-label">INSURANCE</td>
            <td class="col-value">${formatInr(b.insurance)}</td>
          </tr>
          <tr>
            <td class="col-label">ACCESSORIES</td>
            <td class="col-value">${formatInr(b.accessories)}</td>
          </tr>
          <tr>
            <td class="col-label">AMC</td>
            <td class="col-value">${formatInr(b.amc)}</td>
          </tr>
          <tr>
            <td class="col-label">MS REWARDS</td>
            <td class="col-value">${formatInr(b.msReward)}</td>
          </tr>
          <tr>
            <td class="col-label">SERVICE CHARGE</td>
            <td class="col-value">${formatInr(b.serviceCharge)}</td>
          </tr>
          <tr>
            <td class="col-label">MODEL DIFFERENCE</td>
            <td class="col-value">${formatInr(b.modelDifference)}</td>
          </tr>
          <tr>
            <td class="col-label">TRANSPORTATION</td>
            <td class="col-value">${formatInr(b.transportation)}</td>
          </tr>
          <tr class="highlight-row">
            <td class="col-label" style="color: #b91c1c;">ON ROAD</td>
            <td class="col-value" style="color: #b91c1c; font-size: 15px;">${formatInr(data.grandTotal)}</td>
          </tr>
          <tr>
            <td colspan="2" style="text-align: center; font-weight: 800; color: #b91c1c; background: #fff7ed;">
              <div>Price applicable at the time of delivery</div>
              <div style="font-size: 11px; color: #991b1b; margin-top: 2px;">Note : This Quotation is not valid for Bank Loan Purpose</div>
            </td>
          </tr>
        </table>

        <div class="footer-section">
          <div class="exec-info">
            <div>Executive: <strong>${data.executiveName || '-'}</strong></div>
            <div>Contact: ${data.executivePhone || '-'}</div>
            <div class="disclaimer">* Prices prevailing at the time of delivery will be applicable. Road tax as per RTO norms.</div>
          </div>
          <div class="signatory">
            <div>For DEFENCE AUTOLINK</div>
            <div class="signatory-sub">This document does not require a physical signature.</div>
          </div>
        </div>
      </body>
      </html>
    `;
  },
};

export const quotationService = quotationApi;
/**
 * Build QuotationFormData for QuotationSheetView from a saved Quotation record.
 * Parses line-items (`q.items`) as well as flat breakdown fields, with optional lead fallback.
 */
export function buildFormDataFromQuotation(q: any, leadFallback?: any): QuotationFormData {
  const items: any[] = Array.isArray(q?.items) ? q.items : [];
  const getVal = (nameKeywords: string[]) => {
    for (const kw of nameKeywords) {
      const match = items.find((i: any) =>
        i?.item_name?.toLowerCase().includes(kw.toLowerCase()),
      );
      if (match) {
        const val = match.total ?? match.unit_price ?? match.price;
        if (val !== undefined && val !== null && String(val) !== '') {
          return String(val);
        }
      }
    }
    return '';
  };

  const firstItem = items[0];

  const clientName =
    q?.customer_name ||
    q?.client_name ||
    q?.lead?.name ||
    q?.customer?.name ||
    leadFallback?.name ||
    '';

  const clientMobile =
    q?.customer_phone ||
    q?.client_mobile ||
    q?.lead?.phone ||
    leadFallback?.phone ||
    '';

  const clientEmail =
    q?.customer_email ||
    q?.client_email ||
    q?.lead?.email ||
    leadFallback?.email ||
    '';

  const cityJurisdiction =
    q?.customer_address ||
    q?.city ||
    q?.lead?.city ||
    leadFallback?.city ||
    '';

  const executiveName =
    q?.executive_name ||
    q?.user?.name ||
    q?.created_by_name ||
    q?.creator?.name ||
    leadFallback?.assigned_user_name ||
    'Admin User';

  const executivePhone =
    q?.executive_phone ||
    q?.user?.phone ||
    q?.user?.mobile ||
    q?.creator?.phone ||
    '+91 98000 11111';

  const csdPriceVal = String(
    [
      q?.csd_base_price,
      q?.ex_showroom_price,
      q?.subtotal,
      firstItem?.unit_price,
      firstItem?.price,
      firstItem?.total,
    ].find((value) => {
      const amount = Number(String(value ?? '').replace(/[^0-9.-]/g, ''));
      return Number.isFinite(amount) && amount > 0;
    }) ?? 0,
  );

  const gjRtoVal =
    getVal(['gujarat', 'gj rto', 'gj_rto', 'rto & registration', 'rto']) ||
    String(q?.gj_rto || q?.rto_charges || '');

  const bhRtoVal =
    getVal(['bh series', 'bh rto', 'bh_rto', 'bh']) || String(q?.bh_rto || '');

  const crtmVal = getVal(['crtm']) || String(q?.crtm || '');

  const insuranceVal =
    getVal(['insurance', 'zero-dep']) ||
    String(q?.insurance_charges || q?.insurance || '');

  const accessoriesVal =
    getVal(['accessories', 'accessory']) ||
    String(q?.accessories_charges || q?.accessories || '');

  const amcVal =
    getVal(['amc', 'warranty', 'extended']) ||
    String(q?.amc || q?.warranty || q?.extended_warranty || q?.warranty_tenure || '');

  const msRewardVal =
    getVal(['ms rewards', 'reword', 'reward', 'm.s']) ||
    String(q?.ms_rewards || q?.ms_reward || q?.ms_reword || q?.discount_amount || q?.discount || '');

  const serviceChargeVal =
    getVal(['service charge']) || String(q?.service_charge || '');

  const modelDifferenceVal =
    getVal(['model difference']) || String(q?.model_difference || '');

  const transportationVal =
    getVal(['transportation', 'difference', 'cash adjustment', 'diff_amt_cash', 'diff']) ||
    String(q?.transportation || q?.diff_amt_cash || '');

  return {
    leadId: q?.lead_id || leadFallback?.id || null,
    clientName,
    clientMobile,
    clientEmail,
    cityJurisdiction,
    quotationDate: q?.quotation_date || q?.created_at?.slice(0, 10) || '',
    brandId: q?.brand_id || null,
    brandName: q?.brand_name || leadFallback?.brand_name || '',
    modelId: q?.model_id || null,
    modelName: q?.model_name || leadFallback?.model_name || '',
    variantId: q?.variant_id || null,
    variantName: q?.variant_name || leadFallback?.variant_name || '',
    sheetCarTitle:
      q?.brand_name ||
      leadFallback?.brand_name ||
      firstItem?.item_name?.split('–')[0]?.trim() ||
      '',
    sheetModelTitle:
      q?.variant_name ||
      q?.model_name ||
      leadFallback?.model_variant ||
      firstItem?.item_name?.split('–')[1]?.trim() ||
      '',
    fuelType: q?.fuel_type || 'PETROL',
    executiveName,
    executivePhone,
    breakdown: {
      csdPrice: csdPriceVal,
      gjRto: gjRtoVal,
      bhRto: bhRtoVal,
      crtm: crtmVal,
      insurance: insuranceVal,
      accessories: accessoriesVal,
      amc: amcVal,
      msReward: msRewardVal,
      serviceCharge: serviceChargeVal,
      modelDifference: modelDifferenceVal,
      transportation: transportationVal,
    },
    grandTotal: Number(
      q?.final_on_road_price || q?.grand_total || q?.total_amount || q?.total || 0,
    ),
  };
}

export default quotationService;
