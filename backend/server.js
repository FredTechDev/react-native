const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');

const PORT = Number(process.env.PORT || 4000);
const DATA_FILE = process.env.KAHAWA_DATA_FILE || path.join(__dirname, 'data.json');

const PAYMENT_METHODS = new Set(['M-Pesa', 'Cash', 'Card']);
const ORDER_STATUSES = new Set(['Pending Payment', 'Brewing', 'Ready', 'Served', 'Cancelled']);

const INITIAL_MENU = [
  { id: 'espresso-aa', name: 'Kirinyaga AA Espresso', category: 'Coffee', price: 180, image: 'coffee', description: 'Double shot of premium single-origin Kirinyaga AA beans.', ingredients: [{ inventoryId: 'beans', amount: 0.018 }] },
  { id: 'latte', name: 'Kahawa Latte', category: 'Coffee', price: 250, image: 'milk', description: 'Espresso with silky steamed Brookside milk.', ingredients: [{ inventoryId: 'beans', amount: 0.018 }, { inventoryId: 'milk', amount: 0.22 }] },
  { id: 'cappuccino', name: 'Kahawa Cappuccino', category: 'Coffee', price: 240, image: 'cappuccino', description: 'Rich espresso with balanced steamed milk and thick foam.', ingredients: [{ inventoryId: 'beans', amount: 0.018 }, { inventoryId: 'milk', amount: 0.18 }] },
  { id: 'dawa', name: 'House Dawa (Lemon/Ginger)', category: 'Tea & Dawa', price: 200, image: 'lemon', description: 'Popular Kenyan remedy with fresh ginger, lemon, and raw honey.', ingredients: [{ inventoryId: 'ginger', amount: 1 }, { inventoryId: 'lemon', amount: 0.5 }, { inventoryId: 'honey', amount: 0.02 }] },
  { id: 'chai-maziwa', name: 'Chai ya Maziwa (Masala)', category: 'Tea & Dawa', price: 150, image: 'tea', description: 'Steeped Kenyan black tea leaves brewed with milk and cardamom.', ingredients: [{ inventoryId: 'milk', amount: 0.15 }, { inventoryId: 'tea-leaves', amount: 0.005 }, { inventoryId: 'sugar', amount: 0.01 }] },
  { id: 'mandazi', name: 'Mandazi ya Iliki', category: 'Snacks', price: 50, image: 'mandazi', description: 'Soft, cardamom-spiced Kenyan style fried dough.', ingredients: [{ inventoryId: 'mandazi-stock', amount: 1 }] },
  { id: 'mahamri', name: 'Mahamri (Coconut)', category: 'Snacks', price: 60, image: 'mahamri', description: 'Coast-style sweet mahamri made with coconut milk.', ingredients: [{ inventoryId: 'mahamri-stock', amount: 1 }] },
  { id: 'samosa-beef', name: 'Samosa (Beef)', category: 'Snacks', price: 80, image: 'samosa', description: 'Crispy pastry triangle filled with seasoned minced beef and herbs.', ingredients: [{ inventoryId: 'samosa-stock', amount: 1 }] },
];

const INITIAL_INVENTORY = [
  { id: 'beans', name: 'Nyeri/Kirinyaga Beans (AA)', quantity: 2.5, reserved: 0, unit: 'kg', lowThreshold: 0.5 },
  { id: 'milk', name: 'Brookside Fresh Milk', quantity: 12, reserved: 0, unit: 'litres', lowThreshold: 3 },
  { id: 'tea-leaves', name: 'Ketepa Black Tea Leaves', quantity: 1, reserved: 0, unit: 'kg', lowThreshold: 0.2 },
  { id: 'sugar', name: 'Mumias White Sugar', quantity: 5, reserved: 0, unit: 'kg', lowThreshold: 1 },
  { id: 'ginger', name: 'Fresh Ginger Bulbs', quantity: 30, reserved: 0, unit: 'pieces', lowThreshold: 8 },
  { id: 'lemon', name: 'Fresh Yellow Lemons', quantity: 25, reserved: 0, unit: 'pieces', lowThreshold: 6 },
  { id: 'honey', name: 'Pure Baringo Honey', quantity: 3, reserved: 0, unit: 'litres', lowThreshold: 0.8 },
  { id: 'mandazi-stock', name: 'Pre-baked Mandazi', quantity: 15, reserved: 0, unit: 'pcs', lowThreshold: 5 },
  { id: 'mahamri-stock', name: 'Pre-baked Mahamri', quantity: 12, reserved: 0, unit: 'pcs', lowThreshold: 4 },
  { id: 'samosa-stock', name: 'Pre-baked Beef Samosas', quantity: 20, reserved: 0, unit: 'pcs', lowThreshold: 6 },
];

