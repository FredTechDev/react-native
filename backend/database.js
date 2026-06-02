const { DatabaseSync } = require('node:sqlite');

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

function apiError(message, statusCode) {
  return Object.assign(new Error(message), { statusCode });
}

function roundQty(value) {
  return Number(value.toFixed(3));
}

function rowToInventory(row) {
  const available = roundQty(row.quantity - row.reserved);
  return {
    id: row.id,
    name: row.name,
    quantity: row.quantity,
    reserved: row.reserved,
    unit: row.unit,
    lowThreshold: row.low_threshold,
    available,
    low: available <= row.low_threshold,
  };
}

function createKahawaDb(filename) {
  const db = new DatabaseSync(filename);
  db.exec('PRAGMA foreign_keys = ON');
  db.exec('PRAGMA journal_mode = WAL');
  db.exec('PRAGMA busy_timeout = 5000');
  migrate(db);
  seed(db);
  return buildStore(db);
}

function migrate(db) {
  db.exec(`
    CREATE TABLE IF NOT EXISTS app_meta (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS menu_items (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      category TEXT NOT NULL CHECK (category IN ('Coffee', 'Tea & Dawa', 'Snacks')),
      price INTEGER NOT NULL CHECK (price >= 0),
      image TEXT NOT NULL,
      description TEXT NOT NULL,
      active INTEGER NOT NULL DEFAULT 1
    );

    CREATE TABLE IF NOT EXISTS inventory_items (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      quantity REAL NOT NULL CHECK (quantity >= 0),
      reserved REAL NOT NULL DEFAULT 0 CHECK (reserved >= 0),
      unit TEXT NOT NULL,
      low_threshold REAL NOT NULL CHECK (low_threshold >= 0)
    );

    CREATE TABLE IF NOT EXISTS menu_item_ingredients (
      menu_item_id TEXT NOT NULL REFERENCES menu_items(id) ON DELETE CASCADE,
      inventory_item_id TEXT NOT NULL REFERENCES inventory_items(id),
      amount REAL NOT NULL CHECK (amount > 0),
      PRIMARY KEY (menu_item_id, inventory_item_id)
    );

    CREATE TABLE IF NOT EXISTS orders (
      id TEXT PRIMARY KEY,
      customer_name TEXT NOT NULL,
      total INTEGER NOT NULL CHECK (total >= 0),
      payment_method TEXT NOT NULL CHECK (payment_method IN ('M-Pesa', 'Cash', 'Card')),
      cash_paid REAL,
      change_due REAL,
      phone_number TEXT,
      status TEXT NOT NULL CHECK (status IN ('Pending Payment', 'Brewing', 'Ready', 'Served', 'Cancelled')),
      inventory_state TEXT NOT NULL CHECK (inventory_state IN ('reserved', 'deducted', 'released', 'restored')),
      mpesa_code TEXT,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS order_items (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      order_id TEXT NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
      menu_item_id TEXT NOT NULL REFERENCES menu_items(id),
      name TEXT NOT NULL,
      price INTEGER NOT NULL CHECK (price >= 0),
      quantity INTEGER NOT NULL CHECK (quantity > 0),
      customization TEXT NOT NULL DEFAULT ''
    );

    CREATE TABLE IF NOT EXISTS order_inventory_movements (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      order_id TEXT NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
      inventory_item_id TEXT NOT NULL REFERENCES inventory_items(id),
      amount REAL NOT NULL CHECK (amount > 0)
    );

    CREATE INDEX IF NOT EXISTS idx_orders_status ON orders(status);
    CREATE INDEX IF NOT EXISTS idx_orders_created_at ON orders(created_at);
    CREATE INDEX IF NOT EXISTS idx_order_items_order_id ON order_items(order_id);
    CREATE INDEX IF NOT EXISTS idx_movements_order_id ON order_inventory_movements(order_id);
  `);
}

function seed(db) {
  const insertInventory = db.prepare('INSERT OR IGNORE INTO inventory_items (id, name, quantity, reserved, unit, low_threshold) VALUES (?, ?, ?, ?, ?, ?)');
  for (const item of INITIAL_INVENTORY) {
    insertInventory.run(item.id, item.name, item.quantity, item.reserved, item.unit, item.lowThreshold);
  }

  const insertMenu = db.prepare('INSERT OR IGNORE INTO menu_items (id, name, category, price, image, description) VALUES (?, ?, ?, ?, ?, ?)');
  for (const item of INITIAL_MENU) {
    insertMenu.run(item.id, item.name, item.category, item.price, item.image, item.description);
  }

  const insertIngredient = db.prepare('INSERT OR IGNORE INTO menu_item_ingredients (menu_item_id, inventory_item_id, amount) VALUES (?, ?, ?)');
  for (const item of INITIAL_MENU) {
    for (const ingredient of item.ingredients) {
      insertIngredient.run(item.id, ingredient.inventoryId, ingredient.amount);
    }
  }

  db.prepare('INSERT OR IGNORE INTO app_meta (key, value) VALUES (?, ?)').run('last_order_number', '1026');
}

