// Generates a complete, self-contained Postman v2.1 collection for every
// CampusFlow production (Cognito-authenticated) endpoint.
// Usage: node scripts/build-postman.mjs
import { writeFileSync } from "node:fs";

const tokenForRole = {
  STUDENT: "{{studentToken}}",
  TPO: "{{tpoToken}}",
  RECRUITER: "{{recruiterToken}}",
};
const jsonHeader = { key: "Content-Type", value: "application/json" };

function req({ name, method, url, headers = [], body, sample, auth = true, noBody, role = "STUDENT" }) {
  const ah = auth ? [{ key: "Authorization", value: "Bearer " + (tokenForRole[role] || "{{token}}") }] : [];
  const r = { name, request: { method, header: [...ah, ...headers], url } };
  if (body !== undefined) r.request.body = { mode: "raw", raw: JSON.stringify(body, null, 2) };
  if (!noBody && (method === "POST" || method === "PUT" || method === "PATCH")) {
    // Ensure content-type for bodied requests.
    if (!r.request.header.some((h) => h.key.toLowerCase() === "content-type")) r.request.header.push(jsonHeader);
  }
  if (sample) {
    r.response = [{
      name: "Sample response",
      originalRequest: { method, url },
      status: sample.status,
      code: sample.code ?? 200,
      header: [{ key: "Content-Type", value: "application/json" }],
      body: JSON.stringify(sample.body, null, 2),
      _postman_previewlanguage: "json",
    }];
  }
  return r;
}

const B = "{{baseUrl}}";

// Collection-level variables make the collection importable by URL without
// requiring a separately imported environment. Fill the token/ID values for
// your run (locally or via an environment file).
const variables = [
  { key: "baseUrl", value: "http://localhost:4000/v1" },
  { key: "token", value: "", description: "Cognito access token (fallback)" },
  { key: "studentToken", value: "", description: "Cognito access token for a STUDENT user" },
  { key: "tpoToken", value: "", description: "Cognito access token for a TPO user" },
  { key: "recruiterToken", value: "", description: "Cognito access token for a RECRUITER user" },
  { key: "companyId", value: "" },
  { key: "recruiterId", value: "" },
  { key: "driveId", value: "" },
  { key: "applicationId", value: "" },
  { key: "roundId", value: "" },
  { key: "offerId", value: "" },
  { key: "notificationId", value: "" },
  { key: "fileId", value: "" },
  { key: "userId", value: "" },
  { key: "paymentId", value: "" },
  { key: "idempotencyKey", value: "postman-key-0001" },
];

