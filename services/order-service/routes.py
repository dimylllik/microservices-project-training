from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy.orm import Session
from database import get_db
from order_repository import OrderRepository
from order_service import OrderService
from schemas import OrderCreate, OrderRead
from uuid import UUID
from fastapi.security import HTTPBearer, HTTPAuthorizationCredentials

router = APIRouter(prefix="/orders", tags=["orders"])
bearer = HTTPBearer()

@router.post("/", response_model=OrderRead, status_code=201)
def order_create(data:OrderCreate, db: Session = Depends(get_db),
                 credentials: HTTPAuthorizationCredentials = Depends(bearer)):
    repo = OrderRepository(db)
    service = OrderService(repo)
    token = credentials.credentials
    current_user_id = service.get_current_user_id(token)
    return service.create_order(data, current_user_id)

@router.get('/user/{user_id}', response_model=list[OrderRead], status_code=200)
def get_orders(user_id : UUID, db: Session = Depends(get_db),
               credentials: HTTPAuthorizationCredentials = Depends(bearer)):
    repo = OrderRepository(db)
    service = OrderService(repo)
    token = credentials.credentials
    current_user_id = service.get_current_user_id(token)
    return service.get_user_orders(user_id, current_user_id)

@router.get('/{order_id}', response_model=OrderRead, status_code=200)
def get_order(order_id: UUID, db:Session = Depends(get_db),
              credentials: HTTPAuthorizationCredentials = Depends(bearer)):
    repo = OrderRepository(db)
    service = OrderService(repo)
    token = credentials.credentials
    current_user_id = service.get_current_user_id(token)
    order = service.get_order(order_id, current_user_id)
    if order is None:
        raise HTTPException(status_code=404, detail="Заказ не найден")
    return order

@router.post('/{order_id}/cancel', response_model=OrderRead,status_code=200)
def order_cancel(order_id: UUID, db:Session = Depends(get_db),
                 credentials: HTTPAuthorizationCredentials = Depends(bearer)):
    repo = OrderRepository(db)
    service = OrderService(repo)
    token = credentials.credentials
    current_user_id = service.get_current_user_id(token)
    try:
        order = service.cancel_order(order_id, current_user_id)
    except ValueError as error:
        raise HTTPException(status_code=409, detail=str(error))
    if order is None:
        raise HTTPException(status_code=404, detail="Заказ не найден")

    return order

@router.post("/{order_id}/pay", response_model=OrderRead, status_code=200)
def pay_order(order_id: UUID, db:Session = Depends(get_db),
                credentials: HTTPAuthorizationCredentials = Depends(bearer)):
        repo = OrderRepository(db)
        service = OrderService(repo)
        token = credentials.credentials
        current_user_id = service.get_current_user_id(token)
        try:
            order = service.pay_order(order_id, current_user_id)
        except ValueError as error:
            raise HTTPException(status_code=409, detail=str(error))
        if order is None:
            raise HTTPException(status_code=404, detail="Заказ не найден")

        return order