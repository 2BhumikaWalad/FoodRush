# API Reference

All routes return JSON except `GET /`, which serves the web interface. Authentication is session-cookie based.

| Method | Endpoint | Access | Purpose |
|---|---|---|---|
| GET | `/api/health` | Public | Health check |
| GET | `/api/me` | Public | Current user or null |
| POST | `/api/register` | Public | Create customer account |
| POST | `/api/login` | Public | Start session |
| POST | `/api/logout` | Public | End session |
| GET | `/api/restaurants?q=` | Public | Search restaurants |
| GET | `/api/restaurants/{id}/menu` | Public | Restaurant menu |
| POST | `/api/orders` | Customer | Place order |
| GET | `/api/orders` | Logged-in | Orders visible to current role |
| PATCH | `/api/orders/{id}/status` | Restaurant/Delivery/Admin | Update order status |
| POST | `/api/menu` | Restaurant | Add menu item |
| PATCH | `/api/menu/{id}` | Restaurant | Toggle item availability |
| GET | `/api/restaurant/summary` | Restaurant | Restaurant stats |
| GET | `/api/admin/summary` | Admin | Platform stats |

## Example: place order
```json
{
  "items": [{"item_id": 1, "quantity": 2}],
  "address": "Indiranagar, Bengaluru",
  "coupon": "WELCOME10"
}
```

The backend looks up current item prices. Do not send or trust a price from the browser.

## Example: update status
```json
{"status": "Preparing"}
```

Allowed status transitions are role-limited in this demo. A production implementation should enforce a complete transition graph in one shared service and record an audit trail.
