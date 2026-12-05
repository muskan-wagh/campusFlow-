#!/usr/bin/env bash
# CampusFlow local API integration check (in-memory backend, dev tokens).
set -u
API="http://localhost:4000/v1"
STUDENT="Authorization: Bearer local-student"
TPO="Authorization: Bearer local-tpo"
RECRUITER="Authorization: Bearer local-recruiter"
JSON="Content-Type: application/json"
PASS=0; FAIL=0
step() { printf '\n== %s\n' "$1"; }
ok()   { PASS=$((PASS+1)); printf '  PASS %s\n' "$1"; }
bad()  { FAIL=$((FAIL+1)); printf '  FAIL %s\n' "$1"; }
expect_status() { # expected, actual, label
  if [ "$1" = "$2" ]; then ok "$3 (HTTP $2)"; else bad "$3 (expected $1, got $2)"; fi
}
code() { tail -n1 <<<"$1"; }
body() { sed '$d' <<<"$1"; }
call() { # method path auth [body] [extra-header]
  local m=$1 p=$2 a=$3 b=${4:-} x=${5:-}
  if [ -n "$b" ]; then curl -sS -o /tmp/cf_body -w '%{http_code}' -X "$m" "$API$p" -H "$a" -H "$JSON" ${x:+-H "$x"} -d "$b"
  else curl -sS -o /tmp/cf_body -w '%{http_code}' -X "$m" "$API$p" -H "$a" ${x:+-H "$x"}; fi
}
jget() { node -e "const fs=require('fs');const d=JSON.parse(fs.readFileSync('/tmp/cf_body','utf8'));const p='$1'.split('.');let v=d;for(const k of p)v=v?.[k];if(v===undefined)process.exit(1);process.stdout.write(typeof v==='string'?v:JSON.stringify(v))" 2>/dev/null; }
expect_field() { # path expected label
  local got; got=$(jget "$1")
  if [ "$got" = "$2" ]; then ok "$3 ($1=$2)"; else bad "$3 (expected $1=$2, got ${got:-<missing>})"; fi
}

step "health & auth"
S=$(curl -sS -o /tmp/cf_body -w '%{http_code}' "$API/health"); expect_status 200 "$S" "GET /health"
S=$(curl -sS -o /tmp/cf_body -w '%{http_code}' "$API/me"); expect_status 401 "$S" "GET /me without token"
S=$(call GET /me "$STUDENT"); expect_status 200 "$S" "GET /me as student"; expect_field user.role STUDENT "student role"

step "student profile"
S=$(call PUT /students/me/profile "$STUDENT" '{"fullName":"Sam Student","phone":"+919999999999","department":"CSE","graduationYear":2027,"cgpa":8.2,"skills":["TypeScript","Node"]}'); expect_status 200 "$S" "PUT profile"
S=$(call PUT /students/me/profile "$STUDENT" '{"cgpa":11}'); expect_status 400 "$S" "PUT profile rejects cgpa 11"
S=$(call GET /students/me/profile/completion "$STUDENT"); expect_status 200 "$S" "GET completion"

step "resume upload (real local object storage) + download + authorization"
S=$(call POST /files/resume/upload-url "$STUDENT" '{"fileName":"resume.pdf","contentType":"application/pdf","sizeBytes":1024}'); expect_status 200 "$S" "POST resume upload-url"
UP=$(jget uploadUrl); FID=$(jget fileId)
S=$(call POST /files/resume/upload-url "$STUDENT" '{"fileName":"resume.exe","contentType":"application/x-msdownload","sizeBytes":1024}'); expect_status 400 "$S" "reject .exe resume"
head -c 1024 /dev/urandom > /tmp/cf_resume.pdf
S=$(curl -sS -o /dev/null -w '%{http_code}' -X PUT "$UP" -H "Content-Type: application/pdf" --data-binary @/tmp/cf_resume.pdf); expect_status 200 "$S" "PUT bytes to presigned URL"
S=$(call POST /files/resume/complete "$STUDENT" "{\"fileId\":\"$FID\"}"); expect_status 200 "$S" "POST resume complete"
S=$(call GET /students/me/profile/completion "$STUDENT"); expect_status 200 "$S" "GET completion after resume"; expect_field completionPercentage 100 "profile complete"
S=$(call GET "/files/$FID/download-url" "$STUDENT"); expect_status 200 "$S" "owner download-url"
DL=$(jget downloadUrl)
S=$(curl -sS -o /tmp/cf_downloaded.pdf -w '%{http_code}' "$DL"); expect_status 200 "$S" "GET presigned download"
cmp -s /tmp/cf_resume.pdf /tmp/cf_downloaded.pdf && ok "downloaded bytes match upload" || bad "downloaded bytes differ"
S=$(call GET "/files/$FID/download-url" "Authorization: Bearer local:STUDENT:student2@campusflow.local"); expect_status 403 "$S" "other student denied"
S=$(call GET "/files/$FID/download-url" "$RECRUITER"); expect_status 403 "$S" "unassigned recruiter denied"

