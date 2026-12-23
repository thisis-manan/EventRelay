import type { NextFunction, Request, Response } from "express";
import { randomToken } from "../utils/crypto.js";

export function requestId(req: Request, res: Response, next: NextFunction): void {
  const id = req.header("x-request-id") || randomToken(8);
  req.requestId = id;
  res.setHeader("x-request-id", id);
  next();
}
