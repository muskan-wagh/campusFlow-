# Task 7.2 — Selection & offer workflow

**Phase:** 6 — Interviews & offers  
**Depends on:** Tasks 6.2, 3.2  
**Blocks:** Tasks 7.3, 7.4

## Goal / business purpose
Complete hiring outcome with secure offer-letter access.

## User experience impact
- Selected student can access authorized offer letter.
- Recruiter/TPO can issue offers.

## Prerequisites / setup
- S3 private bucket and file metadata pattern.

## Step-by-step implementation
1. Offer schema: offerId, applicationId, studentId, driveId, status, issuedAt, fileId.
2. Endpoints:
   - `POST /v1/applications/{id}/offer` (mark selected/offered as per flow)
   - `POST /v1/offers/{id}/upload-url`
   - `POST /v1/offers/{id}/complete`
   - `GET /v1/students/me/offers`
   - `GET /v1/offers/{id}`
3. Status transitions: `INTERVIEW_SCHEDULED/SELECTED -> OFFERED` following rules.
4. Offer file stored as private S3 object; download via authorized presigned URL.
5. Audit and notify on offer issued.

## DB design / access patterns
- `PK=APP#<appId> SK=OFFER`
- `GSI1PK=USER#<studentId> GSI1SK=OFFER#<createdAt>`
- FileMetadata kind=`OFFER`.

## AWS services / configuration
- S3 private, DynamoDB, Lambda.

## API endpoints
- Offer endpoints above + file download endpoint.

## Web implementation
- Recruiter issue/upload offer; student offers page.

## Mobile implementation
- Student offer list/download.

## Tests
- Integration: offer issued creates audit+notification.
- Integration: only owning student can download offer.
- Integration: unauthorized student/recruiter blocked.

## Security / RBAC checks
- Strict file access control.
- No public offer URLs.

## Observability
- Audit offer issued/download-url generated (metadata only).

## Documentation / task log updates
- API and security notes.

## Acceptance criteria
- Offer can be issued and securely accessed.

## Manual verification checklist
- [ ] Recruiter uploads offer.
- [ ] Student downloads own offer.
- [ ] Other student denied.

## Suggested git commit
```bash
git add .
git commit -m "feat: add secure offer issuance and access"
```
