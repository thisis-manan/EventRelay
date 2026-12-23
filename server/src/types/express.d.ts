import type { UserDoc } from "../models/User.js";

declare global {
  namespace Express {
    interface Request {
      requestId?: string;
      user?: UserDoc;
      rawBody?: string;
    }
  }
}

export {};
