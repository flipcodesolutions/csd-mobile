import { api, getApiBaseUrl, getAuthToken } from '../../core/api/client';
import {
  downloadAndSaveFile,
  saveLocalFileAndNotify,
} from '../../core/utils/fileDownloader';
import ReactNativeBlobUtil from 'react-native-blob-util';
import { Image, Platform } from 'react-native';
import {
  DA_MARK_DATA_URI,
  DA_WATERMARK_DATA_URI,
  DA_WORDMARK_DATA_URI,
} from './quotationLogos';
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

  generateLocalPdfPath: async (
    id?: number,
    quotationNo?: string,
    formData?: QuotationFormData,
  ): Promise<string> => {
    const fileName = `${quotationNo || `Quotation-${id || Date.now()}`}.pdf`;
    const baseName = fileName.replace(/\.pdf$/i, '');
    let targetData = formData;
    if (!targetData && id) {
      const res = await quotationApi.getById(id);
      const q = res?.data || res;
      if (q && (q.id || q.quotation_number)) {
        targetData = buildFormDataFromQuotation(q);
      }
    }
    if (!targetData) {
      throw new Error('Quotation data unavailable for PDF generation.');
    }
    const { generatePDF } = require('react-native-html-to-pdf');
    const html = quotationApi.generateHtmlSheet(targetData);
    const pdfResult = await generatePDF({
      html,
      fileName: baseName,
      directory: 'Documents',
      width: 595,
      height: 842,
      paddingTop: 18,
      paddingBottom: 18,
      paddingLeft: 28,
      paddingRight: 28,
      bgColor: '#FFFFFF',
      shouldPrintBackgrounds: true,
    });
    if (!pdfResult?.filePath) {
      throw new Error('Could not generate local PDF file.');
    }
    return pdfResult.filePath;
  },

  downloadPdf: async (
    id: number,
    quotationNo?: string,
    formData?: QuotationFormData,
  ): Promise<string> => {
    const fileName = `${quotationNo || `Quotation-${id}`}.pdf`;
    const baseName = fileName.replace(/\.pdf$/i, '');

    try {
      let targetData = formData;
      if (!targetData) {
        const res = await quotationApi.getById(id);
        const q = res?.data || res;
        if (q && (q.id || q.quotation_number)) {
          targetData = buildFormDataFromQuotation(q);
        }
      }

      if (targetData) {
        const { generatePDF } = require('react-native-html-to-pdf');
        const html = quotationApi.generateHtmlSheet(targetData);
        const pdfResult = await generatePDF({
          html,
          fileName: baseName,
          directory: 'Documents',
          width: 595,
          height: 842,
          paddingTop: 18,
          paddingBottom: 18,
          paddingLeft: 28,
          paddingRight: 28,
          bgColor: '#FFFFFF',
          shouldPrintBackgrounds: true,
        });
        if (pdfResult?.filePath) {
          return await saveLocalFileAndNotify(
            pdfResult.filePath,
            fileName,
            'application/pdf',
            'Quotation PDF downloaded. Tap to open.',
          );
        }
      }
    } catch (localErr) {
      console.log('Local PDF generation fallback to server PDF:', localErr);
    }

    const token = getAuthToken();
    const baseUrl = getApiBaseUrl();
    const downloadUrl = `${baseUrl}/quotations/${id}/pdf`;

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

    const formatPlainNum = (val: number | string) => {
      const num = typeof val === 'number' ? val : parseAmount(val);
      return num.toLocaleString('en-IN');
    };

    const formatInr = (val: number | string) => {
      const num = typeof val === 'number' ? val : parseAmount(val);
      return '₹ ' + num.toLocaleString('en-IN') + '/-';
    };

    const b = data.breakdown;
    const daMarkUri = DA_MARK_DATA_URI;
    const daWordmarkUri = DA_WORDMARK_DATA_URI;
    const daWatermarkUri = DA_MARK_DATA_URI;

    const formatDisplayDate = (raw?: string) => {
      const s = String(raw || '').trim();
      const isoMatch = s.match(/^(\d{4})-(\d{2})-(\d{2})/);
      if (isoMatch) return `${isoMatch[3]}/${isoMatch[2]}/${isoMatch[1]}`;
      return s || new Date().toLocaleDateString('en-GB');
    };

    return `
      <!DOCTYPE html>
      <html>
      <head>
        <meta charset="utf-8">
        <meta name="viewport" content="width=device-width, initial-scale=1.0">
        <style>
          @page { size: A4 portrait; margin: 10mm 12mm; }
          * { box-sizing: border-box; margin: 0; padding: 0; font-family: "DejaVu Sans", -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Arial, sans-serif; }
          body { background: #fff; color: #1e293b; padding: 14px 22px; font-size: 11.5px; line-height: 1.4; }
          .sheet-wrap { position: relative; }
          .table-wrap { position: relative; margin-bottom: 16px; border: 1.5px solid #1e293b; border-radius: 8px; overflow: hidden; }
          .watermark { position: absolute; top: 52%; left: 50%; transform: translate(-50%, -50%); width: 390px; max-width: 82%; opacity: 0.14; pointer-events: none; z-index: 0; }
          .content-layer { position: relative; z-index: 1; }
          .header-wrap { padding-bottom: 8px; margin-bottom: 14px; }
          .header-top { display: flex; justify-content: space-between; align-items: center; }
          .logo-img { height: 58px; width: auto; object-fit: contain; }
          .wordmark-img { height: 58px; width: auto; object-fit: contain; }
          .logo-badge { background: #1e3a8a; color: #fff; font-weight: 800; font-size: 18px; padding: 8px 12px; border-radius: 6px; }
          .wordmark { text-align: right; }
          .wordmark-title { font-size: 18px; font-weight: 900; color: #b91c1c; letter-spacing: 0.6px; }
          .wordmark-sub { font-size: 10px; font-weight: 700; color: #475569; text-transform: uppercase; letter-spacing: 0.5px; }
          .office-info { text-align: center; margin-top: 4px; font-size: 10px; color: #334155; line-height: 1.45; }
          .meta-row { display: flex; justify-content: space-between; align-items: center; margin-bottom: 14px; font-size: 11.5px; gap: 8px; }
          .client-box { flex: 1.2; font-weight: 700; color: #0f172a; text-align: left; }
          .client-name { color: #2563eb; text-transform: uppercase; }
          .quote-center { flex: 0.9; text-align: center; }
          .quote-tag { display: inline-block; border: 1.5px solid #1e293b; color: #b91c1c; padding: 4px 18px; font-weight: 800; font-size: 12px; letter-spacing: 1px; border-radius: 5px; }
          .date-box { flex: 1.2; font-weight: 700; text-align: right; color: #0f172a; }
          .table-box { position: relative; z-index: 1; width: 100%; border-collapse: collapse; background: transparent; }
          .table-box td, .table-box th { border: 1px solid #64748b; padding: 6px 12px; font-size: 11.5px; background: transparent; }
          .table-box tr:first-child th { border-top: none; }
          .table-box tr:last-child td { border-bottom: none; }
          .table-box td:first-child, .table-box th:first-child { border-left: none; }
          .table-box td:last-child, .table-box th:last-child { border-right: none; }
          .table-box th { background: rgba(148, 163, 184, 0.78); font-weight: 800; color: #0f172a; }
          .col-label { font-weight: 700; color: #0f172a; width: 50%; text-transform: uppercase; text-align: left; }
          .col-value { font-weight: 700; text-align: center; color: #0f172a; }
          .highlight-row td { background: rgba(254, 243, 199, 0.75); font-weight: 800; font-size: 13px; color: #b91c1c; }
          .note-cell { background: rgba(255, 247, 237, 0.75); text-align: center; font-weight: 800; color: #b91c1c; padding: 8px 12px !important; }
          .terms-box { border: 1px solid #cbd5e1; border-radius: 8px; padding: 10px 14px; margin-bottom: 14px; background: #fff; }
          .terms-title { font-weight: 700; font-size: 11.5px; color: #0f172a; margin-bottom: 4px; }
          .terms-list { padding-left: 16px; font-size: 10.5px; color: #334155; line-height: 1.45; }
          .term-red { font-weight: 700; color: #b91c1c; }
          .footer-section { display: flex; justify-content: space-between; align-items: flex-end; padding-bottom: 10px; font-size: 11.5px; }
          .exec-info { color: #334155; }
          .exec-info strong { color: #2563eb; }
          .signatory { text-align: right; color: #0f172a; font-weight: 700; }
          .signatory-sub { font-size: 10px; color: #64748b; font-weight: normal; margin-top: 2px; }
          .branches-box { padding-top: 8px; border-top: 1px solid #cbd5e1; text-align: center; font-size: 10.5px; color: #334155; }
          .branches-title { font-weight: 800; color: #b91c1c; }
          .branches-list { font-weight: 700; color: #1e293b; margin: 2px 0 5px; letter-spacing: 0.4px; }
          .social-row { display: flex; justify-content: center; align-items: center; gap: 14px; font-weight: 600; color: #0f172a; }
          .social-item { display: inline-flex; align-items: center; gap: 4px; }
        </style>
      </head>
      <body>
        <div class="sheet-wrap">
          <div class="content-layer">
            <div class="header-wrap">
              <div class="header-top">
                <div>
                  ${daMarkUri ? `<img class="logo-img" src="${daMarkUri}" alt="DA" />` : `<div class="logo-badge">DA</div>`}
                </div>
                <div>
                  ${
                    daWordmarkUri
                      ? `<img class="wordmark-img" src="${daWordmarkUri}" alt="DEFENCE AUTOLINK" />`
                      : `<div class="wordmark"><div class="wordmark-title">DEFENCE AUTOLINK</div><div class="wordmark-sub">CSD Multi Brand Car Dealer</div></div>`
                  }
                </div>
              </div>
              <div class="office-info">
                <div><strong>Head Office :</strong> D/601, 6th Floor, SG Business Hub, Nr. Gota Flyover, S. G. Highway, Gota, Ahmedabad-380060.</div>
                <div><strong>E-mail :</strong> defenceautolink@gmail.com</div>
              </div>
            </div>

        <div class="meta-row">
          <div class="client-box">
            ${data.clientName ? `<div>CLIENT: <span class="client-name">${data.clientName}</span></div>` : ''}
            ${data.clientMobile ? `<div>MOBILE: <span>${data.clientMobile}</span></div>` : ''}
          </div>
          <div class="quote-center"><span class="quote-tag">QUOTATION</span></div>
          <div class="date-box">DATE : ${formatDisplayDate(data.quotationDate)}</div>
        </div>

        <div class="table-wrap">
          ${daWatermarkUri ? `<img class="watermark" src="${daWatermarkUri}" alt="" />` : ''}
          <table class="table-box">
          <thead>
            <tr>
              <th style="text-align: left;">CAR: ${String(data.sheetCarTitle || data.brandName || '-').toUpperCase()}</th>
              <th style="text-align: center;">MODEL: ${String(data.sheetModelTitle || data.variantName || '-').toUpperCase()}</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <td class="col-label">CSD PRICE</td>
              <td class="col-value">${formatPlainNum(b.csdPrice)}</td>
            </tr>
            ${(() => {
              const selectedRow =
                data.selectedRtoType === 'bh_rto'
                  ? { label: 'BH RTO', val: b.bhRto }
                  : data.selectedRtoType === 'crtm'
                    ? { label: 'CRTM', val: b.crtm }
                    : data.selectedRtoType === 'gujarat_rto'
                      ? { label: 'GUJARAT RTO', val: b.gjRto }
                      : parseAmount(b.bhRto) > 0 && parseAmount(b.gjRto) <= 0
                        ? { label: 'BH RTO', val: b.bhRto }
                        : parseAmount(b.crtm) > 0 && parseAmount(b.gjRto) <= 0
                          ? { label: 'CRTM', val: b.crtm }
                          : { label: 'GUJARAT RTO', val: b.gjRto };
              return `
            <tr>
              <td class="col-label">${selectedRow.label}</td>
              <td class="col-value">${formatPlainNum(selectedRow.val)}</td>
            </tr>`;
            })()}
            <tr>
              <td class="col-label">INSURANCE</td>
              <td class="col-value">${formatPlainNum(b.insurance)}</td>
            </tr>
            <tr>
              <td class="col-label">ACCESSORIES</td>
              <td class="col-value">${formatPlainNum(b.accessories)}</td>
            </tr>
            <tr>
              <td class="col-label">AMC</td>
              <td class="col-value">${formatPlainNum(b.amc)}</td>
            </tr>
            <tr>
              <td class="col-label">MS REWARDS</td>
              <td class="col-value">${formatPlainNum(b.msReward)}</td>
            </tr>
            <tr>
              <td class="col-label">SERVICE CHARGE</td>
              <td class="col-value">${formatPlainNum(b.serviceCharge)}</td>
            </tr>
            <tr>
              <td class="col-label">MODEL DIFFERENCE</td>
              <td class="col-value">${formatPlainNum(b.modelDifference)}</td>
            </tr>
            <tr>
              <td class="col-label">TRANSPORTATION</td>
              <td class="col-value">${formatPlainNum(b.transportation)}</td>
            </tr>
            <tr class="highlight-row">
              <td class="col-label" style="color: #b91c1c;">ON ROAD</td>
              <td class="col-value" style="color: #b91c1c; font-size: 15px;">${formatInr(data.grandTotal)}</td>
            </tr>
            <tr>
              <td colspan="2" class="note-cell">
                <div>Price applicable at the time of delivery</div>
                <div style="font-size: 10.5px; color: #991b1b; margin-top: 2px;">Note : This Quotation is not valid for Bank Loan Purpose</div>
              </td>
            </tr>
          </tbody>
        </table>
        </div>

        <div class="terms-box">
          <div class="terms-title">Terms &amp; Conditions:</div>
          <ol class="terms-list">
            <li>Insurance &amp; Registration charge may change at the time of delivery in case price change of car.</li>
            <li>Bank loan Quotation and Availability Certificate only issue after booking of car.</li>
            <li>Manufacturer reserves right to change model, colour, cosmetic parts w/o any prior notice.</li>
            <li>No interest will be paid on the deposit amount.</li>
            <li>Price will be applicable at the time of delivery.</li>
            <li>Subject to Ahmedabad Jurisdiction only.</li>
            <li class="term-red">Municipal tax will be extra if applicable in your city.</li>
          </ol>
        </div>

        <div class="footer-section">
          <div class="exec-info">
            <div>Executive: <strong>${data.executiveName || '-'}</strong></div>
            ${data.executivePhone ? `<div>Contact: +91 ${String(data.executivePhone).replace(/^\\+?91\\s*/, '')}</div>` : ''}
          </div>
          <div class="signatory">
            <div>For DEFENCE AUTOLINK</div>
            <div class="signatory-sub">This document does not require a physical signature.</div>
          </div>
        </div>

        <div class="branches-box">
          <div class="branches-title">: Branches :</div>
          <div class="branches-list">AHMEDABAD | GANDHINAGAR | DHRANGADHRA | VADODARA | BHAVNAGAR</div>
          <div class="social-row">
            <span class="social-item">
              <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="#0284c7" stroke-width="2"><circle cx="12" cy="12" r="10"/><line x1="2" y1="12" x2="22" y2="12"/><path d="M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z"/></svg>
              <span>Website : www.defenceautolink.com</span>
            </span>
            <span class="social-item">
              <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="#e11d48" stroke-width="2"><rect x="2" y="2" width="20" height="20" rx="5" ry="5"/><path d="M16 11.37A4 4 0 1 1 12.63 8 4 4 0 0 1 16 11.37z"/><line x1="17.5" y1="6.5" x2="17.51" y2="6.5"/></svg>
              <span>defenceautolink</span>
            </span>
          </div>
        </div>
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
    q?.creator?.name ||
    q?.user?.name ||
    q?.created_by_name ||
    q?.lead?.assigned_user?.name ||
    leadFallback?.assigned_user_name ||
    'Admin User';

  const executivePhone =
    q?.executive_phone ||
    q?.creator?.phone ||
    q?.creator?.mobile ||
    q?.user?.phone ||
    q?.user?.mobile ||
    q?.lead?.assigned_user?.phone ||
    q?.lead?.assigned_user?.mobile ||
    (leadFallback as any)?.assigned_user_phone ||
    '';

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

  const parseNum = (v: any) => {
    const n = parseFloat(String(v || 0).replace(/[^0-9.-]+/g, ''));
    return isNaN(n) ? 0 : n;
  };

  const bhRtoRaw =
    getVal(['bh series', 'bh rto', 'bh_rto', 'bh']) || String(q?.bh_rto || '');
  const crtmRaw = getVal(['crtm']) || String(q?.crtm || '');
  const gjRtoRaw =
    getVal(['gujarat', 'gj rto', 'gj_rto', 'rto & registration']) ||
    String(q?.gj_rto || '');

  const bhNum = parseNum(bhRtoRaw);
  const crtmNum = parseNum(crtmRaw);
  const gjNum = parseNum(gjRtoRaw);

  const rawRtoType = String(q?.rto_type || q?.selected_rto_type || '').toLowerCase();
  const selectedRtoType: 'gujarat_rto' | 'bh_rto' | 'crtm' =
    rawRtoType === 'bh_rto' || (bhNum > 0 && gjNum <= 0)
      ? 'bh_rto'
      : rawRtoType === 'crtm' || (crtmNum > 0 && gjNum <= 0)
        ? 'crtm'
        : 'gujarat_rto';

  const gjRtoVal =
    selectedRtoType === 'gujarat_rto'
      ? (gjNum > 0 ? gjRtoRaw : String(q?.rto_charges || ''))
      : '0';
  const bhRtoVal = selectedRtoType === 'bh_rto' ? bhRtoRaw : '0';
  const crtmVal = selectedRtoType === 'crtm' ? crtmRaw : '0';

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
    selectedRtoType,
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
