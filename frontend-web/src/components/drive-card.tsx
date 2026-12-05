import Link from "next/link";
import type { DriveView } from "@/lib/api";
import { daysUntil, formatDate, formatStatus, initials, pluralize } from "@/lib/format";
import { Icon } from "./icon";
import { StatusBadge } from "./status-badge";

export function DriveCard({
  drive,
  href,
  showStatus = false,
  actionLabel = "View drive",
}: {
  drive: DriveView;
  href: string;
  showStatus?: boolean;
  actionLabel?: string;
}) {
  const days = daysUntil(drive.applicationDeadline);
  const closingSoon = days !== null && days >= 0 && days <= 3;

  return (
    <article className="drive-card">
      <span className="logo-tile" aria-hidden="true">
        {initials(drive.companyName, "C")}
      </span>
      <div className="drive-card-body">
        <div className="drive-card-head">
          <h3>
            <Link href={href}>{drive.title}</Link>
          </h3>
          {showStatus ? <StatusBadge kind="drive" status={drive.status} /> : null}
          {!showStatus && drive.hasApplied ? (
            <StatusBadge kind="application" status="APPLIED" label="Applied" />
          ) : null}
          {!showStatus && !drive.hasApplied && drive.isEligible === true ? (
            <span className="badge badge-emerald">
              <span className="badge-dot" aria-hidden="true" /> Eligible
            </span>
          ) : null}
          {!showStatus && !drive.hasApplied && drive.isEligible === false ? (
            <span className="badge badge-amber">
              <span className="badge-dot" aria-hidden="true" /> Review requirements
            </span>
          ) : null}
        </div>
        <p className="drive-card-sub">
          {drive.companyName}
          {drive.jobLocation ? ` · ${drive.jobLocation}` : ""}
          {drive.employmentType ? ` · ${formatStatus(drive.employmentType)}` : ""}
        </p>
        <div className="drive-meta">
          <span>
            <Icon name="calendar" size={13} /> Apply by {formatDate(drive.applicationDeadline)}
          </span>
          {drive.driveDate ? (
            <span>
              <Icon name="clock" size={13} /> Drive {formatDate(drive.driveDate)}
            </span>
          ) : null}
          {drive.applicationCount !== undefined ? (
            <span>
              <Icon name="users" size={13} /> {pluralize(drive.applicationCount, "applicant")}
            </span>
          ) : null}
        </div>
      </div>
      <div className="drive-card-side">
        <span className={`drive-deadline${closingSoon ? " text-rose" : ""}`}>
          {days === null
            ? "Deadline unavailable"
            : days < 0
              ? "Applications closed"
              : days === 0
                ? "Closes today"
                : `${days} day${days === 1 ? "" : "s"} left`}
          <small>{formatDate(drive.applicationDeadline)}</small>
        </span>
        <Link className="btn btn-secondary btn-sm" href={href}>
          {actionLabel} <Icon name="chevron-right" size={14} />
        </Link>
      </div>
    </article>
  );
}
