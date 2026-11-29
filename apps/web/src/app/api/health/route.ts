export function GET() {
  return Response.json({
    status: "ok",
    service: "bomi-web",
    packageId: "BOMI-IMPL-001",
  });
}
