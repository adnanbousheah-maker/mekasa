#!/usr/bin/env bash
# CI بس: بيعمل .env.local من Supabase المحلي (اللي اشتغل بـ supabase start) ومفاتيح عشوائية.
# ما في ولا مفتاح حقيقي: كل شي بيتولّد جديد بكل تشغيل.
set -euo pipefail
eval "$(npx supabase status -o env)"
vapid="$(npx --yes web-push generate-vapid-keys --json)"
{
  echo "NEXT_PUBLIC_SUPABASE_URL=${API_URL}"
  echo "NEXT_PUBLIC_SUPABASE_ANON_KEY=${ANON_KEY}"
  echo "SUPABASE_SERVICE_ROLE_KEY=${SERVICE_ROLE_KEY}"
  echo "AUTH_PIN_PEPPER=$(openssl rand -base64 32)"
  echo "CRON_SECRET=$(openssl rand -hex 24)"
  echo "NEXT_PUBLIC_VAPID_PUBLIC_KEY=$(node -e 'console.log(JSON.parse(process.argv[1]).publicKey)' "$vapid")"
  echo "VAPID_PRIVATE_KEY=$(node -e 'console.log(JSON.parse(process.argv[1]).privateKey)' "$vapid")"
} > .env.local
echo "wrote .env.local for CI"
