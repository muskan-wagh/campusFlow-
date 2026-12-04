import type { MeResponse, UpdateMeRequest } from "@campusflow/contracts";
import { badRequest } from "../lib/errors";
import { mapGroupsToRole } from "../auth/rbac";
import type { AuthenticatedIdentity, RequestAuthContext } from "../auth/context";
import type { UserRepository } from "../repositories/user-repository";

export class UserService {
  constructor(private readonly users: UserRepository) {}

  async authenticateAndProvision(identity: AuthenticatedIdentity): Promise<RequestAuthContext> {
    const role = mapGroupsToRole(identity.groups);
    const email = identity.email ?? `${identity.sub}@unknown.local`;
    const user = await this.users.createUserIfMissing({
      cognitoSub: identity.sub,
      email,
      role,
      name: typeof identity.rawClaims["name"] === "string" ? (identity.rawClaims["name"] as string) : undefined,
    });

    // If Cognito groups changed later (e.g. TPO assigned), reflect trusted role.
    // We do not allow self-service role changes; this is only from token groups.
    // For now we keep DB role as source of truth when it is more privileged than default.
    // (TPO/RECRUITER provisioning happens via admin flow; group claim is trusted.)
    const effectiveRole = role;
    const resolvedUser = user.role === effectiveRole ? user : { ...user, role: effectiveRole };

    return { identity, user: resolvedUser };
  }

  async getMe(context: RequestAuthContext): Promise<MeResponse> {
    const { user } = context;
    const base = {
      user: {
        userId: user.userId,
        cognitoSub: user.cognitoSub,
        email: user.email,
        role: user.role,
        name: user.name,
        phone: user.phone,
        status: user.status,
        createdAt: user.createdAt ?? new Date().toISOString(),
        updatedAt: user.updatedAt ?? new Date().toISOString(),
      },
    };

    if (user.role === "STUDENT") {
      const profile = await this.users.getStudentProfile(user.userId);
      return {
        ...base,
        studentProfile: {
          userId: user.userId,
          profileExists: Boolean(profile),
          completionPercentage: profile?.completionPercentage ?? 0,
          resumeUploaded: profile?.resumeUploaded ?? false,
        },
      };
    }

    return base;
  }

  async updateMe(context: RequestAuthContext, input: UpdateMeRequest): Promise<MeResponse> {
    const name = input.name?.trim();
    const phone = input.phone?.trim();

    if (name !== undefined) {
      if (name.length < 1 || name.length > 100) throw badRequest("name must be 1-100 characters");
    }
    if (phone !== undefined) {
      if (phone.length > 0 && !/^\+?[0-9\- ]{7,20}$/.test(phone)) {
        throw badRequest("phone must be a valid phone number");
      }
    }

    const updated = await this.users.updateUserBasics(context.user.userId, {
      ...(name !== undefined ? { name } : {}),
      ...(phone !== undefined ? { phone } : {}),
    });

    return this.getMe({ ...context, user: updated });
  }
}
