const ONBOARDING_STEPS = [
  {
    step: '01 · OTP Challenge',
    title: 'Phone Verification',
    detail: 'HMAC-SHA-256 OTP digests with atomic Redis Lua rate-limiting and idempotency.',
  },
  {
    step: '02 · Identity',
    title: 'National ID & Profile',
    detail: 'Checksum-validated national ID, legal name, birth date, and partial unique indexes.',
  },
  {
    step: '03 · Credentials',
    title: 'Account & Argon2id',
    detail: 'Normalized username reservation and semaphore-bounded Argon2id password hashing.',
  },
  {
    step: '04 · Video KYC',
    title: 'Liveness Verification',
    detail: 'Presigned S3 upload intents, ffprobe media inspection, and lease-locked finalization.',
  },
] as const;

const CORE_ENDPOINTS = [
  {
    route: 'POST /api/v1/enrollments/challenge',
    purpose: 'Issue idempotent SMS OTP challenge',
  },
  {
    route: 'POST /api/v1/enrollments/verify',
    purpose: 'Verify OTP and mint scoped opaque Bearer token',
  },
  {
    route: 'GET  /api/v1/enrollments/:publicId/progress',
    purpose: 'Inspect onboarding lifecycle and active step',
  },
  {
    route: 'POST /api/v1/enrollments/:publicId/step/*',
    purpose: 'Advance deterministic onboarding state machine',
  },
  {
    route: 'POST /api/v1/enrollments/:publicId/video-verification/*',
    purpose: 'Issue KYC liveness challenge, upload intent, and finalize media',
  },
] as const;

export default function Home() {
  return (
    <main className="container">
      <div className="badge">
        <span className="dot" aria-hidden="true" />
        Neo Bank Customer Onboarding Platform
      </div>

      <section className="hero">
        <h1>Digital Banking Onboarding, Engineered for Zero-Trust Reliability.</h1>
        <p>
          Full-stack TypeScript monorepo combining a hardened NestJS onboarding engine, atomic Redis
          Lua security primitives, PostgreSQL 18 UUIDv7 persistence, and S3-backed video KYC.
        </p>
      </section>

      <h2 className="section-title">Onboarding State-Machine Pipeline</h2>
      <section className="grid" aria-label="Onboarding steps">
        {ONBOARDING_STEPS.map((item) => (
          <article key={item.step} className="card">
            <span className="step-index">{item.step}</span>
            <h3>{item.title}</h3>
            <p>{item.detail}</p>
          </article>
        ))}
      </section>

      <h2 className="section-title">Core API Contract Surface</h2>
      <section className="endpoint-list" aria-label="Core API endpoints">
        {CORE_ENDPOINTS.map((item) => (
          <div key={item.route} className="endpoint">
            <code>{item.route}</code>
            <span>{item.purpose}</span>
          </div>
        ))}
      </section>
    </main>
  );
}
