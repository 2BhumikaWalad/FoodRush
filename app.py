from flask import Flask, request, jsonify, session, render_template, redirect
import sqlite3, os, hashlib, secrets
from functools import wraps
from datetime import datetime

BASE = os.path.dirname(os.path.abspath(__file__))
DB_PATH = os.path.join(BASE, "foodrush.db")
app = Flask(__name__)
app.secret_key = os.environ.get("SECRET_KEY", "dev-only-change-this-secret")

STATUSES = ["Placed", "Accepted", "Preparing", "Ready for pickup", "Picked up", "Delivered", "Cancelled"]

def db():
    conn = sqlite3.connect(DB_PATH)
    conn.row_factory = sqlite3.Row
    conn.execute("PRAGMA foreign_keys = ON")
    return conn

def pw_hash(password, salt=None):
    salt = salt or secrets.token_hex(16)
    digest = hashlib.pbkdf2_hmac("sha256", password.encode(), salt.encode(), 120000).hex()
    return f"{salt}${digest}"

def verify_pw(password, stored):
    try:
        salt, digest = stored.split("$", 1)
        return secrets.compare_digest(pw_hash(password, salt).split("$", 1)[1], digest)
    except Exception:
        return False

def init_db():
    conn = db()
    conn.executescript("""
    CREATE TABLE IF NOT EXISTS users(
      id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT NOT NULL, email TEXT UNIQUE NOT NULL,
      password_hash TEXT NOT NULL, role TEXT NOT NULL CHECK(role IN ('customer','restaurant','delivery','admin'))
    );
    CREATE TABLE IF NOT EXISTS restaurants(
      id INTEGER PRIMARY KEY AUTOINCREMENT, owner_id INTEGER NOT NULL REFERENCES users(id),
      name TEXT NOT NULL, cuisine TEXT NOT NULL, area TEXT NOT NULL, description TEXT DEFAULT '',
      active INTEGER NOT NULL DEFAULT 1
    );
    CREATE TABLE IF NOT EXISTS menu_items(
      id INTEGER PRIMARY KEY AUTOINCREMENT, restaurant_id INTEGER NOT NULL REFERENCES restaurants(id) ON DELETE CASCADE,
      name TEXT NOT NULL, description TEXT DEFAULT '', price REAL NOT NULL CHECK(price >= 0),
      category TEXT DEFAULT 'Main', available INTEGER NOT NULL DEFAULT 1
    );
    CREATE TABLE IF NOT EXISTS coupons(
      code TEXT PRIMARY KEY, percent INTEGER NOT NULL, min_order REAL NOT NULL DEFAULT 0,
      active INTEGER NOT NULL DEFAULT 1
    );
    CREATE TABLE IF NOT EXISTS orders(
      id INTEGER PRIMARY KEY AUTOINCREMENT, customer_id INTEGER NOT NULL REFERENCES users(id),
      restaurant_id INTEGER NOT NULL REFERENCES restaurants(id), delivery_id INTEGER REFERENCES users(id),
      status TEXT NOT NULL DEFAULT 'Placed', subtotal REAL NOT NULL, discount REAL NOT NULL DEFAULT 0,
      total REAL NOT NULL, coupon_code TEXT, address TEXT NOT NULL, created_at TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS order_items(
      id INTEGER PRIMARY KEY AUTOINCREMENT, order_id INTEGER NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
      item_id INTEGER REFERENCES menu_items(id), item_name TEXT NOT NULL, quantity INTEGER NOT NULL,
      unit_price REAL NOT NULL
    );
    """)
    if conn.execute("SELECT COUNT(*) FROM users").fetchone()[0] == 0:
        demo_users = [
          ("Demo Customer","customer@foodrush.test","customer123","customer"),
          ("Demo Restaurant","restaurant@foodrush.test","restaurant123","restaurant"),
          ("Demo Delivery","delivery@foodrush.test","delivery123","delivery"),
          ("Demo Admin","admin@foodrush.test","admin123","admin")
        ]
        ids = {}
        for name,email,pw,role in demo_users:
            cur = conn.execute("INSERT INTO users(name,email,password_hash,role) VALUES(?,?,?,?)",
                               (name,email,pw_hash(pw),role))
            ids[role] = cur.lastrowid
        r1 = conn.execute("INSERT INTO restaurants(owner_id,name,cuisine,area,description) VALUES(?,?,?,?,?)",
                          (ids["restaurant"],"Bengaluru Bites","South Indian","Indiranagar","Comfort food, made fresh.")).lastrowid
        r2 = conn.execute("INSERT INTO restaurants(owner_id,name,cuisine,area,description) VALUES(?,?,?,?,?)",
                          (ids["restaurant"],"Green Bowl Co.","Healthy","Koramangala","Fresh bowls and wraps.")).lastrowid
        menu = [
          (r1,"Masala Dosa","Crispy dosa with potato masala",90,"Breakfast"),
          (r1,"Idli Vada","Steamed idli and vada",65,"Breakfast"),
          (r1,"Paneer Rice Bowl","Rice with paneer curry",160,"Meals"),
          (r2,"Paneer Power Bowl","Protein-rich paneer bowl",210,"Bowls"),
          (r2,"Veggie Wrap","Grilled vegetable wrap",130,"Wraps")
        ]
        conn.executemany("INSERT INTO menu_items(restaurant_id,name,description,price,category) VALUES(?,?,?,?,?)", menu)
        conn.execute("INSERT INTO coupons(code,percent,min_order) VALUES('WELCOME10',10,100)")
    conn.commit()
    conn.close()

