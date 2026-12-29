import { Catch, HttpException, type ArgumentsHost, type ExceptionFilter } from "@nestjs/common";
import { ApiException, DatabaseNotConfiguredError, type ApiErrorStatus } from "./api-exception";
import { AuthorisedSessionError } from "../infrastructure/database/authorised-session";

@Catch()
export class ApiExceptionFilter implements ExceptionFilter {
  catch(exception: unknown, host: ArgumentsHost): void {
    const response = host
      .switchToHttp()
      .getResponse<{ status(code: number): { json(body: unknown): void } }>();

    if (exception instanceof ApiException) {
      response
        .status(exception.status)
        .json(errorBody(exception.code, exception.message, exception.status));
      return;
    }

    if (exception instanceof DatabaseNotConfiguredError) {
      response
        .status(503)
        .json(errorBody("database_not_configured", "Database is not configured.", 503));
      return;
    }

    if (exception instanceof AuthorisedSessionError) {
      // A database refusal inside the session transaction is still a client-visible
      // refusal; only an unclassified failure is a service error.
      if (exception.code === "42501") {
        response
          .status(403)
          .json(errorBody("permission_denied", "Permission is not granted.", 403));
        return;
      }
      if (exception.code === "23505" || exception.code === "40001") {
        response
          .status(409)
          .json(errorBody("conflict", "A conflicting record already exists.", 409));
        return;
      }
      if (
        exception.code === "23503" ||
        exception.code === "23514" ||
        exception.code === "23502" ||
        exception.code === "22P02"
      ) {
        response
          .status(400)
          .json(
            errorBody("validation_failed", "Request is not valid for the current records.", 400),
          );
        return;
      }
      if (exception.code === "42P01" || exception.code === "42883") {
        response.status(503).json(schemaNotProvisionedBody());
        return;
      }
      response
        .status(503)
        .json(errorBody("database_session_failed", "Service is unavailable.", 503));
      return;
    }

    const pgCode =
      typeof exception === "object" && exception !== null && "code" in exception
        ? String(exception.code)
        : "";
    if (pgCode === "42501") {
      response.status(403).json(errorBody("permission_denied", "Permission is not granted.", 403));
      return;
    }
    if (pgCode === "23505") {
      response.status(409).json(errorBody("conflict", "A conflicting record already exists.", 409));
      return;
    }
    if (pgCode === "23503" || pgCode === "23514" || pgCode === "22P02") {
      response
        .status(400)
        .json(errorBody("validation_failed", "Request is not valid for the current records.", 400));
      return;
    }
    if (pgCode === "42P01" || pgCode === "42883") {
      response.status(503).json(schemaNotProvisionedBody());
      return;
    }

    if (exception instanceof HttpException) {
      const status = normalizeStatus(exception.getStatus());
      response.status(status).json(errorBody(httpCode(status), exception.message, status));
      return;
    }

    response.status(503).json(errorBody("service_unavailable", "Service is unavailable.", 503));
  }
}

function normalizeStatus(status: number): ApiErrorStatus | 503 {
  if (
    status === 400 ||
    status === 401 ||
    status === 403 ||
    status === 404 ||
    status === 409 ||
    status === 429 ||
    status === 503
  ) {
    return status;
  }
  return 503;
}

function httpCode(status: number): string {
  if (status === 400) return "validation_failed";
  if (status === 401) return "unauthenticated";
  if (status === 403) return "permission_denied";
  if (status === 404) return "not_found";
  if (status === 409) return "conflict";
  if (status === 429) return "rate_limited";
  return "service_unavailable";
}

function errorBody(
  code: string,
  message: string,
  status: number,
): { code: string; message: string; status: number } {
  return { code, message, status };
}

function schemaNotProvisionedBody(): { code: string; message: string; status: number } {
  return errorBody(
    "database_schema_not_provisioned",
    "Required database tables or functions are missing in this environment. Apply pending migrations before this panel can load (for purchase order documents: 0085 and 0086; for AI governance panels: 0075, 0076, and policy 039).",
    503,
  );
}
