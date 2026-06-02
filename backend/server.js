const http = require('node:http');
const path = require('node:path');

const { createKahawaDb } = require('./database');

const PORT = Number(process.env.PORT || 4000);
const DB_FILE = process.env.KAHAWA_DB_FILE || path.join(__dirname, 'kahawa.sqlite');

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
      try {
        resolve(JSON.parse(body));
      } catch {
        reject(Object.assign(new Error('Request body must be valid JSON'), { statusCode: 400 }));
      }
    });
  });
}

function createServer(store = createKahawaDb(DB_FILE)) {
  return http.createServer(async (req, res) => {
    if (req.method === 'OPTIONS') return sendJson(res, 204, {});

    const url = new URL(req.url, `http://${req.headers.host}`);
    const parts = url.pathname.split('/').filter(Boolean);

    try {
      if (req.method === 'GET' && url.pathname === '/api/health') {
        return sendJson(res, 200, { ok: true, service: 'kahawa-api', database: 'sqlite', time: new Date().toISOString() });
      }

      if (req.method === 'GET' && url.pathname === '/api/menu') {
        return sendJson(res, 200, { data: store.listMenu() });
      }

      if (req.method === 'GET' && url.pathname === '/api/inventory') {
        return sendJson(res, 200, { data: store.listInventory() });
      }

      if (req.method === 'PATCH' && parts[0] === 'api' && parts[1] === 'inventory' && parts[3] === 'restock') {
        return sendJson(res, 200, { data: store.restockInventory(parts[2], (await readBody(req)).amount) });
      }

      if (req.method === 'POST' && url.pathname === '/api/orders') {
        return sendJson(res, 201, { data: store.createOrder(await readBody(req)) });
      }

      if (req.method === 'GET' && url.pathname === '/api/orders') {
        return sendJson(res, 200, {
          data: store.listOrders({
            status: url.searchParams.get('status') || undefined,
            from: url.searchParams.get('from') || undefined,
            to: url.searchParams.get('to') || undefined,
          }),
        });
      }

      if (req.method === 'GET' && parts[0] === 'api' && parts[1] === 'orders' && parts[2]) {
        const order = store.getOrder(parts[2]);
        if (!order) throw Object.assign(new Error('Order not found.'), { statusCode: 404 });
        return sendJson(res, 200, { data: order });
      }

      if (req.method === 'PATCH' && parts[0] === 'api' && parts[1] === 'orders' && parts[3] === 'status') {
        return sendJson(res, 200, { data: store.updateOrderStatus(parts[2], (await readBody(req)).status) });
      }

      if (req.method === 'POST' && parts[0] === 'api' && parts[1] === 'payments' && parts[2] === 'mpesa' && parts[4] === 'confirm') {
        return sendJson(res, 200, { data: store.confirmMpesaPayment(parts[3], await readBody(req)) });
      }

      if (req.method === 'POST' && parts[0] === 'api' && parts[1] === 'payments' && parts[2] === 'mpesa' && parts[4] === 'cancel') {
        return sendJson(res, 200, { data: store.updateOrderStatus(parts[3], 'Cancelled') });
      }

      if (req.method === 'GET' && url.pathname === '/api/ledger') {
        return sendJson(res, 200, {
          data: store.listLedger({
            from: url.searchParams.get('from') || undefined,
            to: url.searchParams.get('to') || undefined,
          }),
        });
      }

      if (req.method === 'GET' && url.pathname === '/api/reports/sales') {
        return sendJson(res, 200, {
          data: store.getSalesReport({
            from: url.searchParams.get('from') || undefined,
            to: url.searchParams.get('to') || undefined,
          }),
        });
      }

      return sendJson(res, 404, { error: 'Endpoint not found.' });
    } catch (error) {
      return sendJson(res, error.statusCode || 500, { error: error.message || 'Internal server error.' });
    }
  });
}

if (require.main === module) {
  createServer().listen(PORT, () => console.log(`Kahawa API listening on http://localhost:${PORT} using SQLite database ${DB_FILE}`));
}

module.exports = { createServer };
