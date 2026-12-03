
const $ = s => document.querySelector(s);

let me = null;
let cart = [];
let selectedRestaurant = null;

// API helper
async function api(url, opts = {}) {
    const r = await fetch(url, {
        headers: {
            "Content-Type": "application/json",
            ...(opts.headers || {})
        },
        ...opts
    });

    let d = {};

    try {
        d = await r.json();
    } catch {}

    if (!r.ok) {
        throw Error(d.error || "Something went wrong");
    }

    return d;
}

// Notifications
function toast(s) {
    const el = $("#toast");
    if (!el) return;

    el.textContent = s;
    el.style.display = "block";

    setTimeout(() => {
        el.style.display = "none";
    }, 3000);
}

// Currency format
function money(n) {
    return "₹" + Number(n).toFixed(2);
}

// Show correct dashboard according to role
function showRole() {
    ["customer", "restaurant", "delivery", "admin"].forEach(x => {
        const view = $("#" + x + "-view");
        if (view) {
            view.hidden = me.role !== x;
        }
    });

    const auth = $("#auth");
    if (auth) auth.hidden = true;

    const app = $("#app");
    if (app) app.hidden = false;

    const welcome = $("#welcome");
    if (welcome) welcome.textContent = "Hello, " + me.name;

    const navUser = $("#nav-user");
    if (navUser) navUser.textContent = me.role.toUpperCase();

    const roleHint = $("#role-hint");

    if (roleHint) {
        roleHint.textContent = ({
            customer: "Browse restaurants and place an order.",
            restaurant: "Manage your menu and incoming orders.",
            delivery: "Pick up ready orders and complete deliveries.",
            admin: "Monitor platform orders and revenue."
        })[me.role] || "";
    }
}

// Login
const loginForm = $("#login-form");

if (loginForm) {
    loginForm.onsubmit = async e => {
        e.preventDefault();

        try {
            const f = new FormData(e.target);

            await api("/api/login", {
                method: "POST",
                body: JSON.stringify(Object.fromEntries(f))
            });

            window.location.href = "/dashboard";

        } catch (x) {
            toast(x.message);
        }
    };
}

// Customer registration
const registerForm = $("#register-form");

if (registerForm) {
    registerForm.onsubmit = async e => {
        e.preventDefault();

        try {
            const f = new FormData(e.target);

            await api("/api/register", {
                method: "POST",
                body: JSON.stringify(Object.fromEntries(f))
            });

            await api("/api/login", {
                method: "POST",
                body: JSON.stringify({
                    email: f.get("email"),
                    password: f.get("password")
                })
            });

            window.location.href = "/dashboard";

        } catch (x) {
            toast(x.message);
        }
    };
}

// Load logged-in user
async function loadMe() {
    const d = await api("/api/me");
    me = d.user;

    if (me) {
        showRole();

        if (me.role === "customer") {
            await loadRestaurants();
        }

        if (me.role === "admin") {
            await loadAdmin();
        }

        if (me.role === "restaurant") {
            await loadRestaurantSummary();
        }

        await loadOrders();

    } else {
        const auth = $("#auth");
        const app = $("#app");

        if (auth) auth.hidden = false;
        if (app) app.hidden = true;

        const navUser = $("#nav-user");
        if (navUser) navUser.textContent = "Not logged in";
    }
}

// Logout
const logoutButton = $("#logout");

if (logoutButton) {
    logoutButton.onclick = async () => {
        try {
            await api("/api/logout", { method: "POST" });

            cart = [];
            window.location.href = "/";

        } catch (e) {
            toast(e.message);
        }
    };
}

// Load restaurants
async function loadRestaurants() {
    try {
        const search = $("#search");
        const restaurantContainer = $("#restaurants");

        if (!restaurantContainer) return;

        const query = search ? search.value : "";

        const d = await api(
            "/api/restaurants?q=" + encodeURIComponent(query)
        );

        restaurantContainer.innerHTML =
            d.restaurants.map(r => `
                <article class="restaurant">
                    <span class="pill">${r.cuisine}</span>
                    <h3>${r.name}</h3>
                    <p>${r.area} · ${r.description || ""}</p>
                    <button onclick="openMenu(${r.id}, '${r.name.replace(/'/g, "\\'")}')">
                        View menu
                    </button>
                </article>
            `).join("") || "<p>No restaurants found.</p>";

    } catch (e) {
        toast(e.message);
    }
}

