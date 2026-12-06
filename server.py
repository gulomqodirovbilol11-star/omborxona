import os
import sys
import json
import socket
import sqlite3
from datetime import datetime
from typing import List, Optional
from fastapi import FastAPI, HTTPException, WebSocket, WebSocketDisconnect
from fastapi.staticfiles import StaticFiles
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel
import uvicorn

# --- Kompyuterning Lokal IP Manzilini Aniqlash ---
def get_local_ip() -> str:
    # 1-usul: tashqi manzil orqali faol interfeys IP sini topish
    try:
        s = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
        s.settimeout(0.3)
        s.connect(("8.8.8.8", 80))
        ip = s.getsockname()[0]
        s.close()
        if ip and not ip.startswith("127."):
            return ip
    except Exception:
        pass

    # 2-usul: hostname orqali LAN IP ni topish
    try:
        hostname = socket.gethostname()
        ip = socket.gethostbyname(hostname)
        if ip and not ip.startswith("127."):
            return ip
    except Exception:
        pass

    return "127.0.0.1"

LOCAL_IP = get_local_ip()
PORT = 8000

def get_db_path() -> str:
    local_path = os.path.join(os.path.dirname(os.path.abspath(__file__)), "ombor.db")
    try:
        test_conn = sqlite3.connect(local_path)
        test_conn.execute("CREATE TABLE IF NOT EXISTS _test_lock (id INT)")
        test_conn.close()
        return local_path
    except Exception:
        return os.path.join(tempfile.gettempdir(), "omborxona_3d_store.db")

import tempfile
DB_FILE = get_db_path()

# --- Ma'lumotlar Bazasi (SQLite) ---
def get_db():
    conn = sqlite3.connect(DB_FILE)
    conn.row_factory = sqlite3.Row
    return conn

def init_db():
    conn = get_db()
    cursor = conn.cursor()

    # Mahsulotlar jadvali
    cursor.execute("""
    CREATE TABLE IF NOT EXISTS products (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        price INTEGER NOT NULL,
        stock INTEGER NOT NULL,
        max_stock INTEGER NOT NULL,
        tier INTEGER NOT NULL,
        color TEXT NOT NULL,
        icon TEXT NOT NULL
    )
    """)

    # Sotuvlar (Cheklar) jadvali
    cursor.execute("""
    CREATE TABLE IF NOT EXISTS sales (
        id TEXT PRIMARY KEY,
        product_id TEXT NOT NULL,
        product_name TEXT NOT NULL,
        quantity INTEGER NOT NULL,
        unit_price INTEGER NOT NULL,
        total_price INTEGER NOT NULL,
        source TEXT NOT NULL,
        timestamp TEXT NOT NULL,
        FOREIGN KEY (product_id) REFERENCES products(id)
    )
    """)

    # Boshlang'ich mahsulotlar mavjudligini tekshirish
    cursor.execute("SELECT COUNT(*) as count FROM products")
    if cursor.fetchone()["count"] == 0:
        default_products = [
            ('bread', 'Non', 4000, 5, 6, 0, '#d97706', 'fa-bread-slice'),
            ('milk', 'Sut (1L)', 12000, 4, 6, 1, '#2563eb', 'fa-bottle-water'),
            ('chocolate', 'Shokolad', 15000, 6, 6, 2, '#78350f', 'fa-cookie'),
            ('juice', 'Sharbat', 10000, 3, 6, 3, '#ea580c', 'fa-wine-bottle')
        ]
        cursor.executemany("""
        INSERT INTO products (id, name, price, stock, max_stock, tier, color, icon)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?)
        """, default_products)

    conn.commit()
    conn.close()

init_db()

# --- FastAPI Ilovasi ---
app = FastAPI(title="3D Mini Magazin va Ombor API", version="2.0")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# --- WebSocket Menejeri (Real-time sinxronizatsiya) ---
class ConnectionManager:
    def __init__(self):
        self.active_connections: List[WebSocket] = []

    async def connect(self, websocket: WebSocket):
        await websocket.accept()
        self.active_connections.append(websocket)

    def disconnect(self, websocket: WebSocket):
        if websocket in self.active_connections:
            self.active_connections.remove(websocket)

    async def broadcast(self, data: dict):
        disconnected = []
        for connection in self.active_connections:
            try:
                await connection.send_json(data)
            except Exception:
                disconnected.append(connection)
        for dead in disconnected:
            self.disconnect(dead)

