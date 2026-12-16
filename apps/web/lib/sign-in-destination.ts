const coursePath = /^\/courses\/[a-z0-9-]+(?:\/learn\/[a-z0-9-]+)?$/;

export function requestedSignInDestination(value?: string) {
  return typeof value === "string" &&
    (coursePath.test(value) || value === "/educator" || value === "/admin")
    ? value
    : undefined;
}

export function authorizedSignInDestination(
  next: string | undefined,
  roles: { admin: boolean; educator: boolean },
) {
  if (next && coursePath.test(next)) return next;
  if (next === "/educator" && roles.educator) return "/educator";
  if (roles.admin) return "/admin";
  if (roles.educator) return "/educator";
  return "/account";
}