function initialState() {
  return { menu: INITIAL_MENU, inventory: INITIAL_INVENTORY, orders: [], lastOrderNumber: 1026, createdAt: new Date().toISOString() };
}

function roundQty(value) { return Number(value.toFixed(3)); }

function loadState() {
  if (!fs.existsSync(DATA_FILE)) {
    const state = initialState();
    saveState(state);
    return state;
  }
  const state = JSON.parse(fs.readFileSync(DATA_FILE, 'utf8'));
  state.inventory = state.inventory.map((item) => ({ reserved: 0, ...item }));
  return state;
}

function saveState(state) { fs.writeFileSync(DATA_FILE, JSON.stringify(state, null, 2)); }

function sendJson(res, statusCode, payload) {
  res.writeHead(statusCode, {
    'Content-Type': 'application/json',
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Headers': 'Content-Type',
    'Access-Control-Allow-Methods': 'GET,POST,PATCH,OPTIONS',
  });
  res.end(JSON.stringify(payload));
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    let body = '';
    req.on('data', (chunk) => {
      body += chunk;
      if (body.length > 1_000_000) {
        reject(new Error('Request body too large'));
        req.destroy();
      }
    });
    req.on('end', () => {
      if (!body) return resolve({});
      try { resolve(JSON.parse(body)); } catch { reject(new Error('Request body must be valid JSON')); }
    });
  });
}

function availableQuantity(inventoryItem) { return roundQty(inventoryItem.quantity - inventoryItem.reserved); }

function buildOrderItems(state, requestedItems) {
  if (!Array.isArray(requestedItems) || requestedItems.length === 0) throw Object.assign(new Error('Order must contain at least one item.'), { statusCode: 400 });
  return requestedItems.map((item) => {
    const menuItem = state.menu.find((entry) => entry.id === item.menuItemId);
    const quantity = Number(item.quantity);
    if (!menuItem) throw Object.assign(new Error(`Unknown menu item: ${item.menuItemId}`), { statusCode: 400 });
    if (!Number.isInteger(quantity) || quantity <= 0) throw Object.assign(new Error(`Invalid quantity for ${menuItem.name}.`), { statusCode: 400 });
    return { menuItemId: menuItem.id, name: menuItem.name, price: menuItem.price, quantity, customization: typeof item.customization === 'string' ? item.customization.trim() : '' };
  });
}

function inventoryMovementsFor(state, orderItems) {
  const movements = new Map();
  for (const item of orderItems) {
    const menuItem = state.menu.find((entry) => entry.id === item.menuItemId);
    for (const ingredient of menuItem.ingredients) {
      const amount = ingredient.amount * item.quantity;
      movements.set(ingredient.inventoryId, roundQty((movements.get(ingredient.inventoryId) || 0) + amount));
    }
  }
  return Array.from(movements.entries()).map(([inventoryId, amount]) => ({ inventoryId, amount }));
}

function assertStockAvailable(state, movements) {
  for (const movement of movements) {
    const inventoryItem = state.inventory.find((item) => item.id === movement.inventoryId);
    if (!inventoryItem) throw Object.assign(new Error(`Missing inventory item: ${movement.inventoryId}`), { statusCode: 500 });
    if (availableQuantity(inventoryItem) < movement.amount) throw Object.assign(new Error(`Insufficient stock for ${inventoryItem.name}. Available: ${availableQuantity(inventoryItem)} ${inventoryItem.unit}.`), { statusCode: 409 });
  }
}

function applyMovements(state, movements, mode) {
  state.inventory = state.inventory.map((item) => {
    const movement = movements.find((entry) => entry.inventoryId === item.id);
    if (!movement) return item;
    if (mode === 'reserve') return { ...item, reserved: roundQty(item.reserved + movement.amount) };
    if (mode === 'release') return { ...item, reserved: roundQty(Math.max(0, item.reserved - movement.amount)) };
    if (mode === 'deduct') return { ...item, quantity: roundQty(item.quantity - movement.amount) };
    if (mode === 'deductReserved') return { ...item, quantity: roundQty(item.quantity - movement.amount), reserved: roundQty(Math.max(0, item.reserved - movement.amount)) };
    if (mode === 'restoreDeducted') return { ...item, quantity: roundQty(item.quantity + movement.amount) };
    return item;
  });
}

function generateMpesaCode() {
  const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';
  let code = 'R';
  for (let i = 0; i < 9; i += 1) code += chars[Math.floor(Math.random() * chars.length)];
  return code;
}

