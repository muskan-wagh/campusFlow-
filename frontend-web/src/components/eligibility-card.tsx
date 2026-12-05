import type { EligibilityCriteria, EligibilityReason } from "@/lib/api";
import { eligibilitySummary } from "@/lib/format";
import { Icon } from "./icon";

export function EligibilityCard({
  eligible,
  reasons = [],
  criteria,
  hasApplied,
}: {
  eligible: boolean;
  reasons?: EligibilityReason[];
  criteria?: EligibilityCriteria;
  hasApplied?: boolean;
}) {
  return (
    <section className={`eligibility-card ${eligible ? "eligibility-ok" : "eligibility-blocked"}`} aria-labelledby="eligibility-title">
      <div className="eligibility-head">
        <span className="eligibility-icon">
          <Icon name={eligible ? "check" : "alert"} size={20} />
        </span>
        <div>
          <h2 id="eligibility-title">{eligible ? "You meet the eligibility criteria" : "Eligibility requirements not met"}</h2>
          <p>
            {hasApplied
              ? "An application already exists for this drive."
              : eligible
                ? "Review the details and submit your application before the deadline."
                : "Resolve the items below, then try again."}
          </p>
        </div>
      </div>

      {reasons.length > 0 ? (
        <ul className="eligibility-reasons" aria-label="Eligibility issues">
          {reasons.map((reason, index) => (
            <li key={`${reason.code}-${index}`}>
              <Icon name="x" size={15} />
              <span>{reason.message}</span>
            </li>
          ))}
        </ul>
      ) : null}

      {criteria ? (
        <div className="eligibility-criteria">
          <p className="mini-label">Criteria</p>
          <p>{eligibilitySummary(criteria)}</p>
          {criteria.notes ? <p className="eligibility-note">{criteria.notes}</p> : null}
        </div>
      ) : null}
    </section>
  );
}
