#!/usr/bin/env bash
# One-time setup: first deploy of the Stroll prototype to Cloud Run (demo mode, no API keys)
# plus a Cloud Build trigger so every push to GitHub `main` redeploys automatically.
#
#   ./setup-cloud-run.sh
#
# Deploys from GitHub Sanika7777/GoogleStroll (git remote "googlestroll") into project hackathon-stroll (IDs may not contain "google").
# Optional overrides: PROJECT, REGION (asia-south1), SERVICE (stroll), BRANCH (main).
set -euo pipefail

PROJECT="${PROJECT:-hackathon-stroll}"
REGION="${REGION:-asia-south1}"
SERVICE="${SERVICE:-stroll}"
REPO="stroll"
BRANCH="${BRANCH:-main}"
PROJECT_NUMBER="$(gcloud projects describe "$PROJECT" --format 'value(projectNumber)')"
BUILD_SA="${PROJECT_NUMBER}-compute@developer.gserviceaccount.com"
REMOTE="$(git config --get remote.googlestroll.url || git config --get remote.origin.url)"
GH_OWNER="$(echo "$REMOTE" | sed -E 's#.*github.com[:/]([^/]+)/.*#\1#')"
GH_REPO="$(echo "$REMOTE" | sed -E 's#.*github.com[:/][^/]+/([^/.]+)(\.git)?$#\1#')"

echo "▸ Enabling Cloud Run, Cloud Build and Artifact Registry in $PROJECT"
gcloud services enable compute.googleapis.com run.googleapis.com cloudbuild.googleapis.com artifactregistry.googleapis.com --project "$PROJECT"

echo "▸ Docker image repository $REGION-docker.pkg.dev/$PROJECT/$REPO"
gcloud artifacts repositories describe "$REPO" --location "$REGION" --project "$PROJECT" >/dev/null 2>&1 ||
  gcloud artifacts repositories create "$REPO" --repository-format docker --location "$REGION" --project "$PROJECT" \
    --description "Stroll container images"
# Keep the 10 newest images so storage stays free-tier sized.
gcloud artifacts repositories set-cleanup-policies "$REPO" --location "$REGION" --project "$PROJECT" --no-dry-run \
  --policy <(echo '[{"name":"keep-10","action":{"type":"Keep"},"mostRecentVersions":{"keepCount":10}},{"name":"delete-old","action":{"type":"Delete"},"condition":{"olderThan":"7d"}}]') >/dev/null

echo "▸ Letting the build service account push images and deploy to Cloud Run"
for ROLE in roles/run.admin roles/iam.serviceAccountUser roles/artifactregistry.writer roles/logging.logWriter; do
  gcloud projects add-iam-policy-binding "$PROJECT" --member "serviceAccount:$BUILD_SA" --role "$ROLE" --condition=None >/dev/null
done

echo "▸ First build + deploy from this folder (takes ~3 min)"
gcloud builds submit --config cloudbuild.yaml --project "$PROJECT" \
  --service-account "projects/$PROJECT/serviceAccounts/$BUILD_SA" \
  --substitutions "_REGION=$REGION,_SERVICE=$SERVICE"

URL="$(gcloud run services describe "$SERVICE" --project "$PROJECT" --region "$REGION" --format 'value(status.url)')"
echo "✓ Live at $URL"

echo "▸ Auto-deploy trigger: GitHub $GH_OWNER/$GH_REPO, branch $BRANCH"
if gcloud builds triggers describe "$SERVICE-on-push" --project "$PROJECT" >/dev/null 2>&1; then
  echo "  Trigger already exists."
elif gcloud builds triggers create github --project "$PROJECT" --name "$SERVICE-on-push" \
    --repo-owner "$GH_OWNER" --repo-name "$GH_REPO" --branch-pattern "^${BRANCH}\$" \
    --build-config cloudbuild.yaml --service-account "projects/$PROJECT/serviceAccounts/$BUILD_SA" \
    --substitutions "_REGION=$REGION,_SERVICE=$SERVICE" >/dev/null 2>&1; then
  echo "  ✓ Every push to $BRANCH now rebuilds and redeploys $URL"
else
  echo
  echo "  ⚠ GitHub isn't connected to Cloud Build yet (one-time, needs repo admin on $GH_OWNER/$GH_REPO):"
  echo "    1. Open https://console.cloud.google.com/cloud-build/triggers/connect?project=$PROJECT"
  echo "    2. Choose GitHub (Cloud Build GitHub App), authorise, select $GH_OWNER/$GH_REPO, click Connect"
  echo "       (skip creating a trigger there)."
  echo "    3. Re-run ./setup-cloud-run.sh — it will only add the trigger."
fi
