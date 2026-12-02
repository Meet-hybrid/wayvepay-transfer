const BASE_URL = import.meta.env.VITE_API_URL ?? 'http://localhost:3000';

export class ApiError extends Error {
  readonly code: string;
  readonly status: number;
  readonly reference?: string;

  constructor(
    code: string,
    message: string,
    status: number,
    reference?: string,
  ) {
    super(message);
    this.code = code;
    this.status = status;
    this.reference = reference;
  }

  get isNetworkError(): boolean {
    return this.status === 0;
  }
}

export async function request<T>(
  path: string,
  init: RequestInit = {},
): Promise<T> {
  let response: Response;
  try {
    response = await fetch(`${BASE_URL}${path}`, {
      ...init,
      headers: { 'Content-Type': 'application/json', ...init.headers },
    });
  } catch {
    throw new ApiError(
      'NETWORK_ERROR',
      'Could not reach the server. Check your connection and try again.',
      0,
    );
  }

  const body = await response.json().catch(() => null);
  if (!response.ok) {
    throw new ApiError(
      body?.error?.code ?? 'UNKNOWN_ERROR',
      body?.error?.message ?? 'Something went wrong',
      response.status,
      body?.reference,
    );
  }
  return body as T;
}