function serializeInventory(inventory) { return inventory.map((item) => ({ ...item, available: availableQuantity(item), low: availableQuantity(item) <= item.lowThreshold })); }

function createOrder(state, body) {
  const paymentMethod = body.paymentMethod;
  if (!PAYMENT_METHODS.has(paymentMethod)) throw Object.assign(new Error('paymentMethod must be M-Pesa, Cash, or Card.'), { statusCode: 400 });
  const orderItems = buildOrderItems(state, body.items);
  const inventoryMovements = inventoryMovementsFor(state, orderItems);
  assertStockAvailable(state, inventoryMovements);
  const total = orderItems.reduce((sum, item) => sum + item.price * item.quantity, 0);
  const cashPaid = body.cashPaid === undefined ? undefined : Number(body.cashPaid);
  if (paymentMethod === 'Cash' && (!Number.isFinite(cashPaid) || cashPaid < total)) throw Object.assign(new Error('cashPaid must be greater than or equal to the order total.'), { statusCode: 400 });
  state.lastOrderNumber += 1;
  const order = {
    id: `KHW-${state.lastOrderNumber}`,
    customerName: typeof body.customerName === 'string' && body.customerName.trim() ? body.customerName.trim() : 'Walk-in Customer',
    items: orderItems,
    total,
    paymentMethod,
    cashPaid: paymentMethod === 'Cash' ? cashPaid : undefined,
    changeDue: paymentMethod === 'Cash' ? roundQty(cashPaid - total) : undefined,
    phoneNumber: paymentMethod === 'M-Pesa' && typeof body.phoneNumber === 'string' ? body.phoneNumber.trim() : undefined,
    status: paymentMethod === 'M-Pesa' ? 'Pending Payment' : 'Brewing',
    inventoryMovements,
    inventoryState: paymentMethod === 'M-Pesa' ? 'reserved' : 'deducted',
    mpesaCode: undefined,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  };
  applyMovements(state, inventoryMovements, paymentMethod === 'M-Pesa' ? 'reserve' : 'deduct');
  state.orders.unshift(order);
  return order;
}

function cancelOrderInventory(state, order) {
  if (order.inventoryState === 'reserved') {
    applyMovements(state, order.inventoryMovements, 'release');
    order.inventoryState = 'released';
  } else if (order.inventoryState === 'deducted') {
    applyMovements(state, order.inventoryMovements, 'restoreDeducted');
    order.inventoryState = 'restored';
  }
}

function updateOrderStatus(state, orderId, status) {
  if (!ORDER_STATUSES.has(status)) throw Object.assign(new Error('Invalid order status.'), { statusCode: 400 });
  const order = state.orders.find((entry) => entry.id === orderId);
  if (!order) throw Object.assign(new Error('Order not found.'), { statusCode: 404 });
  if (order.status === 'Served' || order.status === 'Cancelled') throw Object.assign(new Error('Finalized orders cannot be changed.'), { statusCode: 409 });
  if (order.status === 'Pending Payment' && status !== 'Cancelled') throw Object.assign(new Error('Pending M-Pesa orders must be confirmed before brewing.'), { statusCode: 409 });
  if (status === 'Served' && order.status !== 'Ready') throw Object.assign(new Error('Only ready orders can be marked served.'), { statusCode: 409 });
  if (status === 'Ready' && order.status !== 'Brewing') throw Object.assign(new Error('Only brewing orders can be marked ready.'), { statusCode: 409 });
  if (status === 'Cancelled') cancelOrderInventory(state, order);
  order.status = status;
  order.updatedAt = new Date().toISOString();
  return order;
}

function confirmMpesaPayment(state, orderId, body) {
  const order = state.orders.find((entry) => entry.id === orderId);
  if (!order) throw Object.assign(new Error('Order not found.'), { statusCode: 404 });
  if (order.paymentMethod !== 'M-Pesa') throw Object.assign(new Error('Only M-Pesa orders can be confirmed here.'), { statusCode: 400 });
  if (order.status !== 'Pending Payment' || order.inventoryState !== 'reserved') throw Object.assign(new Error('M-Pesa order is not awaiting payment.'), { statusCode: 409 });
  const pin = String(body.pin || '');
  if (!/^\d{4}$/.test(pin)) throw Object.assign(new Error('pin must be a 4-digit number.'), { statusCode: 400 });
  applyMovements(state, order.inventoryMovements, 'deductReserved');
  order.status = 'Brewing';
  order.inventoryState = 'deducted';
  order.mpesaCode = body.mpesaCode || generateMpesaCode();
  order.updatedAt = new Date().toISOString();
  return order;
}