def current_user():
    if not session.get("user_id"): return None
    conn = db()
    user = conn.execute("SELECT id,name,email,role FROM users WHERE id=?", (session["user_id"],)).fetchone()
    conn.close()
    return dict(user) if user else None

def login_required(fn):
    @wraps(fn)
    def wrapper(*args, **kwargs):
        if not current_user(): return jsonify(error="Please log in first."), 401
        return fn(*args, **kwargs)
    return wrapper

def roles(*allowed):
    def deco(fn):
        @wraps(fn)
        def wrapper(*args, **kwargs):
            user = current_user()
            if not user: return jsonify(error="Please log in first."), 401
            if user["role"] not in allowed: return jsonify(error="You do not have permission for this action."), 403
            return fn(*args, **kwargs)
        return wrapper
    return deco

@app.get("/dashboard")
def home():
    if current_user():
        return redirect("/dashboard")
    return render_template("index.html")


@app.get("/dashboard")
def dashboard():
    if not current_user():
        return redirect("/")
    return render_template("index.html")

@app.get("/api/me")
def me():
    return jsonify(user=current_user())

@app.post("/api/register")
def register():
    data = request.get_json(force=True)
    name, email, password = (data.get(k,"").strip() for k in ("name","email","password"))
    if not name or not email or len(password) < 8:
        return jsonify(error="Enter a name, email, and password of at least 8 characters."), 400
    conn = db()
    try:
        conn.execute("INSERT INTO users(name,email,password_hash,role) VALUES(?,?,?,?)",
                     (name,email.lower(),pw_hash(password),"customer"))
        conn.commit()
    except sqlite3.IntegrityError:
        conn.close()
        return jsonify(error="That email is already registered."), 409
    conn.close()
    return jsonify(message="Account created. You can now log in.")

@app.post("/api/login")
def login():
    data = request.get_json(force=True)
    conn = db()
    user = conn.execute("SELECT * FROM users WHERE email=?", (data.get("email","").lower().strip(),)).fetchone()
    conn.close()
    if not user or not verify_pw(data.get("password",""), user["password_hash"]):
        return jsonify(error="Invalid email or password."), 401
    session.clear()
    session["user_id"] = user["id"]
    return jsonify(user={"id":user["id"],"name":user["name"],"email":user["email"],"role":user["role"]})

@app.post("/api/logout")
def logout():
    session.clear()
    return jsonify(message="Logged out.")

@app.get("/api/restaurants")
def restaurants():
    q = request.args.get("q","").strip()
    conn = db()
    rows = conn.execute("""SELECT r.*, ROUND(AVG(m.price),2) AS avg_price
      FROM restaurants r LEFT JOIN menu_items m ON m.restaurant_id=r.id AND m.available=1
      WHERE r.active=1 AND (r.name LIKE ? OR r.cuisine LIKE ? OR r.area LIKE ?)
      GROUP BY r.id ORDER BY r.name""", (f"%{q}%",f"%{q}%",f"%{q}%")).fetchall()
    conn.close()
    return jsonify(restaurants=[dict(x) for x in rows])

@app.get("/api/restaurants/<int:rid>/menu")
def menu(rid):
    conn = db()
    r = conn.execute("SELECT * FROM restaurants WHERE id=? AND active=1",(rid,)).fetchone()
    rows = conn.execute("SELECT * FROM menu_items WHERE restaurant_id=? AND available=1 ORDER BY category,name",(rid,)).fetchall()
    conn.close()
    if not r: return jsonify(error="Restaurant not found."),404
    return jsonify(restaurant=dict(r),items=[dict(x) for x in rows])

