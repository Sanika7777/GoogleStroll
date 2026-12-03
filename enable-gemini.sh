#!/usr/bin/env bash
# Optional, after ./setup-cloud-run.sh: switch the running service from demo mode to real
# Gemini video analysis (Vertex AI + private Cloud Storage) and Google Maps. Idempotent.
# Auto-deploys from GitHub keep these settings.
#
#   GOOGLE_MAPS_API_KEY=AIza... ./enable-gemini.sh      # key optional; omit to keep the offline map
#
# Optional overrides: PROJECT, REGION (default asia-south1, Mumbai), SERVICE, BUCKET, GEMINI_MODEL.
set -euo pipefail

PROJECT="${PROJECT:-googlestroll}"
REGION="${REGION:-asia-south1}"
SERVICE="${SERVICE:-paulwaat}"
BUCKET="${BUCKET:-${PROJECT}-paulwaat-videos}"
MODEL="${GEMINI_MODEL:-gemini-3.5-flash}"
SA="paulwaat-run@${PROJECT}.iam.gserviceaccount.com"

echo "▸ Enabling APIs"
gcloud services enable aiplatform.googleapis.com storage.googleapis.com iamcredentials.googleapis.com --project "$PROJECT"

echo "▸ Service account (Gemini on Vertex AI + Cloud Storage, no API keys)"
gcloud iam service-accounts describe "$SA" --project "$PROJECT" >/dev/null 2>&1 ||
  gcloud iam service-accounts create paulwaat-run --display-name "Paulwaat Cloud Run" --project "$PROJECT"
gcloud projects add-iam-policy-binding "$PROJECT" --member "serviceAccount:$SA" --role roles/aiplatform.user --condition=None >/dev/null
# Lets the service sign upload URLs through the IAM signBlob API.
gcloud iam service-accounts add-iam-policy-binding "$SA" --project "$PROJECT" \
  --member "serviceAccount:$SA" --role roles/iam.serviceAccountTokenCreator >/dev/null

echo "▸ Private video bucket gs://$BUCKET (clips auto-delete after 30 days)"
gcloud storage buckets describe "gs://$BUCKET" >/dev/null 2>&1 ||
  gcloud storage buckets create "gs://$BUCKET" --project "$PROJECT" --location "$REGION" \
    --uniform-bucket-level-access --public-access-prevention
gcloud storage buckets add-iam-policy-binding "gs://$BUCKET" --member "serviceAccount:$SA" --role roles/storage.objectAdmin >/dev/null
TMP="$(mktemp -d)"
trap 'rm -rf "$TMP"' EXIT
echo '[{"origin":["*"],"method":["PUT"],"responseHeader":["Content-Type"],"maxAgeSeconds":3600}]' > "$TMP/cors.json"
echo '{"rule":[{"action":{"type":"Delete"},"condition":{"age":30}}]}' > "$TMP/lifecycle.json"
gcloud storage buckets update "gs://$BUCKET" --cors-file "$TMP/cors.json" --lifecycle-file "$TMP/lifecycle.json"

echo "▸ Updating $SERVICE in $REGION (no rebuild)"
ENV="GOOGLE_CLOUD_PROJECT=$PROJECT,GOOGLE_CLOUD_LOCATION=global,GEMINI_MODEL=$MODEL,VIDEO_BUCKET=$BUCKET"
[ -n "${GOOGLE_MAPS_API_KEY:-}" ] && ENV="$ENV,GOOGLE_MAPS_API_KEY=$GOOGLE_MAPS_API_KEY"
gcloud run services update "$SERVICE" --project "$PROJECT" --region "$REGION" \
  --service-account "$SA" --update-env-vars "$ENV"

URL="$(gcloud run services describe "$SERVICE" --project "$PROJECT" --region "$REGION" --format 'value(status.url)')"
echo
echo "✓ Gemini analysis is live at $URL"
[ -n "${GOOGLE_MAPS_API_KEY:-}" ] && echo "  Next: restrict the Maps key's HTTP referrers to $URL/* in Cloud Console → APIs & Services → Credentials."
true
