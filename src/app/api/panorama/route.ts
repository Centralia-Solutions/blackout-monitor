import { obterPanorama } from "@/lib/panorama";

export async function GET() {
  return Response.json(await obterPanorama());
}
