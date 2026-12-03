const $=s=>document.querySelector(s);let me=null,cart=[],selectedRestaurant=null;
async function api(url,opts={}){const r=await fetch(url,{headers:{"Content-Type":"application/json",...(opts.headers||{})},...opts});let d={};try{d=await r.json()}catch{}if(!r.ok)throw Error(d.error||"Something went wrong");return d}
function toast(s){$("#toast").textContent=s;$("#toast").style.display="block";setTimeout(()=>$("#toast").style.display="none",3000)}
function money(n){return "₹"+Number(n).toFixed(2)}
function showRole() {
    ["customer", "restaurant", "delivery", "admin"].forEach(x => {
        const view = $("#" + x + "-view");
        if (view) view.hidden = me.role !== x;
    });

    const auth = $("#auth");
    if (auth) auth.hidden = true;

    const app = $("#app");
    if (app) app.hidden = false;

    $("#welcome").textContent = "Hello, " + me.name;
    $("#nav-user").textContent = me.role.toUpperCase();

    $("#role-hint").textContent = ({
        customer: "Browse restaurants and place an order.",
        restaurant: "Manage your menu and incoming orders.",
        delivery: "Pick up ready orders and complete deliveries.",
        admin: "Monitor platform orders and revenue."
    })[me.role];
}
async function loadMe() {
    const d = await api("/api/me");
    me = d.user;

    if (me) {
        showRole();

        if (me.role === "customer") {
            await loadRestaurants();
        }

        if (me.role === "admin") await loadAdmin();
        if (me.role === "restaurant") await loadRestaurantSummary();

        await loadOrders();
    } else {
        const auth = $("#auth");
        const app = $("#app");

        if (auth) auth.hidden = false;
        if (app) app.hidden = true;

        $("#nav-user").textContent = "Not logged in";
    }
}
$("#login-form").onsubmit = async e => {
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
$("#register-form").onsubmit = async e => {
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
$("#logout").onclick=async()=>{await api("/api/logout",{method:"POST"});cart=[];loadMe()};
async function loadRestaurants(){try{const d=await api("/api/restaurants?q="+encodeURIComponent($("#search").value));$("#restaurants").innerHTML=d.restaurants.map(r=>`<article class="restaurant"><span class="pill">${r.cuisine}</span><h3>${r.name}</h3><p>${r.area} · ${r.description||""}</p><button onclick="openMenu(${r.id},'${r.name.replace(/'/g,"\\'")}')">View menu</button></article>`).join("")||"<p>No restaurants found.</p>"}catch(e){toast(e.message)}}
$("#search-btn").onclick=loadRestaurants;$("#search").onkeydown=e=>{if(e.key==="Enter")loadRestaurants()};
async function openMenu(id,name){try{const d=await api(`/api/restaurants/${id}/menu`);selectedRestaurant=id;let html=`<div class="panel"><h2>${name} · Menu</h2>`+d.items.map(i=>`<div class="menu-item"><b>${i.name}</b> — ${money(i.price)}<p class="muted">${i.description}</p><button onclick="addCart(${i.id},'${i.name.replace(/'/g,"\\'")}',${i.price},${id})">Add</button></div>`).join("")+"</div>";$("#restaurants").insertAdjacentHTML("afterend",html)}catch(e){toast(e.message)}}
window.addCart=(id,name,price,rid)=>{if(cart.length&&cart[0].rid!==rid){toast("One restaurant per order. Clear your cart first.");return}let x=cart.find(i=>i.item_id===id);if(x)x.quantity++;else cart.push({item_id:id,name,price,quantity:1,rid});renderCart()};
function renderCart(){let total=cart.reduce((s,i)=>s+i.price*i.quantity,0);$("#cart").innerHTML=cart.length?cart.map(i=>`<p>${i.name} × ${i.quantity} <button class="ghost" onclick="changeQty(${i.item_id},-1)">−</button> <button class="ghost" onclick="changeQty(${i.item_id},1)">+</button> <b>${money(i.price*i.quantity)}</b></p>`).join("")+`<b>Subtotal: ${money(total)}</b> <button class="ghost" onclick="cart=[];renderCart()">Clear cart</button>`:"<p class='muted'>Your cart is empty.</p>"}
window.changeQty=(id,n)=>{let i=cart.find(x=>x.item_id===id);i.quantity+=n;if(i.quantity<=0)cart=cart.filter(x=>x!==i);renderCart()};
$("#place-order").onclick=async()=>{try{if(!cart.length)throw Error("Your cart is empty.");const d=await api("/api/orders",{method:"POST",body:JSON.stringify({items:cart.map(({item_id,quantity})=>({item_id,quantity})),address:$("#address").value,coupon:$("#coupon").value})});toast("Order #"+d.order_id+" placed!");cart=[];renderCart();loadOrders()}catch(e){toast(e.message)}};
async function loadOrders(){try{const d=await api("/api/orders");$("#orders").innerHTML=d.orders.map(o=>`<article class="order"><div class="row"><b>Order #${o.id} · ${o.restaurant_name}</b><span class="pill">${o.status}</span></div><p>${o.items.map(i=>`${i.item_name} × ${i.quantity}`).join(", ")}</p><p class="muted">${o.customer_name} · ${o.address}</p><b>${money(o.total)}</b>${o.delivery_name?`<p>Delivery: ${o.delivery_name}</p>`:""}<div class="order-actions">${actionsFor(o)}</div></article>`).join("")||"<p>No orders yet.</p>"}catch(e){$("#orders").innerHTML="<p class='muted'>Log in to see orders.</p>"}}
function actionsFor(o){let a=[];if(me.role==="restaurant"){["Accepted","Preparing","Ready for pickup","Cancelled"].forEach(s=>{if(s!==o.status)a.push(`<button onclick="setStatus(${o.id},'${s}')">${s}</button>`)})}if(me.role==="delivery"){if(o.status==="Ready for pickup"||o.delivery_id)a.push(`<button onclick="setStatus(${o.id},'Picked up')">Picked up</button>`);if(o.status==="Picked up")a.push(`<button onclick="setStatus(${o.id},'Delivered')">Delivered</button>`)}if(me.role==="admin")["Accepted","Preparing","Ready for pickup","Picked up","Delivered","Cancelled"].forEach(s=>a.push(`<button onclick="setStatus(${o.id},'${s}')">${s}</button>`));return a.join("")}
window.setStatus=async(id,status)=>{try{await api(`/api/orders/${id}/status`,{method:"PATCH",body:JSON.stringify({status})});toast("Order updated.");loadOrders()}catch(e){toast(e.message)}};
$("#refresh-orders").onclick=loadOrders;
$("#menu-form").onsubmit=async e=>{e.preventDefault();try{const f=new FormData(e.target);await api("/api/menu",{method:"POST",body:JSON.stringify(Object.fromEntries(f))});toast("Menu item added.");e.target.reset()}catch(x){toast(x.message)}};
async function loadAdmin(){try{const d=await api("/api/admin/summary");$("#admin-summary").innerHTML=`<p>Orders: <b>${d.totals.orders||0}</b> · Revenue: <b>${money(d.totals.revenue||0)}</b> · Delivered: <b>${d.totals.delivered||0}</b> · Cancelled: <b>${d.totals.cancelled||0}</b></p><h3>Popular dishes</h3>${d.popular.map(x=>`<p>${x.item_name}: ${x.quantity}</p>`).join("")}`}catch(e){toast(e.message)}}
async function loadRestaurantSummary(){try{const d=await api("/api/restaurant/summary");$("#restaurant-summary").innerHTML=`Orders: <b>${d.summary.orders||0}</b> · Revenue: <b>${money(d.summary.revenue||0)}</b> · Delivered: <b>${d.summary.delivered||0}</b>`}catch(e){toast(e.message)}}
loadMe().catch(e=>toast(e.message));renderCart();
