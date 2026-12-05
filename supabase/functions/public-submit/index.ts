// Supabase Edge Function entry point; the logic is in handler.mjs (tested in Node).
import { handle } from './handler.mjs';
Deno.serve(req => handle(req, Deno.env.toObject()));
