import { getAdminApp } from "@/lib/firebase/admin";

type LookupUser = {
  localId?: string;
  email?: string;
  displayName?: string;
};

type AccessTokenResult = { access_token?: string; accessToken?: string };

/**
 * Look up Auth users via Identity Toolkit (HTTP) using the Admin service-account
 * access token — avoids firebase-admin/auth → jwks-rsa → jose on Node 24.
 */
async function getAccessToken(): Promise<string> {
  const credential = getAdminApp().options.credential as
    | { getAccessToken: () => Promise<AccessTokenResult> }
    | undefined;
  if (!credential?.getAccessToken) {
    throw new Error("missing_firebase_admin_credentials");
  }
  const token = await credential.getAccessToken();
  const accessToken = token?.access_token || token?.accessToken;
  if (!accessToken) throw new Error("missing_google_access_token");
  return String(accessToken);
}

function projectId(): string {
  return (
    process.env.FIREBASE_PROJECT_ID?.trim() ||
    process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID?.trim() ||
    "dimad-b463c"
  );
}

async function accountsLookup(body: Record<string, unknown>): Promise<LookupUser | null> {
  const accessToken = await getAccessToken();
  const res = await fetch(
    `https://identitytoolkit.googleapis.com/v1/projects/${encodeURIComponent(projectId())}/accounts:lookup`,
    {
      method: "POST",
      headers: {
        Authorization: `Bearer ${accessToken}`,
        "Content-Type": "application/json"
      },
      body: JSON.stringify(body)
    }
  );
  const data = (await res.json().catch(() => ({}))) as {
    users?: LookupUser[];
    error?: { message?: string };
  };
  if (!res.ok) {
    if (res.status === 400 || res.status === 404) return null;
    throw new Error(data.error?.message || `accounts_lookup_${res.status}`);
  }
  return data.users?.[0] || null;
}

export async function getAuthUserByEmail(email: string): Promise<LookupUser | null> {
  return accountsLookup({ email: [email] });
}

export async function getAuthUserByUid(uid: string): Promise<LookupUser | null> {
  return accountsLookup({ localId: [uid] });
}
