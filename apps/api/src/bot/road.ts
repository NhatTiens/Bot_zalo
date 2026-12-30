import { ContractError } from '../foundation/contracts.ts';
import { fields, invalid } from '../auth/security.ts';
import { key, pair, guardVersion, type Planning, type Point } from './planning.ts';

export function routePoints(state: Planning, raw: unknown, version: number) {
  guardVersion(raw, version);
  const a = fields(raw, ['action', 'version', 'from', 'to', 'consent']);
  if (a.action !== 'route' || a.consent !== true) throw invalid();
  const { from, to } = pair(a.from, a.to);
  const find = (name: string) => state.points.find((p) => key(p.name) === key(name));
  const start = find(from),
    end = find(to);
  if (!start || !end || (start.lat === end.lat && start.lon === end.lon)) throw invalid();
  return { start, end };
}
export function geodesic(a: Point, b: Point) {
  const rad = Math.PI / 180;
  const d =
    Math.sin(((a.lat - b.lat) * rad) / 2) ** 2 +
    Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin(((a.lon - b.lon) * rad) / 2) ** 2;
  return 12742 * Math.asin(Math.min(1, Math.sqrt(d)));
}
const unavailable = () => new ContractError(503, 'ROUTE_UNAVAILABLE', 'Use an observed route');
type Result = {
  code: string;
  waypoints: { distance: number }[];
  routes: { distance: number; duration: number; geometry: { type: string; coordinates: number[][] } }[];
};
export function roadService(fetcher = fetch, clock = Date.now) {
  let next = 0,
    running = false;
  return async function route({ start, end }: { start: Point; end: Point }) {
    if (geodesic(start, end) > 300) throw invalid();
    if (running || clock() < next) throw new ContractError(429, 'ROUTE_LIMIT', 'Try again later');
    next = clock() + 1500;
    running = true;
    const signal = AbortSignal.timeout(10500);
    try {
      const points = [start, end].map((p) => p.lon.toFixed(3) + ',' + p.lat.toFixed(3)).join(';');
      // The host, path, method and options are constant. Never send class data, aliases or credentials.
      const response = await fetcher(
        'https://routing.openstreetmap.de/routed-car/route/v1/driving/' +
          points +
          '?overview=simplified&geometries=geojson&steps=false',
        {
          signal,
          redirect: 'error',
          credentials: 'omit',
          headers: {
            accept: 'application/json',
            'user-agent': 'AutoTutorLocal/15.20 (+https://github.com/NhatTiens/Bot_zalo)',
          },
        }
      );
      if (response.status === 429) next = clock() + 60000;
      if (
        !response.ok ||
        !response.body ||
        !response.headers.get('content-type')?.toLowerCase().includes('application/json') ||
        Number(response.headers.get('content-length')) > 256000
      ) {
        await response.body?.cancel();
        throw unavailable();
      }
      const reader = response.body.getReader(),
        chunks: Uint8Array[] = [];
      let total = 0;
      for (;;) {
        const { value, done } = await reader.read();
        if (done) break;
        total += value.length;
        if (total > 256000) {
          await reader.cancel();
          throw unavailable();
        }
        chunks.push(value);
      }
      const parsed = JSON.parse(Buffer.concat(chunks).toString()) as Result;
      const r = parsed.routes[0];
      if (
        parsed.code !== 'Ok' ||
        !r ||
        !Number.isFinite(r.distance) ||
        !Number.isFinite(r.duration) ||
        r.distance < 1 ||
        r.distance > 300000 ||
        r.duration <= 0 ||
        r.duration > 21600 ||
        parsed.waypoints.length !== 2 ||
        parsed.waypoints.some((p) => !Number.isFinite(p.distance) || p.distance < 0 || p.distance > 500)
      )
        throw unavailable();
      const line = r.geometry.coordinates;
      if (
        r.geometry.type !== 'LineString' ||
        !Array.isArray(line) ||
        line.length < 2 ||
        line.length > 6000 ||
        line.some(
          (x) =>
            !Array.isArray(x) ||
            x.length !== 2 ||
            !x.every(Number.isFinite) ||
            Math.abs(x[0]!) > 180 ||
            Math.abs(x[1]!) > 85
        )
      )
        throw unavailable();
      const near = (x: number[], p: Point) => geodesic({ name: '', lon: x[0]!, lat: x[1]! }, p) < 0.6;
      if (!near(line[0]!, start) || !near(line.at(-1)!, end)) throw unavailable();
      return { km: Math.ceil(r.distance / 100) / 10, minutes: Math.ceil(r.duration / 60), line };
    } catch {
      throw unavailable();
    } finally {
      running = false;
    }
  };
}
