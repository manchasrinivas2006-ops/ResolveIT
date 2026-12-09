export async function api(path, method = "GET", body) {
  const res = await fetch("/api/v1" + path, {
    method,
    headers: body ? { "Content-Type": "application/json" } : {},
    body: body ? JSON.stringify(body) : undefined,
  });
  if (res.status === 204) return;
  const data = await res.json();
  if (!res.ok)
    throw Object.assign(new Error(data.error || "Request failed."), {
      status: res.status,
    });
  return data;
}
export const label = (value) =>
  value
    .toLowerCase()
    .replaceAll("_", " ")
    .replace(/^./, (c) => c.toUpperCase());
export const date = (value) =>
  new Date(value).toLocaleString(undefined, {
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
