import { InventoryItem, MenuItem, Order, OrderStatus, PaymentMethod } from '@/store/kahawaStore';

const API_BASE_URL = process.env.EXPO_PUBLIC_KAHAWA_API_URL ?? 'http://localhost:4000/api';

type ApiEnvelope<T> = { data: T };
type ApiErrorEnvelope = { error: string };

export type ApiInventoryItem = InventoryItem & {
  reserved: number;
  available: number;
  low: boolean;
};

export type ApiOrder = Order & {
  cashPaid?: number;
  changeDue?: number;
  phoneNumber?: string;
  inventoryMovements: { inventoryId: string; amount: number }[];
  inventoryState: 'reserved' | 'deducted' | 'released' | 'restored';
  updatedAt: string;
};

export type CreateOrderPayload = {
  customerName?: string;
  paymentMethod: PaymentMethod;
  cashPaid?: number;
  phoneNumber?: string;
  items: {
    menuItemId: string;
    quantity: number;
    customization?: string;
  }[];
};

export type SalesReport = {
  orderCount: number;
  totalRevenue: number;
  byPaymentMethod: Partial<Record<PaymentMethod, number>>;
};

async function request<T>(path: string, options: RequestInit = {}): Promise<T> {
  const response = await fetch(`${API_BASE_URL}${path}`, {
    ...options,
    headers: {
      'Content-Type': 'application/json',
      ...options.headers,
    },
  });
  const payload = (await response.json()) as ApiEnvelope<T> | ApiErrorEnvelope;
  if (!response.ok || 'error' in payload) {
    throw new Error('error' in payload ? payload.error : `API request failed: ${response.status}`);
  }
  return payload.data;
}

function query(params: Record<string, string | undefined>) {
  const search = new URLSearchParams();
  Object.entries(params).forEach(([key, value]) => {
    if (value) search.set(key, value);
  });
  const text = search.toString();
  return text ? `?${text}` : '';
}

export const kahawaApi = {
  health: () => request<{ ok: boolean; service: string; time: string }>('/health'),
  getMenu: () => request<MenuItem[]>('/menu'),
  getInventory: () => request<ApiInventoryItem[]>('/inventory'),
  restockInventory: (itemId: string, amount: number) =>
    request<ApiInventoryItem>(`/inventory/${itemId}/restock`, {
      method: 'PATCH',
      body: JSON.stringify({ amount }),
    }),
  createOrder: (payload: CreateOrderPayload) =>
    request<ApiOrder>('/orders', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  getOrders: (filters: { status?: OrderStatus; from?: string; to?: string } = {}) =>
    request<ApiOrder[]>(`/orders${query(filters)}`),
  getOrder: (orderId: string) => request<ApiOrder>(`/orders/${orderId}`),
  updateOrderStatus: (orderId: string, status: OrderStatus) =>
    request<ApiOrder>(`/orders/${orderId}/status`, {
      method: 'PATCH',
      body: JSON.stringify({ status }),
    }),
  confirmMpesaPayment: (orderId: string, pin: string) =>
    request<ApiOrder>(`/payments/mpesa/${orderId}/confirm`, {
      method: 'POST',
      body: JSON.stringify({ pin }),
    }),
  cancelMpesaPayment: (orderId: string) =>
    request<ApiOrder>(`/payments/mpesa/${orderId}/cancel`, { method: 'POST' }),
  getLedger: (filters: { from?: string; to?: string } = {}) =>
    request<ApiOrder[]>(`/ledger${query(filters)}`),
  getSalesReport: (filters: { from?: string; to?: string } = {}) =>
    request<SalesReport>(`/reports/sales${query(filters)}`),
};
