export type ErrorDetail = {
  field: string;
  message: string;
};

export type ApiSuccess<T> = {
  ok: true;
  data: T;
};

export type ApiFailure = {
  ok: false;
  error: string;
  code: string;
  details?: ErrorDetail[];
};

export type ApiResponse<T> = ApiSuccess<T> | ApiFailure;
