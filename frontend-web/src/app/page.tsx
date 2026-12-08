import Link from "next/link";
import { Suspense } from "react";
import { Icon } from "@/components/icon";
import { CurrentYear } from "@/components/current-year";
import { ThemeToggle } from "@/components/theme";

const FEATURES = [
  {
    icon: "briefcase" as const,
    title: "Drives with clear eligibility",
    copy: "Students see exactly why a drive is a fit — or what to fix before applying. No guesswork, no lost applications.",
  },
  {
    icon: "users" as const,
    title: "One candidate timeline",
    copy: "Review, shortlist, schedule interviews and issue offers from the same place. Every transition is auditable.",
  },
  {
    icon: "chart" as const,
    title: "Placement intelligence",
    copy: "Live totals, department participation, top recruiters and monthly momentum for the placement office.",
  },
];

export default function Home() {
  return (
    <main className="marketing">
      <header className="marketing-nav">
        <span className="brand">
          <span className="brand-mark" aria-hidden="true">
            <span>C</span>
          </span>
          <span className="brand-copy">
            <strong>CampusFlow</strong>
            <small>Placement OS</small>
          </span>
        </span>
        <nav className="marketing-nav-links" aria-label="Main navigation">
          <a href="#platform">Platform</a>
          <a href="#roles">For every role</a>
          <ThemeToggle />
          <Link href="/signup" className="btn btn-secondary btn-sm">
            Sign up
          </Link>
          <Link href="/login" className="btn btn-primary btn-sm">
            Sign in
          </Link>
        </nav>
      </header>

      <section className="landing-hero">
        <div className="hero-copy">
          <p className="eyebrow">Campus placement management, finally focused</p>
          <h1>
            From first application to <span>final offer.</span>
          </h1>
          <p>
            CampusFlow gives students, recruiters and placement officers one shared, real-time view of
            every drive, interview and offer — without spreadsheets or forwarded emails.
          </p>
          <div className="hero-actions">
            <Link href="/signup" className="btn btn-primary">
              Create your student account <Icon name="arrow-right" size={16} />
            </Link>
            <Link href="/login" className="btn btn-secondary">
              Sign in to CampusFlow
            </Link>
          </div>
          <p className="hero-signup-note">
            New here? <Link href="/signup">Sign up</Link> with your college email — it takes a minute.
          </p>
          <div className="hero-proof">
            <div>
              <strong>3 roles</strong>
              <span>One workspace</span>
            </div>
            <div>
              <strong>End-to-end</strong>
              <span>Application to offer</span>
            </div>
            <div>
              <strong>Auditable</strong>
              <span>Every status change</span>
            </div>
          </div>
        </div>

        <div className="hero-visual" aria-hidden="true">
          <div className="hero-window">
            <div className="hero-window-bar">
              <span />
              <span />
              <span />
            </div>
            <div className="hero-window-body">
              <div className="hero-mini-stats">
                <div className="hero-mini-stat">
                  <span>Open drives</span>
                  <strong>18</strong>
                </div>
                <div className="hero-mini-stat">
                  <span>Applicants</span>
                  <strong>246</strong>
                </div>
                <div className="hero-mini-stat">
                  <span>Offers</span>
                  <strong>31</strong>
                </div>
              </div>
              <div className="hero-drive-preview">
                <div className="hero-drive-row">
                  <span />
                  <div>
                    <strong>Software Engineer — Atlas Labs</strong>
                    <small>Bengaluru · Full time · Apply by 18 Dec</small>
                  </div>
                  <span className="badge badge-emerald">
                    <span className="badge-dot" /> Eligible
                  </span>
                </div>
                <div className="hero-drive-row">
                  <span />
                  <div>
                    <strong>Product Analyst — Northstar</strong>
                    <small>Remote · Internship · Apply by 22 Dec</small>
                  </div>
                  <span className="badge badge-sky">
                    <span className="badge-dot" /> Applied
                  </span>
                </div>
                <div className="hero-drive-row">
                  <span />
                  <div>
                    <strong>Data Engineer — Helix</strong>
                    <small>Hyderabad · Full time · Apply by 28 Dec</small>
                  </div>
                  <span className="badge badge-indigo">
                    <span className="badge-dot" /> Shortlisted
                  </span>
                </div>
              </div>
            </div>
          </div>
          <div className="hero-float hero-float-one">
            <span className="hero-float-icon">
              <Icon name="calendar" size={16} />
            </span>
            <div>
              <strong>Interview scheduled</strong>
              <small>Tomorrow, 10:30 AM</small>
            </div>
          </div>
          <div className="hero-float hero-float-two">
            <span className="hero-float-icon">
              <Icon name="award" size={16} />
            </span>
            <div>
              <strong>Offer issued</strong>
              <small>Atlas Labs · SDE</small>
            </div>
          </div>
        </div>
      </section>

      <section className="feature-section" id="platform">
        <div className="feature-heading">
          <p className="eyebrow">Built for the whole placement cycle</p>
          <h2>Less chasing. More placing.</h2>
          <p>
            Every role gets a focused workspace, while the placement office keeps the complete picture.
          </p>
        </div>
        <div className="feature-grid">
          {FEATURES.map((feature) => (
            <article className="feature-card" key={feature.title}>
              <span className="feature-icon">
                <Icon name={feature.icon} size={19} />
              </span>
              <h3>{feature.title}</h3>
              <p>{feature.copy}</p>
            </article>
          ))}
        </div>
      </section>

      <section className="role-strip" id="roles" aria-label="Role-based access">
        <div className="role-strip-card">
          <span>Students</span>
          <p>Search and filter drives, check eligibility reasons, apply once, and follow every status update.</p>
        </div>
        <div className="role-strip-card">
          <span>Recruiters</span>
          <p>Work only the drives assigned to you. Review candidates, schedule rounds and issue offers.</p>
        </div>
        <div className="role-strip-card">
          <span>Placement office</span>
          <p>Manage companies and drives, monitor analytics, approve payments and keep a full audit trail.</p>
        </div>
      </section>

      <footer className="landing-footer">
        <div className="landing-footer-inner">
          <span>© <Suspense fallback={null}><CurrentYear /></Suspense> CampusFlow</span>
          <span>Secure, role-aware campus placement management.</span>
        </div>
      </footer>
    </main>
  );
}
