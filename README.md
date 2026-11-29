# Микросервисный backend интернет-магазина

Учебный проект на Python и FastAPI. Пользователь регистрируется, создаёт заказ и оплачивает его в тестовом режиме. Сервис заказов получает цену товара из каталога по HTTP. После сохранения статуса `PAID` он публикует событие в RabbitMQ, а обработчик уведомлений записывает ID заказа в лог.

## Архитектура

| Сервис | Что делает |
| --- | --- |
| `user-service` | Регистрирует пользователей, хранит хеши паролей через Argon2id и выдаёт JWT при входе. |
| `catalog-service` | Хранит карточки товаров и цены, предоставляет CRUD API для каталога. |
| `order-service` | Проверяет JWT и владельца заказа, берёт цены из каталога, рассчитывает сумму, обрабатывает оплату и отмену. |
| `notification-service` | Читает события об оплате из RabbitMQ, пишет ID заказа в лог и подтверждает обработку сообщения. |

```mermaid
flowchart LR
    Client["Клиент / Swagger"] -->|Регистрация и вход| Users["user-service"]
    Client -->|Товары| Catalog["catalog-service"]
    Client -->|Заказ и оплата с JWT| Orders["order-service"]
    Users --> UsersDB[("PostgreSQL · users")]
    Catalog --> CatalogDB[("PostgreSQL · catalog")]
    Orders --> OrdersDB[("PostgreSQL · orders")]
    Orders -->|HTTP GET /products/ID| Catalog
    Orders -->|order.paid| Rabbit["RabbitMQ · exchange order"]
    Rabbit --> Queue["notifications.order_paid"]
    Queue --> Worker["notification-service"]
```

Цена нужна во время создания заказа, поэтому за ней сервис обращается по HTTP. Уведомление можно обработать позже. Если обработчик выключен, опубликованное и направленное в очередь событие ждёт его запуска.

**Стек.** Python 3.14, FastAPI, Pydantic, SQLAlchemy, PostgreSQL, PyJWT, httpx, RabbitMQ, aio-pika и Docker Compose.

## Запуск

Нужен запущенный Docker с командой `docker compose`. Все команды ниже выполняются из корня клонированного репозитория.

### 1. Подготовить окружение

Создайте четыре файла. Для `USER_DB_PASSWORD`, `CATALOG_DB_PASSWORD` и `ORDER_DB_PASSWORD` используйте значения `POSTGRES_PASSWORD` из соответствующих блоков `user-db`, `catalog-db` и `order-db` в `docker-compose.yml`. Если пароль БД содержит специальные символы URL, закодируйте их в `DATABASE_URL`.

Сгенерируйте ключ JWT командой `openssl rand -hex 32`. Подставьте один и тот же ключ вместо `SHARED_JWT_KEY` в файлах пользователей и заказов. Для `RABBIT_PASSWORD` отдельно сгенерируйте пароль командой `openssl rand -hex 16`.

**`services/user-service/.env.docker`**

```dotenv
DATABASE_URL=postgresql+psycopg2://user_service:USER_DB_PASSWORD@user-db:5432/users
jwt_key=SHARED_JWT_KEY
algorithm=HS256
```

**`services/catalog-service/.env.docker`**

```dotenv
DATABASE_URL=postgresql+psycopg2://catalog_user:CATALOG_DB_PASSWORD@catalog-db:5432/catalog
```

**`services/order-service/.env.docker`**

```dotenv
DATABASE_URL=postgresql+psycopg2://order_user:ORDER_DB_PASSWORD@order-db:5432/orders
CATALOG_BASE_URL=http://catalog-service:8000
jwt_key=SHARED_JWT_KEY
algorithm=HS256
RABBIT_BASE=rabbitmq:5672
```

**`.env.rabbitmq` в корне репозитория**

```dotenv
RABBITMQ_DEFAULT_USER=shop_app
RABBITMQ_DEFAULT_PASS=RABBIT_PASSWORD
```

Эти файлы исключены из Git. Compose передаёт настройки контейнерам при запуске.

### 2. Собрать образы бэкенда

```bash
docker build -t user-service:local ./services/user-service
docker build -t catalog-service:local ./services/catalog-service
docker build -t order-service:local ./services/order-service
docker build -t notification-service:local ./services/notification-service
```

