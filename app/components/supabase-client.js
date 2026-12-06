'use client';
import { createClient } from '@supabase/supabase-js';

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
// Share one auth client and storage listener across account, studio and admin pages.
export const supabase = url && key ? createClient(url, key) : null;
