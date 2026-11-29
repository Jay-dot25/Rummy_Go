import jwt from "jsonwebtoken";
import { Socket } from "socket.io";
import { config } from "../config";
import { AuthTokenPayload, ensureUserExistsFromToken } from "../middleware/auth";

export async function socketAuthMiddleware(
  socket: Socket,
  next: (err?: Error) => void
): Promise<void> {
  try {
    const authToken = socket.handshake.auth?.token;
    const headerAuth = socket.handshake.headers?.authorization;
    const token =
      typeof authToken === "string"
        ? authToken
        : typeof headerAuth === "string"
          ? headerAuth.split(" ")[1]
          : undefined;

    if (!token) {
      return next(new Error("Authentication token required"));
    }

    const decoded = jwt.verify(token, config.jwtSecret) as AuthTokenPayload;
    const ensured = await ensureUserExistsFromToken(decoded);
    if (!ensured) {
      return next(new Error("Session expired — please sign in again"));
    }

    (socket.data as { user?: AuthTokenPayload }).user = {
      id: ensured.id,
      userId: ensured.id,
      username: ensured.username,
      isGuest: ensured.isGuest,
    };
    next();
  } catch {
    next(new Error("Invalid authentication token"));
  }
}
