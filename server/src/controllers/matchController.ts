import type { NextFunction, Request, Response } from 'express';
import { z } from 'zod';
import { askMatchQuestion } from '../ai/askMatchService.js';
import { getChatHistory, postChatMessage } from '../services/chatService.js';
import {
  getBallsSince,
  getMatchById,
  getMatchScorecard,
  listMatches,
} from '../services/matchService.js';
import {
  getMatchLeaderboard,
  getUserPredictions,
  submitPrediction,
  VALID_BUCKETS,
} from '../services/predictionService.js';
import { simulateNextDelivery } from '../simulator/matchEngine.js';

const predictionSchema = z.object({
  innings: z.coerce.number().int().min(1).max(2),
  over: z.coerce.number().int().min(0).max(19),
  bucket: z.enum(VALID_BUCKETS),
});

const chatSchema = z.object({
  text: z.string().trim().min(1, 'Message cannot be empty').max(500, 'Message max length is 500 characters'),
});

const askSchema = z.object({
  question: z.string().trim().min(2, 'Question is too short').max(300, 'Question is too long'),
});

const simulateSchema = z
  .object({
    count: z.coerce.number().int().min(1).max(12).optional().default(1),
  })
  .optional()
  .default({ count: 1 });

export async function handleListMatches(_req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const matches = await listMatches();
    res.status(200).json({ matches });
  } catch (err) {
    next(err);
  }
}

export async function handleGetMatch(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const match = await getMatchById(req.params.id);
    res.status(200).json({ match });
  } catch (err) {
    next(err);
  }
}

export async function handleGetScorecard(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const scorecard = await getMatchScorecard(req.params.id);
    res.status(200).json({ scorecard });
  } catch (err) {
    next(err);
  }
}

export async function handleGetBalls(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const sinceRaw = String(req.query.since ?? '0');
    const sinceParsed = Number.parseInt(sinceRaw, 10);
    const since = Number.isFinite(sinceParsed) && sinceParsed >= 0 ? sinceParsed : 0;
    const balls = await getBallsSince(req.params.id, since);
    res.status(200).json({ balls });
  } catch (err) {
    next(err);
  }
}

export async function handleGetLeaderboard(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const leaderboard = await getMatchLeaderboard(req.params.id);
    res.status(200).json({ leaderboard });
  } catch (err) {
    next(err);
  }
}

export async function handleGetMyPredictions(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const predictions = await getUserPredictions(req.user!.id, req.params.id);
    res.status(200).json({ predictions });
  } catch (err) {
    next(err);
  }
}

export async function handleSubmitPrediction(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const parsed = predictionSchema.parse(req.body);
    const prediction = await submitPrediction({
      userId: req.user!.id,
      matchId: req.params.id,
      innings: parsed.innings,
      over: parsed.over,
      bucket: parsed.bucket,
    });
    res.status(201).json({ prediction });
  } catch (err) {
    next(err);
  }
}

export async function handleGetChat(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const limit = Number.parseInt(String(req.query.limit ?? '50'), 10);
    const messages = await getChatHistory(req.params.id, Number.isFinite(limit) ? limit : 50);
    res.status(200).json({ messages });
  } catch (err) {
    next(err);
  }
}

export async function handlePostChat(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const parsed = chatSchema.parse(req.body);
    const message = await postChatMessage({
      userId: req.user!.id,
      userName: req.user!.name,
      matchId: req.params.id,
      text: parsed.text,
    });
    res.status(201).json({ message });
  } catch (err) {
    next(err);
  }
}

export async function handleAskMatch(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const parsed = askSchema.parse(req.body);
    const result = await askMatchQuestion(req.params.id, parsed.question);
    res.status(200).json({ answer: result.answer });
  } catch (err) {
    next(err);
  }
}

export async function handleAdminSimulate(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const parsed = simulateSchema.parse(req.body ?? {});
    const generated = [];
    for (let i = 0; i < parsed.count; i++) {
      const ball = await simulateNextDelivery(req.params.id);
      generated.push(ball);
    }
    res.status(200).json({
      simulated: generated.length,
      lastBall: generated[generated.length - 1],
      balls: generated,
    });
  } catch (err) {
    next(err);
  }
}
