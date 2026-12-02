export class ServiceError extends Error {
  /** @param {"NOT_FOUND" | "FORBIDDEN" | "INVALID" | "CONFLICT"} code */
  constructor(code, message) {
    super(message);
    this.name = "ServiceError";
    this.code = code;
  }
}

const HTTP_STATUS = { NOT_FOUND: 404, FORBIDDEN: 403, INVALID: 422, CONFLICT: 409 };

export function httpStatusFor(error) {
  return HTTP_STATUS[error.code];
}