@app.post("/api/orders")
@roles("customer")
def create_order():
    data = request.get_json(force=True)
    items = data.get("items",[])
    address = data.get("address","").strip()
    if not items or not address: return jsonify(error="Add food and a delivery address."),400
    conn = db()
    restaurant_id = None
    clean, subtotal = [], 0
    for line in items:
        try: iid, qty = int(line["item_id"]), int(line["quantity"])
        except Exception: conn.close(); return jsonify(error="Invalid cart item."),400
        if qty < 1 or qty > 20: conn.close(); return jsonify(error="Quantity must be between 1 and 20."),400
        row = conn.execute("""SELECT m.*,r.id AS rid FROM menu_items m JOIN restaurants r ON r.id=m.restaurant_id
                              WHERE m.id=? AND m.available=1 AND r.active=1""",(iid,)).fetchone()
        if not row: conn.close(); return jsonify(error="A cart item is no longer available."),400
        if restaurant_id is None: restaurant_id = row["rid"]
        if restaurant_id != row["rid"]: conn.close(); return jsonify(error="Order from one restaurant at a time."),400
        clean.append((row,qty)); subtotal += row["price"]*qty
    coupon_code = data.get("coupon","").strip().upper()
    discount = 0
    if coupon_code:
        coupon = conn.execute("SELECT * FROM coupons WHERE code=? AND active=1",(coupon_code,)).fetchone()
        if coupon and subtotal >= coupon["min_order"]: discount = round(subtotal*coupon["percent"]/100,2)
        else: conn.close(); return jsonify(error="Coupon is invalid or minimum order is not met."),400
    cur = conn.execute("""INSERT INTO orders(customer_id,restaurant_id,status,subtotal,discount,total,coupon_code,address,created_at)
                          VALUES(?,?,?,?,?,?,?,?,?)""",
                       (session["user_id"],restaurant_id,"Placed",subtotal,discount,round(subtotal-discount,2),
                        coupon_code or None,address,datetime.now().isoformat(timespec="seconds")))
    oid = cur.lastrowid
    for row,qty in clean:
        conn.execute("INSERT INTO order_items(order_id,item_id,item_name,quantity,unit_price) VALUES(?,?,?,?,?)",
                     (oid,row["id"],row["name"],qty,row["price"]))
    conn.commit(); conn.close()
    return jsonify(message="Order placed.",order_id=oid),201

@app.get("/api/orders")
@login_required
def list_orders():
    user = current_user()
    conn = db()
    if user["role"] == "customer":
        rows = conn.execute("""SELECT o.*,r.name AS restaurant_name,u.name AS customer_name,d.name AS delivery_name
          FROM orders o JOIN restaurants r ON r.id=o.restaurant_id JOIN users u ON u.id=o.customer_id
          LEFT JOIN users d ON d.id=o.delivery_id WHERE o.customer_id=? ORDER BY o.id DESC""",(user["id"],)).fetchall()
    elif user["role"] == "restaurant":
        rows = conn.execute("""SELECT o.*,r.name AS restaurant_name,u.name AS customer_name,d.name AS delivery_name
          FROM orders o JOIN restaurants r ON r.id=o.restaurant_id JOIN users u ON u.id=o.customer_id
          LEFT JOIN users d ON d.id=o.delivery_id WHERE r.owner_id=? ORDER BY o.id DESC""",(user["id"],)).fetchall()
    elif user["role"] == "delivery":
        rows = conn.execute("""SELECT o.*,r.name AS restaurant_name,u.name AS customer_name,d.name AS delivery_name
          FROM orders o JOIN restaurants r ON r.id=o.restaurant_id JOIN users u ON u.id=o.customer_id
          LEFT JOIN users d ON d.id=o.delivery_id WHERE o.delivery_id=? OR (o.delivery_id IS NULL AND o.status='Ready for pickup')
          ORDER BY o.id DESC""",(user["id"],)).fetchall()
    else:
        rows = conn.execute("""SELECT o.*,r.name AS restaurant_name,u.name AS customer_name,d.name AS delivery_name
          FROM orders o JOIN restaurants r ON r.id=o.restaurant_id JOIN users u ON u.id=o.customer_id
          LEFT JOIN users d ON d.id=o.delivery_id ORDER BY o.id DESC""").fetchall()
    result=[]
    for row in rows:
        x=dict(row)
        x["items"]=[dict(i) for i in conn.execute("SELECT item_name,quantity,unit_price FROM order_items WHERE order_id=?",(x["id"],))]
        result.append(x)
    conn.close()
    return jsonify(orders=result)

