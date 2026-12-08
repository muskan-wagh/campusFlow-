import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import LoginPage from "./page";

const push = vi.fn();
const replace = vi.fn();
vi.mock("next/navigation", () => ({ useRouter: () => ({ push, replace }) }));

const authMocks = vi.hoisted(() => ({
  startEmailOtpSignIn: vi.fn(),
  startLocalOtpSignIn: vi.fn(),
  signInLocalDev: vi.fn(),
  storePendingAuth: vi.fn(),
  isCognitoConfigured: vi.fn(() => true),
  isLocalDevAuthEnabled: vi.fn(() => false),
  isLocalOtpEnabled: vi.fn(() => false),
  friendlyAuthError: (e: unknown) => (e instanceof Error ? e.message : "error"),
}));

vi.mock("@/lib/auth", () => authMocks);

beforeEach(() => {
  vi.clearAllMocks();
  authMocks.isCognitoConfigured.mockReturnValue(true);
  authMocks.isLocalDevAuthEnabled.mockReturnValue(false);
  authMocks.isLocalOtpEnabled.mockReturnValue(false);
  authMocks.startEmailOtpSignIn.mockResolvedValue({ session: "s1", challenge: "EMAIL_OTP" });
});

describe("LoginPage role dropdown", () => {
  it("renders a required Role dropdown with exactly Student, Recruiter and TPO", () => {
    render(<LoginPage />);
    const select = screen.getByLabelText(/^Role$/i, { selector: "select" });
    expect(select).toBeRequired();

    const options = Array.from(select.querySelectorAll("option"))
      .map((o) => ({ value: o.value, label: o.textContent }))
      .filter((o) => o.value !== "");

    expect(options).toEqual([
      { value: "STUDENT", label: "Student" },
      { value: "RECRUITER", label: "Recruiter" },
      { value: "TPO", label: "TPO" },
    ]);
  });

  it("requires a role selection before sending the one-time code", async () => {
    const user = userEvent.setup();
    render(<LoginPage />);

    await user.type(screen.getByLabelText(/College email/i), "student@college.edu");
    await user.click(screen.getByRole("button", { name: /Send one-time code/i }));

    // HTML5 `required` blocks submission; the handler must never run.
    expect(authMocks.startEmailOtpSignIn).not.toHaveBeenCalled();
    expect(push).not.toHaveBeenCalledWith("/verify-otp");
  });

  // The complete sign-in flow starts here for each role; the role is carried
  // into pending auth and verified on the backend at /v1/auth/validate-role.
  for (const { value, label } of [
    { value: "STUDENT", label: "Student" },
    { value: "RECRUITER", label: "Recruiter" },
    { value: "TPO", label: "TPO" },
  ] as const) {
    it(`carries the selected role (${label}) into verification`, async () => {
      const user = userEvent.setup();
      render(<LoginPage />);

      await user.type(screen.getByLabelText(/College email/i), "person@college.edu");
      await user.selectOptions(screen.getByLabelText(/^Role$/i, { selector: "select" }), value);
      await user.click(screen.getByRole("button", { name: /Send one-time code/i }));

      expect(authMocks.startEmailOtpSignIn).toHaveBeenCalledWith("person@college.edu");
      expect(authMocks.storePendingAuth).toHaveBeenCalledWith("person@college.edu", "s1", value, "EMAIL_OTP");
      expect(push).toHaveBeenCalledWith("/verify-otp");
    });
  }
});

describe("LoginPage local development sign-in", () => {
  it("requires a role and routes local sign-in to the role dashboard", async () => {
    authMocks.isCognitoConfigured.mockReturnValue(false);
    authMocks.isLocalDevAuthEnabled.mockReturnValue(true);
    const user = userEvent.setup();
    render(<LoginPage />);

    await user.click(screen.getByRole("button", { name: /^Sign in$/i }));
    expect(await screen.findByText(/Select your role to continue/i)).toBeInTheDocument();
    expect(replace).not.toHaveBeenCalled();

    await user.selectOptions(screen.getByLabelText(/^Role$/i, { selector: "select" }), "RECRUITER");
    await user.click(screen.getByRole("button", { name: /^Sign in$/i }));

    expect(authMocks.signInLocalDev).toHaveBeenCalledWith("RECRUITER");
    expect(replace).toHaveBeenCalledWith("/dashboard/recruiter");
  });
});
