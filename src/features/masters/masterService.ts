import { api } from '../../core/api/client';
import {
  BrandStats,
  CreateExpenseCategoryPayload,
  CreateInsuranceCompanyPayload,
  CreateModelPayload,
  CreateVariantPayload,
  InsuranceCompanyFilterParams,
  InsuranceCompanyStats,
  LeadSourceStats,
  ModelStats,
  UpdateExpenseCategoryPayload,
  UpdateInsuranceCompanyPayload,
  UpdateModelPayload,
  UpdateVariantPayload,
  VariantStats,
} from './types';

export interface BrandFilterParams {
  page?: number;
  per_page?: number;
  search?: string;
  vehicle_type?: string;
  all?: boolean | number;
}

export interface ModelFilterParams {
  page?: number;
  per_page?: number;
  search?: string;
  vehicle_segment?: string;
  brand_id?: number | string;
  all?: boolean | number;
}

export interface VariantFilterParams {
  page?: number;
  per_page?: number;
  search?: string;
  brand_id?: number | string;
  model_id?: number | string;
  all?: boolean | number;
}

export interface ExpenseCategoryFilterParams {
  page?: number;
  per_page?: number;
  search?: string;
}

export interface LeadSourceFilterParams {
  page?: number;
  per_page?: number;
  search?: string;
  all?: boolean;
}

// --------------------------------------------------------------------------
// 1. Brand Master API
// --------------------------------------------------------------------------
export const brandApi = {
  getStats: async (): Promise<{ status: boolean; data: BrandStats }> => {
    try {
      const response = await api.get('/brands/stats');
      return response.data;
    } catch (err) {
      console.log('brandApi.getStats error:', err);
      return {
        status: false,
        data: {
          total_brands: 0,
          four_wheeler_brands: 0,
          two_wheeler_brands: 0,
          active_brands: 0,
        },
      };
    }
  },
  getAll: async (params?: BrandFilterParams) => {
    const cleanParams: Record<string, any> = {};
    if (params?.page) cleanParams.page = params.page;
    if (params?.per_page) cleanParams.per_page = params.per_page;
    if (params?.search && params.search.trim()) cleanParams.search = params.search.trim();
    if (params?.vehicle_type && params.vehicle_type !== 'All') cleanParams.vehicle_type = params.vehicle_type;
    if (params?.all) cleanParams.all = 1;

    const response = await api.get('/brands', { params: cleanParams });
    return response.data;
  },
  create: async (data: {
    name: string;
    vehicle_type: string[];
    status: 'Active' | 'Inactive';
    logo?: string | null;
    logoFile?: { uri: string; fileName?: string; type?: string };
  }) => {
    const formData = new FormData();
    formData.append('name', data.name.trim());
    formData.append('status', data.status);
    formData.append('vehicle_type', JSON.stringify(data.vehicle_type));

    if (data.logoFile) {
      formData.append('logo', {
        uri: data.logoFile.uri,
        name: data.logoFile.fileName || 'brand_logo.png',
        type: data.logoFile.type || 'image/png',
      } as any);
    } else if (data.logo) {
      formData.append('logo', data.logo);
    }

    const response = await api.post('/brands', formData);
    return response.data;
  },
  update: async (
    id: number,
    data: {
      name: string;
      vehicle_type: string[];
      status: 'Active' | 'Inactive';
      logo?: string | null;
      logoFile?: { uri: string; fileName?: string; type?: string };
    }
  ) => {
    const formData = new FormData();
    formData.append('_method', 'PUT');
    formData.append('name', data.name.trim());
    formData.append('status', data.status);
    formData.append('vehicle_type', JSON.stringify(data.vehicle_type));

    if (data.logoFile) {
      formData.append('logo', {
        uri: data.logoFile.uri,
        name: data.logoFile.fileName || 'brand_logo.png',
        type: data.logoFile.type || 'image/png',
      } as any);
    } else if (data.logo) {
      formData.append('logo', data.logo);
    }

    const response = await api.post(`/brands/${id}`, formData);
    return response.data;
  },
  delete: async (id: number) => {
    const response = await api.delete(`/brands/${id}`);
    return response.data;
  },
};

