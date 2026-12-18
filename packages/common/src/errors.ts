// Port of common-lib/error. The JSON body matches Java's `ApiError` record:
//   { status: "NOT_FOUND", message, timestamp: ISO-8601, errors?: [{field, message}] }
// Jackson serialises the HttpStatus enum by *name*, hence the string status.

export type HttpStatusName =
  | 'BAD_REQUEST'
  | 'UNAUTHORIZED'
  | 'FORBIDDEN'
  | 'NOT_FOUND'
  | 'TOO_MANY_REQUESTS'
  | 'INTERNAL_SERVER_ERROR'
  | 'BAD_GATEWAY'
  | 'SERVICE_UNAVAILABLE';

export const STATUS_CODES: Readonly<Record<HttpStatusName, number>> = {
  BAD_REQUEST: 400,
  UNAUTHORIZED: 401,
  FORBIDDEN: 403,
  NOT_FOUND: 404,
  TOO_MANY_REQUESTS: 429,
  INTERNAL_SERVER_ERROR: 500,
  BAD_GATEWAY: 502,
  SERVICE_UNAVAILABLE: 503,
};

export interface ApiFieldError {
  field: string;
  message: string;
}

export interface ApiError {
  status: HttpStatusName;
  message: string;
  timestamp: string;
  errors?: ApiFieldError[];
}

export function buildApiError(
  status: HttpStatusName,
  message: string,
  errors?: ApiFieldError[],
): ApiError {
  const body: ApiError = { status, message, timestamp: new Date().toISOString() };
  if (errors && errors.length > 0) body.errors = errors;
  return body;
}

/** Base class for errors that map straight to an ApiError response. */
export class HttpError extends Error {
  constructor(
    readonly status: HttpStatusName,
    message: string,
  ) {
    super(message);
    this.name = new.target.name;
  }
  get statusCode(): number {
    return STATUS_CODES[this.status];
  }
}

export class BadRequestError extends HttpError {
  constructor(message: string) {
    super('BAD_REQUEST', message);
  }
}

/** Java message format: `<resourceName> with id <resourceId>`. */
export class ResourceNotFoundError extends HttpError {
  constructor(
    readonly resourceName: string,
    readonly resourceId: string | number,
  ) {
    super('NOT_FOUND', `${resourceName} with id ${resourceId}`);
  }
}

export class UnauthorizedError extends HttpError {
  constructor(message = 'Invalid JWT token') {
    super('UNAUTHORIZED', message);
  }
}

export class ForbiddenError extends HttpError {
  constructor(message = 'Access denied: Insufficient permissions') {
    super('FORBIDDEN', message);
  }
}

export class TooManyRequestsError extends HttpError {
  constructor(message: string) {
    super('TOO_MANY_REQUESTS', message);
  }
}
