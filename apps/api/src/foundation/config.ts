export type Config = Readonly<{ host: '127.0.0.1' | '0.0.0.0'; port: number; databaseUrl: string; mode: 'development' | 'test'; docsEnabled: boolean }>;
export function readConfig(env: Record<string, string | undefined>): Config {
  const mode = env.APP_ENV ?? 'development';
  if (mode !== 'development' && mode !== 'test') throw new Error('APP_ENV must be development or test in G2');
  if (env.EXTERNAL_ACTIONS && env.EXTERNAL_ACTIONS !== 'false') throw new Error('External actions disabled in G2');
  if (env.HOST && !['127.0.0.1','0.0.0.0'].includes(env.HOST)) throw new Error('Invalid HOST');
  const host = env.HOST === '0.0.0.0' ? '0.0.0.0' : '127.0.0.1';
  if (host === '0.0.0.0' && env.CONTAINER_INTERNAL !== 'true') throw new Error('Non-loopback requires isolated container');
  const rawPort = env.PORT ?? '3000';
  if (!/^\d{1,5}$/.test(rawPort) || Number(rawPort) < 1 || Number(rawPort) > 65535) throw new Error('Invalid PORT');
  const raw = env.DATABASE_URL;
  if (!raw) throw new Error('DATABASE_URL required');
  let url: URL;
  try { url = new URL(raw); } catch { throw new Error('Invalid DATABASE_URL'); }
  if (!['postgresql:','postgres:'].includes(url.protocol) || !url.username || !url.password || url.username !== 'tutor_app' || !['localhost','127.0.0.1','db'].includes(url.hostname) || !['/tutor_dev','/tutor_test'].includes(url.pathname) || url.hash || (mode === 'test' && url.pathname !== '/tutor_test')) throw new Error('Only isolated G2 app database allowed');
  for (const key of url.searchParams.keys()) if (!['schema','connection_limit','pool_timeout','connect_timeout'].includes(key)) throw new Error('Unsupported database parameter');
  if (url.searchParams.get('schema') && url.searchParams.get('schema') !== 'public') throw new Error('Only public schema allowed');
  if (env.DOCS_ENABLED && !['true','false'].includes(env.DOCS_ENABLED)) throw new Error('Invalid DOCS_ENABLED');
  return Object.freeze({host,port:Number(rawPort),databaseUrl:raw,mode,docsEnabled:env.DOCS_ENABLED==='true'});
}
