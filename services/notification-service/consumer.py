import json 
import os
import aio_pika
import asyncio


async def handle_order_paid(message: aio_pika.IncomingMessage):
    async with message.process():
        data = json.loads(message.body)
        print(f"Заказ {data['order_id']} оплачен", flush=True)

async def main():
    user = os.environ["RABBITMQ_DEFAULT_USER"]
    password = os.environ["RABBITMQ_DEFAULT_PASS"]
    address = os.environ["RABBIT_BASE"]

    connection = await aio_pika.connect_robust(
        f"amqp://{user}:{password}@{address}/"
    )

    async with connection:
        channel = await connection.channel()
        queue = await channel.get_queue("notifications.order_paid")
        await queue.consume(handle_order_paid)
        await asyncio.Event().wait()

if __name__ == "__main__":
    asyncio.run(main())