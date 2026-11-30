# FoodRush — Full-Stack Food Delivery Platform

A runnable educational portfolio project inspired by food-delivery apps. It demonstrates customer ordering, restaurant operations, delivery workflow, role-based access, coupons, and an admin summary.

## Stack
- Python + Flask (REST-style JSON API)
- SQLite (zero-install local database)
- HTML, CSS, vanilla JavaScript
- Cookie-based Flask sessions and role checks

> The first version intentionally uses SQLite rather than PostgreSQL so it is easy to run and understand. The database layer is isolated in `app.py`, making a later PostgreSQL migration manageable.

## Run locally
1. Install Python 3.10+.
2. Open a terminal in this folder.
3. Create and activate a virtual environment:
   - Windows: `py -m venv .venv` then `.venv\\Scripts\\activate`
   - macOS/Linux: `python3 -m venv .venv` then `source .venv/bin/activate`
4. Install dependencies: `pip install -r requirements.txt`
5. Start the app: `python app.py`
6. Open `http://127.0.0.1:5000`.

The database and demo data are created automatically on first start.

## Demo accounts
| Role | Email | Password |
|---|---|---|
| Customer | customer@foodrush.test | customer123 |
| Restaurant | restaurant@foodrush.test | restaurant123 |
| Delivery | delivery@foodrush.test | delivery123 |
| Admin | admin@foodrush.test | admin123 |

Customer registration is enabled. Demo accounts are for local testing only.

## Main workflows
### Customer
1. Log in as the demo customer.
2. Browse restaurants and open a menu.
3. Add menu items to the cart (one restaurant per order).
4. Enter a delivery address.
5. Optionally use `WELCOME10` on orders of ₹100 or more.
6. Place the order and refresh the order list to see status.

### Restaurant
1. Log in as the demo restaurant.
2. Add menu items using the form.
3. View incoming orders.
4. Advance order status: Accepted → Preparing → Ready for pickup.

### Delivery
1. Log in as demo delivery.
2. Find a Ready for pickup order.
3. Mark it Picked up, then Delivered. The first delivery partner to pick it up becomes assigned.

### Admin
1. Log in as demo admin.
2. View order count, revenue, delivered/cancelled counts, and popular dishes.
3. Admin can update order status for demo/testing.

## Project structure
```
FoodRush/
  app.py
  requirements.txt
  README.md
  docs/
    ARCHITECTURE.md
    API.md
    DATABASE.md
    INTERVIEW_PREP.md
    RESUME.md
  templates/index.html
  static/app.js
  static/style.css
  tests/test_app.py
```

## Current limitations (be honest in interviews)
- No payment gateway; orders are placed without real payments.
- No live GPS, map routing, push notifications, or SMS.
- Delivery partner assignment is first-claim on a ready order, not an optimized dispatch algorithm.
- One restaurant per cart/order.
- Demo restaurant owner has one linked restaurant in the UI.
- No image uploads, ratings/reviews, refunds, tax, delivery-fee calculation, or production monitoring.
- Flask's built-in development server is not for production.
- Demo secret key is for local development. Set a strong `SECRET_KEY` environment variable before any deployment.
- Add CSRF protection, rate limiting, secure cookie settings, migrations, logging, and automated integration tests before production use.

## Next upgrades
1. PostgreSQL + SQLAlchemy migrations.
2. React frontend and reusable components.
3. WebSocket order updates with Flask-SocketIO.
4. Delivery assignment with nearest-partner matching.
5. Payment sandbox integration (e.g. Razorpay test mode).
6. Ratings, restaurant photos, pagination, and filters.
7. Deployment with environment variables and HTTPS.

## API overview
See `docs/API.md`. All endpoints are served from the same Flask origin. JSON requests use `Content-Type: application/json`.
