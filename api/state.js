import { put, list, get, del } from '@vercel/blob';
import { handle } from './_core.js';

const blob = { put, list, get, del };
const run = request => handle(request, blob, process.env);

export const GET = run;
export const PUT = run;
export const POST = run;
