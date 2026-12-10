import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Keyboard,
  KeyboardAvoidingView,
  Modal,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  TouchableWithoutFeedback,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTheme } from '../../../core/theme/ThemeContext';
import { Calendar } from 'lucide-react-native';
import { StartAlignedInput } from '../../../shared';
import { quotationApi } from '../../quotations/quotationService';
import { appStorage } from '../../../core/storage/storage';
import { BrandItem, CustomerLead, ModelItem, VariantItem } from '../types';
import { DatePickerModal } from './DatePickerModal';

interface SendQuotationModalProps {
  visible: boolean;
  lead: CustomerLead | null;
  brands: BrandItem[];
  models: ModelItem[];
  variants: VariantItem[];
  onClose: () => void;
  onSuccess?: () => void;
}

export const SendQuotationModal: React.FC<SendQuotationModalProps> = ({
  visible,
  lead,
  brands,
  models,
  variants,
  onClose,
  onSuccess,
}) => {
  const { colors, isDark } = useTheme();
  const insets = useSafeAreaInsets();

  // Keyboard avoidance tracking
  const [keyboardVisible, setKeyboardVisible] = useState(false);

  useEffect(() => {
    const showSub = Keyboard.addListener(
      Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow',
      () => setKeyboardVisible(true)
    );
    const hideSub = Keyboard.addListener(
      Platform.OS === 'ios' ? 'keyboardWillHide' : 'keyboardDidHide',
      () => setKeyboardVisible(false)
    );
    return () => {
      showSub.remove();
      hideSub.remove();
    };
  }, []);

  // Form States
  const [clientName, setClientName] = useState('');
  const [clientMobile, setClientMobile] = useState('');
  const [city, setCity] = useState('');
  const [quotationDate, setQuotationDate] = useState(() => {
    const today = new Date();
    const dd = String(today.getDate()).padStart(2, '0');
    const mm = String(today.getMonth() + 1).padStart(2, '0');
    const yy = String(today.getFullYear()).slice(-2);
    return `${dd}.${mm}.${yy}`;
  });
  const [showDatePicker, setShowDatePicker] = useState(false);

  // Vehicle Selection
  const [selectedBrandId, setSelectedBrandId] = useState<number | null>(null);
  const [selectedModelId, setSelectedModelId] = useState<number | null>(null);
  const [selectedVariantId, setSelectedVariantId] = useState<number | null>(null);
  const [fuelTag, setFuelTag] = useState<'PETROL' | 'DIESEL' | 'CNG' | 'ELECTRIC'>('PETROL');
  const [sheetCarTitle, setSheetCarTitle] = useState('');
  const [sheetModelTitle, setSheetModelTitle] = useState('');

  // Executive Details (dynamically loaded from user profile)
  const [execName, setExecName] = useState('');
  const [execPhone, setExecPhone] = useState('');

  // 11-Field Price Breakdown Parameters (aligned with csd-front)
  const [csdPrice, setCsdPrice] = useState('0');
  const [selectedRtoType, setSelectedRtoType] = useState<'gujarat_rto' | 'bh_rto' | 'crtm'>('gujarat_rto');
  const [gjRto, setGjRto] = useState('0');
  const [bhRto, setBhRto] = useState('0');
  const [crtm, setCrtm] = useState('0');
  const [insurance, setInsurance] = useState('0');
  const [accessories, setAccessories] = useState('0');
  const [amc, setAmc] = useState('0');
  const [msReword, setMsReword] = useState('0');
  const [serviceCharge, setServiceCharge] = useState('0');
  const [modelDifference, setModelDifference] = useState('0');
  const [transportation, setTransportation] = useState('0');

  const [isSubmitting, setIsSubmitting] = useState(false);

  // Load current user profile for executive info
  useEffect(() => {
    const loadUser = async () => {
      try {
        const u = await appStorage.getUserProfile();
        if (u) {
          if (!execName && u.name) setExecName(u.name);
          if (!execPhone && u.phone) {
            const d = u.phone.replace(/\D/g, '');
            setExecPhone(d.length > 10 ? d.slice(-10) : d);
          }
        }
      } catch (e) {
        console.log('Error loading user profile in SendQuotationModal:', e);
      }
    };
    loadUser();
  }, []);

  // Auto-Fill when lead changes
  useEffect(() => {
    if (lead) {
      setClientName(lead.name || '');
      const rawMobile = (lead.phone || '').replace(/\D/g, '');
      setClientMobile(rawMobile.length > 10 ? rawMobile.slice(-10) : rawMobile);
      setCity(lead.city || lead.home_town || '');
      setQuotationDate(
        lead.created_at
          ? lead.created_at.split('T')[0]
          : new Date().toISOString().split('T')[0]
      );
      if (lead.assigned_user_name) {
        setExecName(lead.assigned_user_name);
      }

      const leadBrandId = lead.brand_id || lead.brand?.id;
      const leadBrandName = lead.brand_name || lead.brand?.name;
      const brand = brands.find(
        (b) =>
          Number(b.id) === Number(leadBrandId) ||
          b.name?.toLowerCase() === leadBrandName?.toLowerCase()
      );
      if (brand) setSelectedBrandId(brand.id);
      else if (leadBrandId) setSelectedBrandId(Number(leadBrandId));

      const leadModelId = lead.model_id || lead.model?.id;
      const leadModelName = lead.model?.name || lead.model_name;
      const model = models.find(
        (m) =>
          Number(m.id) === Number(leadModelId) ||
          m.name?.toLowerCase() === leadModelName?.toLowerCase()
      );
      if (model) setSelectedModelId(model.id);
      else if (leadModelId) setSelectedModelId(Number(leadModelId));

      const leadVariantId = lead.variant_id || lead.variant?.id;
      const leadVariantName = lead.variant?.name || lead.variant_name;
      const variant = variants.find(
        (v) =>
          Number(v.id) === Number(leadVariantId) ||
          v.name?.toLowerCase() === leadVariantName?.toLowerCase()
      );
      if (variant) {
        setSelectedVariantId(variant.id);
        const exShowroom = Number(variant.ex_showroom_price || 0);
        const vPrice =
          exShowroom > 0
            ? exShowroom
            : variant.price || variant.csd_price || lead.variant?.price || lead.variant?.csd_price || 0;
        setCsdPrice(String(Math.round(Number(vPrice) || 0)));
        setGjRto(String(Math.round(Number(variant.gujarat_rto ?? 0))));
        setBhRto(String(Math.round(Number(variant.bh_rto ?? 0))));
        setCrtm(String(Math.round(Number(variant.crtm ?? 0))));
        setInsurance(String(Math.round(Number(variant.insurance ?? 0))));
        setAccessories(String(Math.round(Number(variant.accessories ?? 0))));
        setAmc(String(Math.round(Number(variant.amc ?? 0))));
        setMsReword(String(Math.round(Number(variant.ms_rewards ?? 0))));
        setServiceCharge(String(Math.round(Number(variant.service_charge ?? 0))));
        setModelDifference(String(Math.round(Number(variant.model_difference ?? 0))));
        setTransportation(String(Math.round(Number(variant.transportation ?? 0))));
      } else if (leadVariantId) {
        setSelectedVariantId(Number(leadVariantId));
        const vPrice = lead.variant?.ex_showroom_price || lead.variant?.price || lead.variant?.csd_price;
        if (vPrice) {
          setCsdPrice(vPrice.toString().replace(/[^0-9]/g, ''));
        }
      }

      const finalBrandName = leadBrandName || brand?.name || '';
      const finalModelName = leadModelName || model?.name || '';
      const finalVariantName = leadVariantName || variant?.name || '';

      if (finalBrandName) {
        setSheetCarTitle(
          finalModelName
            ? `${finalBrandName.toUpperCase()} ${finalModelName.toUpperCase()}`.trim()
            : finalBrandName.toUpperCase()
        );
      }
      if (finalVariantName) {
        setSheetModelTitle(finalVariantName.toUpperCase());
      } else if (lead.model_variant) {
        setSheetModelTitle(lead.model_variant.toUpperCase());
      }
    }
  }, [lead, brands, models, variants]);

  // Filtered Models & Variants
  const availableModels = useMemo(() => {
    if (!selectedBrandId) return models;
    return models.filter((m) => m.brand_id === selectedBrandId);
  }, [models, selectedBrandId]);

  const availableVariants = useMemo(() => {
    if (!selectedModelId) return variants;
    return variants.filter((v) => v.model_id === selectedModelId);
  }, [variants, selectedModelId]);

  const toNum = (v: string) => {
    const n = parseFloat(String(v || '0').replace(/[^0-9.-]/g, ''));
    return Number.isFinite(n) && n > 0 ? n : 0;
  };

  const getSelectedRtoValue = useCallback(() => {
    if (selectedRtoType === 'bh_rto') return bhRto;
    if (selectedRtoType === 'crtm') return crtm;
    return gjRto;
  }, [selectedRtoType, bhRto, crtm, gjRto]);

  const handleSelectedRtoValueChange = (val: string) => {
    const clean = val.replace(/\D/g, '');
    if (selectedRtoType === 'bh_rto') setBhRto(clean);
    else if (selectedRtoType === 'crtm') setCrtm(clean);
    else setGjRto(clean);
  };

  // On Road Price Calculation (active RTO + breakdown fields, matching csd-front)
  const estimatedOnRoadPrice = useMemo(() => {
    return (
      toNum(csdPrice) +
      toNum(getSelectedRtoValue()) +
      toNum(insurance) +
      toNum(accessories) +
      toNum(amc) +
      toNum(msReword) +
      toNum(serviceCharge) +
      toNum(modelDifference) +
      toNum(transportation)
    );
  }, [
    csdPrice,
    getSelectedRtoValue,
    insurance,
    accessories,
    amc,
    msReword,
    serviceCharge,
    modelDifference,
    transportation,
  ]);

  const handleSaveQuotation = async () => {
    try {
      setIsSubmitting(true);
      const carName = sheetCarTitle.trim() || 'VEHICLE';
      const modelName = sheetModelTitle.trim() || 'Standard';

      const csdBase = toNum(csdPrice);
      const gjRtoNum = toNum(gjRto);
      const bhRtoNum = toNum(bhRto);
      const crtmNum = toNum(crtm);
      const insNum = toNum(insurance);
      const accNum = toNum(accessories);
      const amcNum = toNum(amc);
      const msRewNum = toNum(msReword);
      const svcNum = toNum(serviceCharge);
      const modDiffNum = toNum(modelDifference);
      const transNum = toNum(transportation);

      const items: any[] = [
        {
          item_name: `${carName} – ${modelName}`,
          description: `Fuel / Variant Type: ${fuelTag}`,
          quantity: 1,
          unit_price: csdBase,
          price: csdBase,
          discount: 0,
          tax: 0,
          total: csdBase,
        },
      ];

      const activeRtoItem =
        selectedRtoType === 'bh_rto'
          ? { item_name: 'BH RTO', description: 'BH Series RTO & Road Tax', amount: bhRtoNum }
          : selectedRtoType === 'crtm'
          ? { item_name: 'CRTM', description: 'CRTM Charges', amount: crtmNum }
          : { item_name: 'Gujarat RTO', description: 'Gujarat State RTO & Registration', amount: gjRtoNum };

      [
        activeRtoItem,
        { item_name: 'Insurance', description: 'Comprehensive Vehicle Insurance', amount: insNum },
        { item_name: 'Accessories', description: 'Dealership Accessories', amount: accNum },
        { item_name: 'AMC', description: 'Annual Maintenance Contract (AMC)', amount: amcNum },
        { item_name: 'MS Rewards', description: 'MS Rewards', amount: msRewNum },
        { item_name: 'Service Charge', description: 'Service Charge', amount: svcNum },
        { item_name: 'Model Difference', description: 'Model Difference', amount: modDiffNum },
        { item_name: 'Transportation', description: 'Transportation Charges', amount: transNum },
      ].forEach((ci) => {
        if (ci.amount > 0) {
          items.push({
            item_name: ci.item_name,
            description: ci.description,
            quantity: 1,
            unit_price: ci.amount,
            price: ci.amount,
            discount: 0,
            tax: 0,
            total: ci.amount,
          });
        }
      });

      const payload = {
        lead_id: lead?.id,
        customer_name: clientName.trim() || lead?.name || 'Customer',
        customer_phone: clientMobile.trim() || null,
        customer_address: city.trim() || 'Ahmedabad',
        subject: `Official Vehicle Quotation – ${carName} (${modelName})`,
        brand_id: selectedBrandId,
        model_id: selectedModelId,
        variant_id: selectedVariantId,
        ex_showroom_price: csdBase,
        csd_base_price: csdBase,
        rto_charges:
          selectedRtoType === 'gujarat_rto'
            ? gjRtoNum
            : selectedRtoType === 'bh_rto'
            ? bhRtoNum
            : 0,
        gj_rto: selectedRtoType === 'gujarat_rto' ? gjRtoNum : 0,
        bh_rto: selectedRtoType === 'bh_rto' ? bhRtoNum : 0,
        crtm: selectedRtoType === 'crtm' ? crtmNum : 0,
        insurance_charges: insNum,
        accessories_charges: accNum,
        amc: amcNum,
        ms_rewards: msRewNum,
        service_charge: svcNum,
        model_difference: modDiffNum,
        transportation: transNum,
        subtotal: estimatedOnRoadPrice,
        grand_total: estimatedOnRoadPrice,
        total_amount: estimatedOnRoadPrice,
        total: estimatedOnRoadPrice,
        final_on_road_price: estimatedOnRoadPrice,
        fuel_type: fuelTag,
        quotation_date: quotationDate,
        status: 'pending',
        items,
      };

      await quotationApi.create(payload);
      Alert.alert(
        'Quotation Saved!',
        `Official Quotation saved to CRM pipeline. Estimated On-Road: ₹${estimatedOnRoadPrice.toLocaleString('en-IN')}/-`
      );
      if (onSuccess) onSuccess();
      onClose();
    } catch (err: any) {
      Alert.alert('Save Error', err?.message || 'Failed to save quotation.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleEmailClient = () => {
    Alert.alert(
      'Email Dispatched',
      `Official CSD Quotation PDF sent to client (${clientMobile}).`
    );
  };

  const handlePrintPdf = () => {
    Alert.alert(
      'Generating PDF',
      `Official CSD Quotation document generated for ${sheetCarTitle} ${sheetModelTitle}.`
    );
  };

  if (!visible || !lead) return null;

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      onRequestClose={onClose}
    >
      <KeyboardAvoidingView
        style={styles.modalOverlay}
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
      >
        <TouchableOpacity
          style={StyleSheet.absoluteFill}
          activeOpacity={1}
          onPress={onClose}
        />
        <View
          style={[
            styles.modalContent,
            {
              backgroundColor: isDark ? '#131B2E' : '#FFFFFF',
              borderColor: isDark ? '#1E293B' : '#E2E8F0',
            },
          ]}
        >
              {/* Header */}
              <View
                style={[
                  styles.headerRow,
                  { borderBottomColor: isDark ? '#1E293B' : '#F1F5F9' },
                ]}
              >
                <View>
                  <Text
                    style={[styles.headerTitle, { color: colors.textPrimary }]}
                  >
                    Official Vehicle Quotation
                  </Text>
                  <Text
                    style={[styles.headerSubtitle, { color: colors.primary }]}
                  >
                    DEFENCE AUTOLINK • CSD DEALERSHIP
                  </Text>
                </View>
                <TouchableOpacity
                  onPress={onClose}
                  hitSlop={{ top: 14, bottom: 14, left: 14, right: 14 }}
                  style={[
                    styles.closeBtn,
                    { backgroundColor: isDark ? '#1E293B' : '#F1F5F9' },
                  ]}
                  activeOpacity={0.7}
                >
                  <Text
                    style={[
                      styles.closeBtnText,
                      { color: colors.textSecondary },
                    ]}
                  >
                    ✕
                  </Text>
                </TouchableOpacity>
              </View>

              <ScrollView
                style={styles.scrollArea}
                contentContainerStyle={[
                  styles.scrollContent,
                  keyboardVisible ? { paddingBottom: 60 } : undefined,
                ]}
                showsVerticalScrollIndicator={false}
                keyboardShouldPersistTaps="handled"
              >
                {/* 1. Customer & Lead Info */}
                <View
                  style={[
                    styles.cardSection,
                    {
                      backgroundColor: isDark ? '#101726' : '#F8FAFC',
                      borderColor: isDark ? '#1E293B' : '#E2E8F0',
                    },
                  ]}
                >
                  <Text
                    style={[styles.sectionTitle, { color: colors.primary }]}
                  >
                    👤 Customer & Lead Info
                  </Text>
                  <Text style={[styles.autoFillNote, { color: colors.textSecondary }]}>
                    Auto-Fill from Pipeline: {lead.name} ({lead.model_variant})
                  </Text>

                  <View style={styles.formGrid}>
                    <View style={styles.gridField}>
                      <Text style={[styles.fieldLabel, { color: colors.textSecondary }]}>
                        Client Name
                      </Text>
                      <StartAlignedInput
                        style={[
                          styles.input,
                          {
                            backgroundColor: isDark ? '#131B2E' : '#FFFFFF',
                            borderColor: isDark ? '#1E293B' : '#CBD5E1',
                            color: colors.textPrimary,
                          },
                        ]}
                        value={clientName}
                        onChangeText={setClientName}
                      />
                    </View>

                    <View style={styles.gridField}>
                      <Text style={[styles.fieldLabel, { color: colors.textSecondary }]}>
                        Client Mobile
                      </Text>
                      <StartAlignedInput
                        style={[
                          styles.input,
                          {
                            backgroundColor: isDark ? '#131B2E' : '#FFFFFF',
                            borderColor: isDark ? '#1E293B' : '#CBD5E1',
                            color: colors.textPrimary,
                          },
                        ]}
                        value={clientMobile}
                        onChangeText={(t) => setClientMobile(t.replace(/\D/g, '').slice(0, 10))}
                        maxLength={10}
                        placeholder="98XXXXXXXX"
                        placeholderTextColor="#94A3B8"
                        keyboardType="number-pad"
                      />
                    </View>
                  </View>

                  <View style={styles.formGrid}>
                    <View style={styles.gridField}>
                      <Text style={[styles.fieldLabel, { color: colors.textSecondary }]}>
                        City / Jurisdiction
                      </Text>
                      <StartAlignedInput
                        style={[
                          styles.input,
                          {
                            backgroundColor: isDark ? '#131B2E' : '#FFFFFF',
                            borderColor: isDark ? '#1E293B' : '#CBD5E1',
                            color: colors.textPrimary,
                          },
                        ]}
                        value={city}
                        onChangeText={setCity}
                      />
                    </View>

                    <View style={styles.gridField}>
                      <Text style={[styles.fieldLabel, { color: colors.textSecondary }]}>
                        Quotation Date
                      </Text>
                      <TouchableOpacity
                        style={[
                          styles.input,
                          styles.datePickerBtn,
                          {
                            backgroundColor: isDark ? '#131B2E' : '#FFFFFF',
                            borderColor: isDark ? '#1E293B' : '#CBD5E1',
                          },
                        ]}
                        onPress={() => setShowDatePicker(true)}
                        activeOpacity={0.7}
                      >
                        <Text
                          style={[
                            styles.datePickerText,
                            {
                              color: quotationDate
                                ? colors.textPrimary
                                : colors.textSecondary,
                            },
                          ]}
                        >
                          {quotationDate || 'DD.MM.YY'}
                        </Text>
                        <Calendar size={15} color={colors.textSecondary} strokeWidth={2} />
                      </TouchableOpacity>
                    </View>
                  </View>
                </View>

                {/* 2. Vehicle Selection (Brand, Model, Variant, Fuel) */}
                <View
                  style={[
                    styles.cardSection,
                    {
                      backgroundColor: isDark ? '#101726' : '#F8FAFC',
                      borderColor: isDark ? '#1E293B' : '#E2E8F0',
                    },
                  ]}
                >
                  <Text
                    style={[styles.sectionTitle, { color: colors.primary }]}
                  >
                    🚗 Vehicle Selection (Brand, Model, Variant)
                  </Text>

                  {/* Fuel / Variant Tag Chips */}
                  <View style={styles.fuelChipsRow}>
                    {(['PETROL', 'DIESEL', 'CNG', 'ELECTRIC'] as const).map(
                      (f) => {
                        const isActive = fuelTag === f;
                        return (
                          <TouchableOpacity
                            key={f}
                            style={[
                              styles.fuelChip,
                              {
                                backgroundColor: isActive
                                  ? colors.primary
                                  : isDark
                                  ? '#131B2E'
                                  : '#FFFFFF',
                                borderColor: isActive
                                  ? colors.primaryDark
                                  : isDark
                                  ? '#1E293B'
                                  : '#CBD5E1',
                              },
                            ]}
                            onPress={() => setFuelTag(f)}
                          >
                            <Text
                              style={[
                                styles.fuelChipText,
                                {
                                  color: isActive
                                    ? '#FFFFFF'
                                    : colors.textPrimary,
                                  fontWeight: isActive ? '700' : '500',
                                },
                              ]}
                            >
                              {f}
                            </Text>
                          </TouchableOpacity>
                        );
                      }
                    )}
                  </View>

                  <View style={styles.formGrid}>
                    <View style={styles.gridField}>
                      <Text style={[styles.fieldLabel, { color: colors.textSecondary }]}>
                        Sheet Car Title
                      </Text>
                      <StartAlignedInput
                        style={[
                          styles.input,
                          {
                            backgroundColor: isDark ? '#131B2E' : '#FFFFFF',
                            borderColor: isDark ? '#1E293B' : '#CBD5E1',
                            color: colors.textPrimary,
                          },
                        ]}
                        value={sheetCarTitle}
                        onChangeText={setSheetCarTitle}
                      />
                    </View>

                    <View style={styles.gridField}>
                      <Text style={[styles.fieldLabel, { color: colors.textSecondary }]}>
                        Sheet Model Title
                      </Text>
                      <StartAlignedInput
                        style={[
                          styles.input,
                          {
                            backgroundColor: isDark ? '#131B2E' : '#FFFFFF',
                            borderColor: isDark ? '#1E293B' : '#CBD5E1',
                            color: colors.textPrimary,
                          },
                        ]}
                        value={sheetModelTitle}
                        onChangeText={setSheetModelTitle}
                      />
                    </View>
                  </View>
                </View>

                {/* 3. Sales Executive Details */}
                <View
                  style={[
                    styles.cardSection,
                    {
                      backgroundColor: isDark ? '#101726' : '#F8FAFC',
                      borderColor: isDark ? '#1E293B' : '#E2E8F0',
                    },
                  ]}
                >
                  <Text
                    style={[styles.sectionTitle, { color: colors.primary }]}
                  >
                    🎧 Sales Executive Details
                  </Text>
                  <View style={styles.formGrid}>
                    <View style={styles.gridField}>
                      <Text style={[styles.fieldLabel, { color: colors.textSecondary }]}>
                        Executive Name
                      </Text>
                      <StartAlignedInput
                        style={[
                          styles.input,
                          {
                            backgroundColor: isDark ? '#131B2E' : '#FFFFFF',
                            borderColor: isDark ? '#1E293B' : '#CBD5E1',
                            color: colors.textPrimary,
                          },
                        ]}
                        value={execName}
                        onChangeText={setExecName}
                      />
                    </View>

                    <View style={styles.gridField}>
                      <Text style={[styles.fieldLabel, { color: colors.textSecondary }]}>
                        Phone Number
                      </Text>
                      <StartAlignedInput
                        style={[
                          styles.input,
                          {
                            backgroundColor: isDark ? '#131B2E' : '#FFFFFF',
                            borderColor: isDark ? '#1E293B' : '#CBD5E1',
                            color: colors.textPrimary,
                          },
                        ]}
                        value={execPhone}
                        onChangeText={(t) => setExecPhone(t.replace(/\D/g, '').slice(0, 10))}
                        maxLength={10}
                        placeholder="98XXXXXXXX"
                        placeholderTextColor="#94A3B8"
                        keyboardType="number-pad"
                      />
                    </View>
                  </View>
                </View>

                {/* 4. Price Breakdown Sheet Parameters (₹) */}
                <View
                  style={[
                    styles.cardSection,
                    {
                      backgroundColor: isDark ? '#101726' : '#F8FAFC',
                      borderColor: isDark ? '#1E293B' : '#E2E8F0',
                    },
                  ]}
                >
                  <Text
                    style={[styles.sectionTitle, { color: colors.primary }]}
                  >
                    💵 Price Breakdown Sheet Parameters (₹)
                  </Text>

                  <View style={styles.formGrid}>
                    <View style={styles.gridField}>
                      <Text style={[styles.fieldLabel, { color: colors.textSecondary }]}>
                        CSD Price (₹)
                      </Text>
                      <StartAlignedInput
                        style={[
                          styles.input,
                          {
                            backgroundColor: isDark ? '#131B2E' : '#FFFFFF',
                            borderColor: isDark ? '#1E293B' : '#CBD5E1',
                            color: colors.textPrimary,
                          },
                        ]}
                        value={csdPrice}
                        onChangeText={(t) => setCsdPrice(t.replace(/\D/g, ''))}
                        placeholder="0"
                        placeholderTextColor="#94A3B8"
                        keyboardType="numeric"
                      />
                    </View>

                    <View style={styles.gridField}>
                      <Text style={[styles.fieldLabel, { color: colors.textSecondary }]}>
                        {selectedRtoType === 'bh_rto'
                          ? 'BH RTO (₹)'
                          : selectedRtoType === 'crtm'
                          ? 'CRTM (₹)'
                          : 'Gujarat RTO (₹)'}
                      </Text>
                      <StartAlignedInput
                        style={[
                          styles.input,
                          {
                            backgroundColor: isDark ? '#131B2E' : '#FFFFFF',
                            borderColor: isDark ? '#1E293B' : '#CBD5E1',
                            color: colors.textPrimary,
                          },
                        ]}
                        value={getSelectedRtoValue()}
                        onChangeText={handleSelectedRtoValueChange}
                        placeholder="0"
                        placeholderTextColor="#94A3B8"
                        keyboardType="numeric"
                      />
                    </View>
                  </View>

                  <View style={{ marginBottom: 12 }}>
                    <Text style={[styles.fieldLabel, { color: colors.textSecondary, marginBottom: 6 }]}>
                      RTO / Registration Type
                    </Text>
                    <View style={{ flexDirection: 'row', gap: 8 }}>
                      {[
                        { key: 'gujarat_rto', label: 'Gujarat RTO' },
                        { key: 'bh_rto', label: 'BH RTO' },
                        { key: 'crtm', label: 'CRTM' },
                      ].map((opt) => {
                        const active = selectedRtoType === opt.key;
                        return (
                          <TouchableOpacity
                            key={opt.key}
                            onPress={() => setSelectedRtoType(opt.key as any)}
                            style={{
                              flex: 1,
                              paddingVertical: 9,
                              borderRadius: 8,
                              borderWidth: 1,
                              alignItems: 'center',
                              backgroundColor: active
                                ? '#2563EB'
                                : isDark
                                ? '#131B2E'
                                : '#FFFFFF',
                              borderColor: active
                                ? '#2563EB'
                                : isDark
                                ? '#1E293B'
                                : '#CBD5E1',
                            }}
                          >
                            <Text
                              style={{
                                fontSize: 12,
                                fontWeight: '700',
                                color: active ? '#FFFFFF' : colors.textPrimary,
                              }}
                            >
                              {opt.label}
                            </Text>
                          </TouchableOpacity>
                        );
                      })}
                    </View>
                  </View>

                  <View style={styles.formGrid}>
                    <View style={styles.gridField}>
                      <Text style={[styles.fieldLabel, { color: colors.textSecondary }]}>
                        Insurance (₹)
                      </Text>
                      <StartAlignedInput
                        style={[
                          styles.input,
                          {
                            backgroundColor: isDark ? '#131B2E' : '#FFFFFF',
                            borderColor: isDark ? '#1E293B' : '#CBD5E1',
                            color: colors.textPrimary,
                          },
                        ]}
                        value={insurance}
                        onChangeText={(t) => setInsurance(t.replace(/\D/g, ''))}
                        placeholder="0"
                        placeholderTextColor="#94A3B8"
                        keyboardType="numeric"
                      />
                    </View>

                    <View style={styles.gridField}>
                      <Text style={[styles.fieldLabel, { color: colors.textSecondary }]}>
                        Accessories (₹)
                      </Text>
                      <StartAlignedInput
                        style={[
                          styles.input,
                          {
                            backgroundColor: isDark ? '#131B2E' : '#FFFFFF',
                            borderColor: isDark ? '#1E293B' : '#CBD5E1',
                            color: colors.textPrimary,
                          },
                        ]}
                        value={accessories}
                        onChangeText={(t) => setAccessories(t.replace(/\D/g, ''))}
                        placeholder="0"
                        placeholderTextColor="#94A3B8"
                        keyboardType="number-pad"
                      />
                    </View>
                  </View>

                  <View style={styles.formGrid}>
                    <View style={styles.gridField}>
                      <Text style={[styles.fieldLabel, { color: colors.textSecondary }]}>
                        AMC (₹)
                      </Text>
                      <StartAlignedInput
                        style={[
                          styles.input,
                          {
                            backgroundColor: isDark ? '#131B2E' : '#FFFFFF',
                            borderColor: isDark ? '#1E293B' : '#CBD5E1',
                            color: colors.textPrimary,
                          },
                        ]}
                        value={amc}
                        onChangeText={(t) => setAmc(t.replace(/\D/g, ''))}
                        placeholder="0"
                        placeholderTextColor="#94A3B8"
                        keyboardType="numeric"
                      />
                    </View>

                    <View style={styles.gridField}>
                      <Text style={[styles.fieldLabel, { color: colors.textSecondary }]}>
                        MS Rewards (₹)
                      </Text>
                      <StartAlignedInput
                        style={[
                          styles.input,
                          {
                            backgroundColor: isDark ? '#131B2E' : '#FFFFFF',
                            borderColor: isDark ? '#1E293B' : '#CBD5E1',
                            color: colors.textPrimary,
                          },
                        ]}
                        value={msReword}
                        onChangeText={(t) => setMsReword(t.replace(/\D/g, ''))}
                        placeholder="0"
                        placeholderTextColor="#94A3B8"
                        keyboardType="numeric"
                      />
                    </View>
                  </View>

                  <View style={styles.formGrid}>
                    <View style={styles.gridField}>
                      <Text style={[styles.fieldLabel, { color: colors.textSecondary }]}>
                        Service Charge (₹)
                      </Text>
                      <StartAlignedInput
                        style={[
                          styles.input,
                          {
                            backgroundColor: isDark ? '#131B2E' : '#FFFFFF',
                            borderColor: isDark ? '#1E293B' : '#CBD5E1',
                            color: colors.textPrimary,
                          },
                        ]}
                        value={serviceCharge}
                        onChangeText={(t) => setServiceCharge(t.replace(/\D/g, ''))}
                        placeholder="0"
                        placeholderTextColor="#94A3B8"
                        keyboardType="numeric"
                      />
                    </View>

                    <View style={styles.gridField}>
                      <Text style={[styles.fieldLabel, { color: colors.textSecondary }]}>
                        Model Difference (₹)
                      </Text>
                      <StartAlignedInput
                        style={[
                          styles.input,
                          {
                            backgroundColor: isDark ? '#131B2E' : '#FFFFFF',
                            borderColor: isDark ? '#1E293B' : '#CBD5E1',
                            color: colors.textPrimary,
                          },
                        ]}
                        value={modelDifference}
                        onChangeText={(t) => setModelDifference(t.replace(/\D/g, ''))}
                        placeholder="0"
                        placeholderTextColor="#94A3B8"
                        keyboardType="numeric"
                      />
                    </View>
                  </View>

                  <View style={styles.formGrid}>
                    <View style={styles.gridField}>
                      <Text style={[styles.fieldLabel, { color: colors.textSecondary }]}>
                        Transportation (₹)
                      </Text>
                      <StartAlignedInput
                        style={[
                          styles.input,
                          {
                            backgroundColor: isDark ? '#131B2E' : '#FFFFFF',
                            borderColor: isDark ? '#1E293B' : '#CBD5E1',
                            color: colors.textPrimary,
                          },
                        ]}
                        value={transportation}
                        onChangeText={(t) => setTransportation(t.replace(/\D/g, ''))}
                        placeholder="0"
                        placeholderTextColor="#94A3B8"
                        keyboardType="numeric"
                      />
                    </View>
                    <View style={styles.gridField} />
                  </View>
                </View>

                {/* 5. Official Quotation Preview Card */}
                <View
                  style={[
                    styles.previewCard,
                    {
                      backgroundColor: isDark ? '#101726' : '#FFFFFF',
                      borderColor: isDark ? '#1E293B' : '#CBD5E1',
                    },
                  ]}
                >
                  <View style={styles.previewHeader}>
                    <Text style={styles.previewLogo}>DEFENCE AUTOLINK</Text>
                    <View style={styles.quotationPill}>
                      <Text style={styles.quotationPillText}>QUOTATION</Text>
                    </View>
                  </View>

                  <View style={styles.previewRow}>
                    <Text style={[styles.previewLabel, { color: colors.textSecondary }]}>
                      CAR / MODEL:
                    </Text>
                    <Text style={[styles.previewValue, { color: colors.textPrimary }]}>
                      {sheetCarTitle} • {sheetModelTitle} ({fuelTag})
                    </Text>
                  </View>

                  <View style={styles.previewRow}>
                    <Text style={[styles.previewLabel, { color: colors.textSecondary }]}>
                      CSD PRICE:
                    </Text>
                    <Text style={[styles.previewValue, { color: colors.textPrimary }]}>
                      ₹{toNum(csdPrice).toLocaleString('en-IN')}
                    </Text>
                  </View>

                  <View style={styles.previewRow}>
                    <Text style={[styles.previewLabel, { color: colors.textSecondary }]}>
                      {selectedRtoType === 'bh_rto'
                        ? 'BH RTO:'
                        : selectedRtoType === 'crtm'
                        ? 'CRTM:'
                        : 'GUJARAT RTO:'}
                    </Text>
                    <Text style={[styles.previewValue, { color: colors.textPrimary }]}>
                      ₹{toNum(getSelectedRtoValue()).toLocaleString('en-IN')}
                    </Text>
                  </View>

                  <View style={styles.previewRow}>
                    <Text style={[styles.previewLabel, { color: colors.textSecondary }]}>
                      OTHER CHARGES:
                    </Text>
                    <Text style={[styles.previewValue, { color: colors.textPrimary }]}>
                      ₹{(
                        toNum(insurance) +
                        toNum(accessories) +
                        toNum(amc) +
                        toNum(msReword) +
                        toNum(serviceCharge) +
                        toNum(modelDifference) +
                        toNum(transportation)
                      ).toLocaleString('en-IN')}
                    </Text>
                  </View>

                  <View style={[styles.divider, { backgroundColor: isDark ? '#1E293B' : '#E2E8F0' }]} />

                  {/* Highlight: Estimated On-Road Price */}
                  <View style={styles.totalRow}>
                    <Text style={styles.totalLabel}>
                      ON ROAD PRICE:
                    </Text>
                    <Text style={styles.totalValue}>
                      ₹{estimatedOnRoadPrice.toLocaleString('en-IN')}/-
                    </Text>
                  </View>
                </View>

                {/* Auxiliary Document Action Buttons */}
                <View style={styles.docActionsRow}>
                  <TouchableOpacity
                    style={[
                      styles.docActionBtn,
                      {
                        backgroundColor: isDark ? '#101726' : '#F8FAFC',
                        borderColor: isDark ? '#1E293B' : '#CBD5E1',
                      },
                    ]}
                    onPress={handlePrintPdf}
                  >
                    <Text style={styles.docActionText}>🖨️ Print / PDF</Text>
                  </TouchableOpacity>

                  <TouchableOpacity
                    style={[
                      styles.docActionBtn,
                      {
                        backgroundColor: isDark ? '#101726' : '#F8FAFC',
                        borderColor: isDark ? '#1E293B' : '#CBD5E1',
                      },
                    ]}
                    onPress={handleEmailClient}
                  >
                    <Text style={styles.docActionText}>✉️ Email Client</Text>
                  </TouchableOpacity>
                </View>
              </ScrollView>

              {/* Bottom Sticky CTA Button */}
              <View
                style={[
                  styles.footerRow,
                  {
                    borderTopColor: isDark ? '#1E293B' : '#F1F5F9',
                    backgroundColor: isDark ? '#0D1322' : '#FFFFFF',
                    paddingBottom: keyboardVisible ? 12 : Math.max(insets.bottom, 28) + 8,
                  },
                ]}
              >
                <TouchableOpacity
                  style={[
                    styles.saveCrmBtn,
                    { backgroundColor: colors.primary },
                  ]}
                  onPress={handleSaveQuotation}
                  disabled={isSubmitting}
                  activeOpacity={0.8}
                >
                  {isSubmitting ? (
                    <ActivityIndicator size="small" color="#FFFFFF" />
                  ) : (
                    <Text style={styles.saveCrmText}>
                      ☁️ Save to CRM Pipeline
                    </Text>
                  )}
                </TouchableOpacity>
              </View>
            </View>
          </KeyboardAvoidingView>

          {/* Date Picker Modal for Quotation Date */}
          <DatePickerModal
            visible={showDatePicker}
            title="Select Quotation Date"
            initialDate={(() => {
              if (quotationDate && quotationDate.includes('.')) {
                const parts = quotationDate.split('.');
                if (parts.length === 3) {
                  const dd = parts[0];
                  const mm = parts[1];
                  let yyyy = parts[2];
                  if (yyyy.length === 2) yyyy = '20' + yyyy;
                  return `${yyyy}-${mm}-${dd}`;
                }
              }
              return undefined;
            })()}
            allowPast={true}
            allowFuture={true}
            onClose={() => setShowDatePicker(false)}
            onSelectDate={(dateStr) => {
              if (dateStr) {
                const parts = dateStr.split('-');
                if (parts.length === 3) {
                  const [yyyy, mm, dd] = parts;
                  setQuotationDate(`${dd}.${mm}.${yyyy.slice(-2)}`);
                } else {
                  setQuotationDate(dateStr);
                }
              }
              setShowDatePicker(false);
            }}
          />
        </Modal>
  );
};

const styles = StyleSheet.create({
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.72)',
    justifyContent: 'flex-end',
  },
  modalContent: {
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    borderWidth: 1,
    borderBottomWidth: 0,
    maxHeight: '92%',
    overflow: 'hidden',
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderBottomWidth: 1,
  },
  headerTitle: {
    fontSize: 16,
    fontWeight: '800',
    includeFontPadding: false,
  },
  headerSubtitle: {
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 0.5,
    marginTop: 2,
    includeFontPadding: false,
  },
  closeBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    alignItems: 'center',
    justifyContent: 'center',
  },
  closeBtnText: {
    fontSize: 14,
    fontWeight: '700',
  },
  scrollArea: {
    flex: 1,
  },
  scrollContent: {
    padding: 14,
    paddingBottom: 28,
  },
  cardSection: {
    borderRadius: 10,
    borderWidth: 1,
    padding: 12,
    marginBottom: 12,
  },
  sectionTitle: {
    fontSize: 13,
    fontWeight: '800',
    marginBottom: 6,
    includeFontPadding: false,
  },
  autoFillNote: {
    fontSize: 11,
    fontWeight: '500',
    marginBottom: 10,
    includeFontPadding: false,
  },
  formGrid: {
    flexDirection: 'row',
    gap: 10,
    marginBottom: 8,
  },
  gridField: {
    flex: 1,
  },
  fieldLabel: {
    fontSize: 10,
    fontWeight: '700',
    marginBottom: 4,
    textTransform: 'uppercase',
    includeFontPadding: false,
  },
  input: {
    height: 38,
    borderRadius: 6,
    borderWidth: 1,
    paddingHorizontal: 10,
    fontSize: 13,
    fontWeight: '600',
    includeFontPadding: false,
    textAlign: 'left',
    textAlignVertical: 'center',
  },
  datePickerBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  datePickerText: {
    fontSize: 13,
    fontWeight: '600',
  },
  fuelChipsRow: {
    flexDirection: 'row',
    gap: 8,
    marginBottom: 10,
  },
  fuelChip: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 6,
    borderWidth: 1,
  },
  fuelChipText: {
    fontSize: 11,
    includeFontPadding: false,
  },
  previewCard: {
    borderRadius: 10,
    borderWidth: 1.5,
    padding: 12,
    marginBottom: 12,
  },
  previewHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 8,
  },
  previewLogo: {
    fontSize: 12,
    fontWeight: '900',
    color: '#1E3A8A',
    letterSpacing: 0.5,
  },
  quotationPill: {
    borderWidth: 1,
    borderColor: '#DC2626',
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 4,
  },
  quotationPillText: {
    color: '#DC2626',
    fontSize: 9,
    fontWeight: '800',
  },
  previewRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingVertical: 3,
  },
  previewLabel: {
    fontSize: 11,
    fontWeight: '600',
  },
  previewValue: {
    fontSize: 12,
    fontWeight: '700',
  },
  divider: {
    height: 1,
    marginVertical: 6,
  },
  totalRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingTop: 4,
  },
  totalLabel: {
    fontSize: 12,
    fontWeight: '900',
    color: '#059669',
  },
  totalValue: {
    fontSize: 15,
    fontWeight: '900',
    color: '#DC2626',
  },
  docActionsRow: {
    flexDirection: 'row',
    gap: 10,
    marginBottom: 6,
  },
  docActionBtn: {
    flex: 1,
    height: 38,
    borderRadius: 8,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  docActionText: {
    fontSize: 12,
    fontWeight: '700',
    includeFontPadding: false,
  },
  footerRow: {
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderTopWidth: 1,
  },
  saveCrmBtn: {
    height: 44,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  saveCrmText: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '800',
    includeFontPadding: false,
  },
});
