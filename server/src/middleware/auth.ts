import type { NextFunction, Request, Response } from "express";
import jwt from "jsonwebtoken";
import { env } from "../config/env.js";
import { User } from "../models/User.js";
import { AppError } from "../utils/errors.js";
import { sha256 } from "../utils/crypto.js";

function bearer(req: Request): string | undefined {
  const header = req.header("authorization");
  if (!header?.startsWith("Bearer ")) {
    return undefined;
  }
  return header.slice(7).trim();
}

export async function requireJwt(req: Request, _res: Response, next: NextFunction): Promise<void> {
  try {
    const token = bearer(req);
    if (!token) {
      throw new AppError(401, "UNAUTHORIZED", "Missing bearer token");
    }
    const payload = jwt.verify(token, env.jwtSecret) as { sub?: string };
    if (!payload.sub) {
      throw new AppError(401, "UNAUTHORIZED", "Invalid token");
    }
    const user = await User.findById(payload.sub);
    if (!user) {
      throw new AppError(401, "UNAUTHORIZED", "Invalid token");
    }
    req.user = user;
    next();
  } catch (error) {
    if (error instanceof AppError) {
      next(error);
      return;
    }
    next(new AppError(401, "UNAUTHORIZED", "Invalid token"));
  }
}

export async function requireApiKey(req: Request, _res: Response, next: NextFunction): Promise<void> {
  try {
    const token = bearer(req);
    if (!token) {
      throw new AppError(401, "UNAUTHORIZED", "Missing API key");
    }
    const user = await User.findOne({ apiKeyHash: sha256(token) });
    if (!user) {
      throw new AppError(401, "UNAUTHORIZED", "Invalid API key");
    }
    req.user = user;
    next();
  } catch (error) {
    next(error);
  }
}
