const refreshPath = "/api/v1/auth/refresh";

export async function fetchWithSession(
  path: string,
  init?: RequestInit,
): Promise<Response> {
  const response = await fetch(path, {
    credentials: "same-origin",
    ...init,
  });
  const pathname = new URL(path, window.location.origin).pathname;
  const isAuthRoute =
    pathname.startsWith("/api/v1/auth/") &&
    pathname !== "/api/v1/auth/me";

  if (
    response.status !== 401 ||
    pathname === refreshPath ||
    isAuthRoute
  ) {
    return response;
  }

  const refreshed = await fetch(refreshPath, {
    method: "POST",
    credentials: "same-origin",
  });

  if (!refreshed.ok) {
    return response;
  }

  return fetch(path, {
    credentials: "same-origin",
    ...init,
  });
}
