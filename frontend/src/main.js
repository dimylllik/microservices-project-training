import './styles.css';
import { mountShop } from './shop.js';

const byId = (id) => document.getElementById(id);
const nodes = {
  users: 'Клиент получает JWT от user-service и передаёт его в order-service.',
  orders: 'order-service проверяет JWT, запрашивает цену у каталога и сохраняет заказ в PostgreSQL.',
  catalog: 'catalog-service хранит товары и возвращает цену по product_id.',
  broker: 'RabbitMQ направляет событие order.paid в очередь notifications.order_paid.',
  worker: 'notification-service читает событие, пишет в лог и подтверждает обработку сообщения.',
};
const descriptions = {
  overview: 'Нажми на сервис или выбери сценарий, чтобы проследить обмен.',
  price: 'Запрос уходит в catalog-service. В обратном направлении возвращается цена товара.',
  paid: 'Событие идёт от order-service через RabbitMQ к обработчику уведомлений.',
};
const viewport = byId('scene-viewport');
const traceCard = byId('scene-trace');
const tracePause = byId('trace-pause');
const traceRoutes = Array.from(traceCard.querySelectorAll('[data-trace-route]'));
const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
const flowButtons = Array.from(document.querySelectorAll('[data-flow]'));
const nodeButtons = Array.from(document.querySelectorAll('[data-node]'));
const storySteps = Array.from(document.querySelectorAll('[data-scroll-flow]'));
let drawFlow = () => {};
let currentFlow = 'overview';
let selectedNode;
let featuredFlow = 'price';
let traceVisible = false;
let paused = false;

function updateScene() {
  const previewFlow = currentFlow === 'overview' ? featuredFlow : currentFlow;
  const traceFlow = selectedNode === 'broker' || selectedNode === 'worker' ? 'paid'
    : selectedNode === 'catalog' ? 'price' : previewFlow;
  traceCard.dataset.route = traceFlow;
  for (const route of traceRoutes) {
    route.setAttribute('aria-hidden', String(route.dataset.traceRoute !== traceFlow));
  }
  drawFlow(reducedMotion.matches ? currentFlow : previewFlow, selectedNode, paused);
}

function showFlow(flow, node) {
  currentFlow = flow;
  selectedNode = node;
  updateScene();
  byId('scene-caption').textContent = node ? nodes[node] : descriptions[flow];
  for (const button of flowButtons) {
    button.setAttribute('aria-pressed', String(!node && button.dataset.flow === flow));
  }
  for (const button of nodeButtons) {
    button.classList.toggle('is-active', button.dataset.node === node);
    button.setAttribute('aria-pressed', String(button.dataset.node === node));
  }
  for (const step of storySteps) {
    step.classList.toggle('is-current', step.dataset.scrollFlow === flow && !node);
  }
}

for (const button of flowButtons) {
  button.addEventListener('click', () => showFlow(button.dataset.flow));
}
for (const button of nodeButtons) {
  button.setAttribute('aria-pressed', 'false');
  button.addEventListener('click', () => {
    const node = button.dataset.node;
    showFlow(selectedNode === node ? currentFlow : 'overview', selectedNode === node ? undefined : node);
  });
}

tracePause.addEventListener('click', () => {
  paused = !paused;
  tracePause.setAttribute('aria-pressed', String(paused));
  tracePause.title = paused ? 'Возобновить анимацию' : 'Пауза анимации';
  traceCard.dataset.paused = String(paused);
  updateScene();
});
reducedMotion.addEventListener('change', updateScene);

new IntersectionObserver(([entry]) => {
  traceVisible = entry.isIntersecting;
}).observe(traceCard);
window.setInterval(() => {
  if (!traceVisible || document.hidden || paused || selectedNode || currentFlow !== 'overview' || reducedMotion.matches) return;
  featuredFlow = featuredFlow === 'price' ? 'paid' : 'price';
  updateScene();
}, 5600);

const reveal = new IntersectionObserver((entries) => {
  for (const entry of entries) {
    if (!entry.isIntersecting) continue;
    entry.target.classList.add('is-viewed');
    reveal.unobserve(entry.target);
  }
}, { threshold: .15 });
for (const element of document.querySelectorAll('.story-step, .demo-intro')) reveal.observe(element);

let lastScrollFlow = 'overview';
let scrollQueued = false;

function followScroll() {
  scrollQueued = false;
  if (window.innerWidth <= 800) return;
  const trigger = window.innerHeight * .56;
  const visibleStep = storySteps.find((step) => {
    const bounds = step.getBoundingClientRect();
    return bounds.top <= trigger && bounds.bottom >= trigger;
  });
  const flow = visibleStep?.dataset.scrollFlow;
  if (flow && flow !== lastScrollFlow) {
    lastScrollFlow = flow;
    showFlow(flow);
  }
}

window.addEventListener('scroll', () => {
  if (!scrollQueued) {
    scrollQueued = true;
    requestAnimationFrame(followScroll);
  }
}, { passive: true });
followScroll();
mountShop();

import('./topology.js').then(({ mountTopology }) => {
  drawFlow = mountTopology(viewport, byId('scene-canvas'));
  updateScene();
}).catch(() => viewport.classList.add('fallback'));
