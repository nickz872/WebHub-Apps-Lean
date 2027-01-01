// Both routes authenticate inside the handler. Only the server can create.
// A founder session may request approval of a pending announcement by ID.
import { createClient } from 'npm:@supabase/supabase-js@2.121.0';
import { handleMentorSpace } from '../_shared/mentor-space.mjs';

const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '';
const db = createClient(Deno.env.get('SUPABASE_URL')!, serviceKey, {
  auth: { persistSession: false, autoRefreshToken: false },
});
const allowedOrigins = (Deno.env.get('APP_ORIGINS') || 'https://webhub-apps-lean.vercel.app')
  .split(',').map(origin => origin.trim()).filter(Boolean);

Deno.serve((request: Request) => handleMentorSpace(request, { db, serviceKey, allowedOrigins }));