// --------------------------------------------------------------------------
// 2. Vehicle Model Master API
// --------------------------------------------------------------------------
export const modelApi = {
  getStats: async (): Promise<{ status: boolean; data: ModelStats }> => {
    try {
      const response = await api.get('/models/stats');
      return response.data;
    } catch (err) {
      console.log('modelApi.getStats error:', err);
      return {
        status: false,
        data: {
          total_models: 0,
          four_wheeler_models: 0,
          two_wheeler_models: 0,
          active_models: 0,
        },
      };
    }
  },
  getAll: async (params?: ModelFilterParams) => {
    const cleanParams: Record<string, any> = {};
    if (params?.page) cleanParams.page = params.page;
    if (params?.per_page) cleanParams.per_page = params.per_page;
    if (params?.search && params.search.trim()) cleanParams.search = params.search.trim();
    if (params?.vehicle_segment && params.vehicle_segment !== 'All') cleanParams.vehicle_segment = params.vehicle_segment;
    if (params?.brand_id) cleanParams.brand_id = params.brand_id;
    if (params?.all) cleanParams.all = 1;

    const response = await api.get('/models', { params: cleanParams });
    return response.data;
  },
  create: async (data: CreateModelPayload) => {
    const response = await api.post('/models', data);
    return response.data;
  },
  update: async (id: number, data: UpdateModelPayload) => {
    const response = await api.put(`/models/${id}`, data);
    return response.data;
  },
  delete: async (id: number) => {
    const response = await api.delete(`/models/${id}`);
    return response.data;
  },
};

// --------------------------------------------------------------------------
// 3. Vehicle Variant Master API
// --------------------------------------------------------------------------
export const variantApi = {
  getStats: async (): Promise<{ status: boolean; data: VariantStats }> => {
    try {
      const response = await api.get('/variants/stats');
      return response.data;
    } catch (err) {
      console.log('variantApi.getStats error:', err);
      return {
        status: false,
        data: {
          total_variants: 0,
          active_trims: 0,
          mapped_models: 0,
          inactive_trims: 0,
        },
      };
    }
  },
  getAll: async (params?: VariantFilterParams) => {
    const cleanParams: Record<string, any> = {};
    if (params?.page) cleanParams.page = params.page;
    if (params?.per_page) cleanParams.per_page = params.per_page;
    if (params?.search && params.search.trim()) cleanParams.search = params.search.trim();
    if (params?.brand_id) cleanParams.brand_id = params.brand_id;
    if (params?.model_id) cleanParams.model_id = params.model_id;
    if (params?.all) cleanParams.all = 1;

    const response = await api.get('/variants', { params: cleanParams });
    return response.data;
  },
  create: async (data: CreateVariantPayload) => {
    const payload = {
      ...data,
      ex_showroom_price: data.ex_showroom_price ?? data.price,
      price: data.price ?? data.ex_showroom_price,
    };
    const response = await api.post('/variants', payload);
    return response.data;
  },
  update: async (id: number, data: UpdateVariantPayload) => {
    const payload = {
      ...data,
      ex_showroom_price: data.ex_showroom_price ?? data.price,
      price: data.price ?? data.ex_showroom_price,
    };
    const response = await api.put(`/variants/${id}`, payload);
    return response.data;
  },
  delete: async (id: number) => {
    const response = await api.delete(`/variants/${id}`);
    return response.data;
  },
};