manager = ConnectionManager()

# --- Pydantic Modellari ---
class SellRequest(BaseModel):
    product_id: str
    quantity: int = 1
    source: str = "desktop" # "desktop" yoki "mobile_qr"

class RestockRequest(BaseModel):
    product_id: str

# --- API Endpoints ---

@app.get("/api/info")
def get_server_info():
    conn = get_db()
    cursor = conn.cursor()
    cursor.execute("SELECT SUM(total_price) as rev, SUM(quantity) as sales_count FROM sales")
    stats = cursor.fetchone()
    cursor.execute("SELECT SUM(stock) as total_stock FROM products")
    stock_stat = cursor.fetchone()
    conn.close()

    return {
        "local_ip": LOCAL_IP,
        "port": PORT,
        "base_url": f"http://{LOCAL_IP}:{PORT}",
        "total_revenue": stats["rev"] or 0,
        "total_sales_count": stats["sales_count"] or 0,
        "total_stock": stock_stat["total_stock"] or 0
    }

@app.get("/api/products")
def get_all_products():
    conn = get_db()
    cursor = conn.cursor()
    cursor.execute("SELECT * FROM products ORDER BY tier ASC")
    rows = cursor.fetchall()
    conn.close()
    return [dict(row) for row in rows]

@app.get("/api/products/{product_id}")
def get_product(product_id: str):
    conn = get_db()
    cursor = conn.cursor()
    cursor.execute("SELECT * FROM products WHERE id = ?", (product_id,))
    row = cursor.fetchone()
    conn.close()
    if not row:
        raise HTTPException(status_code=404, detail="Mahsulot topilmadi")
    return dict(row)

@app.post("/api/sell")
async def sell_product(req: SellRequest):
    conn = get_db()
    cursor = conn.cursor()
    cursor.execute("SELECT * FROM products WHERE id = ?", (req.product_id,))
    product = cursor.fetchone()

    if not product:
        conn.close()
        raise HTTPException(status_code=404, detail="Mahsulot topilmadi")

    if product["stock"] < req.quantity:
        conn.close()
        raise HTTPException(
            status_code=400,
            detail=f"Yetarli mahsulot yo'q! Omborda qoldiq: {product['stock']} dona"
        )

    # 1. Ombordagi sonni kamaytirish
    new_stock = product["stock"] - req.quantity
    cursor.execute("UPDATE products SET stock = ? WHERE id = ?", (new_stock, req.product_id))

    # 2. Yangi chek yozish
    now_dt = datetime.now()
    receipt_id = f"CHK-{now_dt.strftime('%Y%m%d')}-{int(now_dt.timestamp()) % 10000:04d}"
    unit_price = product["price"]
    total_price = unit_price * req.quantity
    now_str = now_dt.strftime("%d.%m.%Y %H:%M:%S")

    cursor.execute("""
    INSERT INTO sales (id, product_id, product_name, quantity, unit_price, total_price, source, timestamp)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    """, (receipt_id, req.product_id, product["name"], req.quantity, unit_price, total_price, req.source, now_str))

    conn.commit()

    # Barcha mahsulotlar yangilangan ro'yxati
    cursor.execute("SELECT * FROM products ORDER BY tier ASC")
    all_products = [dict(r) for r in cursor.fetchall()]

    # Umumiy statistika
    cursor.execute("SELECT SUM(total_price) as rev, SUM(quantity) as sales_count FROM sales")
    stats = cursor.fetchone()
    conn.close()

    receipt_data = {
        "id": receipt_id,
        "product_id": req.product_id,
        "product_name": product["name"],
        "quantity": req.quantity,
        "unit_price": unit_price,
        "total_price": total_price,
        "source": req.source,
        "timestamp": now_str,
        "date_formatted": now_str
    }

    # 3. Real-time WebSocket orqali barcha ulangan sahifalarga tarqatish
    await manager.broadcast({
        "type": "SALE_EVENT",
        "product_id": req.product_id,
        "quantity": req.quantity,
        "source": req.source,
        "receipt": receipt_data,
        "products": all_products,
        "total_revenue": stats["rev"] or 0,
        "total_sales_count": stats["sales_count"] or 0
    })

    return {
        "success": True,
        "message": f"{product['name']} sotildi",
        "receipt": receipt_data
    }

