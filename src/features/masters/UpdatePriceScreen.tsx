import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  FlatList,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import {
  CheckSquare,
  Download,
  RotateCcw,
  Search,
  X,
} from 'lucide-react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTheme } from '../../core/theme/ThemeContext';
import { triggerHaptic } from '../../core/utils/haptics';
import { brandApi, modelApi, priceMasterApi } from './masterService';
import { PriceCard } from './components/PriceCard';
import { BulkPriceBar } from './components/BulkPriceBar';
import { exportCsvToFile } from '../../core/utils/csvExporter';
import { showErrorToast, showNotification, showSuccessToast } from '../../core/utils/toast';
import { extractApiErrorMessage, getApiResponseError } from '../../core/utils/followUpOptions';
import { Brand, CarModel, PRICE_FIELDS, PriceBreakdownRow, PriceFieldKey, VehicleVariant } from './types';

const parseVariantItem = (item: any): VehicleVariant => ({
  id: Number(item.id),
  name: item.name || 'Unnamed Trim',
  brand_id: Number(item.brand_id || item.brand?.id || 1),
  model_id: Number(item.model_id || item.model?.id || 1),
  brand: item.brand ? { id: item.brand.id, name: item.brand.name } : undefined,
  model: item.model ? { id: item.model.id, name: item.model.name } : undefined,
  price: Number(item.price || item.ex_showroom_price || 0),
  ex_showroom_price: Number(item.ex_showroom_price || item.price || 0),
  previous_price: item.previous_price ? Number(item.previous_price) : null,
  gujarat_rto: Number(item.gujarat_rto ?? 0),
  bh_rto: Number(item.bh_rto ?? 0),
  crtm: Number(item.crtm ?? 0),
  insurance: Number(item.insurance ?? 0),
  accessories: Number(item.accessories ?? 0),
  amc: Number(item.amc ?? 0),
  ms_rewards: Number(item.ms_rewards ?? 0),
  service_charge: Number(item.service_charge ?? 0),
  model_difference: Number(item.model_difference ?? 0),
  transportation: Number(item.transportation ?? 0),
  on_road_price: item.on_road_price ? Number(item.on_road_price) : null,
  calculated_on_road_price: item.calculated_on_road_price ? Number(item.calculated_on_road_price) : null,
  fuel_type: item.fuel_type || 'Petrol',
  status: item.status || 'Active',
});

const buildRowFromVariant = (v?: VehicleVariant): PriceBreakdownRow => {
  const csd = v ? Number(Number(v.ex_showroom_price || 0) > 0 ? v.ex_showroom_price : v.price || 0) : 0;
  return {
    csd_price: String(csd),
    gujarat_rto: String(Number(v?.gujarat_rto ?? 0)),
    bh_rto: String(Number(v?.bh_rto ?? 0)),
    crtm: String(Number(v?.crtm ?? 0)),
    insurance: String(Number(v?.insurance ?? 0)),
    accessories: String(Number(v?.accessories ?? 0)),
    amc: String(Number(v?.amc ?? 0)),
    ms_rewards: String(Number(v?.ms_rewards ?? 0)),
    service_charge: String(Number(v?.service_charge ?? 0)),
    model_difference: String(Number(v?.model_difference ?? 0)),
    transportation: String(Number(v?.transportation ?? 0)),
  };
};

const toNumericAmount = (val?: string | number): number => {
  if (val === '' || val === null || val === undefined) return 0;
  const num = parseFloat(String(val).replace(/[^0-9.]/g, ''));
  return isNaN(num) || num < 0 ? 0 : num;
};

interface UpdatePriceScreenProps {
  onOpenDrawer?: () => void;
  onNavigateQuotation?: () => void;
}

