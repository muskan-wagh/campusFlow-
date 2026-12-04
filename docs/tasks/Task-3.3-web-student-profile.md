# Task 3.3 — Web student profile pages

**Phase:** 2 — Student profile & file management  
**Depends on:** Tasks 3.1, 3.2  
**Blocks:** Task 5.4

## Goal / business purpose
Give students a clear web UI to complete their profile and resume so they can apply to drives.

## User experience impact
- Student sees profile completion, missing fields, and resume status.
- Forms are accessible and mobile-responsive.

## Prerequisites / setup
- Profile and file APIs available.

## Step-by-step implementation
1. Build student profile page (`/student/profile`).
2. Sections: personal, academic, skills, resume.
3. Use reusable form components and validation messages.
4. Show profile completion progress bar/status.
5. Resume upload UI with progress/success/error.
6. Empty/loading/skeleton states.
7. Confirm before replacing resume (optional).

## DB design / access patterns
- Read/update via profile APIs; no direct DB.

## AWS services / configuration
- S3 presigned upload from browser.

## API endpoints
- `GET/PUT /v1/students/me/profile`
- `GET /v1/students/me/profile/completion`
- `POST /v1/files/resume/upload-url`
- `POST /v1/files/resume/complete`
- `GET /v1/files/{fileId}/download-url`

## Web implementation
- Next.js route under student layout.
- Client-side + server-side validation feedback.
- Responsive layout for desktop/tablet/mobile browser.

## Mobile implementation
- None (mobile in Task 3.4).

## Tests
- Component tests for form validation/render.
- E2E smoke: edit profile and save.
- Manual: resume upload.

## Security / RBAC checks
- Page protected for STUDENT role.
- Handle 401/403.

## Observability
- UI error capture/log (no sensitive data).

## Documentation / task log updates
- Add screenshot notes/manual test steps.

## Acceptance criteria
- Student can view/edit profile.
- Completion status visible.
- Resume upload/download works.

## Manual verification checklist
- [ ] Save profile and refresh.
- [ ] Upload resume and see filename/status.
- [ ] Validation errors are clear.

## Suggested git commit
```bash
git add .
git commit -m "feat(web): add student profile and resume management ui"
```
