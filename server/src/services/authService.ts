import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import { env } from "../config/env.js";
import { User } from "../models/User.js";
import { createApiKey } from "../utils/crypto.js";
import { AppError, isDuplicateKey } from "../utils/errors.js";

function signToken(userId: string): string {
  return jwt.sign({ sub: userId }, env.jwtSecret, { expiresIn: env.jwtExpiresIn } as jwt.SignOptions);
}

export async function registerUser(email: string, password: string) {
  const apiKey = createApiKey();
  try {
    const user = await User.create({
      email,
      passwordHash: await bcrypt.hash(password, 10),
      apiKeyHash: apiKey.hash,
      apiKeyPrefix: apiKey.prefix
    });
    return {
      token: signToken(user._id.toString()),
      apiKey: apiKey.raw,
      user: publicUser(user)
    };
  } catch (error) {
    if (isDuplicateKey(error)) {
      throw new AppError(409, "CONFLICT", "Email already registered");
    }
    throw error;
  }
}

export async function loginUser(email: string, password: string) {
  const user = await User.findOne({ email: email.toLowerCase() });
  if (!user || !(await bcrypt.compare(password, user.passwordHash))) {
    throw new AppError(401, "UNAUTHORIZED", "Invalid email or password");
  }
  return {
    token: signToken(user._id.toString()),
    user: publicUser(user)
  };
}

export async function rotateApiKey(userId: string) {
  const apiKey = createApiKey();
  const user = await User.findByIdAndUpdate(
    userId,
    { apiKeyHash: apiKey.hash, apiKeyPrefix: apiKey.prefix },
    { returnDocument: "after" }
  );
  if (!user) {
    throw new AppError(401, "UNAUTHORIZED", "Invalid token");
  }
  return { apiKey: apiKey.raw, user: publicUser(user) };
}

export function publicUser(user: { _id: { toString(): string }; email: string; apiKeyPrefix: string }) {
  return {
    id: user._id.toString(),
    email: user.email,
    apiKeyPrefix: user.apiKeyPrefix
  };
}
