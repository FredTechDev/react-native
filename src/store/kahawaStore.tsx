import React, { createContext, useContext, useState, useEffect } from 'react';
import { Alert } from 'react-native';

// Types
export interface MenuItem {
  id: string;
  name: string;
  category: 'Coffee' | 'Tea & Dawa' | 'Snacks';
  price: number; // in KSh
  image: string; // Emoji
  description: string;
  ingredients: {
    inventoryId: string;
    amount: number; // amount deducted per item
  }[];
}

export interface InventoryItem {
  id: string;
  name: string;
  quantity: number; // current stock
  unit: string; // e.g. kg, L, pieces
  lowThreshold: number; // notify when below this
}

export interface OrderItem {
  menuItemId: string;
  name: string;
  price: number;
  quantity: number;
  customization?: string;
}

export type OrderStatus = 'Pending Payment' | 'Brewing' | 'Ready' | 'Served' | 'Cancelled';
export type PaymentMethod = 'M-Pesa' | 'Cash' | 'Card';

export interface Order {
  id: string; // KHW-XXXX
  customerName: string;
  items: OrderItem[];
  total: number;
  paymentMethod: PaymentMethod;
  mpesaCode?: string;
  status: OrderStatus;
  createdAt: string;
}

interface KahawaContextType {
  menu: MenuItem[];
  inventory: InventoryItem[];
  orders: Order[];
  currentCart: { [key: string]: { quantity: number; customization: string } };
  addToCart: (itemId: string, customization?: string) => void;
  removeFromCart: (itemId: string) => void;
  clearCart: () => void;
  updateCartQuantity: (itemId: string, qty: number) => void;
  placeOrder: (customerName: string, paymentMethod: PaymentMethod, cashPaid?: number) => Promise<Order>;
  updateOrderStatus: (orderId: string, status: OrderStatus) => void;
  restockItem: (itemId: string, amount: number) => void;
  mpesaSimulation: {
    active: boolean;
    orderId: string | null;
    totalAmount: number;
    phoneNumber: string;
    start: (orderId: string, amount: number) => void;
    confirm: (pin: string) => Promise<boolean>;
    cancel: () => void;
  };
}

const KahawaContext = createContext<KahawaContextType | undefined>(undefined);

// Initial Data
const INITIAL_MENU: MenuItem[] = [
  {
    id: 'espresso-aa',
    name: 'Kirinyaga AA Espresso',
    category: 'Coffee',
    price: 180,
    image: '☕',
    description: 'Double shot of premium single-origin Kirinyaga AA beans.',
    ingredients: [{ inventoryId: 'beans', amount: 0.018 }], // 18g
  },
  {
    id: 'latte',
    name: 'Kahawa Latte',
    category: 'Coffee',
    price: 250,
    image: '🥛',
    description: 'Espresso with silky steamed Brookside milk.',
    ingredients: [
      { inventoryId: 'beans', amount: 0.018 },
      { inventoryId: 'milk', amount: 0.22 }, // 220ml
    ],
  },
  {
    id: 'cappuccino',
    name: 'Kahawa Cappuccino',
    category: 'Coffee',
    price: 240,
    image: '🤎',
    description: 'Rich espresso with balanced steamed milk and thick foam.',
    ingredients: [
      { inventoryId: 'beans', amount: 0.018 },
      { inventoryId: 'milk', amount: 0.18 }, // 180ml
    ],
  },
  {
    id: 'dawa',
    name: 'House Dawa (Lemon/Ginger)',
    category: 'Tea & Dawa',
    price: 200,
    image: '🍋',
    description: 'Popular Kenyan remedy with fresh ginger, lemon, and raw honey.',
    ingredients: [
      { inventoryId: 'ginger', amount: 1 },
      { inventoryId: 'lemon', amount: 0.5 },
      { inventoryId: 'honey', amount: 0.02 }, // 20ml
    ],
  },
  {
    id: 'chai-maziwa',
    name: 'Chai ya Maziwa (Masala)',
    category: 'Tea & Dawa',
    price: 150,
    image: '☕',
    description: 'Steeped Kenyan black tea leaves brewed with milk and cardamom.',
    ingredients: [
      { inventoryId: 'milk', amount: 0.15 }, // 150ml
      { inventoryId: 'tea-leaves', amount: 0.005 }, // 5g
      { inventoryId: 'sugar', amount: 0.01 }, // 10g
    ],
  },
  {
    id: 'mandazi',
    name: 'Mandazi ya Iliki',
    category: 'Snacks',
    price: 50,
    image: '🥯',
    description: 'Soft, cardamom-spiced Kenyan style fried dough.',
    ingredients: [{ inventoryId: 'mandazi-stock', amount: 1 }],
  },
  {
    id: 'mahamri',
    name: 'Mahamri (Coconut)',
    category: 'Snacks',
    price: 60,
    image: '🥐',
    description: 'Coast-style sweet mahamri made with coconut milk.',
    ingredients: [{ inventoryId: 'mahamri-stock', amount: 1 }],
  },
  {
    id: 'samosa-beef',
    name: 'Samosa (Beef)',
    category: 'Snacks',
    price: 80,
    image: '🔺',
    description: 'Crispy pastry triangle filled with seasoned minced beef and herbs.',
    ingredients: [{ inventoryId: 'samosa-stock', amount: 1 }],
  },
];