// --------------------------------------------------------------------------
// 4. Update Price Master API (Inline & Bulk adjustments)
// --------------------------------------------------------------------------
export const priceMasterApi = {
  getVariants: async (params?: VariantFilterParams) => {
    try {
      const res = await variantApi.getAll({ per_page: 100, ...params });
      return res;
    } catch (err) {
      console.log('priceMasterApi.getVariants fallback to /price-master:', err);
      try {
        const fallbackRes = await api.get('/price-master');
        return fallbackRes.data;
      } catch (e) {
        throw e;
      }
    }
  },
  updateSingleVariantPrice: async (
    variantId: number,
    priceOrBreakdown: number | Record<string, any>,
    additionalData?: any
  ) => {
    const isObj = typeof priceOrBreakdown === 'object' && priceOrBreakdown !== null;
    const itemPayload = isObj
      ? {
          id: Number(variantId),
          revised_price: Number(priceOrBreakdown.revised_price ?? priceOrBreakdown.csd_price ?? 0),
          gujarat_rto: Number(priceOrBreakdown.gujarat_rto ?? 0),
          bh_rto: Number(priceOrBreakdown.bh_rto ?? 0),
          crtm: Number(priceOrBreakdown.crtm ?? 0),
          insurance: Number(priceOrBreakdown.insurance ?? 0),
          accessories: Number(priceOrBreakdown.accessories ?? 0),
          amc: Number(priceOrBreakdown.amc ?? 0),
          ms_rewards: Number(priceOrBreakdown.ms_rewards ?? 0),
          service_charge: Number(priceOrBreakdown.service_charge ?? 0),
          model_difference: Number(priceOrBreakdown.model_difference ?? 0),
          transportation: Number(priceOrBreakdown.transportation ?? 0),
        }
      : {
          id: Number(variantId),
          revised_price: Number(priceOrBreakdown),
        };

    try {
      const res = await api.post('/variants/bulk-update-prices', {
        variants: [itemPayload],
      });
      return res.data;
    } catch (err) {
      console.log('Single price bulk update fallback to PUT /variants/:id', err);
      const res = await api.put(`/variants/${variantId}`, {
        price: itemPayload.revised_price,
        ex_showroom_price: itemPayload.revised_price,
        ...(isObj
          ? {
              gujarat_rto: itemPayload.gujarat_rto,
              bh_rto: itemPayload.bh_rto,
              crtm: itemPayload.crtm,
              insurance: itemPayload.insurance,
              accessories: itemPayload.accessories,
              amc: itemPayload.amc,
              ms_rewards: itemPayload.ms_rewards,
              service_charge: itemPayload.service_charge,
              model_difference: itemPayload.model_difference,
              transportation: itemPayload.transportation,
            }
          : {}),
        ...additionalData,
      });
      return res.data;
    }
  },
  bulkUpdatePrices: async (items: Record<string, any>[]) => {
    try {
      const res = await api.post('/variants/bulk-update-prices', {
        variants: items,
      });
      return res.data;
    } catch (err) {
      console.log('Bulk price update fallback to parallel PUTs', err);
      const promises = items.map((item) =>
        api.put(`/variants/${item.id}`, {
          price: item.revised_price ?? item.csd_price ?? 0,
          ex_showroom_price: item.revised_price ?? item.csd_price ?? 0,
          gujarat_rto: item.gujarat_rto ?? 0,
          bh_rto: item.bh_rto ?? 0,
          crtm: item.crtm ?? 0,
          insurance: item.insurance ?? 0,
          accessories: item.accessories ?? 0,
          amc: item.amc ?? 0,
          ms_rewards: item.ms_rewards ?? 0,
          service_charge: item.service_charge ?? 0,
          model_difference: item.model_difference ?? 0,
          transportation: item.transportation ?? 0,
        })
      );
      return await Promise.all(promises);
    }
  },
};

