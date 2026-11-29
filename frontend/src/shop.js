const byId = (id) => document.getElementById(id);
const number = new Intl.NumberFormat('ru-RU');

class ApiError extends Error {
  constructor(message, status) {
    super(message);
    this.status = status;
  }
}

async function request(path, { method = 'GET', body, token } = {}) {
  const headers = { Accept: 'application/json' };
  if (body) headers['Content-Type'] = 'application/json';
  if (token) headers.Authorization = 'Bearer ' + token;
  let response;
  try {
    response = await fetch('/api' + path, {
      method,
      headers,
      body: body && JSON.stringify(body),
      signal: AbortSignal.timeout(12000),
    });
  } catch {
    throw new ApiError('Сервис не ответил. Проверь, что Docker Compose запущен.', 0);
  }

  const payload = response.headers.get('content-type')?.includes('application/json')
    ? await response.json()
    : null;
  if (response.ok && payload !== null) return payload;
  const detail = payload?.detail;
  const message = typeof detail === 'string' ? detail : Array.isArray(detail)
    ? detail.map((issue) => issue.msg).join('. ')
    : 'Сервис не смог выполнить запрос. Код ' + response.status + '.';
  throw new ApiError(message, response.status);
}

function el(tag, className, value) {
  const element = document.createElement(tag);
  if (className) element.className = className;
  if (value !== undefined) element.textContent = value;
  return element;
}

function button(className, label, onClick) {
  const element = el('button', className, label);
  element.type = 'button';
  element.addEventListener('click', onClick);
  return element;
}

function notice(target, message = '', error = false) {
  const element = byId(target);
  element.textContent = message;
  element.toggleAttribute('data-error', error);
}

function pluralProducts(count) {
  const tail = count % 100;
  if (tail >= 11 && tail <= 14) return 'товаров';
  if (count % 10 === 1) return 'товар';
  if (count % 10 >= 2 && count % 10 <= 4) return 'товара';
  return 'товаров';
}

