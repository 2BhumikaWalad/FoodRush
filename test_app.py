import os, tempfile, unittest
import app as foodrush

class FoodRushTests(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.NamedTemporaryFile(delete=False)
        self.tmp.close()
        foodrush.DB_PATH = self.tmp.name
        foodrush.init_db()
        foodrush.app.config["TESTING"] = True
        self.client = foodrush.app.test_client()

    def tearDown(self):
        os.unlink(self.tmp.name)

    def login(self, email, password):
        return self.client.post("/api/login", json={"email":email,"password":password})

    def test_health(self):
        self.assertEqual(self.client.get("/api/health").status_code, 200)

    def test_customer_can_login_and_browse(self):
        self.assertEqual(self.login("customer@foodrush.test","customer123").status_code,200)
        self.assertGreaterEqual(len(self.client.get("/api/restaurants").json["restaurants"]),1)

    def test_customer_can_place_order(self):
        self.login("customer@foodrush.test","customer123")
        menu=self.client.get("/api/restaurants/1/menu").json["items"]
        response=self.client.post("/api/orders",json={"items":[{"item_id":menu[0]["id"],"quantity":2}],"address":"Test address"})
        self.assertEqual(response.status_code,201)
        self.assertEqual(self.client.get("/api/orders").json["orders"][0]["status"],"Placed")

    def test_role_protection(self):
        self.login("customer@foodrush.test","customer123")
        self.assertEqual(self.client.get("/api/admin/summary").status_code,403)

    def test_coupon_checkout(self):
        self.login("customer@foodrush.test","customer123")
        menu=self.client.get("/api/restaurants/1/menu").json["items"]
        item=next(x for x in menu if x["price"]>=100)
        response=self.client.post("/api/orders",json={"items":[{"item_id":item["id"],"quantity":1}],"address":"Test","coupon":"WELCOME10"})
        self.assertEqual(response.status_code,201)

if __name__ == "__main__":
    unittest.main()
