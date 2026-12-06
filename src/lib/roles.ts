export function isAdminAccount(roles: readonly string[]) {
  return roles.some((role) => role !== "student" && role !== "tutor");
}

export function getDefaultPostLoginDestination(roles: readonly string[]) {
  return isAdminAccount(roles) ? "/admin" : "/dashboard";
}
