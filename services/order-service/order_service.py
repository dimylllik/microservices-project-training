from order_repository import OrderRepository
from models import Order, OrderItem
from schemas import OrderCreate
from uuid import UUID
import jwt
from jwt.exceptions import InvalidTokenError
import os
from fastapi import HTTPException, status
import httpx
from rabbitmq import publish_order_paid
import asyncio

CATALOG_BASE_URL = os.environ["CATALOG_BASE_URL"]
SECRET_KEY = os.environ["jwt_key"]
ALGORITHM = os.environ["algorithm"]

class OrderService:
    def __init__(self, repo: OrderRepository):
        self.repo = repo

    def create_order(self, data: OrderCreate, user_id: UUID) -> Order:
        items = []
        total = 0

        for item_data in data.items:
            url = f"{CATALOG_BASE_URL}/products/{item_data.product_id}"
            response = httpx.get(url, timeout=5)
            response.raise_for_status() # останавливает выполнение, если каталог ответил ошибкой
            price = response.json()["price"]
            item = OrderItem(
                product_id= item_data.product_id,
                quantity= item_data.quantity,
                price= price
            )
            items.append(item)
            total += item_data.quantity * price

        order = Order(
            user_id = user_id,
            total = total,
            items = items 
        )

        return self.repo.create_order(order)

    def get_order(self, order_id: UUID, jwt_user_id: UUID) -> Order | None:
        order = self.repo.get_order(order_id)
        if order is None: 
            return None
        if order.user_id == jwt_user_id:
            return order
        else:
            raise HTTPException(status_code=403, detail="Нельзя читать чужие заказы")

    def get_user_orders(self, user_id: UUID, jwt_user_id: UUID) -> list[Order]:
        if user_id != jwt_user_id:
            raise HTTPException(status_code=403, detail="Нельзя читать чужие заказы")
        return self.repo.get_user_orders(user_id)

    def cancel_order(self, order_id:UUID, user_id: UUID) -> Order | None:
        order = self.repo.get_order(order_id)
        if order is None:
            return None
        if order.user_id == user_id:
            
            if order.status == "CANCELLED":
                return order

            if order.status != "PENDING":
                raise ValueError("Заказ в данном статусе отменить нельзя")
            
            return self.repo.cancel_order(order_id)
        else:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Нельзя изменить данные заказа другого пользователя"
            )
    
    def get_current_user_id(self, token: str):
            try:
                payload = jwt.decode(
                    token,
                    SECRET_KEY,
                    algorithms=[ALGORITHM],
                    options={"require": ["sub", "exp"]},
                )
                return UUID(payload["sub"])
            except (InvalidTokenError, ValueError):
                raise HTTPException(
                    status_code=401,
                    detail="Токен недействителен или срок его действия истёк",
                )

    def pay_order(self, order_id:UUID, user_id:UUID):
        order = self.repo.get_order(order_id)
        if order is None:
            return None
        if order.user_id == user_id:
            
            if order.status == "CANCELLED" or order.status == "FAILED":
                raise ValueError("Заказ в данном статусе оплатить нельзя")

            if order.status == "PAID":
                return order
            
            if order.status == "PENDING":
                paid_order = self.repo.payment(order)
                asyncio.run(publish_order_paid(paid_order.id))
                return paid_order
            
        else:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Нельзя изменить данные заказа другого пользователя"
                )