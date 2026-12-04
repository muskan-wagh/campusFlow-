# Task 3.1 — Student profile domain/API

**Phase:** 2 — Student profile & file management  
**Depends on:** Task 2.2  
**Blocks:** Tasks 3.2-3.4, 5.2

## Goal / business purpose
Allow students to maintain accurate academic/personal data used for eligibility checks and recruiter review.

## User experience impact
- Student can complete profile, see completion status, and understand missing fields before applying.

## Prerequisites / setup
- Auth working.
- Shared validation package ready.

## Step-by-step implementation
1. Define profile schema:
   - personal: name, phone, email (read-only from auth where appropriate)
   - academic: department/branch, graduationYear, CGPA/percentage
   - skills: string array
   - resumeFileId (reference)
   - profileCompletionPercent
2. Implement validation rules (CGPA range, grad year, required fields).
3. Implement endpoints:
   - `GET /v1/students/me/profile`
   - `PUT /v1/students/me/profile`
   - `GET /v1/students/me/profile/completion`
4. Compute completion server-side (source of truth).
5. Add audit event for profile updates (optional but useful) or standard update log.

## DB design / access patterns
- Item: `PK=USER#<studentId> SK=STUDENT_PROFILE`
- Update by userId (ownership = token userId).
- No cross-student access except TPO/recruiter authorized views (later).

## AWS services / configuration
- Lambda + API Gateway + DynamoDB.

## API endpoints
- `GET /v1/students/me/profile`
- `PUT /v1/students/me/profile`
- `GET /v1/students/me/profile/completion`

## Web implementation
- Profile form sections with save states and validation messages.

## Mobile implementation
- Same fields and validation; native-friendly form UX.

## Tests
- Unit: validation and completion calculation.
- Integration: student can update own profile.
- Integration: student cannot update another student's profile.
- Integration: recruiter cannot use student profile update endpoint.

## Security / RBAC checks
- Role: STUDENT for write endpoints.
- Ownership implicit by `/me`.

## Observability
- Log profile update action (no sensitive over-logging).

## Documentation / task log updates
- API docs for profile endpoints.

## Acceptance criteria
- Profile CRUD (get/update) works.
- Completion % accurate.
- Invalid data rejected with field errors.

## Manual verification checklist
- [ ] Student edits profile and reload sees saved data.
- [ ] Missing fields reduce completion %.
- [ ] Unauthorized role blocked.

## Suggested git commit
```bash
git add .
git commit -m "feat: add student profile api and validation"
```
