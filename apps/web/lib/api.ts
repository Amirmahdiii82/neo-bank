const API_BASE_URL = process.env.NEXT_PUBLIC_API_URL?.replace(/\/$/, '') ?? 'http://127.0.0.1:3001';

export type EnrollmentStatus =
  | 'INITIAL'
  | 'IN_PROGRESS'
  | 'PENDING_REVIEW'
  | 'APPROVED'
  | 'REJECTED'
  | 'EXPIRED';

export type EnrollmentStep =
  | 'NATIONAL_CODE'
  | 'FULL_NAME'
  | 'BIRTH_DATE'
  | 'REFERRAL_CODE'
  | 'USERNAME'
  | 'PASSWORD'
  | 'OCCUPATION'
  | 'VIDEO_VERIFICATION'
  | 'COMPLETED';

export interface VerifyChallengeResponse {
  phoneNumber: string;
  publicId: string;
  accessToken: string;
  tokenType: string;
  expiresAt: string;
}

export interface StepSubmissionResponse {
  publicId: string;
  status: EnrollmentStatus;
  currentStep: EnrollmentStep;
  expiresAt: string;
}

export interface OccupationItem {
  title: string;
  category: string;
}

export interface VideoChallengeResponse {
  challengeId: string;
  code: string;
  statement: string;
  expiresAt: string;
}

export interface VideoUploadIntentResponse {
  uploadIntentId: string;
  status: string;
  upload: {
    url: string;
    fields: Record<string, string>;
  };
  expiresAt: string;
  maxUploadSizeBytes: number;
}

export class ApiError extends Error {
  readonly status: number;
  readonly code: string;
  readonly detail: string;

  constructor(status: number, code: string, detail: string) {
    super(detail);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
    this.detail = detail;
  }
}

interface Envelope<T> {
  data: T;
}

interface ProblemDetails {
  code?: string;
  detail?: string;
  title?: string;
  status?: number;
}

async function apiFetch<T>(
  path: string,
  options: {
    method?: 'GET' | 'POST';
    token?: string;
    body?: unknown;
    idempotencyKey?: string;
  } = {},
): Promise<T> {
  const headers: Record<string, string> = {
    'Accept-Language': 'fa',
    Accept: 'application/json',
  };

  if (options.body !== undefined) {
    headers['Content-Type'] = 'application/json';
  }
  if (options.token) {
    headers.Authorization = `Bearer ${options.token}`;
  }
  if (options.idempotencyKey) {
    headers['Idempotency-Key'] = options.idempotencyKey;
  }

  let response: Response;
  try {
    response = await fetch(`${API_BASE_URL}${path}`, {
      method: options.method ?? 'GET',
      headers,
      body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
    });
  } catch {
    throw new ApiError(
      0,
      'NETWORK_ERROR',
      'ارتباط با سرور برقرار نشد. لطفاً اتصال اینترنت و روشن بودن سرور API را بررسی کنید.',
    );
  }

  if (response.status === 202 || response.status === 204) {
    return undefined as T;
  }

  const contentType = response.headers.get('content-type') ?? '';
  const isJson = contentType.includes('json');

  if (!response.ok) {
    let code = 'APPLICATION_ERROR';
    let detail = 'خطایی در پردازش درخواست رخ داد. لطفاً دوباره تلاش کنید.';
    if (isJson) {
      const problem = (await response.json()) as ProblemDetails;
      code = problem.code ?? code;
      detail = problem.detail ?? problem.title ?? detail;
    }
    throw new ApiError(response.status, code, detail);
  }

  if (!isJson) {
    return undefined as T;
  }

  const envelope = (await response.json()) as Envelope<T>;
  return envelope.data;
}

export function requestChallenge(phoneNumber: string): Promise<void> {
  return apiFetch<void>('/api/v1/enrollments/challenge', {
    method: 'POST',
    body: { phoneNumber },
    idempotencyKey: crypto.randomUUID(),
  });
}

export function verifyChallenge(
  phoneNumber: string,
  otp: string,
): Promise<VerifyChallengeResponse> {
  return apiFetch<VerifyChallengeResponse>('/api/v1/enrollments/verify', {
    method: 'POST',
    body: { phoneNumber, otp },
  });
}

export function getProgress(publicId: string, token: string): Promise<StepSubmissionResponse> {
  return apiFetch<StepSubmissionResponse>(`/api/v1/enrollments/${publicId}/progress`, {
    method: 'GET',
    token,
  });
}