function filterByDate(rows, from, to) {
  return rows.filter((row) => {
    const time = new Date(row.createdAt).getTime();
    if (from && time < new Date(from).getTime()) return false;
    if (to && time > new Date(to).getTime()) return false;
    return true;
  });
}

async function handleRequest(req, res) {
  if (req.method === 'OPTIONS') return sendJson(res, 204, {});
  const url = new URL(req.url, `http://${req.headers.host}`);
  const parts = url.pathname.split('/').filter(Boolean);
  const state = loadState();
  try {
    if (req.method === 'GET' && url.pathname === '/api/health') return sendJson(res, 200, { ok: true, service: 'kahawa-api', time: new Date().toISOString() });
    if (req.method === 'GET' && url.pathname === '/api/menu') return sendJson(res, 200, { data: state.menu });
    if (req.method === 'GET' && url.pathname === '/api/inventory') return sendJson(res, 200, { data: serializeInventory(state.inventory) });
    if (req.method === 'PATCH' && parts[0] === 'api' && parts[1] === 'inventory' && parts[3] === 'restock') {
      const body = await readBody(req);
      const amount = Number(body.amount);
      if (!Number.isFinite(amount) || amount <= 0) throw Object.assign(new Error('amount must be a positive number.'), { statusCode: 400 });
      const item = state.inventory.find((entry) => entry.id === parts[2]);
      if (!item) throw Object.assign(new Error('Inventory item not found.'), { statusCode: 404 });
      item.quantity = roundQty(item.quantity + amount);
      saveState(state);
      return sendJson(res, 200, { data: { ...item, available: availableQuantity(item) } });
    }
    if (req.method === 'POST' && url.pathname === '/api/orders') {
      const order = createOrder(state, await readBody(req));
      saveState(state);
      return sendJson(res, 201, { data: order });
    }
    if (req.method === 'GET' && url.pathname === '/api/orders') {
      let orders = state.orders;
      const status = url.searchParams.get('status');
      if (status) orders = orders.filter((order) => order.status === status);
      orders = filterByDate(orders, url.searchParams.get('from'), url.searchParams.get('to'));
      return sendJson(res, 200, { data: orders });
    }
    if (req.method === 'GET' && parts[0] === 'api' && parts[1] === 'orders' && parts[2]) {
      const order = state.orders.find((entry) => entry.id === parts[2]);
      if (!order) throw Object.assign(new Error('Order not found.'), { statusCode: 404 });
      return sendJson(res, 200, { data: order });
    }
    if (req.method === 'PATCH' && parts[0] === 'api' && parts[1] === 'orders' && parts[3] === 'status') {
      const order = updateOrderStatus(state, parts[2], (await readBody(req)).status);
      saveState(state);
      return sendJson(res, 200, { data: order });
    }
    if (req.method === 'POST' && parts[0] === 'api' && parts[1] === 'payments' && parts[2] === 'mpesa' && parts[4] === 'confirm') {
      const order = confirmMpesaPayment(state, parts[3], await readBody(req));
      saveState(state);
      return sendJson(res, 200, { data: order });
    }
    if (req.method === 'POST' && parts[0] === 'api' && parts[1] === 'payments' && parts[2] === 'mpesa' && parts[4] === 'cancel') {
      const order = updateOrderStatus(state, parts[3], 'Cancelled');
      saveState(state);
      return sendJson(res, 200, { data: order });
    }
    if (req.method === 'GET' && url.pathname === '/api/ledger') {
      const served = filterByDate(state.orders.filter((order) => order.status === 'Served'), url.searchParams.get('from'), url.searchParams.get('to'));
      return sendJson(res, 200, { data: served });
    }
    if (req.method === 'GET' && url.pathname === '/api/reports/sales') {
      const served = filterByDate(state.orders.filter((order) => order.status === 'Served'), url.searchParams.get('from'), url.searchParams.get('to'));
      const byPaymentMethod = served.reduce((acc, order) => {
        acc[order.paymentMethod] = (acc[order.paymentMethod] || 0) + order.total;
        return acc;
      }, {});
      return sendJson(res, 200, { data: { orderCount: served.length, totalRevenue: served.reduce((sum, order) => sum + order.total, 0), byPaymentMethod } });
    }
    return sendJson(res, 404, { error: 'Endpoint not found.' });
  } catch (error) {
    return sendJson(res, error.statusCode || 500, { error: error.message || 'Internal server error.' });
  }
}

function createServer() { return http.createServer(handleRequest); }

if (require.main === module) createServer().listen(PORT, () => console.log(`Kahawa API listening on http://localhost:${PORT}`));

module.exports = { createServer, initialState, createOrder, confirmMpesaPayment, updateOrderStatus, serializeInventory };