// --------------------------------------------------------------------------
// 5. Expense Master API
// --------------------------------------------------------------------------
export const expenseCategoryApi = {
  getAll: async (params?: ExpenseCategoryFilterParams) => {
    const cleanParams: Record<string, any> = {};
    if (params?.page) cleanParams.page = params.page;
    if (params?.per_page) cleanParams.per_page = params.per_page;
    if (params?.search && params.search.trim()) cleanParams.search = params.search.trim();

    const response = await api.get('/expense-categories', { params: cleanParams });
    return response.data;
  },
  create: async (data: CreateExpenseCategoryPayload) => {
    const rawStatus =
      data.status === 'Active' || data.status === 1 || (data.status as any) === '1'
        ? 1
        : data.status === 'Inactive' || data.status === 0 || (data.status as any) === '0'
        ? 0
        : 1;
    const response = await api.post('/expense-categories', {
      name: data.name,
      title: data.title || data.name,
      description: data.description || 'General dealership expense',
      status: rawStatus,
    });
    return response.data;
  },
  update: async (
    id: number,
    data: UpdateExpenseCategoryPayload
  ) => {
    const rawStatus =
      data.status === 'Active' || data.status === 1 || (data.status as any) === '1'
        ? 1
        : data.status === 'Inactive' || data.status === 0 || (data.status as any) === '0'
        ? 0
        : 1;
    const response = await api.put(`/expense-categories/${id}`, {
      name: data.name,
      title: data.title || data.name,
      description: data.description || 'General dealership expense',
      status: rawStatus,
    });
    return response.data;
  },
  delete: async (id: number) => {
    const response = await api.delete(`/expense-categories/${id}`);
    return response.data;
  },
};

// --------------------------------------------------------------------------
// 6. Lead Source Master API
// --------------------------------------------------------------------------
export const leadSourceApi = {
  getStats: async (): Promise<{ status: boolean; data: LeadSourceStats }> => {
    try {
      const response = await api.get('/lead-sources/stats');
      return response.data;
    } catch (err) {
      console.log('leadSourceApi.getStats error:', err);
      return {
        status: false,
        data: {
          total_channels: 0,
          active_channels: 0,
          top_channel: 'Showroom Walk-in',
        },
      };
    }
  },
  getAll: async (params?: LeadSourceFilterParams) => {
    const cleanParams: Record<string, any> = {};
    if (params?.page) cleanParams.page = params.page;
    if (params?.per_page) cleanParams.per_page = params.per_page;
    if (params?.search && params.search.trim()) cleanParams.search = params.search.trim();
    if (params?.all) cleanParams.all = true;

    const response = await api.get('/lead-sources', { params: cleanParams });
    return response.data;
  },
  create: async (data: { title: string; status: 'Active' | 'Inactive' }) => {
    const response = await api.post('/lead-sources', data);
    return response.data;
  },
  update: async (id: number, data: { title: string; status: 'Active' | 'Inactive' }) => {
    const response = await api.put(`/lead-sources/${id}`, data);
    return response.data;
  },
  delete: async (id: number) => {
    const response = await api.delete(`/lead-sources/${id}`);
    return response.data;
  },
};

// --------------------------------------------------------------------------
// 7. Lead Status Master API
// --------------------------------------------------------------------------
export const leadStatusApi = {
  getAll: async () => {
    const response = await api.get('/lead-statuses');
    return response.data;
  },
  create: async (data: { name: string; status: 'Active' | 'Inactive' }) => {
    const response = await api.post('/lead-statuses', data);
    return response.data;
  },
  update: async (id: number, data: { name: string; status: 'Active' | 'Inactive' }) => {
    const response = await api.put(`/lead-statuses/${id}`, data);
    return response.data;
  },
  delete: async (id: number) => {
    const response = await api.delete(`/lead-statuses/${id}`);
    return response.data;
  },
};

