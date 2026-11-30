# FoodRush Architecture

## High-level design
Browser (HTML/CSS/JavaScript) → Flask routes (JSON API) → SQLite database.

The browser is responsible for rendering views and maintaining a temporary cart. The server is the source of truth for user identity, role permissions, menu availability, coupon calculation, and order totals.

## Request lifecycle
1. A browser sends a request to an `/api/...` endpoint.
2. Flask reads the session cookie to identify the logged-in user.
3. Authentication and role decorators validate access.
4. The route validates input and queries/updates SQLite.
5. Flask returns JSON; the browser updates the page.

## Role model
- customer: browse, place orders, view own orders.
- restaurant: manage its menu, view orders for its restaurant, update preparation status.
- delivery: view ready/unassigned or assigned orders, claim and complete delivery.
- admin: view all orders and platform summary, update statuses.

## Order lifecycle
Placed → Accepted → Preparing → Ready for pickup → Picked up → Delivered.

Cancelled is an alternate terminal state. The demo enforces role-specific status permissions and checks that a delivery partner cannot pick up before the restaurant marks an order ready.

## Important design decisions
- Server calculates prices and discounts from database values; it does not trust client-submitted prices.
- An order is restricted to a single restaurant to avoid ambiguous split fulfilment.
- Order item names and unit prices are copied into `order_items` at checkout. This preserves historical order details if a menu price later changes.
- Passwords are hashed with PBKDF2-HMAC-SHA256 and random salts, never stored as plaintext.
- SQLite foreign keys are enabled on each connection.

## Scaling discussion
For a larger system, separate identity, catalog, ordering, dispatch, and notification concerns into modules/services. Use PostgreSQL for concurrent writes, Redis for caching/queues, a message broker for asynchronous events, WebSockets for live status, and object storage/CDN for images. Introduce idempotency keys for checkout and payment webhooks.
