import type { APIRoute, GetStaticPaths } from 'astro';
import { loadSnapshot } from '../../lib/snapshot';

// The rest parameter is relative to v0/. Only the validated file list reaches dist.
export const getStaticPaths = (() => {
  return Array.from(loadSnapshot().files, ([key, bytes]) => ({
    params: { path: key.slice('v0/'.length) },
    props: { bytes },
  }));
}) satisfies GetStaticPaths;

export const GET: APIRoute = ({ props }) => new Response(new Uint8Array(props.bytes), {
  headers: { 'Content-Type': 'application/json' },
});