const collection = {
  info: {
    name: "CampusFlow API — Complete (All Endpoints)",
    description:
      "Auto-generated complete collection for CampusFlow (Option A Campus Placement Tracker SaaS).\n" +
      "Production auth only: all protected requests use a real Cognito access token.\n" +
      "Set `baseUrl` (deployed: https://<api-id>.execute-api.ap-southeast-2.amazonaws.com/dev/v1) " +
      "and one of `studentToken`/`tpoToken`/`recruiterToken` before running. " +
      "Roles: STUDENT, TPO, RECRUITER. See docs/postman/MANUAL-TESTING-GUIDE.md.",
    schema: "https://schema.getpostman.com/json/collection/v2.1.0/collection.json",
  },
  variable: variables,
  item: [
    // ---------------- System ----------------
    {
      name: "System",
      item: [
        req({ name: "Health", method: "GET", url: `${B}/health`, auth: false, sample: { status: "ok", body: { status: "ok", service: "campusflow-api", stage: "dev", timestamp: "2026-12-06T00:00:00.000Z", requestId: "req" } } }),
        req({ name: "Me", method: "GET", url: `${B}/me`, sample: { body: { user: { userId: "u1", email: "s@example.edu", role: "STUDENT", status: "ACTIVE" }, studentProfile: { profileExists: true, completionPercentage: 86, resumeUploaded: true } } } }),
        req({ name: "Update me", method: "PATCH", url: `${B}/me`, body: { name: "Sam Student", phone: "+919999999999" }, sample: { body: { user: { userId: "u1", name: "Sam Student", phone: "+919999999999" } } } }),
      ],
    },
    // ---------------- Student profile & files ----------------
    {
      name: "Student profile & files",
      item: [
        req({ name: "Get my profile", method: "GET", url: `${B}/students/me/profile`, sample: { body: { userId: "u1", fullName: "Sam Student", phone: "+919999999999", email: "s@example.edu", department: "CSE", graduationYear: 2026, cgpa: 8.5, skills: ["TypeScript"], completionPercentage: 100 } } }),
        req({ name: "Update my profile", method: "PUT", url: `${B}/students/me/profile`, body: { fullName: "Sam Student", phone: "+919999999999", department: "CSE", graduationYear: 2026, cgpa: 8.5, skills: ["TypeScript", "React"] }, sample: { body: { userId: "u1", fullName: "Sam Student", completionPercentage: 100 } } }),
        req({ name: "Profile completion", method: "GET", url: `${B}/students/me/profile/completion`, sample: { body: { userId: "u1", completionPercentage: 100, missingFields: [] } } }),
        req({ name: "Resume upload-url", method: "POST", url: `${B}/files/resume/upload-url`, body: { fileName: "resume.pdf", contentType: "application/pdf", sizeBytes: 1024 }, sample: { body: { fileId: "f1", uploadUrl: "https://...presigned...", method: "PUT", expiresInSeconds: 300, requiredHeaders: { "Content-Type": "application/pdf" }, maxSizeBytes: 5242880, allowedContentTypes: ["application/pdf", "image/jpeg", "image/png"] } } }),
        req({ name: "Resume complete", method: "POST", url: `${B}/files/resume/complete`, body: { fileId: "{{fileId}}" }, sample: { body: { file: { fileId: "f1", uploadStatus: "UPLOADED" }, profileResumeFileId: "f1" } } }),
        req({ name: "File download-url", method: "GET", url: `${B}/files/{{fileId}}/download-url`, sample: { body: { downloadUrl: "https://...presigned...", expiresInSeconds: 300 } } }),
      ],
    },
    // ---------------- Companies ----------------
    {
      name: "Companies",
      item: [
        req({ name: "List companies", method: "GET", url: `${B}/companies?limit=20&q=acme`, sample: { body: { items: [{ companyId: "c1", name: "Acme", industry: "Software", location: "Bengaluru", active: true }], nextCursor: undefined } } }),
        req({ name: "Create company (TPO)", method: "POST", url: `${B}/companies`, role: "TPO", body: { name: "Acme Corp", industry: "Software", location: "Bengaluru", website: "https://acme.example" }, sample: { status: "Created", code: 201, body: { companyId: "c1", name: "Acme Corp", active: true } } }),
        req({ name: "Get company", method: "GET", url: `${B}/companies/{{companyId}}`, sample: { body: { companyId: "c1", name: "Acme Corp", active: true } } }),
        req({ name: "Update company (TPO)", method: "PATCH", url: `${B}/companies/{{companyId}}`, role: "TPO", body: { industry: "Fintech", active: true }, sample: { body: { companyId: "c1", industry: "Fintech" } } }),
        req({ name: "Delete company (TPO, soft)", method: "DELETE", url: `${B}/companies/{{companyId}}`, role: "TPO", sample: { body: { companyId: "c1", active: false } } }),
      ],
    },
    // ---------------- Recruiters ----------------
    {
      name: "Recruiters",
      item: [
        req({ name: "List recruiters (TPO)", method: "GET", url: `${B}/recruiters?limit=20`, role: "TPO", sample: { body: { items: [{ recruiterId: "r1", email: "recruiter@example.edu", fullName: "Rita", companyId: "c1", active: true }] } } }),
        req({ name: "Create recruiter (TPO)", method: "POST", url: `${B}/recruiters`, role: "TPO", body: { email: "recruiter@example.edu", fullName: "Rita Recruiter", companyId: "{{companyId}}", designation: "Hiring Manager" }, sample: { status: "Created", code: 201, body: { recruiterId: "r1", email: "recruiter@example.edu" } } }),
        req({ name: "Update recruiter (TPO)", method: "PATCH", url: `${B}/recruiters/{{recruiterId}}`, role: "TPO", body: { active: true, fullName: "Rita R" }, sample: { body: { recruiterId: "r1", active: true } } }),
        req({ name: "My recruiter profile", method: "GET", url: `${B}/recruiters/me`, role: "RECRUITER", sample: { body: { recruiter: { recruiterId: "r1", email: "recruiter@example.edu" } } } }),
        req({ name: "My assigned drives", method: "GET", url: `${B}/recruiters/me/drives?limit=20`, role: "RECRUITER", sample: { body: { items: [{ driveId: "d1", title: "SDE Intern" }] } } }),
      ],
    },
    // ---------------- Drives ----------------
    {
      name: "Drives",
      item: [
        req({ name: "List drives", method: "GET", url: `${B}/drives?status=PUBLISHED&limit=20&q=intern`, sample: { body: { items: [{ driveId: "d1", title: "SDE Intern", status: "PUBLISHED", applicationCount: 10, isEligible: true, hasApplied: false }] } } }),
        req({ name: "Create drive (TPO)", method: "POST", url: `${B}/drives`, role: "TPO", body: { companyId: "{{companyId}}", title: "SDE Intern", description: "Build products", applicationDeadline: "2026-12-30T00:00:00.000Z", eligibility: { minCgpa: 7, allowedDepartments: ["CSE", "IT"], allowedGraduationYears: [2026, 2027], requireResume: false } }, sample: { status: "Created", code: 201, body: { driveId: "d1", status: "DRAFT" } } }),
        req({ name: "Get drive", method: "GET", url: `${B}/drives/{{driveId}}`, sample: { body: { driveId: "d1", title: "SDE Intern", status: "PUBLISHED" } } }),
        req({ name: "Update drive (TPO)", method: "PATCH", url: `${B}/drives/{{driveId}}`, role: "TPO", body: { title: "SDE Intern 2026" }, sample: { body: { driveId: "d1", title: "SDE Intern 2026" } } }),
        req({ name: "Delete drive (TPO, archive)", method: "DELETE", url: `${B}/drives/{{driveId}}`, role: "TPO", sample: { body: { driveId: "d1", status: "ARCHIVED" } } }),
        req({ name: "Publish drive (TPO)", method: "POST", url: `${B}/drives/{{driveId}}/publish`, role: "TPO", sample: { body: { driveId: "d1", status: "PUBLISHED" } } }),
        req({ name: "Close drive (TPO)", method: "POST", url: `${B}/drives/{{driveId}}/close`, role: "TPO", sample: { body: { driveId: "d1", status: "CLOSED" } } }),
        req({ name: "Archive drive (TPO)", method: "POST", url: `${B}/drives/{{driveId}}/archive`, role: "TPO", sample: { body: { driveId: "d1", status: "ARCHIVED" } } }),
        req({ name: "Assign recruiter (TPO)", method: "POST", url: `${B}/drives/{{driveId}}/assign-recruiter`, role: "TPO", body: { recruiterId: "{{recruiterId}}" }, sample: { body: { driveId: "d1", recruiter: { recruiterId: "r1" } } } }),
        req({ name: "Eligibility check (Student)", method: "POST", url: `${B}/drives/{{driveId}}/eligibility-check`, sample: { body: { eligible: true, reasons: [] } } }),
      ],
    },
    // ---------------- Applications ----------------
    {
      name: "Applications",
      item: [
        req({ name: "Apply to drive (Student)", method: "POST", url: `${B}/drives/{{driveId}}/applications`, headers: [{ key: "Idempotency-Key", value: "{{idempotencyKey}}" }], body: { coverNote: "I am a great fit" }, sample: { status: "Created", code: 201, body: { applicationId: "a1", status: "APPLIED" } } }),
        req({ name: "Drive applications (TPO/Recruiter)", method: "GET", url: `${B}/drives/{{driveId}}/applications?limit=20&status=APPLIED&minCgpa=7`, role: "TPO", sample: { body: { items: [{ applicationId: "a1", studentName: "Sam", status: "APPLIED" }] } } }),
        req({ name: "My applications (Student)", method: "GET", url: `${B}/students/me/applications?limit=15&status=APPLIED`, sample: { body: { items: [{ applicationId: "a1", status: "APPLIED" }] } } }),
        req({ name: "Get application", method: "GET", url: `${B}/applications/{{applicationId}}`, sample: { body: { applicationId: "a1", status: "SHORTLISTED", allowedNextStatuses: ["INTERVIEW_SCHEDULED", "REJECTED"], timeline: [] } } }),
        req({ name: "Update status", method: "PATCH", url: `${B}/applications/{{applicationId}}/status`, role: "TPO", body: { status: "SHORTLISTED", note: "ok" }, sample: { body: { applicationId: "a1", status: "SHORTLISTED" } } }),
        req({ name: "Review", method: "POST", url: `${B}/applications/{{applicationId}}/review`, role: "RECRUITER", body: { note: "Reviewing" }, sample: { body: { status: "UNDER_REVIEW" } } }),
        req({ name: "Shortlist", method: "POST", url: `${B}/applications/{{applicationId}}/shortlist`, role: "RECRUITER", body: { note: "ok" }, sample: { body: { status: "SHORTLISTED" } } }),
        req({ name: "Reject", method: "POST", url: `${B}/applications/{{applicationId}}/reject`, role: "RECRUITER", body: { note: "not a fit" }, sample: { body: { status: "REJECTED" } } }),
        req({ name: "Select", method: "POST", url: `${B}/applications/{{applicationId}}/select`, role: "TPO", body: { note: "selected" }, sample: { body: { status: "SELECTED" } } }),
      ],
    },
    // ---------------- Interviews ----------------
    {
      name: "Interviews",
      item: [
        req({ name: "Schedule interview", method: "POST", url: `${B}/applications/{{applicationId}}/interviews`, role: "RECRUITER", body: { roundType: "Technical", scheduledAt: "2026-12-20T10:00:00.000Z", meetingLink: "https://meet.example.com/x" }, sample: { status: "Created", code: 201, body: { roundId: "r1", status: "SCHEDULED" } } }),
        req({ name: "List interviews (application)", method: "GET", url: `${B}/applications/{{applicationId}}/interviews`, role: "RECRUITER", sample: { body: { items: [{ roundId: "r1", roundType: "Technical", status: "SCHEDULED" }] } } }),
        req({ name: "My interviews (Student)", method: "GET", url: `${B}/students/me/interviews`, sample: { body: { items: [] } } }),
        req({ name: "Update interview", method: "PATCH", url: `${B}/interviews/{{roundId}}`, role: "RECRUITER", body: { status: "COMPLETED", rating: 4, feedbackNotes: "Strong", outcome: "SELECTED" }, sample: { body: { roundId: "r1", status: "COMPLETED", rating: 4 } } }),
      ],
    },
    // ---------------- Offers ----------------
    {
      name: "Offers",
      item: [
        req({ name: "Issue offer", method: "POST", url: `${B}/applications/{{applicationId}}/offer`, role: "TPO", body: { title: "SDE Intern", ctc: "12 LPA", currency: "INR" }, sample: { status: "Created", code: 201, body: { offerId: "o1", status: "ISSUED" } } }),
        req({ name: "My offers (Student)", method: "GET", url: `${B}/students/me/offers`, sample: { body: { items: [{ offerId: "o1", status: "ISSUED" }] } } }),
        req({ name: "Get offer", method: "GET", url: `${B}/offers/{{offerId}}`, sample: { body: { offerId: "o1", status: "ISSUED" } } }),
        req({ name: "Update offer status", method: "PATCH", url: `${B}/offers/{{offerId}}/status`, sample: { body: { offerId: "o1", status: "ACCEPTED" } } }),
        req({ name: "Offer letter upload-url", method: "POST", url: `${B}/offers/{{offerId}}/upload-url`, role: "TPO", body: { fileName: "offer.pdf", contentType: "application/pdf", sizeBytes: 1000 }, sample: { body: { fileId: "f1", uploadUrl: "https://...presigned..." } } }),
        req({ name: "Offer letter complete", method: "POST", url: `${B}/offers/{{offerId}}/complete`, role: "TPO", body: { fileId: "{{fileId}}" }, sample: { body: { offerId: "o1", offerFileId: "f1" } } }),
        req({ name: "Offer letter download-url", method: "GET", url: `${B}/offers/{{offerId}}/download-url`, sample: { body: { downloadUrl: "https://...presigned..." } } }),
      ],
    },
    // ---------------- Notifications ----------------
    {
      name: "Notifications",
      item: [
        req({ name: "List notifications", method: "GET", url: `${B}/notifications?limit=20`, sample: { body: { items: [{ notificationId: "n1", type: "APPLICATION_SHORTLISTED", read: false }] } } }),
        req({ name: "Unread count", method: "GET", url: `${B}/notifications/unread-count`, sample: { body: { unreadCount: 3 } } }),
        req({ name: "Mark read", method: "POST", url: `${B}/notifications/{{notificationId}}/read`, sample: { body: { markedRead: true } } }),
        req({ name: "Mark all read", method: "POST", url: `${B}/notifications/read-all`, sample: { body: { markedRead: 3 } } }),
      ],
    },
    // ---------------- Admin (TPO) ----------------
    {
      name: "Admin (TPO)",
      item: [
        req({ name: "Analytics overview", method: "GET", url: `${B}/admin/analytics/overview`, role: "TPO", sample: { body: { totals: { students: 201, applications: 1020, offers: 102, publishedDrives: 7, selectedStudents: 101, placedStudents: 51, placementRate: 25 }, applicationsByStatus: [], dailyApplications: [], monthlyApplications: [], upcomingInterviews: [] } } }),
        req({ name: "Audit events", method: "GET", url: `${B}/admin/audit-events?limit=50`, role: "TPO", sample: { body: { items: [{ auditId: "a1", action: "APPLICATION_STATUS_CHANGED", entityType: "Application", actorRole: "RECRUITER", occurredAt: "2026-12-06T00:00:00.000Z" }] } } }),
        req({ name: "List users", method: "GET", url: `${B}/admin/users?role=STUDENT`, role: "TPO", sample: { body: { items: [{ userId: "u1", email: "s@example.edu", role: "STUDENT", status: "ACTIVE" }] } } }),
        req({ name: "Update user role/status", method: "PATCH", url: `${B}/admin/users/{{userId}}`, role: "TPO", body: { role: "RECRUITER", status: "ACTIVE" }, sample: { body: { userId: "u1", role: "RECRUITER", status: "ACTIVE" } } }),
        req({ name: "All payments", method: "GET", url: `${B}/admin/payments?status=CAPTURED`, role: "TPO", sample: { body: { items: [] } } }),
      ],
    },
    // ---------------- Payments (Razorpay test) ----------------
    {
      name: "Payments (Razorpay test mode)",
      item: [
        req({ name: "Create order", method: "POST", url: `${B}/payments/orders`, body: { purpose: "WORKSHOP_FEE" }, sample: { status: "Created", code: 201, body: { paymentId: "p1", razorpayOrderId: "order_x", amountMinor: 49900, currency: "INR" } } }),
        req({ name: "Verify payment", method: "POST", url: `${B}/payments/verify`, body: { paymentId: "p1", razorpayOrderId: "order_x", razorpayPaymentId: "pay_x", razorpaySignature: "sig" }, sample: { body: { status: "CAPTURED" } } }),
        req({ name: "Report failure", method: "POST", url: `${B}/payments/{{paymentId}}/failure`, body: { reason: "user cancelled" }, sample: { body: { status: "FAILED" } } }),
        req({ name: "My payments", method: "GET", url: `${B}/payments/me`, sample: { body: { items: [] } } }),
        req({ name: "Get payment", method: "GET", url: `${B}/payments/{{paymentId}}`, sample: { body: { paymentId: "p1", status: "CAPTURED" } } }),
        req({ name: "Refund (TPO)", method: "POST", url: `${B}/payments/{{paymentId}}/refund`, role: "TPO", body: { reason: "duplicate", amountMinor: 49900 }, sample: { body: { status: "PROCESSED" } } }),
        req({ name: "Webhook (HMAC-signed, no JWT)", method: "POST", url: `${B}/payments/webhook`, auth: false, headers: [{ key: "x-razorpay-signature", value: "<hmac-sha256>" }, { key: "x-razorpay-event-id", value: "evt_1" }], body: { event: "payment.captured", payload: { payment: { entity: { id: "pay_x", order_id: "order_x", amount: 49900 } } } }, sample: { body: { processed: true } } }),
      ],
    },
  ],
};

writeFileSync(new URL("../docs/postman/CampusFlow-complete.postman_collection.json", import.meta.url), JSON.stringify(collection, null, 2));
console.log("wrote complete collection, folders:", collection.item.length, "requests:", collection.item.reduce((n, f) => n + (f.item?.length || 0), 0));
