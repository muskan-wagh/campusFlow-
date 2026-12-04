# Task 3.4 — Mobile student profile & resume

**Phase:** 2 — Student profile & file management  
**Depends on:** Tasks 3.1, 3.2  
**Blocks:** Task 12.2

## Goal / business purpose
Let students manage profile and resume from the native mobile app.

## User experience impact
- Student can complete profile on phone and upload resume using native picker.

## Prerequisites / setup
- Mobile auth done.
- `expo-document-picker`, `expo-file-system` (or equivalent) installed.

## Step-by-step implementation
1. Profile screen with editable fields and save action.
2. Completion indicator.
3. Resume section: current file, upload/replace, view/download.
4. Use presigned URL flow (request URL from backend, upload directly to S3).
5. Cache profile locally for offline viewing (basic; full offline in Phase 10).
6. Handle offline gracefully (view cached, queue not required for profile unless added).

## DB design / access patterns
- Server: StudentProfile/FileMetadata.
- Local SQLite (later formalized): cache profile snapshot.

## AWS services / configuration
- S3 presigned URLs.
- API Gateway endpoints.

## API endpoints
- Profile + file endpoints from Tasks 3.1/3.2.

## Web implementation
- None.

## Mobile implementation
- Native form UX, keyboard-safe layouts.
- Document picker and upload progress.

## Tests
- Manual: edit profile, upload resume on emulator/device.
- Unit: API client/profile mapper.

## Security / RBAC checks
- Only authenticated student.
- No direct S3 credentials in app.

## Observability
- Client-side error messages and debug logs (dev only).

## Documentation / task log updates
- Mobile test notes.

## Acceptance criteria
- Profile edit works on mobile.
- Resume upload works on mobile.
- Data matches web/backend.

## Manual verification checklist
- [ ] Edit profile on mobile, verify on web.
- [ ] Upload resume on mobile, verify downloadable.

## Suggested git commit
```bash
git add .
git commit -m "feat(mobile): add student profile and resume upload"
```
