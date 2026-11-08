import { NextRequest } from 'next/server';
import createMiddleware from 'next-intl/middleware';
import { routing } from '../src/i18n/routing';

const mw = createMiddleware(routing);
for (const p of ['/ru/%D0%B1%D0%BB%D0%BE%D0%B3', '/ru/blog', '/en/blog', '/']) {
  const req = new NextRequest(`http://localhost:3000${p}`);
  const res = mw(req);
  const loc = res.headers.get('location');
  const rw = res.headers.get('x-middleware-rewrite');
  console.log(p, '=>', res.status, 'loc:', loc ? decodeURIComponent(loc) : null, 'rewrite:', rw ? decodeURIComponent(rw.replace('http://localhost:3000','')) : null);
}
