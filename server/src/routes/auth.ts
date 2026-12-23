import { Router } from "express";
import { z } from "zod";
import { requireJwt } from "../middleware/auth.js";
import { validate } from "../middleware/validate.js";
import { loginUser, publicUser, registerUser, rotateApiKey } from "../services/authService.js";

const credentials = z.object({
  email: z.string().email(),
  password: z.string().min(8)
});

export const authRouter = Router();

authRouter.post("/register", validate(credentials), async (req, res, next) => {
  try {
    const result = await registerUser(req.body.email, req.body.password);
    res.status(201).json(result);
  } catch (error) {
    next(error);
  }
});

authRouter.post("/login", validate(credentials), async (req, res, next) => {
  try {
    const result = await loginUser(req.body.email, req.body.password);
    res.json(result);
  } catch (error) {
    next(error);
  }
});

authRouter.get("/me", requireJwt, (req, res) => {
  res.json({ user: publicUser(req.user!) });
});

authRouter.post("/api-key/rotate", requireJwt, async (req, res, next) => {
  try {
    const result = await rotateApiKey(req.user!._id.toString());
    res.json(result);
  } catch (error) {
    next(error);
  }
});
