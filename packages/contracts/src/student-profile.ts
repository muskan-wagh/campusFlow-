export interface StudentProfileView {
  userId: string;
  fullName: string;
  phone: string;
  email: string;
  department: string;
  graduationYear: number | null;
  cgpa: number | null;
  skills: string[];
  resumeFileId?: string;
  completionPercentage: number;
  updatedAt: string;
}

export interface StudentProfileCompletion {
  userId: string;
  completionPercentage: number;
  missingFields: string[];
}

export interface UpsertStudentProfileRequest {
  fullName?: string;
  phone?: string;
  department?: string;
  graduationYear?: number;
  cgpa?: number;
  skills?: string[];
  resumeFileId?: string;
}