// --------------------------------------------------------------------------
// 8. User Master API
// --------------------------------------------------------------------------
export const userApi = {
  getAll: async (params?: {
    all?: boolean | number;
    per_page?: number;
    page?: number;
    status?: string;
    search?: string;
    role?: string;
  }) => {
    const cleanParams: Record<string, any> = {};
    if (params?.all) cleanParams.all = 1;
    if (params?.per_page) cleanParams.per_page = params.per_page;
    if (params?.page) cleanParams.page = params.page;
    if (params?.status) cleanParams.status = params.status;
    if (params?.search) cleanParams.search = params.search;
    if (params?.role) cleanParams.role = params.role;
    const response = await api.get('/users', { params: cleanParams });
    return response.data;
  },
  getSuperAdmins: async () => {
    const response = await api.get('/users', { params: { per_page: 500 } });
    const raw = response.data;
    const list =
      raw?.data?.data ||
      raw?.data ||
      raw?.users ||
      (Array.isArray(raw) ? raw : []);
    return (Array.isArray(list) ? list : []).filter((u: any) => {
      const r = String(u?.role?.title || u?.role?.name || u?.role || '')
        .trim()
        .toLowerCase()
        .replace(/[\s-]+/g, '_');
      return r === 'super_admin' || r === 'superadmin' || r === 'admin';
    });
  },
  create: async (data: {
    name: string;
    email: string;
    phone: string;
    password?: string;
    role: string;
    status: 'Active' | 'Inactive';
  }) => {
    const response = await api.post('/users', data);
    return response.data;
  },
  update: async (
    id: number,
    data: {
      name: string;
      email: string;
      phone: string;
      role: string;
      status: 'Active' | 'Inactive';
    }
  ) => {
    const response = await api.put(`/users/${id}`, data);
    return response.data;
  },
  delete: async (id: number) => {
    const response = await api.delete(`/users/${id}`);
    return response.data;
  },
  restore: async (id: number) => {
    const response = await api.post(`/users/${id}/restore`);
    return response.data;
  },
  forceDelete: async (id: number) => {
    const response = await api.delete(`/users/${id}/force`);
    return response.data;
  },
};

// --------------------------------------------------------------------------
// 9. Insurance Company Master API
// --------------------------------------------------------------------------
export const insuranceCompanyApi = {
  getAll: async (params?: InsuranceCompanyFilterParams) => {
    const cleanParams: Record<string, any> = {};
    if (params?.page) cleanParams.page = params.page;
    if (params?.per_page) cleanParams.per_page = params.per_page;
    if (params?.search && params.search.trim()) cleanParams.search = params.search.trim();
    if (params?.status && params.status !== 'all') cleanParams.status = params.status;

    const response = await api.get('/insurance-companies', { params: cleanParams });
    return response.data;
  },

  getStats: async (): Promise<{ status: boolean; data: InsuranceCompanyStats }> => {
    try {
      const response = await api.get('/insurance-companies/stats');
      return response.data;
    } catch (err) {
      console.warn('Failed to fetch insurance companies stats:', err);
      return { status: false, data: { total: 0, active: 0, inactive: 0 } };
    }
  },

  getActiveList: async () => {
    const response = await api.get('/insurance-companies/active-list');
    return response.data;
  },

  create: async (data: CreateInsuranceCompanyPayload) => {
    const rawStatus = (data.status || 'Active').toLowerCase();
    const response = await api.post('/insurance-companies', {
      ...data,
      name: data.name.trim(),
      status: rawStatus,
    });
    return response.data;
  },

  update: async (id: number, data: UpdateInsuranceCompanyPayload) => {
    const rawStatus = (data.status || 'Active').toLowerCase();
    const response = await api.put(`/insurance-companies/${id}`, {
      ...data,
      name: data.name.trim(),
      status: rawStatus,
    });
    return response.data;
  },

  delete: async (id: number) => {
    const response = await api.delete(`/insurance-companies/${id}`);
    return response.data;
  },
};

export const masterService = {
  brand: brandApi,
  model: modelApi,
  variant: variantApi,
  priceMaster: priceMasterApi,
  expenseCategory: expenseCategoryApi,
  leadSource: leadSourceApi,
  leadStatus: leadStatusApi,
  user: userApi,
  insuranceCompany: insuranceCompanyApi,
};

export default masterService;
