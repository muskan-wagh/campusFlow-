"use client";

import Link from "next/link";
import { useState } from "react";
import { useSession } from "@/components/session";
import { DriveCard } from "@/components/drive-card";
import { StatusBadge } from "@/components/status-badge";
import { Alert, EmptyState, InlineLink, LoadingBlock, PageHeader, StatCard } from "@/components/ui";
import { Icon } from "@/components/icon";
import {
  listDrives,
  listMyApplications,
  listMyInterviews,
  listMyOffers,
  listNotifications,
} from "@/lib/api";
import { formatDate, formatDateTime, relativeTime } from "@/lib/format";
import { useAsyncData } from "@/lib/use-async";

export default function StudentOverviewPage() {
  const { me } = useSession();
  const drives = useAsyncData(() => listDrives({ limit: 3 }), []);
  const applications = useAsyncData(() => listMyApplications({ limit: 5 }), []);
  const interviews = useAsyncData(() => listMyInterviews(), []);
  const offers = useAsyncData(() => listMyOffers(), []);
  const notifications = useAsyncData(() => listNotifications({ limit: 3 }), []);

  const [now] = useState(() => Date.now());
  const loading = drives.loading || applications.loading;
  const error = drives.error ?? applications.error;
  const upcomingInterviews = (interviews.data?.items ?? []).filter(
    (interview) => interview.status === "SCHEDULED" && new Date(interview.scheduledAt).getTime() >= now - 86_400_000,
  );
  const activeApplications = (applications.data?.items ?? []).filter(
    (application) => !["REJECTED", "DECLINED"].includes(application.status),
  );

  return (
    <div className="stack">
      <PageHeader
        eyebrow="Student workspace"
        title={`Welcome back${me?.user.name ? `, ${me.user.name.split(" ")[0]}` : ""}`}
        description="Discover placement drives, track your applications and stay on top of interviews and offers."
        actions={
          <Link href="/dashboard/student/drives" className="btn btn-primary">
            <Icon name="briefcase" size={16} /> Browse drives
          </Link>
        }
      />

      {me && me.studentProfile && me.studentProfile.completionPercentage < 100 ? (
        <Alert
          tone="warning"
          title="Complete your profile to unlock every drive"
          action={
            <Link href="/student/profile" className="btn btn-secondary btn-sm">
              Update profile
            </Link>
          }
        >
          Your profile is {me.studentProfile.completionPercentage}% complete. Some drives require a complete profile
          and an uploaded resume.
        </Alert>
      ) : null}

      {error ? (
        <Alert tone="error" title="Some data could not load">
          {error}
        </Alert>
      ) : null}

      <div className="stat-grid">
        <StatCard
          label="Profile completion"
          value={me?.studentProfile ? `${me.studentProfile.completionPercentage}%` : "—"}
          hint={me?.studentProfile?.resumeUploaded ? "Resume uploaded" : "Add a resume"}
          icon="user"
          tone="emerald"
        />
        <StatCard
          label="Applications"
          value={applications.data?.items.length ?? "—"}
          hint={`${activeApplications.length} still active`}
          icon="briefcase"
          tone="indigo"
        />
        <StatCard
          label="Upcoming interviews"
          value={upcomingInterviews.length}
          hint={upcomingInterviews[0] ? relativeTime(upcomingInterviews[0].scheduledAt) : "Nothing scheduled"}
          icon="calendar"
          tone="sky"
        />
        <StatCard
          label="Offers"
          value={offers.data?.items.length ?? "—"}
          hint={offers.data?.items.some((offer) => offer.status === "ISSUED") ? "Action needed" : "None pending"}
          icon="award"
          tone="emerald"
        />
        <StatCard
          label="Open drives"
          value={drives.data?.items.length ?? "—"}
          hint="Matching your eligibility"
          icon="building"
          tone="amber"
        />
      </div>

      <div className="content-grid">
        <section className="card card-pad">
          <div className="section-heading">
            <div>
              <h2>Latest drives</h2>
              <p>Published drives sorted by application deadline.</p>
            </div>
            <InlineLink href="/dashboard/student/drives">View all</InlineLink>
          </div>
          {loading && !drives.data ? <LoadingBlock label="Loading drives…" /> : null}
          {drives.data && drives.data.items.length === 0 ? (
            <EmptyState
              icon="briefcase"
              title="No published drives yet"
              description="New placement drives will appear here as soon as the placement cell publishes them."
            />
          ) : null}
          <div className="stack" style={{ gap: 12 }}>
            {drives.data?.items.map((drive) => (
              <DriveCard key={drive.driveId} drive={drive} href={`/dashboard/student/drives/${drive.driveId}`} />
            ))}
          </div>
        </section>

        <section className="card card-pad">
          <div className="section-heading">
            <div>
              <h2>Application activity</h2>
              <p>Your most recent applications.</p>
            </div>
            <InlineLink href="/dashboard/student/applications">View all</InlineLink>
          </div>
          {applications.data && applications.data.items.length === 0 ? (
            <EmptyState
              icon="file"
              title="No applications yet"
              description="Apply to a drive and its status will be tracked here."
            />
          ) : null}
          <ul className="stack" style={{ gap: 10, listStyle: "none", padding: 0, margin: 0 }}>
            {applications.data?.items.map((application) => (
              <li key={application.applicationId}>
                <Link className="list-row" href={`/dashboard/student/applications/${application.applicationId}`}>
                  <span className="list-row-main">
                    <strong>{application.driveTitle}</strong>
                    <small>
                      {application.companyName} · applied {formatDate(application.appliedAt)}
                    </small>
                  </span>
                  <StatusBadge kind="application" status={application.status} />
                </Link>
              </li>
            ))}
          </ul>
        </section>
      </div>

      <div className="content-grid">
        <section className="card card-pad">
          <div className="section-heading">
            <div>
              <h2>Upcoming interviews</h2>
              <p>Next rounds scheduled by recruiters.</p>
            </div>
            <InlineLink href="/dashboard/student/interviews">All interviews</InlineLink>
          </div>
          {upcomingInterviews.length === 0 ? (
            <EmptyState icon="calendar" title="No upcoming interviews" description="Shortlisted applications will show their interview rounds here." />
          ) : (
            <ul className="stack" style={{ gap: 10, listStyle: "none", padding: 0, margin: 0 }}>
              {upcomingInterviews.slice(0, 3).map((interview) => (
                <li key={interview.roundId} className="list-row">
                  <span className="list-row-main">
                    <strong>
                      {interview.roundType} · Round {interview.roundNumber}
                    </strong>
                    <small>
                      {interview.driveTitle ?? "Drive"} · {formatDateTime(interview.scheduledAt)}
                    </small>
                  </span>
                  <StatusBadge kind="interview" status={interview.status} />
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="card card-pad">
          <div className="section-heading">
            <div>
              <h2>Offers</h2>
              <p>Respond to offers before they expire.</p>
            </div>
            <InlineLink href="/dashboard/student/offers">Manage offers</InlineLink>
          </div>
          {offers.data && offers.data.items.length === 0 ? (
            <EmptyState icon="award" title="No offers yet" description="Offers issued by recruiters will appear here for you to accept or decline." />
          ) : (
            <ul className="stack" style={{ gap: 10, listStyle: "none", padding: 0, margin: 0 }}>
              {offers.data?.items.slice(0, 3).map((offer) => (
                <li key={offer.offerId} className="list-row">
                  <span className="list-row-main">
                    <strong>{offer.title ?? offer.driveTitle ?? "Offer"}</strong>
                    <small>
                      {offer.companyName ?? "Company"} {offer.ctc ? `· ${offer.ctc}` : ""}
                    </small>
                  </span>
                  <StatusBadge kind="offer" status={offer.status} />
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>

      <div className="content-grid">
        <section className="card card-pad">
          <div className="section-heading">
            <div>
              <h2>Profile &amp; resume</h2>
              <p>Keep your profile complete to stay eligible.</p>
            </div>
            <InlineLink href="/student/profile">Edit profile</InlineLink>
          </div>
          <dl className="detail-list">
            <div>
              <dt>Completion</dt>
              <dd>{me?.studentProfile ? `${me.studentProfile.completionPercentage}%` : "—"}</dd>
            </div>
            <div>
              <dt>Resume</dt>
              <dd>{me?.studentProfile?.resumeUploaded ? "Uploaded" : "Not uploaded"}</dd>
            </div>
          </dl>
          <div className="row wrap" style={{ marginTop: 12 }}>
            <Link href="/student/profile" className="btn btn-secondary btn-sm">
              <Icon name="file" size={14} /> Manage resume
            </Link>
          </div>
        </section>

        <section className="card card-pad">
          <div className="section-heading">
            <div>
              <h2>Notifications</h2>
              <p>Recent activity on your account.</p>
            </div>
            <InlineLink href="/dashboard/notifications">View all</InlineLink>
          </div>
          {notifications.data && notifications.data.items.length === 0 ? (
            <EmptyState icon="bell" title="No notifications yet" description="Status changes, interview invites and offers will appear here." />
          ) : (
            <ul className="stack" style={{ gap: 10, listStyle: "none", padding: 0, margin: 0 }}>
              {notifications.data?.items.map((notification) => (
                <li key={notification.notificationId} className="list-row">
                  <span className="list-row-main">
                    <strong>{notification.title}</strong>
                    <small>{notification.message}</small>
                  </span>
                  <span className="muted" style={{ fontSize: 11, whiteSpace: "nowrap" }}>{relativeTime(notification.createdAt)}</span>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </div>
  );
}
