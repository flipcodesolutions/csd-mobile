import React from 'react';
import {
  Image,
  Linking,
  Modal,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Download, Globe, MessageCircle, X } from 'lucide-react-native';
import Svg, { Circle, Rect } from 'react-native-svg';
import { QuotationFormData } from '../types';
import { useTheme } from '../../../core/theme/ThemeContext';
import { showSuccessToast, showErrorToast } from '../../../core/utils/toast';
import { extractApiErrorMessage } from '../../../core/utils/followUpOptions';
import { openWhatsAppChat, sharePdfToWhatsApp } from '../../../core/utils/whatsapp';
import { quotationService } from '../quotationService';

interface QuotationSheetViewProps {
  visible: boolean;
  data: QuotationFormData;
  quotationId?: number;
  quotationNo?: string;
  onClose: () => void;
  onOpenEmail?: () => void;
}

export const QuotationSheetView: React.FC<QuotationSheetViewProps> = ({
  visible,
  data,
  quotationId,
  quotationNo,
  onClose,
  onOpenEmail,
}) => {
  const { isDark } = useTheme();
  const insets = useSafeAreaInsets();
  const [downloadFeedback, setDownloadFeedback] = React.useState<{
    type: 'success' | 'error';
    message: string;
  } | null>(null);

  const parseAmount = (val: string | number) => {
    const num = parseFloat(String(val || 0).replace(/[^0-9.-]+/g, ''));
    return isNaN(num) ? 0 : num;
  };

  const formatInr = (val: number | string) => {
    const num = typeof val === 'number' ? val : parseAmount(val);
    return '₹ ' + num.toLocaleString('en-IN') + '/-';
  };

  const formatRowVal = (val: number | string | undefined | null) => {
    if (val === undefined || val === null || val === '') return '0';
    const str = String(val).trim();
    if (str === '-' || str === 'N.A') return '0';
    const num = parseFloat(str.replace(/[^0-9.-]+/g, ''));
    if (isNaN(num) || num <= 0) return '0';
    return num.toLocaleString('en-IN');
  };

  const formatDisplayDate = (d?: string) => {
    if (!d) {
      const now = new Date();
      return `${String(now.getDate()).padStart(2, '0')}/${String(now.getMonth() + 1).padStart(2, '0')}/${now.getFullYear()}`;
    }
    const raw = String(d).trim().split('T')[0];
    if (/^\d{4}-\d{2}-\d{2}$/.test(raw)) {
      const [y, m, day] = raw.split('-');
      return `${day}/${m}/${y}`;
    }
    if (/^\d{2}\.\d{2}\.\d{2,4}$/.test(raw)) {
      const [day, m, y] = raw.split('.');
      return `${day}/${m}/${y.length === 2 ? `20${y}` : y}`;
    }
    if (/^\d{2}-\d{2}-\d{2,4}$/.test(raw)) {
      const [day, m, y] = raw.split('-');
      return `${day}/${m}/${y.length === 2 ? `20${y}` : y}`;
    }
    return raw;
  };

  const displayDate = formatDisplayDate(data.quotationDate);

  const b = data.breakdown;

  const handleDownload = async () => {
    if (!quotationId) {
      setDownloadFeedback({
        type: 'success',
        message: 'Save this quotation first to generate the official server PDF.',
      });
      return;
    }
    try {
      setDownloadFeedback(null);
      const path = await quotationService.downloadPdf(quotationId, quotationNo, data);
      setDownloadFeedback({
        type: 'success',
        message: `PDF downloaded! Check notification or Downloads/CSD (${path.split('/').pop() || 'Quotation.pdf'}).`,
      });
    } catch (err: any) {
      setDownloadFeedback({
        type: 'error',
        message: extractApiErrorMessage(err, 'Could not download PDF.'),
      });
    }
  };

  return (
    <Modal visible={visible} animationType="slide" transparent={false} onRequestClose={onClose}>
      <View
        style={[
          styles.container,
          {
            backgroundColor: isDark ? '#0B0F19' : '#F1F5F9',
            paddingTop: insets.top,
          },
        ]}
      >
        {/* Top App Bar with Close */}
        <View style={[styles.topBar, { backgroundColor: isDark ? '#1E293B' : '#FFFFFF' }]}>
          <View style={styles.topBarLeft}>
            <Text style={[styles.topBarTitle, { color: isDark ? '#FFFFFF' : '#0F172A' }]}>
              Official Vehicle Quotation
            </Text>
            <Text style={styles.topBarSub}>
              {quotationNo ? quotationNo : 'Print / Preview Sheet'}
            </Text>
          </View>
          <TouchableOpacity onPress={onClose} style={styles.closeBtn} activeOpacity={0.7}>
            <X size={22} color={isDark ? '#CBD5E1' : '#475569'} />
          </TouchableOpacity>
        </View>

        {downloadFeedback && (
          <View
            style={{
              marginHorizontal: 14,
              marginTop: 8,
              paddingHorizontal: 12,
              paddingVertical: 10,
              borderRadius: 10,
              borderWidth: 1,
              backgroundColor:
                downloadFeedback.type === 'error' ? '#FEF2F2' : '#ECFDF5',
              borderColor:
                downloadFeedback.type === 'error' ? '#FCA5A5' : '#6EE7B7',
              flexDirection: 'row',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: 8,
            }}
          >
            <Text
              style={{
                flex: 1,
                fontSize: 12,
                fontWeight: '600',
                color: downloadFeedback.type === 'error' ? '#991B1B' : '#065F46',
              }}
            >
              {downloadFeedback.message}
            </Text>
            <TouchableOpacity onPress={() => setDownloadFeedback(null)}>
              <X
                size={15}
                color={downloadFeedback.type === 'error' ? '#991B1B' : '#065F46'}
              />
            </TouchableOpacity>
          </View>
        )}

        {/* Scrollable Official Paper Sheet (Screenshot 3 Design) */}
        <ScrollView
          contentContainerStyle={[
            styles.scrollContent,
            { paddingBottom: insets.bottom + 90 },
          ]}
          showsVerticalScrollIndicator={true}
        >
          <View style={styles.sheetPaper}>
            {/* Background Logo Watermark */}
            <Image
              source={require('../../../../assets/da-mark.png')}
              style={styles.watermarkImage}
              resizeMode="contain"
            />

            <View style={{ zIndex: 2 }}>
              {/* Official Letterhead Header */}
              <View style={styles.sheetHeader}>
                <View style={styles.logoTopRow}>
                  <View style={styles.logoLeftCol}>
                    <Image
                      source={require('../../../../assets/da-mark.png')}
                      style={styles.daMarkImage}
                      resizeMode="contain"
                    />
                  </View>
                  <View style={styles.logoRightCol}>
                    <Image
                      source={require('../../../../assets/da-wordmark.png')}
                      style={styles.daWordmarkImage}
                      resizeMode="contain"
                    />
                  </View>
                </View>

                <View style={styles.officeBlock}>
                  <Text style={styles.officeText}>
                    <Text style={{ fontWeight: '800' }}>Head Office : </Text>
                    D/601, 6th Floor, SG Business Hub, Nr. Gota Flyover, S. G. Highway, Gota, Ahmedabad-380060.
                  </Text>
                  <Text style={styles.officeText}>
                    <Text style={{ fontWeight: '800' }}>E-mail : </Text>
                    defenceautolink@gmail.com
                  </Text>
                </View>
              </View>

              {/* Client + Mobile (Left), QUOTATION Badge (Center) & Date (Right) */}
              <View style={styles.metaRow}>
                <View style={styles.metaLeftCol}>
                  <Text style={styles.clientText}>
                    CLIENT:{' '}
                    <Text style={styles.clientNameText}>
                      {(data.clientName || 'CUSTOMER').toUpperCase()}
                    </Text>
                  </Text>
                  {!!data.clientMobile?.trim() && (
                    <Text style={styles.clientPhoneText}>
                      MOBILE: <Text style={{ fontWeight: '700' }}>{data.clientMobile.trim()}</Text>
                    </Text>
                  )}
                </View>
                <View style={styles.quotationBadge}>
                  <Text style={styles.quotationBadgeText}>QUOTATION</Text>
                </View>
                <View style={styles.metaRightCol}>
                  <Text style={styles.dateText}>DATE : {displayDate}</Text>
                </View>
              </View>

              {/* Main Itemized Breakdown Table */}
              <View style={styles.table}>
                {/* Row 1: Car & Model */}
                <View style={styles.tableRow}>
                  <View style={[styles.cell, styles.colLeft, styles.headerCell]}>
                    <Text style={styles.cellLabel}>CAR: {data.sheetCarTitle || data.brandName || '-'}</Text>
                  </View>
                  <View style={[styles.cell, styles.colRight, styles.headerCell]}>
                    <Text style={styles.cellLabel}>MODEL: {data.sheetModelTitle || data.variantName || '-'}</Text>
                  </View>
                </View>

                {/* Row 2: CSD Price */}
                <View style={styles.tableRow}>
                  <View style={[styles.cell, styles.colLeft]}>
                    <Text style={styles.rowLabel}>CSD PRICE</Text>
                  </View>
                  <View style={[styles.cell, styles.colRight]}>
                    <Text style={styles.rowValue}>{formatRowVal(b.csdPrice)}</Text>
                  </View>
                </View>

                {/* SELECTED RTO / CRTM ROW */}
                {(() => {
                  const selectedRow =
                    data.selectedRtoType === 'bh_rto'
                      ? { label: 'BH RTO', value: b.bhRto }
                      : data.selectedRtoType === 'crtm'
                        ? { label: 'CRTM', value: b.crtm }
                        : data.selectedRtoType === 'gujarat_rto'
                          ? { label: 'GUJARAT RTO', value: b.gjRto }
                          : parseAmount(b.bhRto) > 0 && parseAmount(b.gjRto) <= 0
                            ? { label: 'BH RTO', value: b.bhRto }
                            : parseAmount(b.crtm) > 0 && parseAmount(b.gjRto) <= 0
                              ? { label: 'CRTM', value: b.crtm }
                              : { label: 'GUJARAT RTO', value: b.gjRto };
                  return (
                    <View key={selectedRow.label} style={styles.tableRow}>
                      <View style={[styles.cell, styles.colLeft]}>
                        <Text style={styles.rowLabel}>{selectedRow.label}</Text>
                      </View>
                      <View style={[styles.cell, styles.colRight]}>
                        <Text style={styles.rowValue}>{formatRowVal(selectedRow.value)}</Text>
                      </View>
                    </View>
                  );
                })()}

                {/* Row 6: Insurance */}
                <View style={styles.tableRow}>
                  <View style={[styles.cell, styles.colLeft]}>
                    <Text style={styles.rowLabel}>INSURANCE</Text>
                  </View>
                  <View style={[styles.cell, styles.colRight]}>
                    <Text style={styles.rowValue}>{formatRowVal(b.insurance)}</Text>
                  </View>
                </View>

                {/* Row 7: Accessories */}
                <View style={styles.tableRow}>
                  <View style={[styles.cell, styles.colLeft]}>
                    <Text style={styles.rowLabel}>ACCESSORIES</Text>
                  </View>
                  <View style={[styles.cell, styles.colRight]}>
                    <Text style={styles.rowValue}>{formatRowVal(b.accessories)}</Text>
                  </View>
                </View>

                {/* Row 8: AMC */}
                <View style={styles.tableRow}>
                  <View style={[styles.cell, styles.colLeft]}>
                    <Text style={styles.rowLabel}>AMC</Text>
                  </View>
                  <View style={[styles.cell, styles.colRight]}>
                    <Text style={styles.rowValue}>{formatRowVal(b.amc)}</Text>
                  </View>
                </View>

                {/* Row 9: MS Rewards */}
                <View style={styles.tableRow}>
                  <View style={[styles.cell, styles.colLeft]}>
                    <Text style={styles.rowLabel}>MS REWARDS</Text>
                  </View>
                  <View style={[styles.cell, styles.colRight]}>
                    <Text style={styles.rowValue}>{formatRowVal(b.msReward)}</Text>
                  </View>
                </View>

                {/* Row 10: Service Charge */}
                <View style={styles.tableRow}>
                  <View style={[styles.cell, styles.colLeft]}>
                    <Text style={styles.rowLabel}>SERVICE CHARGE</Text>
                  </View>
                  <View style={[styles.cell, styles.colRight]}>
                    <Text style={styles.rowValue}>{formatRowVal(b.serviceCharge)}</Text>
                  </View>
                </View>

                {/* Row 11: Model Difference */}
                <View style={styles.tableRow}>
                  <View style={[styles.cell, styles.colLeft]}>
                    <Text style={styles.rowLabel}>MODEL DIFFERENCE</Text>
                  </View>
                  <View style={[styles.cell, styles.colRight]}>
                    <Text style={styles.rowValue}>{formatRowVal(b.modelDifference)}</Text>
                  </View>
                </View>

                {/* Row 12: Transportation */}
                <View style={styles.tableRow}>
                  <View style={[styles.cell, styles.colLeft]}>
                    <Text style={styles.rowLabel}>TRANSPORTATION</Text>
                  </View>
                  <View style={[styles.cell, styles.colRight]}>
                    <Text style={styles.rowValue}>{formatRowVal(b.transportation)}</Text>
                  </View>
                </View>

                {/* Row 13: ON ROAD */}
                <View style={[styles.tableRow, styles.grandTotalRow]}>
                  <View style={[styles.cell, styles.colLeft, styles.grandTotalCell]}>
                    <Text style={styles.grandTotalLabel}>ON ROAD</Text>
                  </View>
                  <View style={[styles.cell, styles.colRight, styles.grandTotalCell]}>
                    <Text style={styles.grandTotalValue}>{formatInr(data.grandTotal)}</Text>
                  </View>
                </View>

                {/* Delivery Price Note Row */}
                <View style={[styles.tableRow, styles.deliveryNoticeRow, { flexDirection: 'column' }]}>
                  <Text style={styles.deliveryNoticeText}>
                    Price applicable at the time of delivery
                  </Text>
                  <Text style={[styles.deliveryNoticeText, { fontSize: 10.5, color: '#991B1B', marginTop: 2 }]}>
                    Note : This Quotation is not valid for Bank Loan Purpose
                  </Text>
                </View>
              </View>

              {/* Terms & Conditions */}
              <View style={styles.termsBox}>
                <Text style={styles.termsHeading}>Terms &amp; Conditions:</Text>
                <Text style={styles.termItem}>1. Insurance &amp; Registration charge may change at the time of delivery in case price change of car.</Text>
                <Text style={styles.termItem}>2. Bank loan Quotation and Availability Certificate only issue after booking of car.</Text>
                <Text style={styles.termItem}>3. Manufacturer reserves right to change model, colour, cosmetic parts w/o any prior notice.</Text>
                <Text style={styles.termItem}>4. No interest will be paid on the deposit amount.</Text>
                <Text style={styles.termItem}>5. Price will be applicable at the time of delivery.</Text>
                <Text style={styles.termItem}>6. Subject to Ahmedabad Jurisdiction only.</Text>
                <Text style={[styles.termItem, styles.termHighlight]}>
                  7. Municipal tax will be extra if applicable in your city.
                </Text>
              </View>

              {/* Footer: Executive & Authorized Signatory */}
              <View style={styles.sheetFooter}>
                <View style={styles.execSection}>
                  <Text style={styles.execLine}>
                    {data.executiveRoleLabel || 'Executive'}:{' '}
                    <Text style={styles.execName}>{data.executiveName || 'Admin User'}</Text>
                  </Text>
                  {data.executivePhone ? (
                    <Text style={styles.execContact}>
                      Contact: <Text style={{ color: '#0F172A', fontWeight: '600' }}>{`+91 ${String(data.executivePhone).replace(/^\+?91\s*/, '')}`}</Text>
                    </Text>
                  ) : null}
                </View>

                <View style={styles.signatorySection}>
                  <Text style={styles.signatoryCompany}>For DEFENCE AUTOLINK</Text>
                  <Text style={styles.signatorySub}>
                    This document does not require a physical signature.
                  </Text>
                </View>
              </View>

              {/* Official Letterhead Branches & Social Footer */}
              <View style={styles.branchesFooter}>
                <Text style={styles.branchesLabel}>: Branches :</Text>
                <Text style={styles.branchesList}>
                  AHMEDABAD | GANDHINAGAR | DHRANGADHRA | VADODARA | BHAVNAGAR
                </Text>
                <View style={styles.socialRow}>
                  <TouchableOpacity
                    style={styles.socialLink}
                    onPress={() => Linking.openURL('https://www.defenceautolink.com').catch(() => { })}
                    activeOpacity={0.7}
                  >
                    <Globe size={13} color="#0284C7" />
                    <Text style={styles.socialLinkText}>Website : www.defenceautolink.com</Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    style={styles.socialLink}
                    onPress={() => Linking.openURL('https://instagram.com/defenceautolink').catch(() => { })}
                    activeOpacity={0.7}
                  >
                    <Svg width={13} height={13} viewBox="0 0 24 24" fill="none">
                      <Rect
                        x={2}
                        y={2}
                        width={20}
                        height={20}
                        rx={5}
                        ry={5}
                        stroke="#E1306C"
                        strokeWidth={2.2}
                      />
                      <Circle
                        cx={12}
                        cy={12}
                        r={4.5}
                        stroke="#E1306C"
                        strokeWidth={2.2}
                      />
                      <Circle cx={17.5} cy={6.5} r={1.25} fill="#E1306C" />
                    </Svg>
                    <Text style={styles.socialLinkText}>defenceautolink</Text>
                  </TouchableOpacity>
                </View>
              </View>
            </View>
          </View>
        </ScrollView>

        {/* Task 4: ONLY 2 Buttons at Bottom: Download PDF & Send Email */}
        <View
          style={[
            styles.bottomActions,
            {
              backgroundColor: isDark ? '#1E293B' : '#FFFFFF',
              paddingBottom: Math.max(insets.bottom, 12),
            },
          ]}
        >
          <TouchableOpacity
            style={[styles.actionBtn, styles.downloadBtn]}
            onPress={handleDownload}
            activeOpacity={0.8}
          >
            <Download size={18} color="#FFFFFF" />
            <Text style={styles.actionBtnText}>Download PDF</Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={[styles.actionBtn, styles.emailBtn]}
            onPress={async () => {
              const phone = data.clientMobile || '';
              const vehicleStr =
                data.sheetCarTitle ||
                `${data.brandName || ''} ${data.modelName || ''} ${data.variantName || ''}`.trim();
              const msg = `Hello ${data.clientName || 'Sir/Madam'},\nHere is your vehicle quotation${quotationNo ? ` (${quotationNo})` : ''
                } for ${vehicleStr}.\nOn-Road Price: ₹${Math.round(
                  Number(data.grandTotal || 0),
                ).toLocaleString('en-IN')}\n- Defence Autolink`;
              try {
                const pdfPath = await quotationService.generateLocalPdfPath(
                  quotationId,
                  quotationNo,
                  data,
                );
                await sharePdfToWhatsApp(pdfPath, phone, msg);
              } catch {
                if (phone.trim()) {
                  openWhatsAppChat(phone, msg);
                } else {
                  showErrorToast('WhatsApp', 'Could not generate PDF for WhatsApp.');
                }
              }
            }}
            activeOpacity={0.8}
          >
            <MessageCircle size={18} color="#FFFFFF" />
            <Text style={styles.actionBtnText}>WhatsApp</Text>
          </TouchableOpacity>
        </View>
      </View>
    </Modal>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: '#CBD5E1',
    elevation: 2,
  },
  topBarLeft: {
    flex: 1,
  },
  topBarTitle: {
    fontSize: 16,
    fontWeight: '800',
  },
  topBarSub: {
    fontSize: 12,
    color: '#64748B',
    marginTop: 2,
  },
  closeBtn: {
    padding: 6,
    borderRadius: 8,
  },
  scrollContent: {
    padding: 12,
  },
  sheetPaper: {
    backgroundColor: '#FFFFFF',
    borderRadius: 8,
    padding: 16,
    shadowColor: '#000',
    shadowOpacity: 0.1,
    shadowRadius: 10,
    elevation: 3,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    position: 'relative',
    overflow: 'hidden',
  },
  watermarkImage: {
    position: 'absolute',
    top: '36%',
    alignSelf: 'center',
    width: 240,
    height: 240,
    opacity: 0.14,
    zIndex: 1,
  },
  sheetHeader: {
    marginBottom: 12,
    paddingBottom: 10,
    borderBottomWidth: 1.5,
    borderBottomColor: '#475569',
  },
  logoTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  logoLeftCol: {
    width: '34%',
    alignItems: 'flex-start',
  },
  daMarkImage: {
    width: '100%',
    height: 54,
  },
  logoRightCol: {
    width: '62%',
    alignItems: 'flex-end',
    justifyContent: 'center',
  },
  daWordmarkImage: {
    width: 160,
    height: 50,
    alignSelf: 'flex-end',
    marginRight: -4,
  },
  officeBlock: {
    marginTop: 8,
    alignItems: 'center',
  },
  officeText: {
    fontSize: 10,
    color: '#0F172A',
    textAlign: 'center',
    lineHeight: 14,
  },
  metaRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    marginBottom: 12,
    gap: 6,
  },
  metaLeftCol: {
    flex: 1.3,
    alignItems: 'flex-start',
  },
  metaRightCol: {
    flex: 1,
    alignItems: 'flex-end',
  },
  dateText: {
    fontSize: 11,
    fontWeight: '700',
    color: '#0F172A',
    textAlign: 'right',
  },
  quotationBadge: {
    borderWidth: 2,
    borderColor: '#0F172A',
    paddingHorizontal: 10,
    paddingVertical: 3,
  },
  quotationBadgeText: {
    fontSize: 11,
    fontWeight: '800',
    color: '#B91C1C',
    letterSpacing: 0.8,
  },
  clientText: {
    fontSize: 10.5,
    fontWeight: '700',
    color: '#0F172A',
  },
  clientNameText: {
    fontSize: 10.5,
    fontWeight: '800',
    color: '#0284C7',
  },
  clientPhoneText: {
    fontSize: 10,
    color: '#0F172A',
    marginTop: 2,
  },
  table: {
    borderWidth: 1.5,
    borderColor: '#334155',
    borderRadius: 4,
    overflow: 'hidden',
    marginBottom: 16,
  },
  tableRow: {
    flexDirection: 'row',
    borderBottomWidth: 1,
    borderBottomColor: '#64748B',
  },
  cell: {
    paddingVertical: 7,
    paddingHorizontal: 10,
    justifyContent: 'center',
  },
  colLeft: {
    flex: 1.2,
    borderRightWidth: 1,
    borderRightColor: '#64748B',
  },
  colRight: {
    flex: 1.4,
  },
  headerCell: {
    backgroundColor: 'rgba(148, 163, 184, 0.9)',
    paddingVertical: 9,
  },
  cellLabel: {
    fontSize: 12,
    fontWeight: '800',
    color: '#0F172A',
  },
  rowLabel: {
    fontSize: 11,
    fontWeight: '700',
    color: '#334155',
    textTransform: 'uppercase',
  },
  rowValue: {
    fontSize: 11,
    fontWeight: '600',
    color: '#0F172A',
  },
  grandTotalRow: {
    backgroundColor: 'rgba(254, 242, 242, 0.85)',
  },
  deliveryNoticeRow: {
    backgroundColor: 'rgba(255, 247, 237, 0.78)',
    borderBottomWidth: 0,
    justifyContent: 'center',
    alignItems: 'center',
    paddingVertical: 7,
  },
  deliveryNoticeText: {
    fontSize: 11,
    fontWeight: '700',
    color: '#0F172A',
    letterSpacing: 0.3,
  },
  termsBox: {
    borderWidth: 1,
    borderColor: '#CBD5E1',
    borderRadius: 6,
    padding: 10,
    marginBottom: 12,
    backgroundColor: 'transparent',
  },
  termsHeading: {
    fontSize: 11,
    fontWeight: '800',
    color: '#0F172A',
    marginBottom: 4,
  },
  termItem: {
    fontSize: 9.5,
    color: '#1E293B',
    lineHeight: 14,
  },
  termHighlight: {
    color: '#DC2626',
    fontWeight: '700',
  },
  branchesFooter: {
    marginTop: 12,
    paddingTop: 10,
    borderTopWidth: 1.5,
    borderTopColor: '#475569',
    alignItems: 'center',
  },
  branchesLabel: {
    fontSize: 10.5,
    fontWeight: '800',
    color: '#991B1B',
  },
  branchesList: {
    fontSize: 10,
    fontWeight: '600',
    color: '#0F172A',
    textAlign: 'center',
    marginTop: 2,
  },
  socialRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
    alignItems: 'center',
    gap: 14,
    marginTop: 6,
  },
  socialLink: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  socialLinkText: {
    fontSize: 10,
    fontWeight: '600',
    color: '#0F172A',
  },
  grandTotalCell: {
    paddingVertical: 10,
  },
  grandTotalLabel: {
    fontSize: 12,
    fontWeight: '900',
    color: '#B91C1C',
  },
  grandTotalValue: {
    fontSize: 14,
    fontWeight: '900',
    color: '#B91C1C',
  },
  sheetFooter: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-end',
    marginTop: 8,
  },
  execSection: {
    maxWidth: '58%',
  },
  execLine: {
    fontSize: 11,
    color: '#334155',
  },
  execName: {
    fontWeight: '700',
    color: '#0284C7',
  },
  execContact: {
    fontSize: 11,
    color: '#475569',
    marginTop: 2,
  },
  disclaimerText: {
    fontSize: 9,
    color: '#64748B',
    marginTop: 6,
    fontStyle: 'italic',
    lineHeight: 12,
  },
  signatorySection: {
    alignItems: 'flex-end',
    maxWidth: '40%',
  },
  signatoryCompany: {
    fontSize: 11,
    fontWeight: '800',
    color: '#0F172A',
    textAlign: 'right',
  },
  signatorySub: {
    fontSize: 9,
    color: '#64748B',
    textAlign: 'right',
    marginTop: 2,
  },
  bottomActions: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    flexDirection: 'row',
    padding: 12,
    gap: 10,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: '#CBD5E1',
    elevation: 8,
  },
  actionBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 12,
    borderRadius: 8,
  },
  downloadBtn: {
    backgroundColor: '#1E3A8A',
  },
  emailBtn: {
    backgroundColor: '#059669',
  },
  actionBtnText: {
    fontSize: 13,
    fontWeight: '700',
    color: '#FFFFFF',
  },
});
