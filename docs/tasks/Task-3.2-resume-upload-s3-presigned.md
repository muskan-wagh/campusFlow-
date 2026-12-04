# Task 3.2 — Resume upload (S3 presigned, private)

**Phase:** 2 — Student profile & file management  
**Depends on:** Task 3.1  
**Blocks:** Tasks 3.3, 3.4, 6.3, 8.2

## Goal / business purpose
Allow students to upload/manage resumes securely. Recruiters/TPO need controlled access to authorized resumes.

## User experience impact
- Student uploads resume and sees current file.
- Only authorized users can download.

## Prerequisites / setup
- S3 bucket from Task 1.4.
- File size/type rules decided (e.g., PDF/DOCX, max 5MB).

## Step-by-step implementation
1. **Presign upload**
   - `POST /v1/files/resume/upload-url` validates file metadata and returns presigned PUT URL + fileId/key.
2. **Complete upload**
   - `POST /v1/files/resume/complete` verifies object exists (headObject) and stores FileMetadata; updates StudentProfile.resumeFileId.
3. **Presign download**
   - `GET /v1/files/{fileId}/download-url` checks authorization (owner student, assigned recruiter, or TPO as allowed).
4. **Replace resume**
   - New upload becomes active; keep old metadata for audit/history if desired.
5. **S3 config**
   - Private bucket, SSE encryption, CORS for browser PUT, content-type restrictions.

## DB design / access patterns
- FileMetadata: `PK=FILE#<fileId> SK=META` with ownerUserId, kind=`RESUME`, s3Key, mimeType, size, createdAt.
- StudentProfile stores active `resumeFileId`.
- Access by fileId; list by owner via GSI.

## AWS services / configuration
- S3 private bucket.
- Lambda IAM: `s3:PutObject`, `s3:GetObject`, `s3:HeadObject` limited to bucket prefix.
- API Gateway + Lambda.

## API endpoints
- `POST /v1/files/resume/upload-url`
- `POST /v1/files/resume/complete`
- `GET /v1/files/{fileId}/download-url`

## Web implementation
- File picker, upload progress, replace resume, download link/button.

## Mobile implementation
- Document picker + upload + open/download.

## Tests
- Unit: MIME/size validation.
- Integration: student gets presigned URL.
- Integration: unauthorized user cannot download another student's resume.
- Integration: assigned recruiter can download applicant resume.
- Manual: upload real PDF and download.

## Security / RBAC checks
- Never make bucket public.
- Presigned URLs short expiry.
- Download endpoint checks ownership/assignment/role before issuing URL.
- Do not expose raw S3 keys unnecessarily.

## Observability
- Log file upload completion and denied download attempts.

## Documentation / task log updates
- Document file constraints and CORS settings.

## Acceptance criteria
- Student can upload resume.
- Unauthorized download blocked.
- Authorized recruiter/TPO access works.

## Manual verification checklist
- [ ] Upload PDF succeeds.
- [ ] Student can re-download own resume.
- [ ] Other student cannot download.

## Suggested git commit
```bash
git add .
git commit -m "feat: add secure resume upload with presigned s3 urls"
```
