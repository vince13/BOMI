export type ApiErrorStatus = 400 | 401 | 403 | 404 | 409 | 429 | 503;

export class ApiException extends Error {
  constructor(
    readonly status: ApiErrorStatus,
    readonly code: string,
    message: string,
  ) {
    super(message);
    this.name = "ApiException";
  }
}

export class DatabaseNotConfiguredError extends Error {
  constructor() {
    super("Database is not configured.");
    this.name = "DatabaseNotConfiguredError";
  }
}
