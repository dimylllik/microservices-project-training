import { defineConfig } from 'vite';

const proxy = Object.fromEntries(
  [
    ['/api/users', 8003],
    ['/api/catalog', 8004],
    ['/api/orders', 8005],
  ].map(([prefix, port]) => [
    prefix,
    {
      target: 'http://127.0.0.1:' + port,
      rewrite: (path) => path.slice(prefix.length),
    },
  ]),
);

export default defineConfig({
  server: {
    host: '127.0.0.1',
    port: 5173,
    strictPort: true,
    proxy,
  },
  preview: { host: '127.0.0.1', port: 4173, strictPort: true, proxy },
});
