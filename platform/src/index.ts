import { Hono } from 'hono';
import { HTTPException } from 'hono/http-exception';
import { AppEnv } from './types';
import { requireAuth, sameOrigin } from './lib/session';
import authRoutes from './routes/auth';
import contentRoutes from './routes/content';
import adminRoutes from './routes/admin';
import fileRoutes from './routes/files';

const app = new Hono<AppEnv>();

app.use('/api/*', async (c, next) => {
  await next();
  c.header('cache-control', 'no-store');
  c.header('x-content-type-options', 'nosniff');
  c.header('referrer-policy', 'same-origin');
});

app.use('/api/*', sameOrigin);
app.route('/api/auth', authRoutes);

app.use('/api/*', requireAuth);
app.route('/api/admin', adminRoutes);
app.route('/api', contentRoutes);

app.route('/files', fileRoutes);

app.notFound((c) => (c.req.path.startsWith('/api/') ? c.json({ error: 'غير موجود' }, 404) : c.env.ASSETS.fetch(c.req.raw)));

app.onError((err, c) => {
  if (err instanceof HTTPException) return c.json({ error: err.message }, err.status);
  console.error(err);
  return c.json({ error: 'حدث خطأ غير متوقع' }, 500);
});

export default app;
