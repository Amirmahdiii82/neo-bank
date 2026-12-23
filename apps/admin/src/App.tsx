const PIPELINE_METRICS = [
  {
    label: 'Lifecycle States',
    value: '6 States',
    note: 'INITIAL · IN_PROGRESS · PENDING_REVIEW · APPROVED · REJECTED · EXPIRED',
  },
  {
    label: 'Session Window',
    value: '24 Hours',
    note: 'Deterministic lazy expiration with automatic unique-identifier release',
  },
  {
    label: 'KYC Media Gate',
    value: 'ffprobe + S3',
    note: 'Codec, container, duration, and resolution validated before promotion',
  },
  {
    label: 'Token Capacity',
    value: '5 / User',
    note: 'SHA-256 opaque Bearer sessions enforced via atomic Redis Lua scripts',
  },
] as const;

const WORKFLOW_STAGES = [
  {
    stage: 'NATIONAL_CODE → FULL_NAME → BIRTH_DATE',
    guard: 'Checksum + Date Range + Pessimistic Row Lock',
    state: 'IN_PROGRESS',
  },
  {
    stage: 'REFERRAL_CODE → USERNAME → PASSWORD',
    guard: 'Partial Unique Index + Argon2id Semaphore',
    state: 'IN_PROGRESS',
  },
  {
    stage: 'OCCUPATION → VIDEO_VERIFICATION',
    guard: 'Presigned S3 Intent + Lease-Locked Finalization',
    state: 'PENDING_REVIEW',
  },
] as const;

export default function App() {
  return (
    <main className="shell">
      <header className="header">
        <div>
          <h1>Neo Bank Operations & KYC Console</h1>
          <p>Compliance review workspace and onboarding state-machine monitor</p>
        </div>
        <span className="pill">Environment: Monorepo Admin</span>
      </header>

      <section className="stats" aria-label="Onboarding system metrics">
        {PIPELINE_METRICS.map((metric) => (
          <article key={metric.label} className="stat-card">
            <div className="stat-label">{metric.label}</div>
            <div className="stat-value">{metric.value}</div>
            <div className="stat-note">{metric.note}</div>
          </article>
        ))}
      </section>

      <section className="table-card" aria-label="State machine stages">
        <div className="table-header">
          <h2>Enrollment Verification Pipeline</h2>
        </div>
        <table>
          <thead>
            <tr>
              <th scope="col">Step Sequence</th>
              <th scope="col">Enforcement Boundary</th>
              <th scope="col">Target Status</th>
            </tr>
          </thead>
          <tbody>
            {WORKFLOW_STAGES.map((row) => (
              <tr key={row.stage}>
                <td>
                  <code>{row.stage}</code>
                </td>
                <td>{row.guard}</td>
                <td
                  className={row.state === 'PENDING_REVIEW' ? 'status-pending' : 'status-verified'}
                >
                  {row.state}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>
    </main>
  );
}