function buildStore(db) {
  function transaction(fn) {
    db.exec('BEGIN IMMEDIATE');
    try {
      const result = fn();
      db.exec('COMMIT');
      return result;
    } catch (error) {
      db.exec('ROLLBACK');
      throw error;
    }
  }

  function listMenu() {
    const items = db.prepare('SELECT id, name, category, price, image, description FROM menu_items WHERE active = 1 ORDER BY rowid').all();
    const ingredientStmt = db.prepare('SELECT inventory_item_id AS inventoryId, amount FROM menu_item_ingredients WHERE menu_item_id = ? ORDER BY rowid');
    return items.map((item) => ({ ...item, ingredients: ingredientStmt.all(item.id) }));
  }

  function listInventory() {
    return db.prepare('SELECT * FROM inventory_items ORDER BY rowid').all().map(rowToInventory);
  }

  function getMenuItem(id) {
    return db.prepare('SELECT id, name, category, price, image, description FROM menu_items WHERE id = ? AND active = 1').get(id);
  }

  function getIngredients(menuItemId) {
    return db.prepare('SELECT inventory_item_id AS inventoryId, amount FROM menu_item_ingredients WHERE menu_item_id = ?').all(menuItemId);
  }

  function buildOrderItems(requestedItems) {
    if (!Array.isArray(requestedItems) || requestedItems.length === 0) {
      throw apiError('Order must contain at least one item.', 400);
    }

    return requestedItems.map((item) => {
      const menuItem = getMenuItem(item.menuItemId);
      const quantity = Number(item.quantity);
      if (!menuItem) throw apiError(`Unknown menu item: ${item.menuItemId}`, 400);
      if (!Number.isInteger(quantity) || quantity <= 0) throw apiError(`Invalid quantity for ${menuItem.name}.`, 400);
      return {
        menuItemId: menuItem.id,
        name: menuItem.name,
        price: menuItem.price,
        quantity,
        customization: typeof item.customization === 'string' ? item.customization.trim() : '',
      };
    });
  }

  function inventoryMovementsFor(orderItems) {
    const movements = new Map();
    for (const item of orderItems) {
      for (const ingredient of getIngredients(item.menuItemId)) {
        const amount = ingredient.amount * item.quantity;
        movements.set(ingredient.inventoryId, roundQty((movements.get(ingredient.inventoryId) || 0) + amount));
      }
    }
    return Array.from(movements.entries()).map(([inventoryId, amount]) => ({ inventoryId, amount }));
  }

  function assertStockAvailable(movements) {
    const getInventory = db.prepare('SELECT * FROM inventory_items WHERE id = ?');
    for (const movement of movements) {
      const inventoryItem = getInventory.get(movement.inventoryId);
      if (!inventoryItem) throw apiError(`Missing inventory item: ${movement.inventoryId}`, 500);
      const available = roundQty(inventoryItem.quantity - inventoryItem.reserved);
      if (available < movement.amount) {
        throw apiError(`Insufficient stock for ${inventoryItem.name}. Available: ${available} ${inventoryItem.unit}.`, 409);
      }
    }
  }

  function applyMovements(movements, mode) {
    const reserve = db.prepare('UPDATE inventory_items SET reserved = ROUND(reserved + ?, 3) WHERE id = ?');
    const release = db.prepare('UPDATE inventory_items SET reserved = ROUND(MAX(0, reserved - ?), 3) WHERE id = ?');
    const deduct = db.prepare('UPDATE inventory_items SET quantity = ROUND(quantity - ?, 3) WHERE id = ?');
    const deductReserved = db.prepare('UPDATE inventory_items SET quantity = ROUND(quantity - ?, 3), reserved = ROUND(MAX(0, reserved - ?), 3) WHERE id = ?');
    const restore = db.prepare('UPDATE inventory_items SET quantity = ROUND(quantity + ?, 3) WHERE id = ?');

    for (const movement of movements) {
      if (mode === 'reserve') reserve.run(movement.amount, movement.inventoryId);
      if (mode === 'release') release.run(movement.amount, movement.inventoryId);
      if (mode === 'deduct') deduct.run(movement.amount, movement.inventoryId);
      if (mode === 'deductReserved') deductReserved.run(movement.amount, movement.amount, movement.inventoryId);
      if (mode === 'restoreDeducted') restore.run(movement.amount, movement.inventoryId);
    }
  }

  function nextOrderId() {
    const current = Number(db.prepare('SELECT value FROM app_meta WHERE key = ?').get('last_order_number').value);
    const next = current + 1;
    db.prepare('UPDATE app_meta SET value = ? WHERE key = ?').run(String(next), 'last_order_number');
    return `KHW-${next}`;
  }

  function createOrder(body) {
    return transaction(() => {
      const paymentMethod = body.paymentMethod;
      if (!PAYMENT_METHODS.has(paymentMethod)) throw apiError('paymentMethod must be M-Pesa, Cash, or Card.', 400);

      const orderItems = buildOrderItems(body.items);
      const inventoryMovements = inventoryMovementsFor(orderItems);
      assertStockAvailable(inventoryMovements);

      const total = orderItems.reduce((sum, item) => sum + item.price * item.quantity, 0);
      const cashPaid = body.cashPaid === undefined ? null : Number(body.cashPaid);
      if (paymentMethod === 'Cash' && (!Number.isFinite(cashPaid) || cashPaid < total)) {
        throw apiError('cashPaid must be greater than or equal to the order total.', 400);
      }

      const now = new Date().toISOString();
      const orderId = nextOrderId();
      const inventoryState = paymentMethod === 'M-Pesa' ? 'reserved' : 'deducted';
      const status = paymentMethod === 'M-Pesa' ? 'Pending Payment' : 'Brewing';
      const changeDue = paymentMethod === 'Cash' ? roundQty(cashPaid - total) : null;

      db.prepare(`
        INSERT INTO orders (id, customer_name, total, payment_method, cash_paid, change_due, phone_number, status, inventory_state, created_at, updated_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `).run(
        orderId,
        typeof body.customerName === 'string' && body.customerName.trim() ? body.customerName.trim() : 'Walk-in Customer',
        total,
        paymentMethod,
        paymentMethod === 'Cash' ? cashPaid : null,
        changeDue,
        paymentMethod === 'M-Pesa' && typeof body.phoneNumber === 'string' ? body.phoneNumber.trim() : null,
        status,
        inventoryState,
        now,
        now
      );

      const insertItem = db.prepare('INSERT INTO order_items (order_id, menu_item_id, name, price, quantity, customization) VALUES (?, ?, ?, ?, ?, ?)');
      for (const item of orderItems) {
        insertItem.run(orderId, item.menuItemId, item.name, item.price, item.quantity, item.customization);
      }

      const insertMovement = db.prepare('INSERT INTO order_inventory_movements (order_id, inventory_item_id, amount) VALUES (?, ?, ?)');
      for (const movement of inventoryMovements) {
        insertMovement.run(orderId, movement.inventoryId, movement.amount);
      }

      applyMovements(inventoryMovements, paymentMethod === 'M-Pesa' ? 'reserve' : 'deduct');
      return getOrder(orderId);
    });
  }

  function getOrder(orderId) {
    const order = db.prepare('SELECT * FROM orders WHERE id = ?').get(orderId);
    if (!order) return null;
    return serializeOrder(order);
  }

  function serializeOrder(row) {
    return {
      id: row.id,
      customerName: row.customer_name,
      items: db.prepare('SELECT menu_item_id AS menuItemId, name, price, quantity, customization FROM order_items WHERE order_id = ? ORDER BY id').all(row.id),
      total: row.total,
      paymentMethod: row.payment_method,
      cashPaid: row.cash_paid ?? undefined,
      changeDue: row.change_due ?? undefined,
      phoneNumber: row.phone_number ?? undefined,
      status: row.status,
      inventoryMovements: db.prepare('SELECT inventory_item_id AS inventoryId, amount FROM order_inventory_movements WHERE order_id = ? ORDER BY id').all(row.id),
      inventoryState: row.inventory_state,
      mpesaCode: row.mpesa_code ?? undefined,
      createdAt: row.created_at,
      updatedAt: row.updated_at,
    };
  }

  function listOrders(filters = {}) {
    const clauses = [];
    const args = [];
    if (filters.status) {
      clauses.push('status = ?');
      args.push(filters.status);
    }
    if (filters.from) {
      clauses.push('created_at >= ?');
      args.push(filters.from);
    }
    if (filters.to) {
      clauses.push('created_at <= ?');
      args.push(filters.to);
    }
    const where = clauses.length ? `WHERE ${clauses.join(' AND ')}` : '';
    return db.prepare(`SELECT * FROM orders ${where} ORDER BY created_at DESC`).all(...args).map(serializeOrder);
  }

  function updateOrderStatus(orderId, status) {
    return transaction(() => {
      if (!ORDER_STATUSES.has(status)) throw apiError('Invalid order status.', 400);
      const order = getOrder(orderId);
      if (!order) throw apiError('Order not found.', 404);
      if (order.status === 'Served' || order.status === 'Cancelled') throw apiError('Finalized orders cannot be changed.', 409);
      if (order.status === 'Pending Payment' && status !== 'Cancelled') throw apiError('Pending M-Pesa orders must be confirmed before brewing.', 409);
      if (status === 'Served' && order.status !== 'Ready') throw apiError('Only ready orders can be marked served.', 409);
      if (status === 'Ready' && order.status !== 'Brewing') throw apiError('Only brewing orders can be marked ready.', 409);

      let nextInventoryState = order.inventoryState;
      if (status === 'Cancelled') {
        if (order.inventoryState === 'reserved') {
          applyMovements(order.inventoryMovements, 'release');
          nextInventoryState = 'released';
        } else if (order.inventoryState === 'deducted') {
          applyMovements(order.inventoryMovements, 'restoreDeducted');
          nextInventoryState = 'restored';
        }
      }

      db.prepare('UPDATE orders SET status = ?, inventory_state = ?, updated_at = ? WHERE id = ?').run(status, nextInventoryState, new Date().toISOString(), orderId);
      return getOrder(orderId);
    });
  }

  function generateMpesaCode() {
    const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';
    let code = 'R';
    for (let i = 0; i < 9; i += 1) code += chars[Math.floor(Math.random() * chars.length)];
    return code;
  }

  function confirmMpesaPayment(orderId, body) {
    return transaction(() => {
      const order = getOrder(orderId);
      if (!order) throw apiError('Order not found.', 404);
      if (order.paymentMethod !== 'M-Pesa') throw apiError('Only M-Pesa orders can be confirmed here.', 400);
      if (order.status !== 'Pending Payment' || order.inventoryState !== 'reserved') throw apiError('M-Pesa order is not awaiting payment.', 409);
      const pin = String(body.pin || '');
      if (!/^\d{4}$/.test(pin)) throw apiError('pin must be a 4-digit number.', 400);

      applyMovements(order.inventoryMovements, 'deductReserved');
      db.prepare('UPDATE orders SET status = ?, inventory_state = ?, mpesa_code = ?, updated_at = ? WHERE id = ?')
        .run('Brewing', 'deducted', body.mpesaCode || generateMpesaCode(), new Date().toISOString(), orderId);
      return getOrder(orderId);
    });
  }

  function restockInventory(itemId, amount) {
    return transaction(() => {
      const numericAmount = Number(amount);
      if (!Number.isFinite(numericAmount) || numericAmount <= 0) throw apiError('amount must be a positive number.', 400);
      const result = db.prepare('UPDATE inventory_items SET quantity = ROUND(quantity + ?, 3) WHERE id = ?').run(numericAmount, itemId);
      if (result.changes === 0) throw apiError('Inventory item not found.', 404);
      return rowToInventory(db.prepare('SELECT * FROM inventory_items WHERE id = ?').get(itemId));
    });
  }

  function listLedger(filters = {}) {
    return listOrders({ ...filters, status: 'Served' });
  }

  function getSalesReport(filters = {}) {
    const served = listLedger(filters);
    const byPaymentMethod = served.reduce((acc, order) => {
      acc[order.paymentMethod] = (acc[order.paymentMethod] || 0) + order.total;
      return acc;
    }, {});
    return {
      orderCount: served.length,
      totalRevenue: served.reduce((sum, order) => sum + order.total, 0),
      byPaymentMethod,
    };
  }

  return {
    close: () => db.close(),
    listMenu,
    listInventory,
    restockInventory,
    createOrder,
    listOrders,
    getOrder,
    updateOrderStatus,
    confirmMpesaPayment,
    listLedger,
    getSalesReport,
  };
}

module.exports = { createKahawaDb };