step "TPO: company, recruiter, drive"
S=$(call POST /companies "$TPO" '{"name":"Acme Corp","industry":"Software","location":"Bengaluru"}'); expect_status 201 "$S" "POST company"; CID=$(jget companyId)
S=$(call POST /companies "$TPO" '{"name":"Acme Corp"}'); expect_status 409 "$S" "duplicate company rejected"
S=$(call POST /companies "$STUDENT" '{"name":"Nope"}'); expect_status 403 "$S" "student cannot create company"
S=$(call GET /companies "$STUDENT"); expect_status 200 "$S" "student can list companies"
S=$(call POST /recruiters "$TPO" '{"email":"recruiter@campusflow.local","fullName":"Rita Recruiter","companyId":"'"$CID"'"}'); expect_status 201 "$S" "POST recruiter"; RID=$(jget recruiterId)
S=$(call GET /recruiters/me "$RECRUITER"); expect_status 200 "$S" "recruiter me"; expect_field recruiter.recruiterId "$RID" "linked recruiter"
DEADLINE=$(date -u -d '+30 days' +%Y-%m-%dT%H:%M:%S.000Z)
S=$(call POST /drives "$TPO" '{"companyId":"'"$CID"'","title":"SDE Intern","description":"Build products","jobLocation":"Bengaluru","employmentType":"Internship","applicationDeadline":"'"$DEADLINE"'","eligibility":{"minCgpa":7,"allowedDepartments":["CSE"]}}'); expect_status 201 "$S" "POST drive"; DID=$(jget driveId)
S=$(call POST "/drives/$DID/assign-recruiter" "$TPO" '{"recruiterId":"'"$RID"'"}'); expect_status 200 "$S" "assign recruiter"
S=$(call POST "/drives/$DID/publish" "$TPO"); expect_status 200 "$S" "publish drive"; expect_field status PUBLISHED "drive published"

step "student discovery & application"
S=$(call GET "/drives?eligibleOnly=true" "$STUDENT"); expect_status 200 "$S" "list eligible drives"
S=$(call GET "/drives/$DID" "$STUDENT"); expect_status 200 "$S" "drive detail"; expect_field isEligible true "eligible"
S=$(call POST "/drives/$DID/eligibility-check" "$STUDENT"); expect_status 200 "$S" "eligibility check"
S=$(call POST "/drives/$DID/applications" "$STUDENT" '{"coverNote":"Hire me"}' "Idempotency-Key: integ-apply-0001"); expect_status 201 "$S" "apply to drive"; AID=$(jget applicationId)
S=$(call POST "/drives/$DID/applications" "$STUDENT" '{"coverNote":"Hire me"}' "Idempotency-Key: integ-apply-0001"); expect_status 201 "$S" "idempotent retry"
expect_field applicationId "$AID" "same application on retry"
S=$(call POST "/drives/$DID/applications" "$STUDENT" '{}' "Idempotency-Key: integ-apply-0002"); expect_status 409 "$S" "duplicate apply blocked"
S=$(call GET /students/me/applications "$STUDENT"); expect_status 200 "$S" "my applications"