### 3. Запустить базы и брокер

```bash
docker compose up -d user-db catalog-db order-db rabbitmq
```

На первом запуске дождитесь готовности PostgreSQL и RabbitMQ. Проверки готовности выполняются внутри контейнеров. Если проверка пока не проходит, повторите её через несколько секунд.

```bash
docker compose exec -T user-db pg_isready -h 127.0.0.1 -U user_service -d users
docker compose exec -T catalog-db pg_isready -h 127.0.0.1 -U catalog_user -d catalog
docker compose exec -T order-db pg_isready -h 127.0.0.1 -U order_user -d orders
docker compose exec -T rabbitmq rabbitmq-diagnostics -q check_running
```

### 4. Подготовить очередь и запустить приложения

```bash
docker compose run --rm --no-deps order-service python rabbitmq.py
docker compose up -d --build
docker compose ps
```

Первая команда объявляет exchange `order` и очередь `notifications.order_paid`, затем связывает их ключом `order.paid`. Обработчик при запуске подписывается на эту очередь.

Compose собирает фронтенд внутри Docker с помощью Node.js и Vite. Готовые файлы отдаёт Nginx. Он передаёт запросы с префиксом `/api/` сервисам пользователей, каталога и заказов по внутренней сети Compose.

| Интерфейс | Адрес |
| --- | --- |
| OrderFlow | [http://127.0.0.1:5173](http://127.0.0.1:5173) |
| Swagger пользователей | [http://127.0.0.1:8003/docs](http://127.0.0.1:8003/docs) |
| Swagger каталога | [http://127.0.0.1:8004/docs](http://127.0.0.1:8004/docs) |
| Swagger заказов | [http://127.0.0.1:8005/docs](http://127.0.0.1:8005/docs) |
| Панель RabbitMQ | [http://127.0.0.1:15672](http://127.0.0.1:15672) |

## Демо от заказа до уведомления

Откройте [OrderFlow](http://127.0.0.1:5173/#demo), войдите или зарегистрируйтесь, выберите товар и оформите заказ. Затем нажмите **Тестовая оплата**. Если каталог пуст, интерфейс предложит создать тестовый товар.

Тот же сценарий доступен через Swagger.

1. В Swagger пользователей зарегистрируйте тестовый аккаунт через `POST /users/` и войдите через `POST /users/login`.
2. В каталоге создайте товар через `POST /products/`, например `{"name": "Футболка", "price": 1000, "stock": 10}`. Скопируйте `id` из ответа.
3. В Swagger заказов нажмите **Authorize** и вставьте `access_token` из ответа на вход. В `POST /orders/` отправьте тело запроса, заменив `PRODUCT_ID` на UUID товара.

   ```json
   {
     "items": [
       {
         "product_id": "PRODUCT_ID",
         "quantity": 2
       }
     ]
   }
   ```

4. Создание вернёт `201`, статус `PENDING` и сумму `2000` для товара из примера. Скопируйте верхнее поле `id` заказа и вызовите `POST /orders/{order_id}/pay`. Ожидаемый ответ — `200` и `PAID`.
5. Проверьте этот же заказ через `GET /orders/{order_id}` и посмотрите лог обработчика.

   ```bash
   docker compose logs --tail=30 notification-service
   ```

   Ожидаемая строка — `Заказ <order_id> оплачен`. В панели RabbitMQ можно открыть очередь `notifications.order_paid` и увидеть её счётчики.

Остановить контейнеры можно командой `docker compose down`. Данные хранятся в именованных томах.

## Статус проекта

- Оплата имитирует успешную транзакцию, а уведомление выводится в лог.
- Статус заказа сохраняется в PostgreSQL, затем событие публикуется в RabbitMQ. Надёжную повторную отправку при сбое на этом участке можно добавить через transactional outbox.
- Часть тестов заказов требует обновления после изменений входной схемы и сигнатур сервисных методов. Основной сценарий проверен на запущенном Compose через Swagger, PostgreSQL и логи обработчика.

## Как делался проект

Проект — моя практика Python backend, SQL, Docker и межсервисного взаимодействия. Интерфейс создан с помощью AI для демонстрации проекта. README (до пункта: Как делался проект) создан с помощью AI.
