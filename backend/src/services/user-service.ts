import { isUserRole, UserRole, type MeResponse, type UpdateMeRequest, type ValidateRoleResponse } from "@campusflow/contracts";
import { badRequest, forbidden, notFound } from "../lib/errors";
import { requireActiveUser, requireRole, roleFromGroups } from "../auth/rbac";
import type { AuthenticatedIdentity, RequestAuthContext, RequestUser } from "../auth/context";
import type { UserEmailResolver } from "../auth/cognito-user-info";
import type { UserRepository } from "../repositories/user-repository";
import type { AuditService } from "./audit";

export interface AdminUserPatch {
  role?: UserRole;
  status?: "ACTIVE" | "INACTIVE";
}

export class UserService {
  constructor(
    private readonly users: UserRepository,
    private readonly audit?: AuditService,
    private readonly emailResolver?: UserEmailResolver,
  ) {}

  async authenticateAndProvision(identity: AuthenticatedIdentity): Promise<RequestAuthContext> {
    // Only privileged Cognito groups can grant a role. When the token carries
    // no privileged group, the administratively-provisioned DynamoDB role is
    // authoritative. Roles are never taken from client-controlled payloads.
    const groupRole = roleFromGroups(identity.groups);
    const email = await this.resolveEmail(identity);
    const user = await this.users.createUserIfMissing({
      cognitoSub: identity.sub,
      email,
      role: groupRole ?? UserRole.STUDENT,
      name: typeof identity.rawClaims["name"] === "string" ? (identity.rawClaims["name"] as string) : undefined,
    });

    // A privileged group claim is authoritative and reflects later promotions.
    // A STUDENT/empty group never downgrades a DB-provisioned privileged role.
    const effectiveRole = groupRole ?? user.role;
    const resolvedUser = user.role === effectiveRole ? user : { ...user, role: effectiveRole };

    return { identity, user: resolvedUser };
  }

  /**
   * The access token has no email claim. Prefer the verified claim when the
   * token carries one (ID token / local dev), then the persisted record, and
   * finally ask Cognito's GetUser with the verified access token. Values sent
   * by the client are never consulted.
   */
  private async resolveEmail(identity: AuthenticatedIdentity): Promise<string> {
    if (identity.email) return identity.email;

    const existing = await this.users.getByCognitoSub(identity.sub);
    if (existing) return existing.email;

    if (this.emailResolver) {
      try {
        const resolved = await this.emailResolver.resolveEmail(identity);
        if (resolved) return resolved;
      } catch {
        // A Cognito lookup failure must not block authentication.
      }
    }
    return `${identity.sub}@unknown.local`;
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

  /**
   * Validate a role selected at sign-in. `requestedRole` is client-supplied
   * input and is NEVER trusted: it must (1) be a known application role and
   * (2) exactly match the server-resolved role from the verified identity and
   * the authoritative user record. Any mismatch or unknown value is rejected;
   * this check never grants or changes a role.
   */
  validateSelectedRole(context: RequestAuthContext, requestedRole: unknown): ValidateRoleResponse {
    if (typeof requestedRole !== "string" || !isUserRole(requestedRole)) {
      throw badRequest("role must be one of STUDENT, TPO or RECRUITER");
    }
    const user = requireActiveUser(context.user);
    if (user.role !== requestedRole) {
      throw forbidden("Selected role does not match your account role");
    }
    return {
      ok: true,
      role: user.role,
      userId: user.userId,
      email: user.email,
      status: user.status,
    };
  }

  /** TPO-only administrative role/status change with an append-only audit record. */
  async adminUpdateUser(
    actor: RequestUser,
    userId: string,
    patch: AdminUserPatch,
    requestId: string,
  ): Promise<{
    userId: string;
    email: string;
    role: UserRole;
    status: "ACTIVE" | "INACTIVE";
    name?: string;
    createdAt: string;
    updatedAt: string;
  }> {
    requireRole(actor, [UserRole.TPO]);
    if (patch.role !== undefined && !Object.values(UserRole).includes(patch.role)) {
      throw badRequest("role is invalid");
    }
    if (patch.status !== undefined && patch.status !== "ACTIVE" && patch.status !== "INACTIVE") {
      throw badRequest("status must be ACTIVE or INACTIVE");
    }
    if (patch.role === undefined && patch.status === undefined) {
      throw badRequest("At least one of role or status is required");
    }
    // Prevent a TPO from locking themselves out or escalating via self-edit.
    if (actor.userId === userId && patch.role !== undefined && patch.role !== actor.role) {
      throw forbidden("You cannot change your own role");
    }
    const before = await this.users.getById(userId);
    if (!before) throw notFound("User not found");
    const updated = await this.users.updateUserAdmin(userId, patch);
    await this.audit?.record({
      entityType: "User",
      entityId: userId,
      action: "USER_ADMIN_UPDATED",
      actor: { userId: actor.userId, role: actor.role },
      requestId,
      before: { role: before.role, status: before.status },
      after: { role: updated.role, status: updated.status },
    });
    return {
      userId: updated.userId,
      email: updated.email,
      role: updated.role,
      status: updated.status,
      name: updated.name,
      createdAt: updated.createdAt,
      updatedAt: updated.updatedAt,
    };
  }
}
