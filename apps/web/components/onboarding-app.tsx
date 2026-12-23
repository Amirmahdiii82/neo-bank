'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ApiError,
  getOccupations,
  getProgress,
  requestChallenge,
  submitBirthDate,
  submitFullName,
  submitNationalCode,
  submitOccupation,
  submitPassword,
  submitReferralCode,
  submitUsername,
  verifyChallenge,
} from '../lib/api';
import type {
  EnrollmentStatus,
  EnrollmentStep,
  OccupationItem,
  StepSubmissionResponse,
} from '../lib/api';
import {
  daysInJalaliMonth,
  isValidIranianNationalCode,
  JALALI_MONTHS,
  jalaliToGregorianIso,
  toAsciiDigits,
  toPersianDigits,
} from '../lib/persian';
import {
  BackIcon,
  CheckIcon,
  CloseIcon,
  EyeIcon,
  EyeOffIcon,
  HelpIcon,
  MoonIcon,
  SearchIcon,
  SunIcon,
} from './icons';
import { BankDashboard } from './bank-dashboard';
import { VideoKycStep } from './video-kyc-step';

type ScreenId =
  | 'welcome'
  | 'overview'
  | 'phone'
  | 'otp'
  | 'national-code'
  | 'full-name'
  | 'birth-date'
  | 'referral-code'
  | 'username'
  | 'password'
  | 'occupation'
  | 'video-verification'
  | 'status'
  | 'dashboard';

interface StoredSession {
  publicId: string;
  accessToken: string;
  phoneNumber: string;
  expiresAt: string;
}

const SESSION_STORAGE_KEY = 'neo-bank:enrollment-session';
const OTP_RESEND_SECONDS = 120;

const STEP_TO_SCREEN: Record<EnrollmentStep, ScreenId> = {
  NATIONAL_CODE: 'national-code',
  FULL_NAME: 'full-name',
  BIRTH_DATE: 'birth-date',
  REFERRAL_CODE: 'referral-code',
  USERNAME: 'username',
  PASSWORD: 'password',
  OCCUPATION: 'occupation',
  VIDEO_VERIFICATION: 'video-verification',
  COMPLETED: 'status',
};

const ORDERED_PROGRESS_SCREENS: readonly ScreenId[] = [
  'phone',
  'otp',
  'national-code',
  'full-name',
  'birth-date',
  'referral-code',
  'username',
  'password',
  'occupation',
  'video-verification',
];

const OVERVIEW_ITEMS = [
  {
    num: '۱',
    title: 'تایید شماره موبایل',
    desc: 'ارسال کد تایید ۶ رقمی به شماره موبایل متعلق به خودتان',
  },
  {
    num: '۲',
    title: 'اطلاعات هویتی',
    desc: 'ثبت کد ملی، نام و نام خانوادگی و تاریخ تولد',
  },
  {
    num: '۳',
    title: 'ساخت حساب کاربری',
    desc: 'انتخاب نام کاربری، رمز عبور امن و مشخص کردن شغل',
  },
  {
    num: '۴',
    title: 'احراز هویت ویدیویی',
    desc: 'ضبط ویدیوی کوتاه چندثانیه‌ای برای تایید نهایی هویت',
  },
] as const;

const JALALI_YEARS = Array.from({ length: 85 }, (_, index) => 1390 - index);

