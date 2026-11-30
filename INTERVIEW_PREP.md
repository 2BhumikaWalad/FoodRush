# FoodRush — Interview Preparation

## 60-second project explanation
FoodRush is a full-stack food-delivery workflow application built with Flask, SQLite, and JavaScript. It supports four roles: customer, restaurant, delivery partner, and admin. Customers browse restaurants, add menu items to a cart, apply a coupon, and place an order. Restaurants manage menu availability and move orders through preparation. Delivery partners claim ready orders and mark them picked up and delivered. Admins view platform-level order and revenue summaries. The backend owns pricing, coupon validation, role authorization, and order persistence.

## Explain these design choices
1. Why calculate totals on the server? Browser data can be modified; server-side pricing prevents trusting manipulated prices.
2. Why snapshot item name and price? Past receipts should not change when a restaurant edits a menu item.
3. Why one restaurant per order? It keeps fulfilment and delivery ownership unambiguous in the MVP.
4. Why role-based authorization? Hiding a button is not security. Every protected endpoint checks the session role on the server.
5. Why hash passwords? A database leak should not reveal users' original passwords.
6. Why SQLite? It makes the demo easy to run. PostgreSQL is a better next step for concurrent production workloads.
7. What is a REST API? A resource-oriented interface using HTTP methods and status codes.
8. What is a database transaction? A group of operations that commit together or roll back together.
9. What is the order lifecycle? Placed, Accepted, Preparing, Ready for pickup, Picked up, Delivered, with cancellation as an alternative.
10. How is a delivery partner assigned? In this demo, the first eligible partner to claim a ready order is assigned.

## Likely technical questions
**Q: How do you prevent a customer from viewing another customer's orders?**  
A: The `/api/orders` query filters by the authenticated customer ID from the session, not an ID supplied by the browser.

**Q: Can a customer change the price in browser devtools?**  
A: The checkout payload contains item IDs and quantities only. The backend reads prices from the database and calculates the total.

**Q: What happens if a menu item becomes unavailable before checkout?**  
A: Checkout rechecks availability and rejects the order if any item is unavailable.

**Q: How are passwords stored?**  
A: PBKDF2-HMAC-SHA256 with a random salt. In a production app I would consider Argon2id or bcrypt and use a mature authentication library.

**Q: What would you improve for production?**  
A: PostgreSQL, migrations, CSRF protection, secure cookie configuration, rate limiting, structured logging, monitoring, payment integration, idempotent checkout, audit logs, and automated tests.

**Q: How would you add live tracking?**  
A: A delivery client would periodically send location updates. The backend would validate and store the latest location, and publish updates over WebSockets. The customer page would render the location on a map. This is not implemented in the current version.

**Q: How would you scale order processing?**  
A: Keep the transactional order write in the database, then publish an order-created event to a queue. Separate workers can handle notifications, dispatch, and analytics asynchronously.

**Q: What are the security risks?**  
A: Session theft, CSRF, brute-force login, injection, insecure secrets, authorization bugs, and unvalidated inputs. Parameterized SQL is used here; CSRF protection, rate limits, secure cookie flags, and production secret management are still required.

## Data structures and concepts to revise
- Hash maps: cart lookup by item ID.
- Relational modeling: one-to-many relationships.
- SQL joins and aggregation.
- Transactions and constraints.
- Authentication vs authorization.
- HTTP methods and status codes.
- Input validation and error handling.
- State machines for order lifecycle.

## Be precise in the interview
Do not claim real payments, live GPS, WebSockets, AI recommendations, microservices, or production-scale deployment. They are future improvements, not features in this codebase.