export const UpdatePriceScreen: React.FC<UpdatePriceScreenProps> = () => {
  const { colors, isDark } = useTheme();
  const insets = useSafeAreaInsets();
  const flatListRef = useRef<FlatList>(null);

  // Data states - Pure dynamic data from API
  const [variants, setVariants] = useState<VehicleVariant[]>([]);
  const [brands, setBrands] = useState<Brand[]>([]);
  const [models, setModels] = useState<CarModel[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);

  // Pagination states
  const [page, setPage] = useState(1);
  const [perPage] = useState(10);
  const [, setTotalPages] = useState(1);
  const [totalCount, setTotalCount] = useState(0);
  const [hasMore, setHasMore] = useState(false);
  const [isLoadingMore, setIsLoadingMore] = useState(false);

  // Filter states
  const [search, setSearch] = useState('');
  const [selectedBrandId, setSelectedBrandId] = useState<number | 'All'>('All');
  const [selectedModelId, setSelectedModelId] = useState<number | 'All'>('All');

  // Inline 11-field breakdown edit & bulk selection state
  const [priceRows, setPriceRows] = useState<Record<number, PriceBreakdownRow>>({});
  const [selectedIds, setSelectedIds] = useState<number[]>([]);
  const [bulkField, setBulkField] = useState<PriceFieldKey>('csd_price');
  const [batchPrice, setBatchPrice] = useState('');
  const [isBulkSaving, setIsBulkSaving] = useState(false);
  const [savingRowId, setSavingRowId] = useState<number | null>(null);

  // 1. Fetch Variants, Brands & Models with Server Pagination
  const loadData = async (
    pageNumber: number = 1,
    isPull = false,
    newPerPage: number = perPage,
    overrideSearch?: string,
    overrideBrandId?: number | 'All',
    overrideModelId?: number | 'All'
  ) => {
    if (isPull) {
      setIsRefreshing(true);
    } else if (pageNumber === 1) {
      setIsLoading(true);
    }

    const currentSearch = overrideSearch !== undefined ? overrideSearch : search;
    const currentBrand = overrideBrandId !== undefined ? overrideBrandId : selectedBrandId;
    const currentModel = overrideModelId !== undefined ? overrideModelId : selectedModelId;

    try {
      const [vRes, bRes, mRes] = await Promise.allSettled([
        priceMasterApi.getVariants({
          page: pageNumber,
          per_page: newPerPage,
          search: currentSearch.trim() || undefined,
          brand_id: currentBrand !== 'All' ? currentBrand : undefined,
          model_id: currentModel !== 'All' ? currentModel : undefined,
        }),
        brands.length === 0 ? brandApi.getAll({ per_page: 100 }) : Promise.resolve(null),
        models.length === 0 ? modelApi.getAll({ per_page: 100 }) : Promise.resolve(null),
      ]);

      if (vRes.status === 'fulfilled') {
        const raw = vRes.value;
        const list =
          raw && raw.status && Array.isArray(raw.data)
            ? raw.data
            : Array.isArray(raw?.data)
              ? raw.data
              : Array.isArray(raw?.data?.data)
                ? raw.data.data
                : Array.isArray(raw)
                  ? raw
                  : [];

        const pagination =
          raw?.pagination ||
          raw?.data?.pagination ||
          (typeof raw?.current_page === 'number' ? raw : null) ||
          (typeof raw?.data?.current_page === 'number' ? raw.data : null);

        const parsed: VehicleVariant[] = list.map(parseVariantItem);

        setVariants(parsed);
        setPriceRows((prev) => {
          const next = { ...prev };
          parsed.forEach((v: VehicleVariant) => {
            next[v.id] = buildRowFromVariant(v);
          });
          return next;
        });

        setPage(pageNumber);

        if (pagination) {
          const tot = Number(pagination.total) || parsed.length;
          const curP = Number(pagination.current_page) || pageNumber;
          const lastP = Number(pagination.last_page) || Math.max(1, Math.ceil(tot / newPerPage));
          setTotalCount(tot);
          setTotalPages(lastP);
          setHasMore(curP < lastP);
        } else {
          setHasMore(parsed.length >= newPerPage);
          const computedTotal = pageNumber === 1 ? parsed.length : Math.max(parsed.length, totalCount);
          setTotalCount(computedTotal);
          setTotalPages(Math.max(1, Math.ceil(computedTotal / newPerPage)));
        }
      }

      if (bRes.status === 'fulfilled' && bRes.value) {
        const rawB = bRes.value;
        const bList = Array.isArray(rawB?.data) ? rawB.data : Array.isArray(rawB) ? rawB : [];
        if (bList.length > 0) {
          setBrands(bList);
        }
      }

      if (mRes.status === 'fulfilled' && mRes.value) {
        const rawM = mRes.value;
        const mList = Array.isArray(rawM?.data) ? rawM.data : Array.isArray(rawM) ? rawM : [];
        if (mList.length > 0) {
          setModels(mList);
        }
      }
    } catch (err: any) {
      console.log('Error loading price master data:', err);
      setVariants([]);
    } finally {
      setIsLoading(false);
      setIsLoadingMore(false);
      setIsRefreshing(false);
    }
  };

  useEffect(() => {
    loadData(1, false, perPage);
  }, []);

  const onRefresh = useCallback(() => {
    loadData(1, true, perPage);
  }, [search, selectedBrandId, selectedModelId, perPage]);



  const handleLoadMore = () => {
    if (!isLoadingMore && hasMore && !isLoading && !isRefreshing) {
      setIsLoadingMore(true);
      priceMasterApi.getVariants({
        page: page + 1,
        per_page: perPage,
        search: search.trim() || undefined,
        brand_id: selectedBrandId !== 'All' ? selectedBrandId : undefined,
        model_id: selectedModelId !== 'All' ? selectedModelId : undefined,
      }).then((res) => {
        const raw = res;
        const list =
          raw && raw.status && Array.isArray(raw.data)
            ? raw.data
            : Array.isArray(raw?.data)
              ? raw.data
              : Array.isArray(raw?.data?.data)
                ? raw.data.data
                : Array.isArray(raw)
                  ? raw
                  : [];
        const parsed: VehicleVariant[] = list.map(parseVariantItem);
        setVariants((prev) => {
          const ids = new Set(prev.map((item) => item.id));
          const newOnes = parsed.filter((item) => !ids.has(item.id));
          return [...prev, ...newOnes];
        });
        setPriceRows((prev) => {
          const next = { ...prev };
          parsed.forEach((v: VehicleVariant) => {
            if (!next[v.id]) {
              next[v.id] = buildRowFromVariant(v);
            }
          });
          return next;
        });
        const pagination = raw?.pagination || raw?.data?.pagination;
        if (pagination) {
          setHasMore(Number(pagination.current_page) < Number(pagination.last_page));
        } else {
          setHasMore(parsed.length >= perPage);
        }
        setPage((p) => p + 1);
      }).catch((e) => {
        console.log('Error loading more price variants:', e);
      }).finally(() => {
        setIsLoadingMore(false);
      });
    }
  };

  // Cascading Models for chips
  const filteredModelsForFilter = useMemo(() => {
    if (selectedBrandId === 'All') return models;
    return models.filter((m) => m.brand_id === selectedBrandId);
  }, [models, selectedBrandId]);

  // Filtered variants
  const filteredVariants = useMemo(() => {
    return variants.filter((v) => {
      const matchSearch =
        !search.trim() ||
        v.name.toLowerCase().includes(search.toLowerCase().trim()) ||
        (v.brand?.name &&
          v.brand.name.toLowerCase().includes(search.toLowerCase().trim())) ||
        (v.model?.name &&
          v.model.name.toLowerCase().includes(search.toLowerCase().trim()));
      const matchBrand =
        selectedBrandId === 'All' || v.brand_id === selectedBrandId;
      const matchModel =
        selectedModelId === 'All' || v.model_id === selectedModelId;
      return matchSearch && matchBrand && matchModel;
    });
  }, [variants, search, selectedBrandId, selectedModelId]);

  // Selection handlers
  const handleToggleSelect = (id: number) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((i) => i !== id) : [...prev, id]
    );
  };

  const handleSelectAll = () => {
    triggerHaptic('selection');
    if (selectedIds.length === filteredVariants.length) {
      setSelectedIds([]);
    } else {
      setSelectedIds(filteredVariants.map((v) => v.id));
    }
  };

  const handleDeselectAll = () => {
    setSelectedIds([]);
    setBatchPrice('');
  };

  // Inline breakdown field change handler
  const handleChangeField = (id: number, field: PriceFieldKey, val: string) => {
    const targetVariant = variants.find((v) => v.id === id);
    setPriceRows((prev) => ({
      ...prev,
      [id]: {
        ...(prev[id] || buildRowFromVariant(targetVariant)),
        [field]: val,
      },
    }));
  };

  const buildPayloadFromRow = (variantId: number, row: PriceBreakdownRow) => {
    const csdPrice = toNumericAmount(row.csd_price);
    return {
      id: variantId,
      revised_price: csdPrice,
      gujarat_rto: toNumericAmount(row.gujarat_rto),
      bh_rto: toNumericAmount(row.bh_rto),
      crtm: toNumericAmount(row.crtm),
      insurance: toNumericAmount(row.insurance),
      accessories: toNumericAmount(row.accessories),
      amc: toNumericAmount(row.amc),
      ms_rewards: toNumericAmount(row.ms_rewards),
      service_charge: toNumericAmount(row.service_charge),
      model_difference: toNumericAmount(row.model_difference),
      transportation: toNumericAmount(row.transportation),
    };
  };

  const applyUpdatedVariantState = (
    oldVariant: VehicleVariant,
    payloadItem: ReturnType<typeof buildPayloadFromRow>,
    backendItem?: any,
  ): VehicleVariant => {
    const oldCsd = Number(Number(oldVariant.ex_showroom_price || 0) > 0 ? oldVariant.ex_showroom_price : oldVariant.price || 0);
    const nextCsd = payloadItem.revised_price;
    const nextPrevPrice =
      backendItem?.previous_price !== undefined
        ? backendItem.previous_price
        : oldCsd !== nextCsd && oldCsd > 0
          ? oldCsd
          : oldVariant.previous_price;

    return {
      ...oldVariant,
      previous_price: nextPrevPrice,
      price: nextCsd,
      ex_showroom_price: nextCsd,
      gujarat_rto: payloadItem.gujarat_rto,
      bh_rto: payloadItem.bh_rto,
      crtm: payloadItem.crtm,
      insurance: payloadItem.insurance,
      accessories: payloadItem.accessories,
      amc: payloadItem.amc,
      ms_rewards: payloadItem.ms_rewards,
      service_charge: payloadItem.service_charge,
      model_difference: payloadItem.model_difference,
      transportation: payloadItem.transportation,
      on_road_price: backendItem?.on_road_price ?? oldVariant.on_road_price,
      calculated_on_road_price: backendItem?.calculated_on_road_price ?? oldVariant.calculated_on_road_price,
    };
  };

  // Single Save Price (all 11 fields)
  const handleSaveSinglePrice = async (item: VehicleVariant) => {
    const row = priceRows[item.id] || buildRowFromVariant(item);
    if (row.csd_price !== '' && (isNaN(Number(row.csd_price)) || Number(row.csd_price) < 0)) {
      showErrorToast('Invalid Price', 'Please enter a valid CSD price (0 or greater).');
      return;
    }

    const payloadItem = buildPayloadFromRow(item.id, row);

    try {
      setSavingRowId(item.id);
      const res = await priceMasterApi.updateSingleVariantPrice(item.id, payloadItem, {
        brand_id: item.brand_id || item.brand?.id,
        model_id: item.model_id || item.model?.id,
        name: item.name,
        status: item.status || 'Active',
      });
      const apiErr = getApiResponseError(res, 'Unable to update price.');
      if (apiErr) {
        showErrorToast('Update Failed', apiErr);
        return;
      }
      const backendUpdated = Array.isArray(res?.data) ? res.data[0] : res?.data;
      setVariants((prev) =>
        prev.map((v) =>
          v.id === item.id ? applyUpdatedVariantState(v, payloadItem, backendUpdated) : v,
        ),
      );
      setPriceRows((prev) => ({
        ...prev,
        [item.id]: {
          csd_price: String(payloadItem.revised_price),
          gujarat_rto: String(payloadItem.gujarat_rto),
          bh_rto: String(payloadItem.bh_rto),
          crtm: String(payloadItem.crtm),
          insurance: String(payloadItem.insurance),
          accessories: String(payloadItem.accessories),
          amc: String(payloadItem.amc),
          ms_rewards: String(payloadItem.ms_rewards),
          service_charge: String(payloadItem.service_charge),
          model_difference: String(payloadItem.model_difference),
          transportation: String(payloadItem.transportation),
        },
      }));
      triggerHaptic('notificationSuccess');
      showSuccessToast(
        'Pricing Saved',
        res?.message || 'Vehicle price updated successfully!',
      );
    } catch (err: any) {
      console.log('Error updating price:', err);
      showErrorToast('Update Failed', extractApiErrorMessage(err, 'Unable to update price.'));
    } finally {
      setSavingRowId(null);
    }
  };

  // Bulk Save (selected field + any edited breakdown fields on selected rows)
  const handleSaveBulk = async () => {
    const hasBatchVal = batchPrice.trim() !== '';
    const rawBatch = parseFloat(batchPrice.replace(/[^0-9.]/g, ''));
    if (hasBatchVal && (isNaN(rawBatch) || rawBatch < 0)) {
      showErrorToast('Invalid Amount', 'Please enter a valid non-negative bulk amount.');
      return;
    }

    const workingRows = { ...priceRows };
    const itemsToUpdate: ReturnType<typeof buildPayloadFromRow>[] = [];

    for (const id of selectedIds) {
      const v = variants.find((item) => item.id === id);
      if (!v) continue;
      const baseRow = workingRows[id] || buildRowFromVariant(v);
      const updatedRow: PriceBreakdownRow = hasBatchVal
        ? { ...baseRow, [bulkField]: String(rawBatch) }
        : baseRow;
      workingRows[id] = updatedRow;
      itemsToUpdate.push(buildPayloadFromRow(id, updatedRow));
    }

    if (itemsToUpdate.length === 0) {
      showErrorToast('No Selection', 'Please select at least one variant.');
      return;
    }

    try {
      setIsBulkSaving(true);
      const res = await priceMasterApi.bulkUpdatePrices(itemsToUpdate);
      const apiErr = getApiResponseError(res, 'Unable to apply bulk revision.');
      if (apiErr) {
        showErrorToast('Bulk Update Failed', apiErr);
        return;
      }
      const backendMap = new Map<number, any>();
      if (Array.isArray(res?.data)) {
        res.data.forEach((bItem: any) => backendMap.set(Number(bItem.id), bItem));
      }
      const payloadMap = new Map(itemsToUpdate.map((u) => [u.id, u]));

      setVariants((prev) =>
        prev.map((v) => {
          const payloadItem = payloadMap.get(v.id);
          if (!payloadItem) return v;
          return applyUpdatedVariantState(v, payloadItem, backendMap.get(v.id));
        }),
      );
      setPriceRows((prev) => {
        const next = { ...prev };
        itemsToUpdate.forEach((item) => {
          next[item.id] = {
            csd_price: String(item.revised_price),
            gujarat_rto: String(item.gujarat_rto),
            bh_rto: String(item.bh_rto),
            crtm: String(item.crtm),
            insurance: String(item.insurance),
            accessories: String(item.accessories),
            amc: String(item.amc),
            ms_rewards: String(item.ms_rewards),
            service_charge: String(item.service_charge),
            model_difference: String(item.model_difference),
            transportation: String(item.transportation),
          };
        });
        return next;
      });
      setSelectedIds([]);
      setBatchPrice('');
      triggerHaptic('notificationSuccess');
      showSuccessToast(
        'Bulk Revision Saved',
        res?.message || 'Vehicle price updated successfully!',
      );
    } catch (err: any) {
      console.log('Error bulk updating:', err);
      showErrorToast('Bulk Update Failed', extractApiErrorMessage(err, 'Unable to apply bulk revision.'));
    } finally {
      setIsBulkSaving(false);
    }
  };

  // Reset Filters
  const handleResetFilters = () => {
    triggerHaptic('impactLight');
    setSearch('');
    setSelectedBrandId('All');
    setSelectedModelId('All');
  };

  // Export CSV (all 11 fields + On Road)
  const handleExportCSV = async () => {
    triggerHaptic('impactLight');
    const rows = filteredVariants.map((v) => {
      const r = priceRows[v.id] || buildRowFromVariant(v);
      const onRoad = PRICE_FIELDS.reduce((sum, f) => sum + toNumericAmount(r[f.key]), 0);
      return [
        v.id,
        v.name,
        v.brand?.name || brands.find((b) => b.id === v.brand_id)?.name || 'Unknown',
        v.model?.name || models.find((m) => m.id === v.model_id)?.name || 'Unknown',
        v.fuel_type || 'N/A',
        ...PRICE_FIELDS.map((f) => toNumericAmount(r[f.key])),
        onRoad,
        v.status || 'Active',
      ];
    });
    await exportCsvToFile({
      filename: 'price_master',
      headers: [
        'Variant ID',
        'Trim Name',
        'Brand',
        'Model',
        'Fuel Type',
        ...PRICE_FIELDS.map((f) => f.label),
        'On Road',
        'Status',
      ],
      rows,
    });
  };

  return (
    <View
      style={[
        styles.screen,
        { backgroundColor: isDark ? '#080D1A' : '#F7F7F5' },
      ]}
    >
      {/* 1. FlatList of Pricing Items */}
      <FlatList
        ref={flatListRef}
        data={filteredVariants}
        keyExtractor={(item) => `price-${item.id}`}
        renderItem={({ item }) => (
          <PriceCard
            item={item}
            isSelected={selectedIds.includes(item.id)}
            rowValues={priceRows[item.id] || buildRowFromVariant(item)}
            isSaving={savingRowId === item.id}
            onToggleSelect={handleToggleSelect}
            onChangeField={handleChangeField}
            onSavePrice={handleSaveSinglePrice}
          />
        )}
        onEndReached={handleLoadMore}
        onEndReachedThreshold={0.3}
        refreshControl={
          <RefreshControl
            refreshing={isRefreshing}
            onRefresh={onRefresh}
            tintColor={colors.primary}
            colors={[colors.primary]}
          />
        }
        contentContainerStyle={{
          paddingBottom: Math.max(insets.bottom + 90, 110),
        }}
        ListHeaderComponent={
          <View style={styles.filterSection}>
            {/* Search Input */}
            <View
              style={[
                styles.searchBox,
                {
                  backgroundColor: isDark ? '#101726' : '#FFFFFF',
                  borderColor: isDark ? '#1E293B' : '#CBD5E1',
                },
              ]}
            >
              <Search size={14} color={colors.textSecondary} strokeWidth={2} />
              <TextInput
                style={[
                  styles.searchInput,
                  { color: isDark ? '#F8FAFC' : '#0F172A' },
                ]}
                value={search}
                onChangeText={setSearch}
                onSubmitEditing={() => {
                  flatListRef.current?.scrollToOffset({ offset: 0, animated: true });
                  loadData(1, false, perPage, search);
                }}
                returnKeyType="search"
                placeholder="Search variant, model, or brand..."
                placeholderTextColor={colors.textMuted}
              />
              {search ? (
                <TouchableOpacity
                  onPress={() => {
                    setSearch('');
                    flatListRef.current?.scrollToOffset({ offset: 0, animated: true });
                    loadData(1, false, perPage, '');
                  }}
                  hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                >
                  <X size={14} color={colors.textSecondary} strokeWidth={2} />
                </TouchableOpacity>
              ) : null}
            </View>

            {/* Brand Filter Pills (Horizontal Scroll) */}
            {brands.length > 0 && (
              <View style={styles.filterRow}>
                <ScrollView
                  horizontal
                  showsHorizontalScrollIndicator={false}
                  contentContainerStyle={styles.filterScroll}
                >
                  {[{ id: 'All', name: 'All Brands' }, ...brands].map((b) => {
                    const isSel = selectedBrandId === b.id;
                    return (
                      <TouchableOpacity
                        key={`pm-brand-${b.id}`}
                        style={[
                          styles.filterPill,
                          {
                            backgroundColor: isSel
                              ? colors.primary
                              : isDark
                                ? '#101726'
                                : '#FFFFFF',
                            borderColor: isSel
                              ? colors.primaryDark
                              : isDark
                                ? '#1E293B'
                                : '#CBD5E1',
                          },
                        ]}
                        onPress={() => {
                          triggerHaptic('selection');
                          setSelectedBrandId(b.id as any);
                          setSelectedModelId('All');
                          flatListRef.current?.scrollToOffset({ offset: 0, animated: true });
                          loadData(1, false, perPage, undefined, b.id as any, 'All');
                        }}
                      >
                        <Text
                          style={[
                            styles.filterPillText,
                            {
                              color: isSel
                                ? '#FFFFFF'
                                : isDark
                                  ? '#CBD5E1'
                                  : '#475569',
                              fontWeight: isSel ? '800' : '600',
                            },
                          ]}
                        >
                          {b.name}
                        </Text>
                      </TouchableOpacity>
                    );
                  })}
                </ScrollView>
              </View>
            )}

            {/* Cascading Model Filter (Horizontal Scroll) */}
            {filteredModelsForFilter.length > 0 && (
              <View style={styles.filterRow}>
                <ScrollView
                  horizontal
                  showsHorizontalScrollIndicator={false}
                  contentContainerStyle={styles.filterScroll}
                >
                  {[{ id: 'All', name: 'All Models' }, ...filteredModelsForFilter].map((m) => {
                    const isSel = selectedModelId === m.id;
                    return (
                      <TouchableOpacity
                        key={`pm-model-${m.id}`}
                        style={[
                          styles.filterPill,
                          {
                            backgroundColor: isSel
                              ? '#0284C7'
                              : isDark
                                ? '#101726'
                                : '#FFFFFF',
                            borderColor: isSel
                              ? '#0369A1'
                              : isDark
                                ? '#1E293B'
                                : '#CBD5E1',
                          },
                        ]}
                        onPress={() => {
                          triggerHaptic('selection');
                          setSelectedModelId(m.id as any);
                          flatListRef.current?.scrollToOffset({ offset: 0, animated: true });
                          loadData(1, false, perPage, undefined, undefined, m.id as any);
                        }}
                      >
                        <Text
                          style={[
                            styles.filterPillText,
                            {
                              color: isSel
                                ? '#FFFFFF'
                                : isDark
                                  ? '#CBD5E1'
                                  : '#475569',
                              fontWeight: isSel ? '800' : '600',
                            },
                          ]}
                        >
                          {m.name}
                        </Text>
                      </TouchableOpacity>
                    );
                  })}
                </ScrollView>
              </View>
            )}

            {/* Quick Actions & Record Count */}
            <View style={styles.metaRow}>
              <View style={styles.recordsBadge}>
                <Text
                  style={[
                    styles.recordsCount,
                    { color: isDark ? '#38BDF8' : '#0284C7' },
                  ]}
                >
                  {filteredVariants.length} Trims
                </Text>
              </View>

              <View style={styles.metaActions}>
                <TouchableOpacity
                  style={styles.metaBtn}
                  onPress={handleSelectAll}
                >
                  <CheckSquare size={13} color={colors.primary} strokeWidth={2.2} />
                  <Text style={[styles.metaBtnText, { color: colors.primary }]}>
                    {selectedIds.length === filteredVariants.length
                      ? 'Deselect All'
                      : 'Select All'}
                  </Text>
                </TouchableOpacity>

                {(search || selectedBrandId !== 'All' || selectedModelId !== 'All') && (
                  <TouchableOpacity
                    style={styles.metaBtn}
                    onPress={handleResetFilters}
                  >
                    <RotateCcw size={13} color="#EF4444" strokeWidth={2.2} />
                    <Text style={[styles.metaBtnText, { color: '#EF4444' }]}>
                      Reset
                    </Text>
                  </TouchableOpacity>
                )}
              </View>
            </View>
          </View>
        }
        ListEmptyComponent={
          isLoading ? (
            <View style={styles.emptyContainer}>
              <ActivityIndicator size="large" color={colors.primary} />
              <Text
                style={[
                  styles.emptyText,
                  { color: isDark ? '#94A3B8' : '#64748B' },
                ]}
              >
                Loading vehicle rate master...
              </Text>
            </View>
          ) : (
            <View style={styles.emptyContainer}>
              <Text style={{ fontSize: 32, marginBottom: 8 }}>🏷️</Text>
              <Text
                style={[
                  styles.emptyTitle,
                  { color: isDark ? '#F8FAFC' : '#0F172A' },
                ]}
              >
                No Trims Found
              </Text>
              <Text
                style={[
                  styles.emptyText,
                  { color: isDark ? '#94A3B8' : '#64748B' },
                ]}
              >
                No pricing records match selected filters.
              </Text>
            </View>
          )
        }
        ListFooterComponent={
          isLoadingMore ? (
            <View style={{ paddingVertical: 20, alignItems: 'center', justifyContent: 'center' }}>
              <ActivityIndicator size="small" color={colors.primary} />
            </View>
          ) : !hasMore && variants.length > 5 ? (
            <View style={{ paddingVertical: 16, alignItems: 'center' }}>
              <Text
                style={{
                  fontSize: 12,
                  fontWeight: '500',
                  color: isDark ? '#64748B' : '#94A3B8',
                }}
              >
                All {totalCount || variants.length} pricing records loaded
              </Text>
            </View>
          ) : undefined
        }
      />

      {/* 3. Bulk Action Floating Bar */}
      <BulkPriceBar
        selectedCount={selectedIds.length}
        bulkField={bulkField}
        batchPrice={batchPrice}
        isSubmitting={isBulkSaving}
        onChangeBulkField={setBulkField}
        onChangeBatchPrice={setBatchPrice}
        onSaveBulk={handleSaveBulk}
        onDeselectAll={handleDeselectAll}
      />
    </View>
  );
};

