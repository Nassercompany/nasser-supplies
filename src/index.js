import { HttpError, json } from './lib.js';
import { publicApi, serveImage } from './public.js';
import { adminApi } from './admin.js';

const SEC = {
  'x-content-type-options': 'nosniff',
  'x-frame-options': 'DENY',
  'referrer-policy': 'strict-origin-when-cross-origin',
  'permissions-policy': 'camera=(), microphone=(), geolocation=()',
};

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    try {
      let res;
      let m;
      if (url.pathname === '/privacy' || url.pathname === '/privacy/') res = await env.ASSETS.fetch(new Request(new URL('/privacy.html', url.origin), request));
      else if ((m = url.pathname.match(/^\/img\/(\d+)(\/t)?$/)) && request.method === 'GET') res = await serveImage(request, env, Number(m[1]), !!m[2]);
      else if (url.pathname.startsWith('/api/admin/')) res = await adminApi(request, env, url);
      else if (url.pathname.startsWith('/api/')) res = await publicApi(request, env, url);
      else res = await env.ASSETS.fetch(request);
      res = new Response(res.body, res);
      for (const [k, v] of Object.entries(SEC)) res.headers.set(k, v);
      if (url.pathname.startsWith('/admin')) res.headers.set('cache-control', 'no-cache');
      return res;
    } catch (e) {
      if (e instanceof HttpError) return json({ error: e.message }, e.status);
      console.error(e);
      return json({ error: 'حدث خطأ غير متوقع. حاول مرة أخرى.' }, 500);
    }
  },
};
