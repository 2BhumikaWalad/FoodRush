# Database Design

## Tables
- `users`: identity, email, password hash, role.
- `restaurants`: restaurant profile and owner.
- `menu_items`: food catalog, price, availability.
- `coupons`: percentage discount and minimum subtotal.
- `orders`: customer, restaurant, delivery partner, status, subtotal, discount, total, address, timestamp.
- `order_items`: immutable purchase snapshot (name, quantity, unit price).

## Relationships
- One user with role `restaurant` owns one or more restaurants.
- One restaurant has many menu items.
- One customer has many orders.
- One restaurant receives many orders.
- One order has many order items.
- One delivery user can be assigned many orders over time.

## Useful indexes to add for a production database
```sql
CREATE INDEX idx_restaurant_active ON restaurants(active);
CREATE INDEX idx_menu_restaurant_available ON menu_items(restaurant_id, available);
CREATE INDEX idx_orders_customer_created ON orders(customer_id, created_at);
CREATE INDEX idx_orders_restaurant_status ON orders(restaurant_id, status);
CREATE INDEX idx_orders_delivery_status ON orders(delivery_id, status);
```

## Data integrity notes
- Foreign keys protect references.
- Menu prices must be non-negative.
- Order quantities are validated by the API.
- Server-side checkout re-reads current menu prices and availability.
- The demo uses a single transaction for order creation and item snapshots.
