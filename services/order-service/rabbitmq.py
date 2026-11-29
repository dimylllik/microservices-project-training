import aio_pika
import os
from aio_pika.abc import AbstractChannel, AbstractQueue, AbstractExchange
import asyncio
import json

RABBITMQ_DEFAULT_USER = os.environ["RABBITMQ_DEFAULT_USER"]
RABBITMQ_DEFAULT_PASS = os.environ["RABBITMQ_DEFAULT_PASS"]
RABBIT_BASE_PORT = os.environ["RABBIT_BASE"]

async def connect_rabbitmq():
    return await aio_pika.connect_robust(f'amqp://{RABBITMQ_DEFAULT_USER}:{RABBITMQ_DEFAULT_PASS}@{RABBIT_BASE_PORT}/')

async def declare_orders_exchange(channel:AbstractChannel):
    return await channel.declare_exchange("order")

async def declare_notifications_queue(channel:AbstractChannel, exchange: AbstractExchange):
    queue: AbstractQueue = await channel.declare_queue(
        "notifications.order_paid",
        durable=True # RabbitMQ сохранит саму очередь при перезапуске брокера
        )
    await queue.bind(exchange, "order.paid")
    return queue

async def setup_rabbitmq():
    connection = await connect_rabbitmq()

    async with connection:
        channel = await connection.channel()
        exchange = await declare_orders_exchange(channel)
        queue = await declare_notifications_queue(channel,exchange)
        print(f"Очередь {queue.name} привязана к {exchange.name}")

async def publish_order_paid(order_id):
    data = {
        "order_id":str(order_id)
    }
    body = json.dumps(data).encode("utf-8")
    message = aio_pika.Message(body=body)
    connection = await connect_rabbitmq()
    async with connection:
        channel = await connection.channel()
        exchange = await declare_orders_exchange(channel)
        await exchange.publish(message=message, routing_key="order.paid")


if __name__ == "__main__":
    asyncio.run(setup_rabbitmq())