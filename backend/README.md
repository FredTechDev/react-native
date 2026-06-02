# Kahawa API

Run the backend:

```bash
npm run api
```

Default base URL:

```txt
http://localhost:4000/api
```

The server uses `backend/kahawa.sqlite` for SQLite persistence. Set `PORT` or `KAHAWA_DB_FILE` to override the defaults.

## Endpoints

| Method | Endpoint | Purpose |
| --- | --- | --- |
| `GET` | `/api/health` | Service health check |
| `GET` | `/api/menu` | List sellable menu items |
| `GET` | `/api/inventory` | List inventory with `available`, `reserved`, and low-stock state |
| `PATCH` | `/api/inventory/:id/restock` | Add stock, body: `{ "amount": 5 }` |
| `POST` | `/api/orders` | Create order and reserve/deduct inventory |
| `GET` | `/api/orders` | List orders; supports `status`, `from`, and `to` query params |
| `GET` | `/api/orders/:id` | Get one order |
| `PATCH` | `/api/orders/:id/status` | Move order status, body: `{ "status": "Ready" }` |
| `POST` | `/api/payments/mpesa/:id/confirm` | Confirm pending M-Pesa order, body: `{ "pin": "1234" }` |
| `POST` | `/api/payments/mpesa/:id/cancel` | Cancel pending M-Pesa order and release stock |
| `GET` | `/api/ledger` | Served orders only; supports `from` and `to` |
| `GET` | `/api/reports/sales` | Sales totals; supports `from` and `to` |

## Create Order

```bash
curl -X POST http://localhost:4000/api/orders \
  -H "Content-Type: application/json" \
  -d '{
    "customerName": "Amina",
    "paymentMethod": "Cash",
    "cashPaid": 500,
    "items": [
      { "menuItemId": "latte", "quantity": 1, "customization": "No sugar" },
      { "menuItemId": "mandazi", "quantity": 2 }
    ]
  }'
```

For `Cash` and `Card`, inventory is deducted immediately because the order is paid or accepted at checkout.

For `M-Pesa`, inventory is reserved first. Confirming the PIN deducts reserved stock; cancelling releases it.

## Status Rules

```txt
Pending Payment -> Brewing -> Ready -> Served
Pending Payment -> Cancelled
Brewing -> Cancelled
Ready -> Cancelled
```

Finalized orders, `Served` and `Cancelled`, cannot be changed.
