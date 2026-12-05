import { Injectable, type CanActivate, type ExecutionContext } from "@nestjs/common";
import { ApiException } from "../../api/api-exception";
import { readSupabaseJwtSettings, verifySupabaseAccessToken } from "../auth/verify-supabase-jwt";
import type { RequestLike } from "../database/authorised-request-runner";

@Injectable()
export class AuthGuard implements CanActivate {
  canActivate(context: ExecutionContext): boolean {
    const request = context.switchToHttp().getRequest<RequestLike>();
    const token = readBearerToken(request.headers["authorization"]);
    if (!token) {
      throw new ApiException(401, "unauthenticated", "Authentication is required.");
    }
    const settings = readSupabaseJwtSettings({
      secret: process.env.SUPABASE_JWT_SECRET,
      issuer: process.env.SUPABASE_JWT_ISSUER,
      audience: process.env.SUPABASE_JWT_AUDIENCE ?? "authenticated",
    });
    if (!settings) {
      throw new ApiException(503, "identity_not_configured", "Authentication is not configured.");
    }
    if (!verifySupabaseAccessToken(token, settings)) {
      throw new ApiException(401, "unauthenticated", "Authentication is required.");
    }
    return true;
  }
}

function readBearerToken(header: string | string[] | undefined): string | null {
  const value = Array.isArray(header) ? header[0] : header;
  if (!value) {
    return null;
  }
  const [scheme, token] = value.split(" ");
  if (scheme !== "Bearer" || !token) {
    return null;
  }
  return token;
}