export function OnboardingApp() {
  const [theme, setTheme] = useState<'light' | 'dark'>('light');
  const [screen, setScreen] = useState<ScreenId>('dashboard');
  const [session, setSession] = useState<StoredSession | null>(null);
  const [enrollmentStatus, setEnrollmentStatus] = useState<EnrollmentStatus>('INITIAL');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [supportOpen, setSupportOpen] = useState(false);

  // E02
  const [termsAccepted, setTermsAccepted] = useState(false);

  // E03 & E04
  const [phone, setPhone] = useState('');
  const [otpDigits, setOtpDigits] = useState<string[]>(['', '', '', '', '', '']);
  const [otpTimer, setOtpTimer] = useState(OTP_RESEND_SECONDS);
  const otpRefs = useRef<Array<HTMLInputElement | null>>([]);

  // E05
  const [nationalCode, setNationalCode] = useState('');

  // E06
  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');

  // E07 (Jalali defaults to 1380/01/01)
  const [birthYear, setBirthYear] = useState(1380);
  const [birthMonth, setBirthMonth] = useState(1);
  const [birthDay, setBirthDay] = useState(1);

  // E08
  const [referralCode, setReferralCode] = useState('');

  // E09
  const [username, setUsername] = useState('');

  // E10
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  // E11
  const [occupations, setOccupations] = useState<OccupationItem[]>([]);
  const [occupationsLoading, setOccupationsLoading] = useState(false);
  const [occupationSearch, setOccupationSearch] = useState('');
  const [selectedOccupation, setSelectedOccupation] = useState('');

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
  }, [theme]);

  const applyServerProgress = useCallback((progress: StepSubmissionResponse) => {
    setEnrollmentStatus(progress.status);
    if (
      progress.status === 'PENDING_REVIEW' ||
      progress.status === 'APPROVED' ||
      progress.status === 'REJECTED' ||
      progress.status === 'EXPIRED'
    ) {
      setScreen('status');
      return;
    }
    setScreen(STEP_TO_SCREEN[progress.currentStep] ?? 'national-code');
  }, []);

  // Restore saved session metadata without hijacking the dashboard view
  useEffect(() => {
    try {
      const raw = window.sessionStorage.getItem(SESSION_STORAGE_KEY);
      if (!raw) return;
      const parsed = JSON.parse(raw) as StoredSession;
      if (!parsed.publicId || !parsed.accessToken) return;
      void getProgress(parsed.publicId, parsed.accessToken)
        .then(() => {
          setSession(parsed);
          setPhone(parsed.phoneNumber ?? '');
        })
        .catch(() => {
          window.sessionStorage.removeItem(SESSION_STORAGE_KEY);
          setSession(null);
        });
    } catch {
      // Ignore corrupt storage
    }
  }, []);

  // Countdown timer on OTP screen
  useEffect(() => {
    if (screen !== 'otp' || otpTimer <= 0) return;
    const id = window.setInterval(() => {
      setOtpTimer((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => window.clearInterval(id);
  }, [screen, otpTimer]);

  // Load occupations from backend when entering E11
  useEffect(() => {
    if (screen !== 'occupation' || !session || occupations.length > 0) return;
    let cancelled = false;
    void getOccupations(session.accessToken)
      .then((list) => {
        if (!cancelled) {
          setOccupations(list);
          setOccupationsLoading(false);
        }
      })
      .catch((err: unknown) => {
        if (!cancelled) {
          setError(err instanceof ApiError ? err.detail : 'دریافت فهرست مشاغل با خطا مواجه شد.');
          setOccupationsLoading(false);
        }
      });
    return () => {
      cancelled = true;
    };
  }, [occupations.length, screen, session]);

  const handleApiError = (err: unknown) => {
    if (err instanceof ApiError) {
      if (err.code === 'ENROLLMENT_EXPIRED' || err.status === 410) {
        setEnrollmentStatus('EXPIRED');
        setScreen('status');
        return;
      }
      if (err.status === 401) {
        window.sessionStorage.removeItem(SESSION_STORAGE_KEY);
        setSession(null);
        setScreen('phone');
        setError('نشست شما منقضی شده است. لطفاً شماره موبایل خود را دوباره تایید کنید.');
        return;
      }
      setError(err.detail);
      return;
    }
    setError('خطای غیرمنتظره‌ای رخ داد. لطفاً دوباره تلاش کنید.');
  };

  const resetAll = () => {
    window.sessionStorage.removeItem(SESSION_STORAGE_KEY);
    setSession(null);
    setEnrollmentStatus('INITIAL');
    setError(null);
    setOtpDigits(['', '', '', '', '', '']);
    setScreen('welcome');
  };

  // E03 submit
  const handleRequestChallenge = async () => {
    const normalized = toAsciiDigits(phone).trim();
    if (!/^09\d{9}$/.test(normalized)) {
      setError('شماره موبایل باید ۱۱ رقم و با ۰۹ شروع شود.');
      return;
    }
    setLoading(true);
    setError(null);
    try {
      await requestChallenge(normalized);
      setPhone(normalized);
      setOtpDigits(['', '', '', '', '', '']);
      setOtpTimer(OTP_RESEND_SECONDS);
      setScreen('otp');
      window.setTimeout(() => otpRefs.current[0]?.focus(), 80);
    } catch (err) {
      handleApiError(err);
    } finally {
      setLoading(false);
    }
  };

  // E04 verify
  const handleVerifyOtp = useCallback(
    async (codeOverride?: string) => {
      const code = codeOverride ?? otpDigits.join('');
      if (!/^\d{6}$/.test(code)) {
        setError('لطفاً کد ۶ رقمی ارسال‌شده را کامل وارد کنید.');
        return;
      }
      setLoading(true);
      setError(null);
      try {
        const verified = await verifyChallenge(phone, code);
        const nextSession: StoredSession = {
          publicId: verified.publicId,
          accessToken: verified.accessToken,
          phoneNumber: verified.phoneNumber,
          expiresAt: verified.expiresAt,
        };
        setSession(nextSession);
        window.sessionStorage.setItem(SESSION_STORAGE_KEY, JSON.stringify(nextSession));

        const progress = await getProgress(verified.publicId, verified.accessToken);
        applyServerProgress(progress);
      } catch (err) {
        handleApiError(err);
      } finally {
        setLoading(false);
      }
    },
    [applyServerProgress, otpDigits, phone],
  );

  const handleOtpChange = (index: number, raw: string) => {
    const clean = toAsciiDigits(raw).replace(/\D/g, '');
    setError(null);

    if (clean.length > 1) {
      const next = [...otpDigits];
      for (let i = 0; i < 6; i += 1) {
        next[i] = clean[i] ?? '';
      }
      setOtpDigits(next);
      const focusIdx = Math.min(clean.length, 5);
      otpRefs.current[focusIdx]?.focus();
      if (clean.length >= 6) {
        void handleVerifyOtp(clean.slice(0, 6));
      }
      return;
    }

    const next = [...otpDigits];
    next[index] = clean;
    setOtpDigits(next);

    if (clean && index < 5) {
      otpRefs.current[index + 1]?.focus();
    }
    const full = next.join('');
    if (full.length === 6) {
      void handleVerifyOtp(full);
    }
  };

  const handleOtpKeyDown = (index: number, key: string) => {
    if (key === 'Backspace' && !otpDigits[index] && index > 0) {
      otpRefs.current[index - 1]?.focus();
    }
  };

  // E05 national code
  const handleSubmitNationalCode = async () => {
    if (!session) return;
    const normalized = toAsciiDigits(nationalCode).trim();
    if (!isValidIranianNationalCode(normalized)) {
      setError('کد ملی واردشده معتبر نیست.');
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const res = await submitNationalCode(session.publicId, session.accessToken, normalized);
      applyServerProgress(res);
    } catch (err) {
      handleApiError(err);
    } finally {
      setLoading(false);
    }
  };

  // E06 full name
  const handleSubmitFullName = async () => {
    if (!session) return;
    if (!firstName.trim() || !lastName.trim()) {
      setError('لطفاً نام و نام خانوادگی را به فارسی وارد کنید.');
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const res = await submitFullName(
        session.publicId,
        session.accessToken,
        firstName.trim(),
        lastName.trim(),
      );
      applyServerProgress(res);
    } catch (err) {
      handleApiError(err);
    } finally {
      setLoading(false);
    }
  };

  // E07 birth date
  const maxDayInSelectedMonth = daysInJalaliMonth(birthYear, birthMonth);
  const clampedBirthDay = Math.min(birthDay, maxDayInSelectedMonth);

  const handleSubmitBirthDate = async () => {
    if (!session) return;
    setLoading(true);
    setError(null);
    try {
      const isoDate = jalaliToGregorianIso(birthYear, birthMonth, clampedBirthDay);
      const res = await submitBirthDate(session.publicId, session.accessToken, isoDate);
      applyServerProgress(res);
    } catch (err) {
      handleApiError(err);
    } finally {
      setLoading(false);
    }
  };

  // E08 referral code
  const handleSubmitReferral = async (skip: boolean) => {
    if (!session) return;
    setLoading(true);
    setError(null);
    try {
      const value = skip ? null : referralCode.trim() || null;
      const res = await submitReferralCode(session.publicId, session.accessToken, value);
      applyServerProgress(res);
    } catch (err) {
      handleApiError(err);
    } finally {
      setLoading(false);
    }
  };

  // E09 username
  const handleSubmitUsername = async () => {
    if (!session) return;
    const normalized = username.trim().toLowerCase();
    if (!/^[a-z0-9_]{3,30}$/.test(normalized) || normalized.includes('__')) {
      setError('نام کاربری باید ۳ تا ۳۰ کاراکتر انگلیسی، عدد یا _ (بدون __) باشد.');
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const res = await submitUsername(session.publicId, session.accessToken, normalized);
      applyServerProgress(res);
    } catch (err) {
      handleApiError(err);
    } finally {
      setLoading(false);
    }
  };

  // E10 password rules
  const passwordLengthOk = password.length >= 8 && password.length <= 128;
  const passwordCharsetOk = password.length > 0 && /^[\x21-\x7E]+$/.test(password);

  const handleSubmitPassword = async () => {
    if (!session) return;
    if (!passwordLengthOk || !passwordCharsetOk) {
      setError('رمز عبور باید حداقل ۸ کاراکتر و شامل حروف انگلیسی، عدد یا علائم مجاز باشد.');
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const res = await submitPassword(session.publicId, session.accessToken, password);
      applyServerProgress(res);
    } catch (err) {
      handleApiError(err);
    } finally {
      setLoading(false);
    }
  };

  // E11 occupation
  const filteredOccupations = useMemo(() => {
    const query = occupationSearch.trim();
    if (!query) return occupations;
    return occupations.filter(
      (item) => item.title.includes(query) || item.category.includes(query),
    );
  }, [occupationSearch, occupations]);

  const handleSubmitOccupation = async () => {
    if (!session || !selectedOccupation) return;
    setLoading(true);
    setError(null);
    try {
      const res = await submitOccupation(session.publicId, session.accessToken, selectedOccupation);
      applyServerProgress(res);
    } catch (err) {
      handleApiError(err);
    } finally {
      setLoading(false);
    }
  };

  const progressIndex = ORDERED_PROGRESS_SCREENS.indexOf(screen);
  const progressPercent =
    progressIndex >= 0
      ? Math.round(((progressIndex + 1) / ORDERED_PROGRESS_SCREENS.length) * 100)
      : 0;

  const canGoBack =
    screen === 'overview' ||
    screen === 'phone' ||
    screen === 'otp' ||
    screen === 'full-name' ||
    screen === 'birth-date' ||
    screen === 'referral-code' ||
    screen === 'username' ||
    screen === 'password' ||
    screen === 'occupation';

  const handleBack = () => {
    setError(null);
    switch (screen) {
      case 'overview':
        setScreen('welcome');
        break;
      case 'phone':
        setScreen('overview');
        break;
      case 'otp':
        setScreen('phone');
        break;
      case 'full-name':
        setScreen('national-code');
        break;
      case 'birth-date':
        setScreen('full-name');
        break;
      case 'referral-code':
        setScreen('birth-date');
        break;
      case 'username':
        setScreen('referral-code');
        break;
      case 'password':
        setScreen('username');
        break;
      case 'occupation':
        setScreen('password');
        break;
      default:
        break;
    }
  };

  const formattedTimer = `${toPersianDigits(Math.floor(otpTimer / 60))}:${toPersianDigits(
    String(otpTimer % 60).padStart(2, '0'),
  )}`;

  return (
    <div className="viewport">
      <div className="phone-frame">
        <header className="top-bar">
          <div className="top-bar-slot">
            {canGoBack ? (
              <button
                type="button"
                className="icon-btn"
                onClick={handleBack}
                aria-label="بازگشت به مرحله قبل"
              >
                <BackIcon width={20} height={20} />
              </button>
            ) : (
              <span className="brand-mark">نئوبانک</span>
            )}
          </div>

          <div className="top-bar-actions">
            {screen !== 'dashboard' && (
              <button
                type="button"
                className="link-btn"
                onClick={() => {
                  setError(null);
                  setScreen('dashboard');
                }}
              >
                فضای اپ
              </button>
            )}
            <button
              type="button"
              className="icon-btn"
              onClick={() => setTheme((t) => (t === 'light' ? 'dark' : 'light'))}
              aria-label={theme === 'light' ? 'حالت تیره' : 'حالت روشن'}
            >
              {theme === 'light' ? (
                <MoonIcon width={18} height={18} />
              ) : (
                <SunIcon width={18} height={18} />
              )}
            </button>
            <button
              type="button"
              className="icon-btn"
              onClick={() => setSupportOpen(true)}
              aria-label="پشتیبانی"
            >
              <HelpIcon width={19} height={19} />
            </button>
          </div>
        </header>

        {progressIndex >= 0 && (
          <div
            className="progress-track"
            role="progressbar"
            aria-valuenow={progressPercent}
            aria-valuemin={0}
            aria-valuemax={100}
          >
            <div className="progress-fill" style={{ width: `${progressPercent}%` }} />
          </div>
        )}

        <main className="screen-content">
          {/* E01 — Welcome */}
          {screen === 'welcome' && (
            <div className="welcome-screen">
              <div className="welcome-hero">
                <div className="hero-card-visual">
                  <div className="hero-card-chip" />
                  <div className="hero-card-brand">NEO BANK</div>
                  <div className="hero-card-number" dir="ltr">
                    ۶۲۱۹ · ۸۶۱۹ · •••• · ۴۰۲۸
                  </div>
                  <div className="hero-card-footer">
                    <span>کارت هوشمند بانکی</span>
                    <span>۰ تومان کارمزد</span>
                  </div>
                </div>
              </div>

              <div className="welcome-copy">
                <h1>بانکداری کاملاً دیجیتال، ساده و هوشمند</h1>
                <p>
                  در کمتر از ۷ دقیقه بدون مراجعه حضوری حساب بانکی باز کنید و کارت خود را رایگان در
                  محل تحویل بگیرید.
                </p>
              </div>

              <div className="step-actions">
                <button
                  type="button"
                  className="btn btn-primary"
                  onClick={() => setScreen('overview')}
                >
                  باز کردن حساب
                </button>
                <button
                  type="button"
                  className="btn btn-secondary"
                  onClick={() => setScreen('dashboard')}
                >
                  ورود مستقیم به فضای اپ (پیش‌نمایش)
                </button>
              </div>
            </div>
          )}

          {/* E02 — Overview */}
          {screen === 'overview' && (
            <div className="step-body">
              <div className="step-heading">
                <h2>مراحل افتتاح حساب در نئوبانک</h2>
                <p>با انجام ۴ مرحله کوتاه زیر، درخواست افتتاح حساب شما ثبت می‌شود.</p>
              </div>

              <ol className="overview-list">
                {OVERVIEW_ITEMS.map((item) => (
                  <li key={item.num} className="overview-item">
                    <span className="overview-num">{item.num}</span>
                    <div>
                      <strong>{item.title}</strong>
                      <p>{item.desc}</p>
                    </div>
                  </li>
                ))}
              </ol>

              <label className="terms-check">
                <input
                  type="checkbox"
                  checked={termsAccepted}
                  onChange={(e) => setTermsAccepted(e.target.checked)}
                />
                <span>قوانین و شرایط استفاده از خدمات نئوبانک را مطالعه کرده و می‌پذیرم.</span>
              </label>

              <div className="step-actions">
                <button
                  type="button"
                  className="btn btn-primary"
                  disabled={!termsAccepted}
                  onClick={() => setScreen('phone')}
                >
                  شروع افتتاح حساب
                </button>
              </div>
            </div>
          )}

          {/* E03 — Phone */}
          {screen === 'phone' && (
            <form
              className="step-body"
              onSubmit={(e) => {
                e.preventDefault();
                void handleRequestChallenge();
              }}
            >
              <div className="step-heading">
                <h2>شماره موبایل خود را وارد کنید</h2>
                <p>شماره موبایل باید به نام شخص متقاضی افتتاح حساب باشد.</p>
              </div>

              <div className="field-group">
                <label htmlFor="phone-input">شماره همراه</label>
                <input
                  id="phone-input"
                  type="tel"
                  inputMode="numeric"
                  dir="ltr"
                  placeholder="09123456789"
                  maxLength={14}
                  value={phone}
                  onChange={(e) => {
                    setError(null);
                    setPhone(e.target.value);
                  }}
                  className={error ? 'input input-error' : 'input'}
                />
                {error && <p className="field-error">{error}</p>}
              </div>

              <div className="step-actions">
                <button
                  type="submit"
                  className="btn btn-primary"
                  disabled={loading || !phone.trim()}
                >
                  {loading ? 'در حال ارسال کد...' : 'ادامه'}
                </button>
              </div>
            </form>
          )}

          {/* E04 — OTP */}
          {screen === 'otp' && (
            <form
              className="step-body"
              onSubmit={(e) => {
                e.preventDefault();
                void handleVerifyOtp();
              }}
            >
              <div className="step-heading">
                <h2>
                  کد ارسال‌شده به <bdi dir="ltr">{toPersianDigits(phone)}</bdi> را وارد کنید
                </h2>
                <p>در محیط توسعه لوکال، کد ۶ رقمی در لاگ ترمینال سرور API چاپ می‌شود.</p>
              </div>

              <div className="otp-grid" dir="ltr">
                {otpDigits.map((digit, idx) => (
                  <input
                    key={idx}
                    ref={(el) => {
                      otpRefs.current[idx] = el;
                    }}
                    type="text"
                    inputMode="numeric"
                    maxLength={6}
                    value={digit}
                    aria-label={`رقم ${idx + 1} کد تایید`}
                    onChange={(e) => handleOtpChange(idx, e.target.value)}
                    onKeyDown={(e) => handleOtpKeyDown(idx, e.key)}
                    className={error ? 'otp-cell input-error' : 'otp-cell'}
                  />
                ))}
              </div>

              {error && <p className="field-error center">{error}</p>}

              <div className="otp-resend">
                {otpTimer > 0 ? (
                  <span>ارسال مجدد کد تا {formattedTimer} دیگر</span>
                ) : (
                  <button
                    type="button"
                    className="link-btn"
                    disabled={loading}
                    onClick={() => void handleRequestChallenge()}
                  >
                    ارسال مجدد کد تایید
                  </button>
                )}
              </div>

              <div className="step-actions">
                <button
                  type="submit"
                  className="btn btn-primary"
                  disabled={loading || otpDigits.join('').length < 6}
                >
                  {loading ? 'در حال بررسی...' : 'تایید و ادامه'}
                </button>
              </div>
            </form>
          )}

          {/* E05 — National Code */}
          {screen === 'national-code' && (
            <form
              className="step-body"
              onSubmit={(e) => {
                e.preventDefault();
                void handleSubmitNationalCode();
              }}
            >
              <div className="step-heading">
                <h2>کد ملی خود را وارد کنید</h2>
                <p>کد ملی ۱۰ رقمی متعلق به دارنده شماره موبایل را بدون خط تیره وارد کنید.</p>
              </div>

              <div className="field-group">
                <label htmlFor="national-code-input">کد ملی</label>
                <input
                  id="national-code-input"
                  type="text"
                  inputMode="numeric"
                  dir="ltr"
                  placeholder="0012345678"
                  maxLength={10}
                  value={nationalCode}
                  onChange={(e) => {
                    setError(null);
                    setNationalCode(toAsciiDigits(e.target.value).replace(/\D/g, ''));
                  }}
                  className={error ? 'input input-error' : 'input'}
                />
                {error && <p className="field-error">{error}</p>}
              </div>

              <div className="step-actions">
                <button
                  type="submit"
                  className="btn btn-primary"
                  disabled={loading || nationalCode.length !== 10}
                >
                  {loading ? 'در حال ثبت...' : 'ادامه'}
                </button>
              </div>
            </form>
          )}

          {/* E06 — Full Name */}
          {screen === 'full-name' && (
            <form
              className="step-body"
              onSubmit={(e) => {
                e.preventDefault();
                void handleSubmitFullName();
              }}
            >
              <div className="step-heading">
                <h2>نام و نام خانوادگی</h2>
                <p>نام و نام خانوادگی خود را دقیقاً مطابق کارت ملی به فارسی وارد کنید.</p>
              </div>

              <div className="field-group">
                <label htmlFor="first-name-input">نام</label>
                <input
                  id="first-name-input"
                  type="text"
                  placeholder="مثلاً سارا"
                  value={firstName}
                  onChange={(e) => {
                    setError(null);
                    setFirstName(e.target.value);
                  }}
                  className={error ? 'input input-error' : 'input'}
                />
              </div>

              <div className="field-group">
                <label htmlFor="last-name-input">نام خانوادگی</label>
                <input
                  id="last-name-input"
                  type="text"
                  placeholder="مثلاً محمدی"
                  value={lastName}
                  onChange={(e) => {
                    setError(null);
                    setLastName(e.target.value);
                  }}
                  className={error ? 'input input-error' : 'input'}
                />
                {error && <p className="field-error">{error}</p>}
              </div>

              <div className="step-actions">
                <button
                  type="submit"
                  className="btn btn-primary"
                  disabled={loading || !firstName.trim() || !lastName.trim()}
                >
                  {loading ? 'در حال ثبت...' : 'ادامه'}
                </button>
              </div>
            </form>
          )}

          {/* E07 — Birth Date */}
          {screen === 'birth-date' && (
            <form
              className="step-body"
              onSubmit={(e) => {
                e.preventDefault();
                void handleSubmitBirthDate();
              }}
            >
              <div className="step-heading">
                <h2>تاریخ تولد خود را انتخاب کنید</h2>
                <p>تاریخ تولد شمسی خود را مطابق شناسنامه انتخاب کنید.</p>
              </div>

              <div className="date-grid">
                <div className="field-group">
                  <label htmlFor="birth-day">روز</label>
                  <select
                    id="birth-day"
                    className="input"
                    value={clampedBirthDay}
                    onChange={(e) => setBirthDay(Number(e.target.value))}
                  >
                    {Array.from({ length: maxDayInSelectedMonth }, (_, i) => i + 1).map((day) => (
                      <option key={day} value={day}>
                        {toPersianDigits(day)}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="field-group">
                  <label htmlFor="birth-month">ماه</label>
                  <select
                    id="birth-month"
                    className="input"
                    value={birthMonth}
                    onChange={(e) => setBirthMonth(Number(e.target.value))}
                  >
                    {JALALI_MONTHS.map((label, idx) => (
                      <option key={label} value={idx + 1}>
                        {label}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="field-group">
                  <label htmlFor="birth-year">سال</label>
                  <select
                    id="birth-year"
                    className="input"
                    value={birthYear}
                    onChange={(e) => setBirthYear(Number(e.target.value))}
                  >
                    {JALALI_YEARS.map((year) => (
                      <option key={year} value={year}>
                        {toPersianDigits(year)}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="date-preview">
                <span>تاریخ انتخاب‌شده:</span>
                <strong>
                  {toPersianDigits(clampedBirthDay)} {JALALI_MONTHS[birthMonth - 1]}{' '}
                  {toPersianDigits(birthYear)}
                </strong>
              </div>

              {error && <p className="field-error">{error}</p>}

              <div className="step-actions">
                <button type="submit" className="btn btn-primary" disabled={loading}>
                  {loading ? 'در حال ثبت...' : 'ادامه'}
                </button>
              </div>
            </form>
          )}

          {/* E08 — Referral Code */}
          {screen === 'referral-code' && (
            <form
              className="step-body"
              onSubmit={(e) => {
                e.preventDefault();
                void handleSubmitReferral(false);
              }}
            >
              <div className="step-heading">
                <h2>کد معرف دارید؟</h2>
                <p>اگر از طرف دوستانتان دعوت شده‌اید، کد معرف را وارد کنید (اختیاری).</p>
              </div>

              <div className="field-group">
                <label htmlFor="referral-input">کد معرف (اختیاری)</label>
                <input
                  id="referral-input"
                  type="text"
                  dir="ltr"
                  maxLength={20}
                  placeholder="NEO2026"
                  value={referralCode}
                  onChange={(e) => {
                    setError(null);
                    setReferralCode(e.target.value);
                  }}
                  className={error ? 'input input-error' : 'input'}
                />
                {error && <p className="field-error">{error}</p>}
              </div>

              <div className="step-actions">
                <button
                  type="submit"
                  className="btn btn-primary"
                  disabled={loading || !referralCode.trim()}
                >
                  {loading ? 'در حال ذخیره...' : 'ثبت کد معرف و ادامه'}
                </button>
                <button
                  type="button"
                  className="btn btn-secondary"
                  disabled={loading}
                  onClick={() => void handleSubmitReferral(true)}
                >
                  کد معرف ندارم، رد کردن
                </button>
              </div>
            </form>
          )}

          {/* E09 — Username */}
          {screen === 'username' && (
            <form
              className="step-body"
              onSubmit={(e) => {
                e.preventDefault();
                void handleSubmitUsername();
              }}
            >
              <div className="step-heading">
                <h2>نام کاربری انتخاب کنید</h2>
                <p>نام کاربری شما یکتا است و با حروف انگلیسی، عدد یا زیرخط (_) ساخته می‌شود.</p>
              </div>

              <div className="field-group">
                <label htmlFor="username-input">نام کاربری</label>
                <input
                  id="username-input"
                  type="text"
                  dir="ltr"
                  placeholder="sara_mohammadi"
                  maxLength={30}
                  value={username}
                  onChange={(e) => {
                    setError(null);
                    setUsername(e.target.value.toLowerCase());
                  }}
                  className={error ? 'input input-error' : 'input'}
                />
                {error && <p className="field-error">{error}</p>}
              </div>

              <div className="step-actions">
                <button
                  type="submit"
                  className="btn btn-primary"
                  disabled={loading || username.trim().length < 3}
                >
                  {loading ? 'در حال بررسی...' : 'ادامه'}
                </button>
              </div>
            </form>
          )}

          {/* E10 — Password */}
          {screen === 'password' && (
            <form
              className="step-body"
              onSubmit={(e) => {
                e.preventDefault();
                void handleSubmitPassword();
              }}
            >
              <div className="step-heading">
                <h2>رمز عبور خود را بسازید</h2>
                <p>برای حفظ امنیت حساب، رمز عبور حداقل ۸ کاراکتری انتخاب کنید.</p>
              </div>

              <div className="field-group">
                <label htmlFor="password-input">رمز عبور</label>
                <div className="input-with-icon">
                  <input
                    id="password-input"
                    type={showPassword ? 'text' : 'password'}
                    dir="ltr"
                    placeholder="••••••••"
                    maxLength={128}
                    value={password}
                    onChange={(e) => {
                      setError(null);
                      setPassword(e.target.value);
                    }}
                    className={error ? 'input input-error' : 'input'}
                  />
                  <button
                    type="button"
                    className="input-action-btn"
                    onClick={() => setShowPassword((prev) => !prev)}
                    aria-label={showPassword ? 'پنهان کردن رمز عبور' : 'نمایش رمز عبور'}
                  >
                    {showPassword ? (
                      <EyeOffIcon width={18} height={18} />
                    ) : (
                      <EyeIcon width={18} height={18} />
                    )}
                  </button>
                </div>
                {error && <p className="field-error">{error}</p>}
              </div>

              <ul className="rule-list">
                <li className={passwordLengthOk ? 'rule-met' : ''}>
                  <CheckIcon width={15} height={15} />
                  <span>حداقل ۸ کاراکتر (حداکثر ۱۲۸ کاراکتر)</span>
                </li>
                <li className={passwordCharsetOk ? 'rule-met' : ''}>
                  <CheckIcon width={15} height={15} />
                  <span>فقط حروف انگلیسی، اعداد و علائم استاندارد (بدون فاصله)</span>
                </li>
              </ul>

              <div className="step-actions">
                <button
                  type="submit"
                  className="btn btn-primary"
                  disabled={loading || !passwordLengthOk || !passwordCharsetOk}
                >
                  {loading ? 'در حال ثبت رمز...' : 'ادامه'}
                </button>
              </div>
            </form>
          )}

          {/* E11 — Occupation */}
          {screen === 'occupation' && (
            <form
              className="step-body"
              onSubmit={(e) => {
                e.preventDefault();
                void handleSubmitOccupation();
              }}
            >
              <div className="step-heading">
                <h2>شغل خود را انتخاب کنید</h2>
                <p>شغل فعلی خود را از فهرست زیر جستجو و انتخاب کنید.</p>
              </div>

              <div className="search-box">
                <SearchIcon width={18} height={18} />
                <input
                  type="search"
                  placeholder="جستجوی شغل (مثلاً مهندس، کارمند...)"
                  value={occupationSearch}
                  onChange={(e) => setOccupationSearch(e.target.value)}
                />
              </div>

              <div className="occupation-list" role="radiogroup" aria-label="فهرست مشاغل">
                {occupationsLoading && <p className="muted-center">در حال دریافت فهرست مشاغل...</p>}
                {!occupationsLoading && filteredOccupations.length === 0 && (
                  <p className="muted-center">شغلی با این عنوان پیدا نشد.</p>
                )}
                {filteredOccupations.map((item) => {
                  const selected = selectedOccupation === item.title;
                  return (
                    <button
                      key={item.title}
                      type="button"
                      role="radio"
                      aria-checked={selected}
                      className={selected ? 'occupation-item selected' : 'occupation-item'}
                      onClick={() => {
                        setError(null);
                        setSelectedOccupation(item.title);
                      }}
                    >
                      <div>
                        <strong>{item.title}</strong>
                        <span>{item.category}</span>
                      </div>
                      {selected && <CheckIcon width={18} height={18} />}
                    </button>
                  );
                })}
              </div>

              {error && <p className="field-error">{error}</p>}

              <div className="step-actions">
                <button
                  type="submit"
                  className="btn btn-primary"
                  disabled={loading || !selectedOccupation}
                >
                  {loading ? 'در حال ثبت...' : 'ادامه'}
                </button>
              </div>
            </form>
          )}

          {/* E12 — Video KYC */}
          {screen === 'video-verification' && session && (
            <VideoKycStep
              publicId={session.publicId}
              token={session.accessToken}
              onCompleted={applyServerProgress}
            />
          )}

          {/* E13 — Status */}
          {screen === 'status' && (
            <div className="status-screen">
              <div
                className={`status-circle status-${enrollmentStatus.toLowerCase().replace('_', '-')}`}
              >
                <CheckIcon width={34} height={34} />
              </div>

              {enrollmentStatus === 'PENDING_REVIEW' && (
                <>
                  <h2>درخواست شما با موفقیت ثبت شد</h2>
                  <p>
                    مدارک و ویدیوی احراز هویت شما در صف بررسی کارشناسان نئوبانک قرار گرفت. نتیجه از
                    طریق پیامک اطلاع‌رسانی می‌شود.
                  </p>
                </>
              )}

              {enrollmentStatus === 'APPROVED' && (
                <>
                  <h2>حساب نئوبانک شما تایید شد!</h2>
                  <p>هویت شما با موفقیت تایید شد و حساب دیجیتال شما آماده استفاده است.</p>
                </>
              )}

              {enrollmentStatus === 'REJECTED' && (
                <>
                  <h2>درخواست شما تایید نشد</h2>
                  <p>اطلاعات ارسال‌شده توسط کارشناسان رد شد. لطفاً با پشتیبانی نئوبانک تماس بگیرید.</p>
                </>
              )}

              {enrollmentStatus === 'EXPIRED' && (
                <>
                  <h2>مهلت ۲۴ ساعته ثبت‌نام به پایان رسید</h2>
                  <p>برای حفظ امنیت اطلاعات، این نشست منقضی شده است. می‌توانید دوباره شروع کنید.</p>
                </>
              )}

              <div className="step-actions">
                <button
                  type="button"
                  className="btn btn-primary"
                  onClick={() => setScreen('dashboard')}
                >
                  ورود به فضای اصلی اپ
                </button>
                <button type="button" className="btn btn-secondary" onClick={resetAll}>
                  شروع مجدد ثبت‌نام
                </button>
              </div>
            </div>
          )}

          {/* Main Neo Bank App Space */}
          {screen === 'dashboard' && (
            <BankDashboard onStartOnboarding={() => setScreen('welcome')} />
          )}
        </main>

        {/* E03 Support Sheet */}
        {supportOpen && (
          <div
            className="sheet-backdrop"
            role="dialog"
            aria-modal="true"
            aria-label="پشتیبانی نئوبانک"
          >
            <div className="sheet-card">
              <div className="sheet-header">
                <h3>پشتیبانی ۲۴ ساعته نئوبانک</h3>
                <button
                  type="button"
                  className="icon-btn"
                  onClick={() => setSupportOpen(false)}
                  aria-label="بستن"
                >
                  <CloseIcon width={18} height={18} />
                </button>
              </div>
              <p className="sheet-desc">
                در هر مرحله از افتتاح حساب سوالی دارید، تیم پشتیبانی کنار شماست.
              </p>
              <div className="sheet-items">
                <div className="sheet-item">
                  <strong>تماس تلفنی</strong>
                  <span dir="ltr">۰۲۱ - ۸۷۶۴۱</span>
                </div>
                <div className="sheet-item">
                  <strong>گفت‌وگوی آنلاین</strong>
                  <span>پاسخگویی در کمتر از ۲ دقیقه</span>
                </div>
                <div className="sheet-item">
                  <strong>سوالات متداول</strong>
                  <span>راهنمای کد ملی، شماره موبایل و ویدیوی KYC</span>
                </div>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
