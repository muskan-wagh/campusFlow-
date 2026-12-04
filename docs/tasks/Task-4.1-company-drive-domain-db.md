# Task 4.1 — Company, drive domain & DB patterns

**Phase:** 3 — Placement drives, companies, recruiter assignment  
**Depends on:** Task 1.3  
**Blocks:** Tasks 4.2-4.4, 5.1

## Goal / business purpose
Model the core placement-drive business objects so TPO can publish real opportunities.

## User experience impact
- Enables TPO to create drives students can discover.
- Supports recruiter assignment and eligibility rules.

## Prerequisites / setup
- Data model baseline.

## Step-by-step implementation
1. Define schemas:
   - Company: name, description, website, location.
   - PlacementDrive: companyId, title, description, jobType, location, salary/package, deadline, status, eligibility, createdBy.
   - EligibilityCriteria: branches, minCGPA, graduationYears, requiredSkills (optional).
   - RecruiterAssignment: driveId, recruiterUserId, companyId.
2. Drive statuses: `DRAFT`, `PUBLISHED`, `CLOSED`, `ARCHIVED`.
3. Validation: deadline, required fields, eligibility ranges.
4. Key patterns:
   - Drive by id.
   - Published drives list by date.
   - Drives by recruiter assignment.
   - Company by id/list.

## DB design / access patterns
- `PK=COMPANY#<id> SK=PROFILE`
- `PK=DRIVE#<id> SK=PROFILE` + GSI for status/date
- `PK=DRIVE#<id> SK=RECRUITER#<recruiterId>`
- `PK=USER#<recruiterId> SK=DRIVE#<driveId>` (assignment lookup)
- Audit events on drive mutations.

## AWS services / configuration
- DynamoDB single table.

## API endpoints
- Defined in Task 4.2.

## Web implementation
- Types/forms align to schema.

## Mobile implementation
- Read models for drive cards/details.

## Tests
- Unit: schema validation.
- Unit: key builders.

## Security / RBAC checks
- Only TPO creates/publishes/archives drives.
- Recruiter only assigned drives.

## Observability
- Audit on drive lifecycle changes.

## Documentation / task log updates
- Update data-model docs.

## Acceptance criteria
- Schemas and keys support all drive workflows.

## Manual verification checklist
- [ ] Drive schema covers PRD fields.
- [ ] Assignment supports recruiter-to-drive lookup.

## Suggested git commit
```bash
git add .
git commit -m "feat: define drive company and recruiter assignment domain"
```
