import { Request, Response, NextFunction } from 'express';

// Slow reads that write nothing. Outside a transaction their queries can run side by side on
// several connections, and no connection is held while an AI summary is being written.
const READ_ONLY = /^\/(notifications|analytics\/.*|counsellor\/dashboard|agent\/students\/[^/]+\/summary)\/?$/;

// Commit before transmitting a response. Failed handlers roll back their complete
// database work, including registration, approval audit and notifications.
export const databaseTransaction = (req: Request, res: Response, next: NextFunction): void => {
  if (process.env.DATABASE_DRIVER === 'mongodb-readonly' || (req.method === 'GET' && READ_ONLY.test(req.path))) { next(); return; }
  const db = require('../../database/pool');
  const originalEnd = res.end.bind(res);
  let endArgs: any[] = [];
  let completed = false;
  let finish: (() => void) | undefined;
  let fail: ((error: Error) => void) | undefined;
  const closed = () => { if (!completed) fail?.(new Error('Client disconnected')); };
  res.once('close', closed);
  db.transaction(async () => {
    await new Promise<void>((resolve, reject) => {
      finish = resolve; fail = reject;
      (res as any).end = (...args: any[]) => {
        if (completed) return res;
        completed = true; endArgs = args;
        if (res.statusCode >= 400) reject(new Error('Handler returned unsuccessful status'));
        else resolve();
        return res;
      };
      next();
    });
  }).then(() => {
    res.removeListener('close', closed);
    (res as any).end = originalEnd;
    (originalEnd as any)(...endArgs);
  }).catch(() => {
    res.removeListener('close', closed);
    (res as any).end = originalEnd;
    if (completed && res.statusCode >= 400) (originalEnd as any)(...endArgs);
    else if (!res.headersSent && !res.destroyed) res.status(503).json({ message:'Database transaction failed. Please retry.' });
  });
};
