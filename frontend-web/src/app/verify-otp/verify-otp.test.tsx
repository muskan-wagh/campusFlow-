import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, expect, it, vi } from "vitest";
import VerifyOtpPage from "./page";
import type { UserRole } from "@/lib/roles";

const replace = vi.fn();
vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn(), replace }) }));

const authMocks = vi.hoisted(() => ({
  confirmEmailOtp: vi.fn(),
  confirmLocalOtp: vi.fn(),
  confirmSignUpAndSignIn: vi.fn(),
  getLocalPendingAuth: vi.fn(() => null),
  getPendingAuth: vi.fn(),
  isCognitoConfigured: vi.fn(() => true),
  resendVerificationCode: vi.fn(),
  startEmailOtpSignIn: vi.fn(),
  startLocalOtpSignIn: vi.fn(),
  storeLocalPendingAuth: vi.fn(),
  storePendingAuth: vi.fn(),
  friendlyAuthError: (e: unknown) => (e instanceof Error ? e.message : "error"),
}));

vi.mock("@/lib/auth", () => authMocks);

const apiMocks = vi.hoisted(() => ({ getMe: vi.fn(), validateRole: vi.fn() }));
vi.mock("@/lib/api", () => apiMocks);

const EXPECTED_HOME: Record<UserRole, string> = {
  STUDENT: "/dashboard/student",
  RECRUITER: "/dashboard/recruiter",
  TPO: "/dashboard/tpo",
};

beforeEach(() => {
  vi.clearAllMocks();
  authMocks.isCognitoConfigured.mockReturnValue(true);
  authMocks.confirmEmailOtp.mockResolvedValue({});
  apiMocks.validateRole.mockResolvedValue({ ok: true });
  apiMocks.getMe.mockResolvedValue({ user: { role: "STUDENT" } });
});

// Complete sign-in flow: OTP -> backend role validation -> role dashboard.
for (const role of ["STUDENT", "RECRUITER", "TPO"] as const) {
  it(`verifies OTP, validates role ${role} on the backend and redirects to ${EXPECTED_HOME[role]}`, async () => {
    authMocks.getPendingAuth.mockReturnValue({ email: "person@college.edu", session: "s1", role });
    apiMocks.validateRole.mockResolvedValue({ ok: true, role });
    apiMocks.getMe.mockResolvedValue({
      user: { role, userId: "u1", email: "person@college.edu", status: "ACTIVE", createdAt: "", updatedAt: "" },
    });

    const user = userEvent.setup();
    render(<VerifyOtpPage />);

    await user.type(screen.getByLabelText(/One-time code/i), "123456");
    await user.click(screen.getByRole("button", { name: /Verify and continue/i }));

    // OTP confirmed, then backend re-validates the selected role.
    expect(authMocks.confirmEmailOtp).toHaveBeenCalledWith("person@college.edu", "s1", "123456");
    expect(apiMocks.validateRole).toHaveBeenCalledWith(role);
    expect(apiMocks.getMe).toHaveBeenCalled();
    expect(replace).toHaveBeenCalledWith(EXPECTED_HOME[role]);
  });
}

it("routes to the server role when the selected role does not match the account", async () => {
  // A self-registered account is STUDENT even if the user picked TPO.
  authMocks.getPendingAuth.mockReturnValue({ email: "person@college.edu", session: "s1", role: "TPO" });
  apiMocks.getMe.mockResolvedValue({ user: { role: "STUDENT" } });
  apiMocks.validateRole.mockResolvedValue({ ok: true, role: "STUDENT" });

  const user = userEvent.setup();
  render(<VerifyOtpPage />);

  await user.type(screen.getByLabelText(/One-time code/i), "123456");
  await user.click(screen.getByRole("button", { name: /Verify and continue/i }));

  expect(apiMocks.validateRole).toHaveBeenCalledWith("STUDENT");
  expect(replace).toHaveBeenCalledWith("/dashboard/student");
  expect(replace).not.toHaveBeenCalledWith("/dashboard/tpo");
});

it("sends users back to login when no role was selected", async () => {
  authMocks.getPendingAuth.mockReturnValue({ email: "person@college.edu", session: "s1" });
  render(<VerifyOtpPage />);
  expect(replace).toHaveBeenCalledWith("/login");
});

it("confirms a self-registered account with the sign-up code, then opens its dashboard", async () => {
  authMocks.getPendingAuth.mockReturnValue({
    email: "new@college.edu",
    session: "signup-session",
    role: "STUDENT",
    challenge: "CONFIRM_SIGN_UP",
  });
  authMocks.confirmSignUpAndSignIn.mockResolvedValue({ next: "signed-in" });
  apiMocks.validateRole.mockResolvedValue({ ok: true, role: "STUDENT" });
  apiMocks.getMe.mockResolvedValue({
    user: { role: "STUDENT", userId: "u-new", email: "new@college.edu", status: "ACTIVE", createdAt: "", updatedAt: "" },
  });

  const user = userEvent.setup();
  render(<VerifyOtpPage />);

  expect(screen.getByRole("heading", { name: /Confirm your email/i })).toBeInTheDocument();
  await user.type(screen.getByLabelText(/Confirmation code/i), "123456");
  await user.click(screen.getByRole("button", { name: /Confirm email/i }));

  expect(authMocks.confirmSignUpAndSignIn).toHaveBeenCalledWith("new@college.edu", "123456");
  expect(replace).toHaveBeenCalledWith("/dashboard/student");
});

it("stays on the page for the sign-in code when confirmation sends a fresh OTP", async () => {
  authMocks.getPendingAuth.mockReturnValue({
    email: "new@college.edu",
    session: "",
    role: "STUDENT",
    challenge: "CONFIRM_SIGN_UP",
  });
  authMocks.confirmSignUpAndSignIn.mockResolvedValue({ next: "email-otp", session: "otp-session" });

  const user = userEvent.setup();
  render(<VerifyOtpPage />);

  await user.type(screen.getByLabelText(/Confirmation code/i), "123456");
  await user.click(screen.getByRole("button", { name: /Confirm email/i }));

  expect(authMocks.storePendingAuth).toHaveBeenCalledWith("new@college.edu", "otp-session", "STUDENT", "EMAIL_OTP");
  expect(apiMocks.validateRole).not.toHaveBeenCalled();
  expect(await screen.findByText(/Email verified/i)).toBeInTheDocument();
  expect(screen.getByRole("heading", { name: /Check your inbox/i })).toBeInTheDocument();
});

it("resends the right kind of code for the current challenge", async () => {
  authMocks.getPendingAuth.mockReturnValue({
    email: "person@college.edu",
    session: "s1",
    role: "STUDENT",
    challenge: "EMAIL_OTP",
  });
  authMocks.resendVerificationCode.mockResolvedValue({ challenge: "EMAIL_OTP", session: "s2" });

  const user = userEvent.setup();
  render(<VerifyOtpPage />);
  await user.click(screen.getByRole("button", { name: /Resend code/i }));

  expect(authMocks.resendVerificationCode).toHaveBeenCalledWith("person@college.edu", "EMAIL_OTP");
  expect(authMocks.storePendingAuth).toHaveBeenCalledWith("person@college.edu", "s2", "STUDENT", "EMAIL_OTP");
  expect(await screen.findByText(/new code is on its way/i)).toBeInTheDocument();
});
