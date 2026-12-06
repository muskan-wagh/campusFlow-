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
  getLocalPendingAuth: vi.fn(() => null),
  getPendingAuth: vi.fn(),
  isCognitoConfigured: vi.fn(() => true),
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

it("shows an error and does not redirect when the backend rejects the selected role", async () => {
  authMocks.getPendingAuth.mockReturnValue({ email: "person@college.edu", session: "s1", role: "TPO" });
  apiMocks.validateRole.mockRejectedValue(new Error("Selected role does not match your account role"));

  const user = userEvent.setup();
  render(<VerifyOtpPage />);

  await user.type(screen.getByLabelText(/One-time code/i), "123456");
  await user.click(screen.getByRole("button", { name: /Verify and continue/i }));

  expect(await screen.findByText(/Selected role does not match/i)).toBeInTheDocument();
  expect(replace).not.toHaveBeenCalledWith("/dashboard/tpo");
});

it("sends users back to login when no role was selected", async () => {
  authMocks.getPendingAuth.mockReturnValue({ email: "person@college.edu", session: "s1" });
  render(<VerifyOtpPage />);
  expect(replace).toHaveBeenCalledWith("/login");
});
