export function isAdminAccount(roles: readonly string[]) {
  return roles.some((role) => role !== "student" && role !== "tutor");
}

export function getDefaultPostLoginDestination(roles: readonly string[]) {
  if (isAdminAccount(roles)) return "/admin";
  if (roles.includes("tutor") && !roles.includes("student")) return "/tutor";
  return "/dashboard";
}

export function getRoleAwarePostLoginDestination(
  roles: readonly string[],
  requestedDestination: string,
) {
  const defaultDestination = getDefaultPostLoginDestination(roles);
  const requestedPath = requestedDestination.split(/[?#]/, 1)[0];
  const isRouteOrChild = (route: string) =>
    requestedPath === route || requestedPath.startsWith(`${route}/`);

  if (isAdminAccount(roles)) return requestedDestination || defaultDestination;
  if (isRouteOrChild("/admin")) return defaultDestination;
  if (roles.includes("tutor") && !roles.includes("student") && isRouteOrChild("/dashboard")) {
    return defaultDestination;
  }
  if (roles.includes("student") && !roles.includes("tutor") && isRouteOrChild("/tutor")) {
    return defaultDestination;
  }
  return requestedDestination || defaultDestination;
}