const INITIAL_INVENTORY: InventoryItem[] = [
  { id: 'beans', name: 'Nyeri/Kirinyaga Beans (AA)', quantity: 2.5, unit: 'kg', lowThreshold: 0.5 },
  { id: 'milk', name: 'Brookside Fresh Milk', quantity: 12.0, unit: 'litres', lowThreshold: 3.0 },
  { id: 'tea-leaves', name: 'Ketepa Black Tea Leaves', quantity: 1.0, unit: 'kg', lowThreshold: 0.2 },
  { id: 'sugar', name: 'Mumias White Sugar', quantity: 5.0, unit: 'kg', lowThreshold: 1.0 },
  { id: 'ginger', name: 'Fresh Ginger Bulbs', quantity: 30, unit: 'pieces', lowThreshold: 8 },
  { id: 'lemon', name: 'Fresh Yellow Lemons', quantity: 25, unit: 'pieces', lowThreshold: 6 },
  { id: 'honey', name: 'Pure Baringo Honey', quantity: 3.0, unit: 'litres', lowThreshold: 0.8 },
  { id: 'mandazi-stock', name: 'Pre-baked Mandazi', quantity: 15, unit: 'pcs', lowThreshold: 5 },
  { id: 'mahamri-stock', name: 'Pre-baked Mahamri', quantity: 12, unit: 'pcs', lowThreshold: 4 },
  { id: 'samosa-stock', name: 'Pre-baked Beef Samosas', quantity: 20, unit: 'pcs', lowThreshold: 6 },
];

const MOCK_INITIAL_ORDERS: Order[] = [
  {
    id: 'KHW-1024',
    customerName: 'Mama Njoroge',
    items: [
      { menuItemId: 'chai-maziwa', name: 'Chai ya Maziwa (Masala)', price: 150, quantity: 2, customization: 'Sugar on the side' },
      { menuItemId: 'mandazi', name: 'Mandazi ya Iliki', price: 50, quantity: 2 },
    ],
    total: 400,
    paymentMethod: 'Cash',
    status: 'Served',
    createdAt: new Date(Date.now() - 45 * 60 * 1000).toISOString(),
  },
  {
    id: 'KHW-1025',
    customerName: 'Juma',
    items: [
      { menuItemId: 'espresso-aa', name: 'Kirinyaga AA Espresso', price: 180, quantity: 1 },
      { menuItemId: 'samosa-beef', name: 'Samosa (Beef)', price: 80, quantity: 1 },
    ],
    total: 260,
    paymentMethod: 'M-Pesa',
    mpesaCode: 'QNF67HD92K',
    status: 'Brewing',
    createdAt: new Date(Date.now() - 10 * 60 * 1000).toISOString(),
  },
  {
    id: 'KHW-1026',
    customerName: 'Wanjiku',
    items: [
      { menuItemId: 'dawa', name: 'House Dawa (Lemon/Ginger)', price: 200, quantity: 1, customization: 'Extra Honey' },
      { menuItemId: 'mahamri', name: 'Mahamri (Coconut)', price: 60, quantity: 2 },
    ],
    total: 320,
    paymentMethod: 'M-Pesa',
    mpesaCode: 'QNG12A34F9',
    status: 'Ready',
    createdAt: new Date(Date.now() - 5 * 60 * 1000).toISOString(),
  },
];