// Restaurant search
const searchButton = $("#search-btn");
const searchInput = $("#search");

if (searchButton) {
    searchButton.onclick = loadRestaurants;
}

if (searchInput) {
    searchInput.onkeydown = e => {
        if (e.key === "Enter") loadRestaurants();
    };
}

// Open restaurant menu
async function openMenu(id, name) {
    try {
        const d = await api(`/api/restaurants/${id}/menu`);

        selectedRestaurant = id;

        const restaurantContainer = $("#restaurants");
        if (!restaurantContainer) return;

        const html = `
            <div class="panel">
                <h2>${name} · Menu</h2>

                ${d.items.map(i => `
                    <div class="menu-item">
                        <b>${i.name}</b> — ${money(i.price)}
                        <p class="muted">${i.description || ""}</p>

                        <button onclick="addCart(
                            ${i.id},
                            '${i.name.replace(/'/g, "\\'")}',
                            ${i.price},
                            ${id}
                        )">
                            Add
                        </button>
                    </div>
                `).join("")}
            </div>
        `;

        restaurantContainer.insertAdjacentHTML("afterend", html);

    } catch (e) {
        toast(e.message);
    }
}

window.openMenu = openMenu;

// Add item to cart
window.addCart = (id, name, price, rid) => {
    if (cart.length && cart[0].rid !== rid) {
        toast("One restaurant per order. Clear your cart first.");
        return;
    }

    let item = cart.find(i => i.item_id === id);

    if (item) {
        item.quantity++;
    } else {
        cart.push({
            item_id: id,
            name,
            price,
            quantity: 1,
            rid
        });
    }

    renderCart();
};

// Render cart
function renderCart() {
    const cartContainer = $("#cart");
    if (!cartContainer) return;

    const total = cart.reduce(
        (s, i) => s + i.price * i.quantity,
        0
    );

    cartContainer.innerHTML = cart.length
        ? cart.map(i => `
            <p>
                ${i.name} × ${i.quantity}

                <button class="ghost"
                    onclick="changeQty(${i.item_id}, -1)">−</button>

                <button class="ghost"
                    onclick="changeQty(${i.item_id}, 1)">+</button>

                <b>${money(i.price * i.quantity)}</b>
            </p>
        `).join("") + `
            <b>Subtotal: ${money(total)}</b>
            <button class="ghost"
                onclick="clearCart()">Clear cart</button>
        `
        : "<p class='muted'>Your cart is empty.</p>";
}

window.clearCart = () => {
    cart = [];
    renderCart();
};

// Change item quantity
window.changeQty = (id, n) => {
    const item = cart.find(x => x.item_id === id);
    if (!item) return;

    item.quantity += n;

    if (item.quantity <= 0) {
        cart = cart.filter(x => x !== item);
    }

    renderCart();
};

// Place order
const placeOrderButton = $("#place-order");

if (placeOrderButton) {
    placeOrderButton.onclick = async () => {
        try {
            if (!cart.length) {
                throw Error("Your cart is empty.");
            }

            const address = $("#address");
            const coupon = $("#coupon");

            const d = await api("/api/orders", {
                method: "POST",
                body: JSON.stringify({
                    items: cart.map(({ item_id, quantity }) => ({
                        item_id,
                        quantity
                    })),
                    address: address ? address.value : "",
                    coupon: coupon ? coupon.value : ""
                })
            });

            toast("Order #" + d.order_id + " placed!");

            cart = [];
            renderCart();
            loadOrders();

        } catch (e) {
            toast(e.message);
        }
    };
}

