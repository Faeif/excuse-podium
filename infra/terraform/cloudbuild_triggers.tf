# Automated Cloud Build 2nd-Gen CD Triggers (Cat I Cloud Build + Cat II IaC + Cat IV Least-Privilege IAM)
# - Dedicated user-managed SA (`sa-ep-cloudbuild`) required by regional 2nd-Gen triggers
# - Staging: auto-deploy on push to `dev` (ignoring docs/reports/loadtest to prevent FinOps bloat)
# - Production: tag-gated (`vX.Y.Z*`) so Jan 3 code freeze is strictly enforced and accidental pushes never hit prod

resource "google_service_account" "cloudbuild" {
  project      = var.project_id
  account_id   = "sa-ep-cloudbuild"
  display_name = "Excuse Podium Cloud Build CD"
  depends_on   = [google_project_service.apis]
}

locals {
  cloudbuild_cd_roles = toset([
    "roles/logging.logWriter",
    "roles/artifactregistry.writer",
    "roles/run.admin",
    "roles/iam.serviceAccountUser",
    "roles/secretmanager.viewer",
    "roles/pubsub.editor",
    "roles/storage.objectViewer",
  ])
}

resource "google_project_iam_member" "cloudbuild_cd_roles" {
  for_each = local.cloudbuild_cd_roles
  project  = var.project_id
  role     = each.value
  member   = "serviceAccount:${google_service_account.cloudbuild.email}"
}

resource "google_cloudbuild_trigger" "staging_dev" {
  project         = var.project_id
  location        = var.region
  name            = "ep-cd-staging-dev"
  description     = "Auto-deploy Staging (ep-web-stg, ep-api-stg, ep-worker-stg) on push to dev with pre-traffic canary smoke gate"
  service_account = google_service_account.cloudbuild.id
  filename        = "infra/cloudbuild.yaml"
  ignored_files   = ["docs/**", "**/*.md", "loadtest/**"]

  repository_event_config {
    repository = "projects/${var.project_id}/locations/${var.region}/connections/${var.cloudbuild_github_connection}/repositories/${var.cloudbuild_github_repo}"
    push {
      branch = "^dev$"
    }
  }

  substitutions = {
    _TAG                       = "stg"
    _API_SERVICE               = "ep-api-stg"
    _WEB_SERVICE               = "ep-web-stg"
    _WORKER_POOL               = "ep-worker-stg"
    _WORKER_SA                 = "sa-ep-worker"
    _WORKER_INSTANCES          = "0"
    _WORKER_HTTP_SERVICE       = "ep-worker-http-stg"
    _WORKER_HTTP_MAX_INSTANCES = "6"
    _PUBSUB_TURNS_TOPIC        = "excuse-turns-stg"
    _PUBSUB_TURNS_PUSH_SUB     = "excuse-turns-stg-http-push"
    _MIN_INSTANCES             = "0"
    _MAX_INSTANCES             = "6"
    _WEB_MAX_INSTANCES         = "4"
    _MAX_SSE_PER_IP            = "200"
    _LLM_MODE                  = "auto"
    _VOICE_MODE                = "soniox"
    _LIVE_MODE                 = "off"
    _CREATE_MODE               = "on"
    _PLAY_MODES                = "party+solo+online"
    _STORY_REVIEWERS           = var.story_reviewers
    _STRIPE_SECRET             = "STRIPE_SECRET_KEY"
    _STRIPE_WEBHOOK_SECRET     = "STRIPE_WEBHOOK_SECRET"
  }

  depends_on = [google_project_service.apis, google_project_iam_member.cloudbuild_cd_roles]
}

resource "google_cloudbuild_trigger" "production_tag" {
  project         = var.project_id
  location        = var.region
  name            = "ep-cd-production-tag"
  description     = "Controlled Production CD (ep-web, ep-api) on semver release tag vX.Y.Z* with pre-traffic canary smoke gate"
  service_account = google_service_account.cloudbuild.id
  filename        = "infra/cloudbuild.yaml"

  repository_event_config {
    repository = "projects/${var.project_id}/locations/${var.region}/connections/${var.cloudbuild_github_connection}/repositories/${var.cloudbuild_github_repo}"
    push {
      tag = "^v[0-9]+\\.[0-9]+\\.[0-9]+.*$"
    }
  }

  substitutions = {
    _TAG                       = "prod"
    _API_SERVICE               = "ep-api"
    _WEB_SERVICE               = "ep-web"
    _WORKER_POOL               = ""
    _WORKER_SA                 = "sa-ep-worker"
    _WORKER_INSTANCES          = "0"
    _WORKER_HTTP_SERVICE       = "ep-worker-http"
    _WORKER_HTTP_MAX_INSTANCES = "8"
    _PUBSUB_TURNS_TOPIC        = "excuse-turns"
    _PUBSUB_TURNS_PUSH_SUB     = "excuse-turns-http-push"
    _MIN_INSTANCES             = "0"
    _MAX_INSTANCES             = "8"
    _WEB_MAX_INSTANCES         = "4"
    _MAX_SSE_PER_IP            = "300"
    _LLM_MODE                  = "auto"
    _VOICE_MODE                = "soniox"
    _LIVE_MODE                 = "off"
    _CREATE_MODE               = "on"
    _PLAY_MODES                = "party+solo+online"
    _STORY_REVIEWERS           = var.story_reviewers
    _STRIPE_SECRET             = "STRIPE_LIVE_SECRET_KEY"
    _STRIPE_WEBHOOK_SECRET     = "STRIPE_LIVE_WEBHOOK_SECRET"
  }

  depends_on = [google_project_service.apis, google_project_iam_member.cloudbuild_cd_roles]
}
