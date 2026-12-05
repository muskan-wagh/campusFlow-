import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import StudentProfilePage from "./page";

const push = vi.fn();
const replace = vi.fn();
const router = { push, replace };

vi.mock("next/navigation", () => ({
  useRouter: () => router,
}));

vi.mock("@/lib/auth", () => ({
  getAccessToken: vi.fn(() => "token"),
}));

vi.mock("@/components/session", () => ({
  useSession: () => ({ signOut: vi.fn() }),
}));

const apiMocks = vi.hoisted(() => ({
  getMe: vi.fn(),
  getStudentProfile: vi.fn(),
  updateStudentProfile: vi.fn(),
  createResumeUploadUrl: vi.fn(),
  completeResumeUpload: vi.fn(),
  getFileDownloadUrl: vi.fn(),
}));

vi.mock("@/lib/api", async () => {
  const actual = await vi.importActual<typeof import("@/lib/api")>("@/lib/api");
  return {
    ...actual,
    getMe: apiMocks.getMe,
    getStudentProfile: apiMocks.getStudentProfile,
    updateStudentProfile: apiMocks.updateStudentProfile,
    createResumeUploadUrl: apiMocks.createResumeUploadUrl,
    completeResumeUpload: apiMocks.completeResumeUpload,
    getFileDownloadUrl: apiMocks.getFileDownloadUrl,
  };
});

const profile = {
  userId: "u1",
  fullName: "",
  phone: "",
  email: "student@example.edu",
  department: "",
  graduationYear: null,
  cgpa: null,
  skills: [],
  completionPercentage: 20,
  updatedAt: "2026-12-05T10:00:00.000Z",
};

describe("StudentProfilePage", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    apiMocks.getMe.mockResolvedValue({ user: { userId: "u1", email: "student@example.edu", role: "STUDENT", status: "ACTIVE" } });
    apiMocks.getStudentProfile.mockResolvedValue(profile);
    apiMocks.updateStudentProfile.mockImplementation(async (payload: { fullName?: string; phone?: string; department?: string; graduationYear?: number; cgpa?: number; skills?: string[] }) => ({
      ...profile,
      ...payload,
      graduationYear: payload.graduationYear ?? null,
      cgpa: payload.cgpa ?? null,
      skills: payload.skills ?? [],
      completionPercentage: 85,
      updatedAt: "2026-12-05T10:05:00.000Z",
    }));
  });

  it("loads and displays profile form", async () => {
    render(<StudentProfilePage />);
    expect(await screen.findByRole("heading", { name: /my profile/i })).toBeInTheDocument();
    expect(screen.getByLabelText(/full name/i)).toBeInTheDocument();
    expect(screen.getByDisplayValue("student@example.edu")).toBeDisabled();
    expect(screen.getByText(/20%/)).toBeInTheDocument();
  });

  it("shows validation errors and saves valid profile", async () => {
    const user = userEvent.setup();
    render(<StudentProfilePage />);
    await screen.findByRole("heading", { name: /my profile/i });

    await user.click(screen.getByRole("button", { name: /save profile/i }));
    expect(await screen.findByText(/full name is required/i)).toBeInTheDocument();
    expect(apiMocks.updateStudentProfile).not.toHaveBeenCalled();

    await user.type(screen.getByLabelText(/full name/i), "Mahi Student");
    await user.type(screen.getByLabelText(/department/i), "CSE");
    await user.type(screen.getByLabelText(/graduation year/i), "2026");
    await user.type(screen.getByLabelText(/cgpa/i), "8.5");
    await user.type(screen.getByLabelText(/skills/i), "React, TypeScript");
    await user.click(screen.getByRole("button", { name: /save profile/i }));

    await waitFor(() => expect(apiMocks.updateStudentProfile).toHaveBeenCalled());
    expect(apiMocks.updateStudentProfile).toHaveBeenCalledWith({
      fullName: "Mahi Student",
      phone: "",
      department: "CSE",
      graduationYear: 2026,
      cgpa: 8.5,
      skills: ["React", "TypeScript"],
    });
    expect(await screen.findByText(/profile saved successfully/i)).toBeInTheDocument();
  });

  it("blocks non-student users", async () => {
    apiMocks.getMe.mockResolvedValueOnce({ user: { userId: "u2", email: "tpo@example.edu", role: "TPO", status: "ACTIVE" } });
    render(<StudentProfilePage />);
    expect(await screen.findByText(/only available to student accounts/i)).toBeInTheDocument();
  });
});
