import {Router} from 'express';
import {skillsRouter} from './skills';
import {prisma} from '../services/prisma';
import * as productionStateService from '../services/productionState';
import {getSetting, PRODUCTION_TEAM_NAMES_KEY} from '../services/appSettings';
import {resolveSeasonId} from '../services/season';
import {staffingSummaries} from '../services/productionStaffing';
import {amsterdamDay, amsterdamDayRange, parseOptionalInstant} from '../utils/time';
import {plannedTimesOf} from '../services/dayPlanning';
import {liveEnds} from '../services/productionTiming';
import {findClubByTeamName} from '../utils/clubs';
import {DEFAULT_PRODUCTION_CHAPTERS} from '../services/chapters';
import {emitToOrganization} from '../services/socket';

// Import all production sub-routers
import {productionPersonsRouter} from './production/production-persons';
import {productionPersonPositionsRouter} from './production/production-person-positions';
import {positionsRouter} from './production/positions';
import {productionTimingRouter} from './production/production-timing';
import {productionTitlesRouter} from './production/production-titles';
import {productionInterviewsRouter} from './production/production-interviews';
import {productionCrewReportRouter} from './production/production-crew-report';
import {productionCallsheetsRouter} from './production/production-callsheets';
import {productionChaptersRouter} from './production/production-chapters';
import {productionCallsheetFilesRouter} from './production/production-callsheet-files';
import {segmentAssignmentsRouter} from './production/segment-assignments';
import {productionReportsRouter} from './production/production-reports';
import {productionCrewRouter} from './production/production-crew';
import {productionExportImportRouter} from './production/production-export-import';
import {productionEventsRouter} from './production/production-events';
import {callsheetControlsRouter} from './production/callsheet-controls';
import {productionShotClockGoalsRouter} from './production/production-shotclock-goals';
import {clearStatsTeamCache, resolveStatsTeam} from '../services/stats/statsTeam';
import {syncFinalForTeam} from '../services/stats/statsSync';
import {scheduleVenueConfigPush} from '../services/venueConfig';

export const productionRouter: Router = Router();

// IMPORTANT: Production-specific routes with :id param must come BEFORE nested routers
// to avoid conflicts with /persons and /skills routes

// Mount all the sub-routers
productionRouter.use(productionPersonsRouter);
productionRouter.use(productionPersonPositionsRouter);
productionRouter.use(positionsRouter);
productionRouter.use(productionTimingRouter); // This now includes /next-date
productionRouter.use(productionTitlesRouter);
productionRouter.use(productionInterviewsRouter);
productionRouter.use(productionCrewReportRouter);
productionRouter.use(productionCallsheetsRouter);
productionRouter.use(productionChaptersRouter);
productionRouter.use(productionCallsheetFilesRouter);
productionRouter.use(segmentAssignmentsRouter);
productionRouter.use(productionReportsRouter);
productionRouter.use(productionCrewRouter);
productionRouter.use(productionExportImportRouter);
productionRouter.use(productionEventsRouter);
productionRouter.use(callsheetControlsRouter);
productionRouter.use(productionShotClockGoalsRouter);

// Nest skills router under production namespace for backward compatibility
// Note: /persons router is NOT nested here - persons are available at /api/persons
productionRouter.use('/skills', skillsRouter);

// Activate a production (ensure only one active at a time)
/** Makes this production the organization's only active one; a running show of another production is stopped. */
async function activateProduction(id: number) {
  const currentProductionId = productionStateService.getActiveProductionId();
  if (currentProductionId && currentProductionId !== id) {
    await productionStateService.stopProduction(currentProductionId);
  }
  // The team of the production that is switched off: its statistics database gets one last sync below
  const previous = await prisma.production.findFirst({where: {isActive: true}, select: {id: true}});
  const previousTeam = previous && previous.id !== id ? await resolveStatsTeam() : null;

  await prisma.$transaction([
    prisma.production.updateMany({ where: { isActive: true }, data: { isActive: false } }),
    prisma.production.update({ where: { id }, data: { isActive: true } }),
  ]);

  // LIVE always shows the active production: open callsheets and show callers switch to it
  emitToOrganization('active_production_changed', {productionId: id});
  clearStatsTeamCache();
  // The bridge shows the statistics of the new production's team
  scheduleVenueConfigPush();
  if (previousTeam) void syncFinalForTeam(previousTeam);
  return prisma.production.findUnique({ where: { id }, include: { matchSchedule: true } });
}

