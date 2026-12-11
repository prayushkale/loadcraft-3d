import { Hono } from 'hono';

const app = new Hono();

app.get('/api/health', (context) => context.json({ ok: true, version: '1.0.0' }));

export default app;