step "recruiter review & status transitions"
S=$(call GET "/drives/$DID/applications?minCgpa=8" "$RECRUITER"); expect_status 200 "$S" "recruiter applicant list"
S=$(call POST "/applications/$AID/review" "$RECRUITER" '{"note":"Looks good"}'); expect_status 200 "$S" "start review"; expect_field status UNDER_REVIEW "under review"
S=$(call POST "/applications/$AID/shortlist" "$RECRUITER"); expect_status 200 "$S" "shortlist"; expect_field status SHORTLISTED "shortlisted"
S=$(call PATCH "/applications/$AID/status" "$RECRUITER" '{"status":"APPLIED"}'); expect_status 409 "$S" "invalid transition rejected"
S=$(call POST "/applications/$AID/shortlist" "$STUDENT"); expect_status 403 "$S" "student cannot shortlist"
S=$(call GET "/applications/$AID" "Authorization: Bearer local:STUDENT:student2@campusflow.local"); expect_status 403 "$S" "other student denied application"

step "interviews & offers"
SCHED=$(date -u -d '+2 days' +%Y-%m-%dT%H:%M:%S.000Z)
S=$(call POST "/applications/$AID/interviews" "$RECRUITER" '{"roundType":"Technical","scheduledAt":"'"$SCHED"'","meetingLink":"https://meet.example.com/abc"}'); expect_status 201 "$S" "schedule interview"; ROUND=$(jget roundId)
S=$(call GET /students/me/interviews "$STUDENT"); expect_status 200 "$S" "student interviews"
S=$(call PATCH "/interviews/$ROUND" "$RECRUITER" '{"status":"COMPLETED","rating":4,"feedbackNotes":"Strong","outcome":"SELECTED"}'); expect_status 200 "$S" "interview outcome selected"
S=$(call POST "/applications/$AID/offer" "$RECRUITER" '{"title":"SDE Intern","ctc":"12 LPA"}'); expect_status 201 "$S" "issue offer"; OID=$(jget offerId)
S=$(call GET /students/me/offers "$STUDENT"); expect_status 200 "$S" "student offers"
S=$(call PATCH "/offers/$OID/status" "$STUDENT" '{"status":"ACCEPTED"}'); expect_status 200 "$S" "student accepts offer"
S=$(call PATCH "/offers/$OID/status" "Authorization: Bearer local:STUDENT:student2@campusflow.local" '{"status":"DECLINED"}'); expect_status 403 "$S" "other student cannot respond"

step "notifications & analytics"
S=$(call GET /notifications "$STUDENT"); expect_status 200 "$S" "student notifications"
S=$(call GET /notifications/unread-count "$STUDENT"); expect_status 200 "$S" "unread count"
S=$(call POST /notifications/read-all "$STUDENT"); expect_status 200 "$S" "mark all read"
S=$(call GET /admin/analytics/overview "$TPO"); expect_status 200 "$S" "TPO analytics"
expect_field totals.applications 1 "one application"
expect_field totals.offers 1 "one offer"
S=$(call GET /admin/analytics/overview "$STUDENT"); expect_status 403 "$S" "student cannot see analytics"
S=$(call GET "/admin/audit-events?limit=100" "$TPO"); expect_status 200 "$S" "audit events"
S=$(call GET /admin/users "$TPO"); expect_status 200 "$S" "admin users"

step "payments (unconfigured in local mode)"
S=$(call POST /payments/orders "$STUDENT" '{"purpose":"WORKSHOP_FEE"}')
if [ "$S" = "503" ] || [ "$S" = "201" ]; then ok "payment order returns $S (503 = keys absent, 201 = configured)"; else bad "unexpected payment status $S"; fi
S=$(call GET /payments/me "$STUDENT"); expect_status 200 "$S" "payment list still usable"
S=$(call GET /students/me/applications "$STUDENT"); expect_status 200 "$S" "applications unaffected by payment"

printf '\n==============================\nPASS=%d FAIL=%d\n' "$PASS" "$FAIL"
[ "$FAIL" -eq 0 ]