productionRouter.post('/:id/activate', async (req, res, next) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id <= 0) return res.status(400).json({ error: 'Invalid id' });
  try {
    const target = await prisma.production.findUnique({ where: { id } });
    if (!target) return res.status(404).json({ error: 'Not found' });
    return res.json(await activateProduction(id));
  } catch (err) {
    return next(err);
  }
});

// POST /api/production/activate-next | activate-previous: activate a production relative to today
// (Europe/Amsterdam), e.g. from a Stream Deck button (feed: API key). Next = the first match from today's
// midnight on (today's match counts as next), previous = the last one before today. Not season-scoped.
for (const direction of ['next', 'previous'] as const) {
  productionRouter.post(`/activate-${direction}`, async (_req, res, next) => {
    try {
      const startOfToday = amsterdamDayRange(amsterdamDay(new Date())).start;
      const target = await prisma.production.findFirst({
        where: { matchSchedule: { date: direction === 'next' ? { gte: startOfToday } : { lt: startOfToday } } },
        orderBy: direction === 'next'
          ? [{ matchSchedule: { date: 'asc' } }, { id: 'asc' }]
          : [{ matchSchedule: { date: 'desc' } }, { id: 'desc' }],
        select: { id: true },
      });
      if (!target) {
        return res.status(404).json({ error: direction === 'next' ? 'No next production' : 'No previous production' });
      }
      return res.json(await activateProduction(target.id));
    } catch (err) {
      return next(err);
    }
  });
}

// GET /api/production/matches -> list candidate matches for production with filters
productionRouter.get('/matches', async (req, res, next) => {
  try {
    const productionTeamNames = await getSetting<string[]>(PRODUCTION_TEAM_NAMES_KEY);
    const filters = productionTeamNames || [];
    const seasonId = await resolveSeasonId(req.query.seasonId);

    const items = await prisma.matchSchedule.findMany({
      where: {
        seasonId,
        OR: [
          { isManual: true },
          {
            isHomeMatch: true,
            OR: filters.map((f) => ({ homeTeamName: { contains: f, mode: 'insensitive' as const } })),
          }
        ]
      },
      orderBy: { date: 'asc' },
    });

    return res.json({ items, filters });
  } catch (err) {
    return next(err);
  }
});

// POST /api/production -> create a production by selecting a match
productionRouter.post('/', async (req, res, next) => {
  try {
    const matchScheduleId = Number(req.body?.matchScheduleId);
    if (!Number.isInteger(matchScheduleId) || matchScheduleId <= 0) {
      return res.status(400).json({ error: 'Invalid matchScheduleId' });
    }

    const match = await prisma.matchSchedule.findUnique({ where: { id: matchScheduleId } });
    if (!match) return res.status(404).json({ error: 'Match not found' });

    const created = await prisma.$transaction(async (tx) => {
      // Default livestream start time is 5 minutes before match start
      const liveTime = new Date(new Date(match.date).getTime() - 5 * 60 * 1000);

      const p = await tx.production.create({
        data: {
          matchScheduleId,
          liveTime
        }
      });
      // The standard hoofdstukken until a draaiboek template is applied (which brings its own)
      await tx.productionChapter.createMany({
        data: DEFAULT_PRODUCTION_CHAPTERS.map((name, i) => ({ productionId: p.id, name, orderIndex: i + 1 })),
      });

      // Ensure there is always at least one callsheet for a production
      await tx.callSheet.upsert({
        where: { productionId_name: { productionId: p.id, name: 'Callsheet' } },
        update: {},
        create: { productionId: p.id, name: 'Callsheet' },
      });

      return p;
    });
    return res.status(201).json(created);
  } catch (err: any) {
    if (err?.code === 'P2002') return res.status(409).json({ error: 'Production already exists for this match' });
    return next(err);
  }
});