// Load orders
async function loadOrders() {
    try {
        const ordersContainer = $("#orders");
        if (!ordersContainer) return;

        const d = await api("/api/orders");

        ordersContainer.innerHTML =
            d.orders.map(o => `
                <article class="order">
                    <div class="row">
                        <b>Order #${o.id} · ${o.restaurant_name}</b>
                        <span class="pill">${o.status}</span>
                    </div>

                    <p>
                        ${o.items.map(i =>
                            `${i.item_name} × ${i.quantity}`
                        ).join(", ")}
                    </p>

                    <p class="muted">
                        ${o.customer_name} · ${o.address}
                    </p>

                    <b>${money(o.total)}</b>

                    ${o.delivery_name
                        ? `<p>Delivery: ${o.delivery_name}</p>`
                        : ""}

                    <div class="order-actions">
                        ${actionsFor(o)}
                    </div>
                </article>
            `).join("") || "<p>No orders yet.</p>";

    } catch (e) {
        const ordersContainer = $("#orders");

        if (ordersContainer) {
            ordersContainer.innerHTML =
                "<p class='muted'>Unable to load orders.</p>";
        }
    }
}

// Role-specific order actions
function actionsFor(o) {
    if (!me) return "";

    let a = [];

    if (me.role === "restaurant") {
        ["Accepted", "Preparing", "Ready for pickup", "Cancelled"]
            .forEach(s => {
                if (s !== o.status) {
                    a.push(`
                        <button onclick="setStatus(${o.id}, '${s}')">
                            ${s}
                        </button>
                    `);
                }
            });
    }

    if (me.role === "delivery") {
        if (o.status === "Ready for pickup" || o.delivery_id) {
            a.push(`
                <button onclick="setStatus(${o.id}, 'Picked up')">
                    Picked up
                </button>
            `);
        }

        if (o.status === "Picked up") {
            a.push(`
                <button onclick="setStatus(${o.id}, 'Delivered')">
                    Delivered
                </button>
            `);
        }
    }

    if (me.role === "admin") {
        ["Accepted", "Preparing", "Ready for pickup",
            "Picked up", "Delivered", "Cancelled"]
            .forEach(s => {
                a.push(`
                    <button onclick="setStatus(${o.id}, '${s}')">
                        ${s}
                    </button>
                `);
            });
    }

    return a.join("");
}

// Update order status
window.setStatus = async (id, status) => {
    try {
        await api(`/api/orders/${id}/status`, {
            method: "PATCH",
            body: JSON.stringify({ status })
        });

        toast("Order updated.");
        loadOrders();

    } catch (e) {
        toast(e.message);
    }
};

// Refresh orders
const refreshOrdersButton = $("#refresh-orders");

if (refreshOrdersButton) {
    refreshOrdersButton.onclick = loadOrders;
}

// Add menu item
const menuForm = $("#menu-form");

if (menuForm) {
    menuForm.onsubmit = async e => {
        e.preventDefault();

        try {
            const f = new FormData(e.target);

            await api("/api/menu", {
                method: "POST",
                body: JSON.stringify(Object.fromEntries(f))
            });

            toast("Menu item added.");
            e.target.reset();

        } catch (x) {
            toast(x.message);
        }
    };
}

// Admin summary
async function loadAdmin() {
    try {
        const d = await api("/api/admin/summary");
        const adminSummary = $("#admin-summary");

        if (!adminSummary) return;

        adminSummary.innerHTML = `
            <p>
                Orders: <b>${d.totals.orders || 0}</b> ·
                Revenue: <b>${money(d.totals.revenue || 0)}</b> ·
                Delivered: <b>${d.totals.delivered || 0}</b> ·
                Cancelled: <b>${d.totals.cancelled || 0}</b>
            </p>

            <h3>Popular dishes</h3>

            ${d.popular.map(x => `
                <p>${x.item_name}: ${x.quantity}</p>
            `).join("")}
        `;

    } catch (e) {
        toast(e.message);
    }
}

// Restaurant summary
async function loadRestaurantSummary() {
    try {
        const d = await api("/api/restaurant/summary");
        const summary = $("#restaurant-summary");

        if (!summary) return;

        summary.innerHTML = `
            Orders: <b>${d.summary.orders || 0}</b> ·
            Revenue: <b>${money(d.summary.revenue || 0)}</b> ·
            Delivered: <b>${d.summary.delivered || 0}</b>
        `;

    } catch (e) {
        toast(e.message);
    }
}

// Initialize page
async function initializeApp() {
    renderCart();

    try {
        await loadMe();
    } catch (e) {
        toast(e.message);
    }
}

initializeApp();
