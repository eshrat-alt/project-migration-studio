// Extracts a readable server-function name from TanStack Start's /_serverFn/<id> URL
// for the admin activity log. Server-only.
export function actionFromRequest(request: Request | undefined): string {
  if (!request) return "unknown";
  const path = new URL(request.url).pathname;
  if (!path.startsWith("/_serverFn/")) return path.slice(0, 120);
  try {
    const encoded = path.slice("/_serverFn/".length);
    const meta = JSON.parse(Buffer.from(encoded, "base64url").toString("utf8")) as {
      export?: string;
      file?: string;
    };
    return String(meta.export ?? meta.file ?? "serverFn")
      .replace(/_createServerFn_handler$/, "")
      .slice(0, 120);
  } catch {
    return "serverFn";
  }
}
