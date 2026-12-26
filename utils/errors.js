class HttpError extends Error {
  constructor(status, message, errors = null) {
    super(message);
    this.status = status;
    this.errors = errors;
  }
}

function httpError(status, message, errors = null) {
  throw new HttpError(status, message, errors);
}

module.exports = { HttpError, httpError };