const styles = StyleSheet.create({
  screen: {
    flex: 1,
  },
  headerBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderBottomWidth: 1,
  },
  screenTitle: {
    fontSize: 16,
    fontWeight: '800',
    letterSpacing: -0.3,
  },
  screenSubtitle: {
    fontSize: 11,
    fontWeight: '500',
    marginTop: 1,
  },
  headerActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  iconBtn: {
    width: 34,
    height: 34,
    borderRadius: 8,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  quoteBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    height: 34,
    paddingHorizontal: 12,
    borderRadius: 8,
    gap: 5,
  },
  quoteBtnText: {
    color: '#FFFFFF',
    fontSize: 12,
    fontWeight: '800',
  },
  filterSection: {
    paddingTop: 8,
    paddingBottom: 8,
    gap: 8,
  },
  searchBox: {
    height: 38,
    borderRadius: 8,
    borderWidth: 1,
    marginHorizontal: 16,
    paddingHorizontal: 10,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  searchInput: {
    flex: 1,
    fontSize: 12.5,
    fontWeight: '500',
    height: '100%',
  },
  filterRow: {
    gap: 6,
  },
  filterScroll: {
    paddingHorizontal: 16,
    gap: 6,
    alignItems: 'center',
  },
  filterPill: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 6,
    borderWidth: 1,
  },
  filterPillText: {
    fontSize: 11,
  },
  metaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingTop: 6,
    paddingBottom: 2,
  },
  recordsBadge: {
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 6,
    backgroundColor: 'rgba(2, 132, 199, 0.1)',
  },
  recordsCount: {
    fontSize: 11.5,
    fontWeight: '800',
  },
  metaActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  metaBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  metaBtnText: {
    fontSize: 11.5,
    fontWeight: '700',
  },
  emptyContainer: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 48,
    paddingHorizontal: 32,
  },
  emptyTitle: {
    fontSize: 15,
    fontWeight: '800',
    marginBottom: 4,
  },
  emptyText: {
    fontSize: 12,
    textAlign: 'center',
    lineHeight: 18,
  },
});
