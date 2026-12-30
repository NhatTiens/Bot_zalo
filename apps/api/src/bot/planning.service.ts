import type { Prisma } from '@prisma/client';
import { ContractError, requestHash } from '../foundation/contracts';
import { uuid, invalid } from '../auth/security';
import { snapshot } from '../calendar/calendar.service';
import { addDays } from '../calendar/rules';
import { conflict, effectiveStatus } from '../application/rules';
import { tomorrow, type Config } from './rules';
import { quickPlan, quickInput, type Stored } from './quick';
import { combined, indexDirectory, type Directory } from './directory';
import { chanceModel, demoChance, type Sample } from './chance';
import { type Planning, readPlan, blankPlan, updatePlan, guardVersion, travelMinutes } from './planning';
import {
  allowedTrip,
  adjacent,
  location,
  limits,
  network,
  projection,
  optimize,
  type Candidate,
} from './optimizer';

type Tx = Prisma.TransactionClient;
type Actor = { uid: string; wid: string };
export async function plannerState(tx: Tx, workspaceId: string) {
  const row = await tx.botPlanner.findUnique({ where: { workspaceId } });
  return row ? { version: row.version, data: readPlan(row.state) } : { version: 1, data: blankPlan() };
}
const assigned = (status: string) => ['ASSIGNED', 'FEE_PAID'].includes(status);
const linked = (source: unknown) => (source as { decisionId?: string })?.decisionId;
export async function changePlanner(tx: Tx, a: Actor, raw: unknown) {
  const { data, version } = await plannerState(tx, a.wid);
  guardVersion(raw, version);
  let valid = false;
  if ((raw as { action?: unknown }).action === 'outcome') {
    const app = await tx.tutorApplication.findFirst({
      where: { workspaceId: a.wid, id: uuid((raw as { id: unknown }).id) },
      select: { source: true, status: true },
    });
    valid = !!app && !!linked(app.source) && !assigned(app.status);
  }
  const state = updatePlan(data, raw, version, new Date(), valid);
  const next = version + 1;
  if (version === 1) await tx.botPlanner.create({ data: { workspaceId: a.wid, version: next, state } });
  else if (
    (
      await tx.botPlanner.updateMany({
        where: { workspaceId: a.wid, version },
        data: { state, version: next },
      })
    ).count !== 1
  )
    throw conflict('Planner changed');
  await tx.auditLog.create({
    data: {
      workspaceId: a.wid,
      actorId: a.uid,
      action: 'BOT_PLANNER_UPDATED',
      resourceType: 'TUTOR_BOT',
      resourceId: a.wid,
      result: 'OK',
    },
  });
  return { version: next };
}
async function context(tx: Tx, workspaceId: string, state: Planning, now: Date) {
  const apps = await tx.tutorApplication.findMany({
    where: { workspaceId },
    select: {
      id: true,
      fingerprint: true,
      source: true,
      status: true,
      reservationId: true,
      reservation: { select: { expiresAt: true, status: true } },
    },
    orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
    take: 1000,
  });
  const linkedApps = apps.filter((app) => !!linked(app.source));
  const rows = linkedApps.length
    ? await tx.botDecision.findMany({
        where: { workspaceId, id: { in: linkedApps.map((app) => linked(app.source)!) } },
        select: { id: true, details: true },
      })
    : [];
  const info = new Map(rows.map((r) => [r.id, r.details as Stored])),
    labels = new Map(state.labels.map((l) => [l.id, l.won]));
  const examples: Sample[] = [],
    holds = new Map<string, string | undefined>();
  const records = linkedApps.flatMap((app) => {
    const id = linked(app.source)!,
      d = info.get(id);
    if (!d) return [];
    const fixed = assigned(app.status),
      value = fixed ? true : labels.get(app.id);
    if (value !== undefined && state.enabled) examples.push({ id, details: d, won: value });
    holds.set(app.reservationId, location(d));
    return [
      {
        id: app.id,
        code: d.code,
        subject: d.subject,
        status: effectiveStatus(app.status, app.reservation, now),
        fixed,
        value: value === undefined ? null : value,
      },
    ];
  });
  return {
    records,
    holds,
    known: new Set(apps.map((a) => a.fingerprint)),
    model: chanceModel(state.enabled, examples),
  };
}
const identity = (d: Stored) => requestHash({ group: d.sourceGroup, code: d.code, subject: d.subject });
type Settings = { settings: Config; version: number };
export async function board(tx: Tx, workspaceId: string, cfg: Settings, book: Directory, raw?: unknown) {
  const { data, version } = await plannerState(tx, workspaceId);
  if (raw !== undefined) guardVersion(raw, version);
  const request = raw === undefined ? null : limits(raw);
  const now = new Date(),
    from = tomorrow(now),
    until = addDays(from, 28);
  const ctx = await context(tx, workspaceId, data, now),
    model = ctx.model;
  const lookup = indexDirectory(book),
    config = cfg.settings;
  const rows = await tx.botDecision.findMany({
    where: { workspaceId, status: 'MATCHED', ...(request ? { id: { in: request.ids } } : {}) },
    orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
    select: { id: true, details: true, createdAt: true },
    take: request ? 12 : 80,
  });
  if (request && rows.length !== request.ids.length) throw conflict('Missing class');
  const available = rows.flatMap(({ id, details, createdAt }) => {
    const d = details as Stored;
    if (
      !d.subject ||
      !d.code ||
      !d.sourceGroup ||
      !d.sourceSender ||
      !d.analysis ||
      !d.decision?.pay ||
      ctx.known.has(identity(d)) ||
      combined(lookup(d)) === 'BLOCK' ||
      !config.groups.includes(d.sourceGroup) ||
      (config.senders.length && !config.senders.includes(d.sourceSender))
    )
      return [];
    return [
      {
        id,
        createdAt,
        code: d.code,
        subject: d.subject,
        grade: d.analysis.grade,
        mode: d.analysis.mode,
        area: d.analysis.area,
        rate: d.decision.pay.amount,
        unit: d.decision.pay.unit,
        schedule: d.decision.schedule,
        chance: model.estimate(id, d),
      },
    ];
  });
  if (!request)
    return {
      version,
      from,
      until,
      configVersion: cfg.version,
      advanced: !!config.advanced,
      demo: process.env.G158_MODE === 'DEMO',
      ...(process.env.G158_MODE === 'DEMO' ? { illustration: demoChance() } : {}),
      enabled: data.enabled,
      points: data.points,
      legs: data.legs.map((l) => ({ ...l, actual: travelMinutes(l) })),
      zones: config.advanced?.zones.map((z) => z.name) ?? [],
      costKm: config.advanced?.enabled ? config.advanced.costKm : 2000,
      records: ctx.records,
      training: { count: model.count, won: model.won },
      available,
    };
  const calendar = await snapshot(tx, workspaceId, addDays(from, -1), addDays(until, 1), now, false);
  const net = network(data, config, calendar.gap),
    fits = adjacent(net, calendar, ctx.holds);
  const candidates: Candidate[] = [],
    skipped: { id: string; reason: string }[] = [];
  for (const row of rows) {
    const id = row.id,
      d = row.details as Stored,
      x = available.find((o) => o.id === id);
    if (!x) {
      skipped.push({ id, reason: 'UNAVAILABLE' });
      continue;
    }
    try {
      const q = quickInput({ action: 'preview', id, style: 'FULL', ttl: 30 });
      const plan = quickPlan(q, d, cfg, book, calendar, now);
      const loc = location(d),
        route = net.trip(loc);
      if (!loc || !route) {
        skipped.push({ id, reason: 'MISSING_ROUTE' });
        continue;
      }
      if (!fits(plan.slots, loc)) {
        skipped.push({ id, reason: 'TRANSFER' });
        continue;
      }
      if (!allowedTrip(d, net, plan.terms, route, request.costKm)) {
        skipped.push({ id, reason: 'PROFILE_LIMIT' });
        continue;
      }
      const money = projection(plan.terms, route, request.costKm, x.chance.percent);
      candidates.push({
        id,
        identity: plan.identity,
        post: requestHash({ group: d.sourceGroup, code: d.code }),
        offer: plan.offer,
        loc,
        slots: plan.slots,
        schedule: plan.terms.schedule,
        route,
        ...money,
      });
    } catch (e) {
      if (!(e instanceof ContractError)) throw e;
      skipped.push({ id, reason: e.code === 'CALENDAR_INCOMPLETE' ? 'MISSING_CALENDAR' : 'RECHECK' });
    }
  }
  const result = optimize(candidates, request, net);
  return {
    version,
    from,
    until,
    result,
    skipped,
    items: candidates.map(({ identity, post, slots, ...o }) => o),
    externalActions: false,
  };
}
export async function holdLocations(tx: Tx, workspaceId: string) {
  const rows = await tx.tutorApplication.findMany({
    where: {
      workspaceId,
      status: 'WAITING',
      reservation: { status: 'ACTIVE', expiresAt: { gt: new Date() } },
    },
    select: { reservationId: true, source: true },
  });
  const links = rows.filter((r) => linked(r.source));
  const details = links.length
    ? await tx.botDecision.findMany({
        where: { workspaceId, id: { in: links.map((r) => linked(r.source)!) } },
        select: { id: true, details: true },
      })
    : [];
  const zones = new Map(details.map((x) => [x.id, location(x.details as Stored)]));
  return new Map(links.map((r) => [r.reservationId, zones.get(linked(r.source)!)]));
}