@app.patch("/api/orders/<int:oid>/status")
@roles("restaurant","delivery","admin")
def update_status(oid):
    data = request.get_json(force=True)
    status = data.get("status")
    user = current_user()
    conn = db()
    order = conn.execute("SELECT o.*,r.owner_id FROM orders o JOIN restaurants r ON r.id=o.restaurant_id WHERE o.id=?",(oid,)).fetchone()
    if not order: conn.close(); return jsonify(error="Order not found."),404
    allowed = {
      "restaurant": ["Accepted","Preparing","Ready for pickup","Cancelled"],
      "delivery": ["Picked up","Delivered"],
      "admin": STATUSES
    }[user["role"]]
    if status not in allowed: conn.close(); return jsonify(error="Status is not allowed for this role."),400
    if user["role"]=="restaurant" and order["owner_id"] != user["id"]:
        conn.close(); return jsonify(error="This order belongs to another restaurant."),403
    if user["role"]=="delivery":
        if status=="Picked up" and order["status"]!="Ready for pickup":
            conn.close(); return jsonify(error="The restaurant must mark the order ready first."),400
        if status=="Delivered" and order["status"]!="Picked up":
            conn.close(); return jsonify(error="Mark the order picked up first."),400
        if order["delivery_id"] not in (None,user["id"]):
            conn.close(); return jsonify(error="This order is assigned to another partner."),403
        conn.execute("UPDATE orders SET delivery_id=? WHERE id=?",(user["id"],oid))
    conn.execute("UPDATE orders SET status=? WHERE id=?",(status,oid))
    conn.commit(); conn.close()
    return jsonify(message="Order status updated.")

@app.post("/api/menu")
@roles("restaurant")
def add_menu_item():
    data=request.get_json(force=True)
    try: price=float(data.get("price"))
    except Exception: return jsonify(error="Enter a valid price."),400
    if not data.get("name","").strip() or price<0: return jsonify(error="Name and non-negative price are required."),400
    conn=db()
    r=conn.execute("SELECT id FROM restaurants WHERE owner_id=? AND active=1 ORDER BY id LIMIT 1",(session["user_id"],)).fetchone()
    if not r: conn.close(); return jsonify(error="No active restaurant is linked to this account."),400
    cur=conn.execute("INSERT INTO menu_items(restaurant_id,name,description,price,category) VALUES(?,?,?,?,?)",
      (r["id"],data["name"].strip(),data.get("description",""),price,data.get("category","Main")))
    conn.commit(); item_id=cur.lastrowid; conn.close()
    return jsonify(message="Menu item added.",item_id=item_id),201

@app.patch("/api/menu/<int:iid>")
@roles("restaurant")
def toggle_menu_item(iid):
    conn=db()
    row=conn.execute("""SELECT m.* FROM menu_items m JOIN restaurants r ON r.id=m.restaurant_id
                        WHERE m.id=? AND r.owner_id=?""",(iid,session["user_id"])).fetchone()
    if not row: conn.close(); return jsonify(error="Menu item not found."),404
    available=0 if row["available"] else 1
    conn.execute("UPDATE menu_items SET available=? WHERE id=?",(available,iid))
    conn.commit(); conn.close()
    return jsonify(message="Availability updated.",available=available)

@app.get("/api/admin/summary")
@roles("admin")
def admin_summary():
    conn=db()
    totals=conn.execute("""SELECT COUNT(*) orders, COALESCE(SUM(total),0) revenue,
      SUM(CASE WHEN status='Delivered' THEN 1 ELSE 0 END) delivered,
      SUM(CASE WHEN status='Cancelled' THEN 1 ELSE 0 END) cancelled FROM orders""").fetchone()
    popular=conn.execute("""SELECT item_name,SUM(quantity) quantity FROM order_items
      GROUP BY item_name ORDER BY quantity DESC LIMIT 5""").fetchall()
    conn.close()
    return jsonify(totals=dict(totals),popular=[dict(x) for x in popular])

@app.get("/api/restaurant/summary")
@roles("restaurant")
def restaurant_summary():
    conn=db()
    row=conn.execute("""SELECT COUNT(*) orders,COALESCE(SUM(o.total),0) revenue,
      SUM(CASE WHEN o.status='Delivered' THEN 1 ELSE 0 END) delivered
      FROM orders o JOIN restaurants r ON r.id=o.restaurant_id WHERE r.owner_id=?""",(session["user_id"],)).fetchone()
    conn.close()
    return jsonify(summary=dict(row))

@app.get("/api/health")
def health():
    return jsonify(status="ok",service="FoodRush API")

# Initialize database when the application starts
init_db()

if __name__ == "__main__":
    app.run(debug=True, port=5000)
