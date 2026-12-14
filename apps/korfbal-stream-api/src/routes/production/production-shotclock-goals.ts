import {Router} from 'express';
import {z} from 'zod';
import {prisma} from '../../services/prisma';
import {NotFoundError} from '../../middleware/error';
import {requireOrganizationId} from '../../services/organizationContext';
import {emitShotClockGoals, shotClockGoalsPayload} from '../../services/shotClockGoals';

/**
 * Goals with the shot clock seconds of a production (openspec shotclock-goals), under /api/production.
 * Detected from the venue readings (services/shotClockGoals.ts); the DELETE removes a wrongly detected goal.
 */
export const productionShotClockGoalsRouter: Router = Router();

const id = z.coerce.number().int().positive();
const ProductionParamsSchema = z.object({id});
const GoalParamsSchema = z.object({id, goalId: id});

// GET /api/production/:id/shotclock-goals -> {productionId, items: [...], summary: {home, away, latest}}
productionShotClockGoalsRouter.get('/:id/shotclock-goals', async (req, res, next) => {
  try {
    const {id: productionId} = ProductionParamsSchema.parse(req.params);
    if (!(await prisma.production.findUnique({where: {id: productionId}, select: {id: true}}))) throw new NotFoundError('Productie niet gevonden');
    return res.json(await shotClockGoalsPayload(productionId));
  } catch (err) {
    return next(err);
  }
});

// DELETE /api/production/:id/shotclock-goals/:goalId: removes a wrongly detected goal, 204
productionShotClockGoalsRouter.delete('/:id/shotclock-goals/:goalId', async (req, res, next) => {
  try {
    const {id: productionId, goalId} = GoalParamsSchema.parse(req.params);
    const goal = await prisma.shotClockGoal.findFirst({where: {id: goalId, productionId}, select: {id: true}});
    if (!goal) throw new NotFoundError('Doelpunt niet gevonden');
    await prisma.shotClockGoal.deleteMany({where: {id: goal.id}});
    await emitShotClockGoals(requireOrganizationId('Shot clock goals'), productionId);
    return res.status(204).send();
  } catch (err) {
    return next(err);
  }
});
