import { catalogue } from '../lib/catalogue';
import { loadSnapshot } from '../lib/snapshot';

export function GET() {
  return Response.json(catalogue(loadSnapshot().products));
}
