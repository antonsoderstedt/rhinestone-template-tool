import { AtelierInputError } from '../../studio2/atelierDimensions.mjs';

// Only pass deliberately authored messages to the browser. Exceptions from
// fetch, the file system, the decoder and child processes may contain secrets.
export class ModelError extends Error {
  constructor(message, code = 'model_error') {
    super(message);
    this.code = code;
  }
}

export function failure(error, image) {
  const name = image ? 'Draw Things' : 'Ollama';
  if (error instanceof AtelierInputError) return [400, error.message, error.code];
  if (error?.name === 'TimeoutError')
    return [504, 'Tiden för ' + name + ' gick ut. Försök igen.', 'timeout'];
  if (error?.name === 'AbortError')
    return [408, 'Förfrågan till ' + name + ' avbröts. Försök igen.', 'aborted'];
  if (error instanceof ModelError) {
    const status = { unavailable: 503, busy: 409, model_error: 502 }[error.code];
    return [status, error.message, error.code];
  }
  return [503, 'Kontakten med ' + name + ' bröts. Kontrollera den lokala studion och försök igen.', 'unavailable'];
}
