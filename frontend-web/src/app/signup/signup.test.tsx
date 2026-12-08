import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, expect, it, vi } from "vitest";
import SignUpPage from "./page";

const push = vi.fn();
vi.mock("next/navigation", () => ({ useRouter: () => ({ push, replace: vi.fn() }) }));

const authMocks = vi.hoisted(() => ({
  friendlyAuthError: (e: unknown) => (e instanceof Error ? e.message : "error"),
  isCognitoConfigured: vi.fn(() => true),
  startEmailOtpSignIn: vi.fn(),
  storePendingAuth: vi.fn(),
}));
vi.mock("@/lib/auth", () => authMocks);

beforeEach(() => {
  vi.clearAllMocks();
  authMocks.isCognitoConfigured.mockReturnValue(true);
  authMocks.startEmailOtpSignIn.mockResolvedValue({ session: "s1", challenge: "CONFIRM_SIGN_UP" });
});

it("signs up a student with a college email and continues to verification", async () => {
  const user = userEvent.setup();
  render(<SignUpPage />);

  await user.type(screen.getByLabelText(/College email/i), " New@College.edu ");
  await user.click(screen.getByRole("button", { name: /Create account/i }));

  expect(authMocks.startEmailOtpSignIn).toHaveBeenCalledWith("new@college.edu");
  expect(authMocks.storePendingAuth).toHaveBeenCalledWith("new@college.edu", "s1", "STUDENT", "CONFIRM_SIGN_UP");
  expect(push).toHaveBeenCalledWith("/verify-otp");
});

it("does not submit an invalid email", async () => {
  const user = userEvent.setup();
  render(<SignUpPage />);

  await user.type(screen.getByLabelText(/College email/i), "not-an-email");
  await user.click(screen.getByRole("button", { name: /Create account/i }));

  expect(authMocks.startEmailOtpSignIn).not.toHaveBeenCalled();
});