export function KahawaProvider({ children }: { children: React.ReactNode }) {
  const [menu] = useState<MenuItem[]>(INITIAL_MENU);
  const [inventory, setInventory] = useState<InventoryItem[]>(INITIAL_INVENTORY);
  const [orders, setOrders] = useState<Order[]>(MOCK_INITIAL_ORDERS);
  const [currentCart, setCurrentCart] = useState<{ [key: string]: { quantity: number; customization: string } }>({});
  
  // M-Pesa Simulation State
  const [mpesaSimActive, setMpesaSimActive] = useState(false);
  const [mpesaSimOrderId, setMpesaSimOrderId] = useState<string | null>(null);
  const [mpesaSimAmount, setMpesaSimAmount] = useState(0);
  const [mpesaPhoneNumber, setMpesaPhoneNumber] = useState('');

  // Cart operations
  const addToCart = (itemId: string, customization: string = '') => {
    setCurrentCart((prev) => {
      const existing = prev[itemId] || { quantity: 0, customization: '' };
      return {
        ...prev,
        [itemId]: {
          quantity: existing.quantity + 1,
          customization: customization || existing.customization,
        },
      };
    });
  };

  const removeFromCart = (itemId: string) => {
    setCurrentCart((prev) => {
      const copy = { ...prev };
      delete copy[itemId];
      return copy;
    });
  };

  const clearCart = () => {
    setCurrentCart({});
  };

  const updateCartQuantity = (itemId: string, qty: number) => {
    if (qty <= 0) {
      removeFromCart(itemId);
      return;
    }
    setCurrentCart((prev) => {
      const existing = prev[itemId] || { quantity: 0, customization: '' };
      return {
        ...prev,
        [itemId]: { ...existing, quantity: qty },
      };
    });
  };

  // Inventory deductions helper
  const checkAndDeductInventory = (items: OrderItem[]): boolean => {
    let success = true;
    setInventory((prev) => {
      // Check first
      for (const item of items) {
        const menuItem = menu.find((m) => m.id === item.menuItemId);
        if (!menuItem) continue;

        for (const ingredient of menuItem.ingredients) {
          const invItem = prev.find((i) => i.id === ingredient.inventoryId);
          if (!invItem) continue;

          const required = ingredient.amount * item.quantity;
          if (invItem.quantity < required) {
            success = false;
          }
        }
      }

      if (!success) return prev; // Rollback simulation

      // Deduct if successful
      return prev.map((invItem) => {
        let totalDeduction = 0;
        for (const item of items) {
          const menuItem = menu.find((m) => m.id === item.menuItemId);
          if (!menuItem) continue;

          const ingredient = menuItem.ingredients.find((ing) => ing.inventoryId === invItem.id);
          if (ingredient) {
            totalDeduction += ingredient.amount * item.quantity;
          }
        }

        const newQty = Math.max(0, parseFloat((invItem.quantity - totalDeduction).toFixed(3)));
        
        // Push warning for low stock
        if (newQty < invItem.lowThreshold && invItem.quantity >= invItem.lowThreshold) {
          console.warn(`[STOCK ALERT] ${invItem.name} is running low! Current stock: ${newQty} ${invItem.unit}`);
        }

        return {
          ...invItem,
          quantity: newQty,
        };
      });
    });

    return success;
  };

  // Place order
  const placeOrder = async (
    customerName: string,
    paymentMethod: PaymentMethod,
    cashPaid?: number
  ): Promise<Order> => {
    const orderItems: OrderItem[] = Object.keys(currentCart).map((key) => {
      const mItem = menu.find((m) => m.id === key)!;
      return {
        menuItemId: key,
        name: mItem.name,
        price: mItem.price,
        quantity: currentCart[key].quantity,
        customization: currentCart[key].customization,
      };
    });

    const total = orderItems.reduce((acc, curr) => acc + curr.price * curr.quantity, 0);
    const orderNum = 1027 + orders.length;
    const orderId = `KHW-${orderNum}`;

    // Verify stock
    const stockAvailable = checkAndDeductInventory(orderItems);
    if (!stockAvailable) {
      throw new Error("Insufficient stock to fulfill order!");
    }

    const newOrder: Order = {
      id: orderId,
      customerName: customerName || 'Walk-in Customer',
      items: orderItems,
      total,
      paymentMethod,
      status: paymentMethod === 'M-Pesa' ? 'Pending Payment' : 'Brewing',
      createdAt: new Date().toISOString(),
    };

    setOrders((prev) => [newOrder, ...prev]);
    clearCart();

    if (paymentMethod === 'M-Pesa') {
      // Trigger simulation
      startMpesaSim(orderId, total);
    }

    return newOrder;
  };

  const updateOrderStatus = (orderId: string, status: OrderStatus) => {
    setOrders((prev) =>
      prev.map((order) => (order.id === orderId ? { ...order, status } : order))
    );
  };

  const restockItem = (itemId: string, amount: number) => {
    setInventory((prev) =>
      prev.map((item) =>
        item.id === itemId
          ? { ...item, quantity: parseFloat((item.quantity + amount).toFixed(3)) }
          : item
      )
    );
  };

  // M-Pesa Simulation Methods
  const startMpesaSim = (orderId: string, amount: number) => {
    setMpesaSimOrderId(orderId);
    setMpesaSimAmount(amount);
    setMpesaPhoneNumber('0722000000'); // default mock Safaricom number
    setMpesaSimActive(true);
  };

  const cancelMpesaSim = () => {
    if (mpesaSimOrderId) {
      updateOrderStatus(mpesaSimOrderId, 'Cancelled');
    }
    setMpesaSimActive(false);
    setMpesaSimOrderId(null);
  };

  const confirmMpesaSim = async (pin: string): Promise<boolean> => {
    if (!pin || pin.length < 4) {
      Alert.alert('Error', 'Invalid PIN. Please enter a 4-digit PIN.');
      return false;
    }

    // Simulate network delay
    return new Promise((resolve) => {
      setTimeout(() => {
        // Generate random Safaricom transaction code
        const characters = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';
        let code = 'R'; // starts with R for Safaricom 2026/2027 series
        for (let i = 0; i < 9; i++) {
          code += characters.charAt(Math.floor(Math.random() * characters.length));
        }

        if (mpesaSimOrderId) {
          setOrders((prev) =>
            prev.map((order) =>
              order.id === mpesaSimOrderId
                ? { ...order, status: 'Brewing', mpesaCode: code }
                : order
            )
          );
        }

        setMpesaSimActive(false);
        setMpesaSimOrderId(null);
        resolve(true);
      }, 1500);
    });
  };

  return (
    <KahawaContext.Provider
      value={{
        menu,
        inventory,
        orders,
        currentCart,
        addToCart,
        removeFromCart,
        clearCart,
        updateCartQuantity,
        placeOrder,
        updateOrderStatus,
        restockItem,
        mpesaSimulation: {
          active: mpesaSimActive,
          orderId: mpesaSimOrderId,
          totalAmount: mpesaSimAmount,
          phoneNumber: mpesaPhoneNumber,
          start: startMpesaSim,
          confirm: confirmMpesaSim,
          cancel: cancelMpesaSim,
        },
      }}>
      {children}
    </KahawaContext.Provider>
  );
}

export function useKahawa() {
  const context = useContext(KahawaContext);
  if (!context) {
    throw new Error('useKahawa must be used within a KahawaProvider');
  }
  return context;
}
