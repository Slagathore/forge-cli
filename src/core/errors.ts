export class ForgeError extends Error {
  constructor(
    message: string,
    public code: string,
    public context: Record<string, unknown>,
    public userMessage: string,
    public recovery?: string,
  ) {
    super(message);
    this.name = 'ForgeError';
    Error.captureStackTrace(this, this.constructor);
  }

  toJSON() {
    return {
      name: this.name,
      code: this.code,
      message: this.message,
      userMessage: this.userMessage,
      recovery: this.recovery,
      context: this.context,
    };
  }
}

export class TransactionError extends ForgeError {
  constructor(message: string, context: Record<string, unknown>) {
    super(
      message,
      'TRANSACTION_FAILED',
      context,
      'Operation failed and was rolled back',
      'Check the error details and try again',
    );
    this.name = 'TransactionError';
  }
}

export class ParseError extends ForgeError {
  constructor(message: string, context: Record<string, unknown>) {
    super(
      message,
      'PARSE_FAILED',
      context,
      'Failed to parse file or response',
      'Check file format and syntax',
    );
    this.name = 'ParseError';
  }
}

export class AIError extends ForgeError {
  constructor(message: string, context: Record<string, unknown>) {
    super(
      message,
      'AI_FAILED',
      context,
      'AI request failed',
      'Check API key and network connection',
    );
    this.name = 'AIError';
  }
}

export class ValidationError extends ForgeError {
  constructor(message: string, context: Record<string, unknown>) {
    super(
      message,
      'VALIDATION_FAILED',
      context,
      'Input validation failed',
      'Check input values and try again',
    );
    this.name = 'ValidationError';
  }
}

export class SecurityError extends ForgeError {
  constructor(message: string, context: Record<string, unknown>) {
    super(
      message,
      'SECURITY_VIOLATION',
      context,
      'Security check failed',
      'Operation blocked for security reasons',
    );
    this.name = 'SecurityError';
  }
}

export class FileSystemError extends ForgeError {
  constructor(message: string, context: Record<string, unknown>) {
    super(
      message,
      'FILESYSTEM_ERROR',
      context,
      'File system operation failed',
      'Check file permissions and disk space',
    );
    this.name = 'FileSystemError';
  }
}