export function mountShop() {
  const catalog = new Map();
  const cart = new Map();
  const catalogList = byId('catalog-list');
  const authModes = Array.from(document.querySelectorAll('[data-auth-mode]'));
  let authMode = 'login';
  let account;
  let order;
  let catalogBusy = false;
  let checkoutBusy = false;
  let orderBusy = false;
  let authBusy = false;

  function renderCart() {
    const fragment = document.createDocumentFragment();
    let total = 0;
    let units = 0;
    for (const [id, item] of cart) {
      const { product, quantity } = item;
      units += quantity;
      total += product.price * quantity;
      const row = el('div', 'cart-row');
      const stepper = el('div', 'cart-quantity');
      const remove = button('', '−', () => updateCart(product, -1));
      const add = button('', '+', () => updateCart(product, 1));
      remove.setAttribute('aria-label', 'Убрать ' + product.name);
      add.setAttribute('aria-label', 'Добавить ' + product.name);
      remove.disabled = checkoutBusy;
      add.disabled = checkoutBusy;
      remove.dataset.cartAction = id + ':remove';
      add.dataset.cartAction = id + ':add';
      stepper.append(remove, el('span', '', quantity), add);
      row.append(el('strong', '', product.name), stepper);
      fragment.append(row);
    }
    byId('cart-list').replaceChildren(fragment);
    byId('cart-summary').textContent = units ? units + ' ' + pluralProducts(units) : 'Пока пусто';
    byId('cart-total').textContent = number.format(total);
    byId('create-order').disabled = !cart.size || checkoutBusy || orderBusy || order?.status === 'PENDING';
  }

  function updateCart(product, delta) {
    if (checkoutBusy) return;
    const activeAction = document.activeElement?.dataset.cartAction;
    const quantity = (cart.get(product.id)?.quantity || 0) + delta;
    if (quantity > 0) {
      cart.set(product.id, { product, quantity });
    } else {
      cart.delete(product.id);
    }
    notice('checkout-status');
    renderCart();
    if (activeAction) {
      const previous = [...byId('cart-list').querySelectorAll('button')].find((action) => action.dataset.cartAction === activeAction);
      previous?.focus();
    }
  }

  function setConnection(state, label) {
    const element = byId('connection-status');
    element.dataset.state = state;
    element.replaceChildren(el('i'), document.createTextNode(label));
  }

  function renderCatalog() {
    byId('catalog-summary').textContent = catalog.size + ' ' + pluralProducts(catalog.size) + ' из catalog-service';
    if (!catalog.size) {
      const empty = el('div', 'catalog-empty');
      const create = button('button secondary', 'Создать тестовый товар', async () => {
        create.disabled = true;
        detail.textContent = 'Создаём тестовый товар…';
        try {
          await request('/catalog/products/', {
            method: 'POST',
            body: { name: 'Футболка демо', description: 'Товар для проверки оформления заказа', price: 1000, stock: 10, category: 'Демо' },
          });
          await loadCatalog();
        } catch (error) {
          detail.textContent = error.message;
          create.disabled = false;
        }
      });
      const detail = el('p', '', 'Каталог доступен. Можно создать товар для демо.');
      empty.append(detail, create);
      catalogList.replaceChildren(empty);
      return;
    }
    const products = document.createDocumentFragment();
    for (const product of catalog.values()) {
      const card = el('article', 'product');
      card.append(el('div', 'product-art', product.category || 'Товар'));
      card.append(el('h4', '', product.name));
      if (product.description) card.append(el('p', '', product.description));
      const bottom = el('div', 'product-bottom');
      const add = button('button secondary small', 'В корзину', () => updateCart(product, 1));
      add.setAttribute('aria-label', 'В корзину: ' + product.name);
      bottom.append(el('strong', '', number.format(product.price)), add);
      card.append(bottom);
      products.append(card);
    }
    catalogList.replaceChildren(products);
  }

  async function loadCatalog() {
    if (catalogBusy) return;
    catalogBusy = true;
    byId('reload-catalog').disabled = true;
    setConnection('loading', 'Проверяем каталог');
    try {
      const products = await request('/catalog/products/');
      catalog.clear();
      for (const product of products) catalog.set(product.id, product);
      for (const [id, item] of cart) {
        if (catalog.has(id)) item.product = catalog.get(id);
        else cart.delete(id);
      }
      renderCatalog();
      renderCart();
      setConnection('online', 'Каталог подключён');
    } catch (error) {
      byId('catalog-summary').textContent = catalog.size ? 'Показаны ранее загруженные товары' : 'Товары недоступны';
      if (!catalog.size) {
        catalogList.replaceChildren(el('p', 'catalog-empty', 'Не удалось загрузить каталог. ' + error.message));
      }
      setConnection('offline', 'Каталог недоступен');
    } finally {
      catalogBusy = false;
      byId('reload-catalog').disabled = false;
    }
  }

  function renderAuth() {
    const isRegister = authMode === 'register';
    byId('auth-guest').hidden = Boolean(account);
    byId('logout').hidden = !account;
    byId('logout').disabled = checkoutBusy || orderBusy;
    byId('account-message').textContent = account ? account.email : 'Для оформления заказа нужен вход.';
    byId('name-label').hidden = !isRegister;
    byId('auth-name').required = isRegister;
    byId('auth-name').disabled = !isRegister;
    byId('auth-password').autocomplete = isRegister ? 'new-password' : 'current-password';
    byId('auth-submit').disabled = authBusy;
    byId('auth-submit').textContent = authBusy ? 'Отправляем…' : isRegister ? 'Создать аккаунт' : 'Войти';
    for (const mode of authModes) {
      mode.disabled = authBusy;
      mode.setAttribute('aria-pressed', String(mode.dataset.authMode === authMode));
    }
  }

  function renderOrder() {
    byId('order-card').hidden = !order;
    if (!order) return;
    byId('order-id').textContent = order.id;
    byId('order-status').textContent = order.status;
    byId('order-status').toggleAttribute('data-paid', order.status === 'PAID');
    byId('order-total').textContent = number.format(order.total);
    byId('pay-order').hidden = order.status !== 'PENDING';
    byId('pay-order').disabled = orderBusy;
    byId('refresh-order').disabled = orderBusy || checkoutBusy;
  }

  for (const mode of authModes) {
    mode.addEventListener('click', () => {
      authMode = mode.dataset.authMode;
      notice('auth-status');
      renderAuth();
    });
  }

  byId('auth-form').addEventListener('submit', async (event) => {
    event.preventDefault();
    if (authBusy) return;
    authBusy = true;
    renderAuth();
    notice('auth-status');
    const email = byId('auth-email').value.trim();
    const password = byId('auth-password').value;
    const name = byId('auth-name').value.trim();
    try {
      if (authMode === 'register') {
        if (!name) throw new Error('Введи имя для регистрации.');
        await request('/users/users/', { method: 'POST', body: { name, email, password } });
        authMode = 'login';
      }
      const result = await request('/users/users/login', { method: 'POST', body: { email, password } });
      account = { email, token: result.access_token };
      byId('auth-form').reset();
      notice('checkout-status');
      notice('auth-status', 'Вход выполнен. Теперь можно оформить заказ.');
    } catch (error) {
      notice('auth-status', error.message, true);
    } finally {
      authBusy = false;
      renderAuth();
    }
  });

  function clearSession() {
    account = undefined;
    order = undefined;
    notice('auth-status');
    notice('order-notice');
    notice('checkout-status');
    renderAuth();
    renderOrder();
    renderCart();
  }

  byId('logout').addEventListener('click', clearSession);
  byId('reload-catalog').addEventListener('click', loadCatalog);

  byId('create-order').addEventListener('click', async () => {
    if (checkoutBusy || orderBusy || !cart.size || order?.status === 'PENDING') return;
    if (!account) {
      notice('checkout-status', 'Войди или зарегистрируйся, чтобы оформить заказ.', true);
      byId('auth-email').focus();
      return;
    }
    checkoutBusy = true;
    renderCart();
    renderAuth();
    renderOrder();
    notice('checkout-status', 'Отправляем заказ…');
    try {
      const items = Array.from(cart, ([product_id, item]) => ({ product_id, quantity: item.quantity }));
      order = await request('/orders/orders/', { method: 'POST', token: account.token, body: { items } });
      cart.clear();
      renderOrder();
      notice('order-notice', 'Заказ сохранён. Можно проверить тестовую оплату.');
      notice('checkout-status', 'Заказ оформлен.');
      byId('pay-order').focus();
    } catch (error) {
      if (error.status === 401) clearSession();
      notice('checkout-status', error.status === 401 ? 'Войди ещё раз, чтобы оформить заказ.' : error.message, true);
    } finally {
      checkoutBusy = false;
      renderAuth();
      renderOrder();
      renderCart();
    }
  });

  async function updateOrder(pay) {
    if (!account || !order || orderBusy || checkoutBusy) return;
    orderBusy = true;
    renderAuth();
    renderOrder();
    renderCart();
    notice('order-notice', pay ? 'Проводим тестовую оплату…' : 'Проверяем заказ…');
    const orderPath = '/orders/orders/' + encodeURIComponent(order.id);
    try {
      order = pay
        ? await request(orderPath + '/pay', { method: 'POST', token: account.token })
        : await request(orderPath, { token: account.token });
      notice('order-notice', order.status === 'PAID'
        ? 'Статус PAID подтверждён сервисом заказов.'
        : 'Текущий статус получен из сервиса заказов.');
    } catch (error) {
      if (error.status === 401) {
        clearSession();
        notice('auth-status', 'Срок действия токена истёк. Войди ещё раз.', true);
      } else {
        notice('order-notice', error.message + (pay ? ' Проверь статус заказа перед повторной оплатой.' : ''), true);
      }
    } finally {
      orderBusy = false;
      renderAuth();
      renderOrder();
      renderCart();
    }
  }

  byId('pay-order').addEventListener('click', () => updateOrder(true));
  byId('refresh-order').addEventListener('click', () => updateOrder(false));
  renderAuth();
  renderCart();
  loadCatalog();
}
