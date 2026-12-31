import type { AuthenticatedIdentity } from "./context";

/** Resolves identity attributes that the verified token does not carry. */
export interface UserEmailResolver {
  resolveEmail(identity: AuthenticatedIdentity): Promise<string | undefined>;
}

type GetUserResponse = {
  Username?: string;
  UserAttributes?: Array<{ Name?: string; Value?: string }>;
};

/**
 * Reads the user's attributes from Cognito using the already-verified access
 * token. GetUser is authorized by the access token itself (Cognito does not
 * evaluate IAM policies for it), so no extra AWS permissions are required.
 *
 * Only an email that Cognito holds and reports as verified is returned. The
 * frontend cannot influence the result: the token is signature-verified and
 * the returned subject must match it.
 */
export class CognitoUserInfoResolver implements UserEmailResolver {
  constructor(
    private readonly region: string,
    private readonly fetchImpl: typeof fetch = fetch,
  ) {}

  async resolveEmail(identity: AuthenticatedIdentity): Promise<string | undefined> {
    if (identity.tokenUse !== "access" || !identity.accessToken) return undefined;

    const res = await this.fetchImpl(`https://cognito-idp.${this.region}.amazonaws.com/`, {
      method: "POST",
      headers: {
        "Content-Type": "application/x-amz-json-1.1",
        "X-Amz-Target": "AWSCognitoIdentityProviderService.GetUser",
      },
      body: JSON.stringify({ AccessToken: identity.accessToken }),
    });
    if (!res.ok) return undefined;

    const data = (await res.json()) as GetUserResponse;
    const attributes = new Map<string, string>();
    for (const attribute of data.UserAttributes ?? []) {
      if (attribute.Name && attribute.Value) attributes.set(attribute.Name, attribute.Value);
    }

    // Refuse if the directory subject does not match the verified token.
    const sub = attributes.get("sub");
    if (sub && sub !== identity.sub) return undefined;

    // Never persist an email Cognito has not verified.
    if ((attributes.get("email_verified") ?? "").toLowerCase() !== "true") return undefined;

    const email = attributes.get("email")?.trim().toLowerCase();
    if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return undefined;
    return email;
  }
}