// GET /api/production/active -> the active production, whatever the active season.
// LIVE follows it: when a new season is made active while last season's production still runs,
// the season-bound list above would not contain it.
productionRouter.get('/active', async (_req, res, next) => {
  try {
    const item = await prisma.production.findFirst({
      where: { isActive: true },
      orderBy: { createdAt: 'desc' },
      include: { matchSchedule: true },
    });
    if (!item) return res.json({ item });
    // Opbouw and verzamelen for LIVE → Productie, and the end of the livestream (latest item end, openspec/changes/chapters D1)
    const liveEnd = (await liveEnds([item.id])).get(item.id) ?? null;
    // The clubs' abbreviations (e.g. "FOR"), as the vMix match data source sends them; null without a known club
    const [homeClub, awayClub] = await Promise.all([
      findClubByTeamName(prisma, item.matchSchedule.homeTeamName),
      findClubByTeamName(prisma, item.matchSchedule.awayTeamName),
    ]);
    const matchSchedule = {
      ...item.matchSchedule,
      homeAbbreviation: homeClub?.abbreviation ?? null,
      awayAbbreviation: awayClub?.abbreviation ?? null,
    };
    return res.json({ item: {...item, matchSchedule, planned: await plannedTimesOf(item.id, item.matchSchedule.date), liveEnd} });
  } catch (err) {
    return next(err);
  }
});

// GET /api/production -> list productions with match details
productionRouter.get('/', async (req, res, next) => {
  try {
    const seasonId = await resolveSeasonId(req.query.seasonId);
    const items = await prisma.production.findMany({
      where: { matchSchedule: { seasonId } },
      orderBy: {
        matchSchedule: {
          date: 'desc'
        }
      },
      include: { matchSchedule: true },
    });
    // The "Bezetting" column: the minimum staffing of every production, in a fixed number of queries
    const staffing = await staffingSummaries(items.map((p) => p.id));
    return res.json({ items: items.map((p) => ({ ...p, staffing: staffing.get(p.id) })), total: items.length });
  } catch (err) {
    return next(err);
  }
});


// Get a single production with match details
productionRouter.get('/:id', async (req, res, next) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id <= 0) return res.status(400).json({ error: 'Invalid id' });
  try {
    const item = await prisma.production.findUnique({
      where: { id },
      include: {
        matchSchedule: true,
        productionPositions: { // Include production-wide assignments
          include: {
            person: true,
            position: true,
          },
        },
      },
    });
    if (!item) return res.status(404).json({ error: 'Not found' });
    // The opbouw/verzamel times as they count (own value or the default), for the placeholders in Beheer
    const planned = await plannedTimesOf(item.id, item.matchSchedule.date);
    return res.json({...item, planned});
  } catch (err) {
    return next(err);
  }
});

// Update a production (change selected match or liveTime)
productionRouter.put('/:id', async (req, res, next) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id <= 0) return res.status(400).json({ error: 'Invalid id' });
  try {
    const existing = await prisma.production.findUnique({ where: { id } });
    if (!existing) return res.status(404).json({ error: 'Not found' });

    const data: any = {};

    if (req.body.matchScheduleId !== undefined) {
      const matchScheduleId = Number(req.body.matchScheduleId);
      if (!Number.isInteger(matchScheduleId) || matchScheduleId <= 0) {
        return res.status(400).json({ error: 'Invalid matchScheduleId' });
      }
      const match = await prisma.matchSchedule.findUnique({ where: { id: matchScheduleId } });
      if (!match) return res.status(404).json({ error: 'Match not found' });
      data.matchScheduleId = matchScheduleId;
    }

    if (req.body.liveTime !== undefined) {
      const liveTime = parseOptionalInstant(req.body.liveTime);
      if (liveTime === 'invalid') return res.status(400).json({ error: 'Invalid liveTime' });
      data.liveTime = liveTime;
    }

    // Opbouw and verzamelen: an own time, or null for the organization's default (services/dayPlanning.ts)
    for (const field of ['setupTime', 'crewCallTime'] as const) {
      if (req.body[field] === undefined) continue;
      const value = parseOptionalInstant(req.body[field]);
      if (value === 'invalid') return res.status(400).json({ error: `Invalid ${field}` });
      data[field] = value;
    }

    const updated = await prisma.production.update({ where: { id }, data });
    return res.json(updated);
  } catch (err: any) {
    if (err?.code === 'P2002') return res.status(409).json({ error: 'Production already exists for this match' });
    return next(err);
  }
});

// Delete a production
productionRouter.delete('/:id', async (req, res, next) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id <= 0) return res.status(400).json({ error: 'Invalid id' });
  try {
    const existing = await prisma.production.findUnique({ where: { id } });
    if (!existing) return res.status(404).json({ error: 'Not found' });
    await prisma.production.delete({ where: { id } });
    return res.status(204).send();
  } catch (err) {
    return next(err);
  }
});