export function submitNationalCode(
  publicId: string,
  token: string,
  nationalCode: string,
): Promise<StepSubmissionResponse> {
  return apiFetch<StepSubmissionResponse>(`/api/v1/enrollments/${publicId}/step/national-code`, {
    method: 'POST',
    token,
    body: { nationalCode },
  });
}

export function submitFullName(
  publicId: string,
  token: string,
  firstName: string,
  lastName: string,
): Promise<StepSubmissionResponse> {
  return apiFetch<StepSubmissionResponse>(`/api/v1/enrollments/${publicId}/step/full-name`, {
    method: 'POST',
    token,
    body: { firstName, lastName },
  });
}

export function submitBirthDate(
  publicId: string,
  token: string,
  birthDate: string,
): Promise<StepSubmissionResponse> {
  return apiFetch<StepSubmissionResponse>(`/api/v1/enrollments/${publicId}/step/birth-date`, {
    method: 'POST',
    token,
    body: { birthDate },
  });
}

export function submitReferralCode(
  publicId: string,
  token: string,
  referralCode: string | null,
): Promise<StepSubmissionResponse> {
  return apiFetch<StepSubmissionResponse>(`/api/v1/enrollments/${publicId}/step/referral-code`, {
    method: 'POST',
    token,
    body: referralCode ? { referralCode } : {},
  });
}

export function submitUsername(
  publicId: string,
  token: string,
  username: string,
): Promise<StepSubmissionResponse> {
  return apiFetch<StepSubmissionResponse>(`/api/v1/enrollments/${publicId}/step/username`, {
    method: 'POST',
    token,
    body: { username },
  });
}

export function submitPassword(
  publicId: string,
  token: string,
  password: string,
): Promise<StepSubmissionResponse> {
  return apiFetch<StepSubmissionResponse>(`/api/v1/enrollments/${publicId}/step/password`, {
    method: 'POST',
    token,
    body: { password },
  });
}

export function getOccupations(token: string): Promise<OccupationItem[]> {
  return apiFetch<OccupationItem[]>('/api/v1/enrollments/occupations', {
    method: 'GET',
    token,
  });
}

export function submitOccupation(
  publicId: string,
  token: string,
  occupation: string,
): Promise<StepSubmissionResponse> {
  return apiFetch<StepSubmissionResponse>(`/api/v1/enrollments/${publicId}/step/occupation`, {
    method: 'POST',
    token,
    body: { occupation },
  });
}

export function createVideoChallenge(
  publicId: string,
  token: string,
): Promise<VideoChallengeResponse> {
  return apiFetch<VideoChallengeResponse>(
    `/api/v1/enrollments/${publicId}/video-verification/challenges`,
    {
      method: 'POST',
      token,
    },
  );
}

export function createVideoUploadIntent(
  publicId: string,
  token: string,
  challengeId: string,
  contentType: 'video/webm' | 'video/mp4',
  sizeBytes: number,
): Promise<VideoUploadIntentResponse> {
  return apiFetch<VideoUploadIntentResponse>(
    `/api/v1/enrollments/${publicId}/video-verification/upload-intents`,
    {
      method: 'POST',
      token,
      body: { challengeId, contentType, sizeBytes },
    },
  );
}

export async function uploadVideoToPresignedPost(
  url: string,
  fields: Record<string, string>,
  blob: Blob,
): Promise<void> {
  const formData = new FormData();
  for (const [key, value] of Object.entries(fields)) {
    formData.append(key, value);
  }
  formData.append('file', blob, 'verification.webm');

  let response: Response;
  try {
    response = await fetch(url, {
      method: 'POST',
      body: formData,
    });
  } catch {
    throw new ApiError(0, 'UPLOAD_FAILED', 'آپلود ویدیو به سرور ذخیره‌سازی با خطا مواجه شد.');
  }

  if (!response.ok) {
    throw new ApiError(
      response.status,
      'UPLOAD_FAILED',
      'آپلود ویدیو تایید نشد. لطفاً دوباره تلاش کنید.',
    );
  }
}

export function finalizeVideoUpload(
  publicId: string,
  token: string,
  uploadIntentId: string,
): Promise<StepSubmissionResponse> {
  return apiFetch<StepSubmissionResponse>(
    `/api/v1/enrollments/${publicId}/video-verification/upload-intents/${uploadIntentId}/finalize`,
    {
      method: 'POST',
      token,
    },
  );
}
