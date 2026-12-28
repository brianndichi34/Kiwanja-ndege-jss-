// Guards for the sign-in <-> portal redirect pair.
//
// The loop this prevents: the sign-in page sent every visitor to /portal
// (navigate sat outside the `if (r.signedIn)` because of missing braces),
// the portal's workspace load then failed with "Sign in required." and sent
// them back to /, whose session probe sent them to /portal again — splash,
// sign-in, splash, forever for anyone signed out. A second loop was
// possible for signed-in users: any transient workspace error (DB/network)
// bounced them to /, where a valid session bounced them straight back.

/** Only a confirmed session may auto-enter the portal from sign-in. */
export function shouldEnterPortal(session: { signedIn?: unknown } | null | undefined): boolean {
  return session?.signedIn === true;
}

/** Parent login: a temporary password must be changed before entering. */
export function parentLoginAction(result: { mustChangePassword?: unknown } | null | undefined): "change-password" | "enter-portal" {
  return result?.mustChangePassword === true ? "change-password" : "enter-portal";
}

export function isSignInRequiredError(error: unknown): boolean {
  const message = error instanceof Error ? error.message : typeof error === "string" ? error : "";
  return /sign in required/i.test(message);
}

/**
 * What the portal should do when the workspace fails to load: only a real
 * auth failure goes back to sign-in; anything else stays on /portal with a
 * retry, so a valid session can never ping-pong with the sign-in page.
 */
export function portalLoadFailureAction(error: unknown): "sign-in" | "retry" {
  return isSignInRequiredError(error) ? "sign-in" : "retry";
}
