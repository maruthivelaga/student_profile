import { Request, Response, NextFunction } from 'express';
import { gzipSync } from 'node:zlib';

// Dashboard responses are large, repetitive JSON, which shrinks well.
export const compressJson = (req: Request, res: Response, next: NextFunction): void => {
  if (req.method !== 'GET' || !/\bgzip\b/.test(String(req.headers['accept-encoding'] || ''))) { next(); return; }
  const json = res.json.bind(res);
  res.json = (body: unknown) => {
    const text = JSON.stringify(body);
    if (text === undefined || text.length < 2048) return json(body);
    res.set({ 'Content-Type': 'application/json; charset=utf-8', 'Content-Encoding': 'gzip' });
    res.vary('Accept-Encoding');
    return res.send(gzipSync(text));
  };
  next();
};
