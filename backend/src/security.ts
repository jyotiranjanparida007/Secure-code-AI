import jwt from "jsonwebtoken";
import type { Request, Response, NextFunction } from "express";
import { User } from "./models.js";

export type AuthedRequest = Request & { userId?: string; jwtId?: string };
const revokedJwtIds = new Set<string>();

function getJwtSecret(): string {
  const secret = process.env.JWT_SECRET;
  if (!secret || secret.length < 32) throw new Error("JWT_SECRET must contain at least 32 characters.");
  return secret;
}

export function signToken(userId: string) {
  return jwt.sign({ sub: userId, ver: 2 }, getJwtSecret(), {
    expiresIn: "1h",
    issuer: process.env.JWT_ISSUER || "securecode-ai",
    audience: process.env.JWT_AUDIENCE || "securecode-ai-web",
    jwtid: `${Date.now()}-${Math.random().toString(36).slice(2)}`
  });
}
export function requireAuth(req: AuthedRequest, res: Response, next: NextFunction) {
  const header = req.headers.authorization;
  const token = header?.startsWith("Bearer ") ? header.slice(7) : "";
  if (!token) return res.status(401).json({ error: "Authentication required" });
  try {
    const payload = jwt.verify(token, getJwtSecret(), {
      issuer: process.env.JWT_ISSUER || "securecode-ai",
      audience: process.env.JWT_AUDIENCE || "securecode-ai-web"
    }) as jwt.JwtPayload;
    if (payload.ver !== 2 || (payload.jti && revokedJwtIds.has(payload.jti))) {
      return res.status(401).json({ error: "Invalid or expired token" });
    }
    req.userId = String(payload.sub);
    req.jwtId = payload.jti;
    next();
  } catch { return res.status(401).json({ error: "Invalid or expired token" }); }
}

export function revokeCurrentToken(req: AuthedRequest) {
  if (req.jwtId) revokedJwtIds.add(req.jwtId);
}

export async function requireAdmin(req: AuthedRequest, res: Response, next: NextFunction) {
  if (!req.userId) return res.status(401).json({ error: "Authentication required" });

  try {
    const user = await User.findById(req.userId).select("role");
    if (!user || user.role !== "admin") {
      return res.status(403).json({ error: "Administrator access required" });
    }
    next();
  } catch (error) {
    next(error);
  }
}