@app.post("/api/restock")
async def restock_product(req: RestockRequest):
    conn = get_db()
    cursor = conn.cursor()
    cursor.execute("SELECT * FROM products WHERE id = ?", (req.product_id,))
    product = cursor.fetchone()

    if not product:
        conn.close()
        raise HTTPException(status_code=404, detail="Mahsulot topilmadi")

    if product["stock"] >= product["max_stock"]:
        conn.close()
        raise HTTPException(status_code=400, detail="Javon to'la! Maksimal sig'imga yetgan.")

    new_stock = product["stock"] + 1
    cursor.execute("UPDATE products SET stock = ? WHERE id = ?", (new_stock, req.product_id))
    conn.commit()

    cursor.execute("SELECT * FROM products ORDER BY tier ASC")
    all_products = [dict(r) for r in cursor.fetchall()]
    conn.close()

    # Broadcast
    await manager.broadcast({
        "type": "RESTOCK_EVENT",
        "product_id": req.product_id,
        "products": all_products
    })

    return {"success": True, "new_stock": new_stock}

@app.post("/api/reset")
async def reset_store():
    conn = get_db()
    cursor = conn.cursor()
    cursor.execute("DELETE FROM sales")
    default_stocks = {'bread': 5, 'milk': 4, 'chocolate': 6, 'juice': 3}
    for pid, stock in default_stocks.items():
        cursor.execute("UPDATE products SET stock = ? WHERE id = ?", (stock, pid))
    conn.commit()

    cursor.execute("SELECT * FROM products ORDER BY tier ASC")
    all_products = [dict(r) for r in cursor.fetchall()]
    conn.close()

    await manager.broadcast({
        "type": "RESET_EVENT",
        "products": all_products,
        "total_revenue": 0,
        "total_sales_count": 0
    })

    return {"success": True, "message": "Ombor qayta tiklandi"}

@app.get("/api/sales")
def get_sales_history():
    conn = get_db()
    cursor = conn.cursor()
    cursor.execute("SELECT * FROM sales ORDER BY rowid DESC LIMIT 50")
    rows = cursor.fetchall()
    conn.close()
    return [dict(r) for r in rows]

@app.post("/api/sales/clear")
async def clear_sales():
    conn = get_db()
    cursor = conn.cursor()
    cursor.execute("DELETE FROM sales")
    conn.commit()
    conn.close()

    await manager.broadcast({
        "type": "CLEAR_HISTORY_EVENT"
    })

    return {"success": True}

# --- WebSocket Endpoint ---
@app.websocket("/ws")
async def websocket_endpoint(websocket: WebSocket):
    await manager.connect(websocket)
    try:
        while True:
            # Mijozdan xabar kelishini kutamiz (ping/pong)
            data = await websocket.receive_text()
    except WebSocketDisconnect:
        manager.disconnect(websocket)
    except Exception:
        manager.disconnect(websocket)

# --- Statik Fayllar (Front-end) ---
STATIC_DIR = os.path.dirname(__file__)
app.mount("/", StaticFiles(directory=STATIC_DIR, html=True), name="static")

if __name__ == "__main__":
    print("=" * 60)
    print("🚀 3D Mini Magazin va Ombor Serveri Ishga Tushmoqda")
    print(f"🖥️  Kompyuter brauzerida: http://localhost:{PORT}")
    print(f"📱 Telefon brauzerida:  http://{LOCAL_IP}:{PORT}")
    print(f"🛒 Telefon xarid havolasi: http://{LOCAL_IP}:{PORT}/checkout.html?id=bread")
    print("=" * 60)
    uvicorn.run(app, host="0.0.0.0", port=PORT)
