# Automated Cloud Build 2nd-Gen CD Triggers (Cat I Cloud Build + Cat II IaC)
# - Staging: auto-deploy on push to `dev` (ignoring docs/reports/loadtest to prevent FinOps bloat)
# - Production: tag-gated (`vX.Y.Z*`) so Jan 3 code freeze is strictly enforced and accidental pushes never hit prod

resource "google_cloudbuild_trigger" "staging_dev" {
  project         = var.project_id
  location        = var.region
  name            = "ep-cd-staging-dev"
  description     = "Auto-deploy Staging (ep-web-stg, ep-api-stg, ep-worker-stg) on push to dev with pre-traffic canary smoke gate"
  service_account = "projects/${var.project_id}/serviceAccounts/${data.google_project.current.number}@cloudbuild.gserviceaccount.com"
  filename        = "infra/cloudbuild.yaml"
  ignored_files   = ["docs/**", "**/*.md", "loadtest/**"]

  repository_event_config {
    repository = "projects/${var.project_id}/locations/${var.region}/connections/${var.cloudbuild_github_connection}/repositories/${var.cloudbuild_github_repo}"
    push {
      branch = "^dev$"
    }
  }

  substitutions = {
    _TAG                   = "stg-$SHORT_SHA"
    _API_SERVICE           = "ep-api-stg"
    _WEB_SERVICE           = "ep-web-stg"
    _WORKER_POOL           = "ep-worker-stg"
    _WORKER_INSTANCES      = "1"
    _MIN_INSTANCES         = "0"
    _MAX_INSTANCES         = "4"
    _LLM_MODE              = "auto"
    _VOICE_MODE            = "soniox"
    _LIVE_MODE             = "off"
    _CREATE_MODE           = "on"
    _PLAY_MODES            = "party+solo+online"
    _STORY_REVIEWERS       = var.story_reviewers
    _STRIPE_SECRET         = "STRIPE_SECRET_KEY"
    _STRIPE_WEBHOOK_SECRET = "STRIPE_WEBHOOK_SECRET"
  }

  depends_on = [google_project_service.apis]
}

resource "google_cloudbuild_trigger" "production_tag" {
  project         = var.project_id
  location        = var.region
  name            = "ep-cd-production-tag"
  description     = "Controlled Production CD (ep-web, ep-api) on semver release tag vX.Y.Z* with pre-traffic canary smoke gate"
  service_account = "projects/${var.project_id}/serviceAccounts/${data.google_project.current.number}@cloudbuild.gserviceaccount.com"
  filename        = "infra/cloudbuild.yaml"

  repository_event_config {
    repository = "projects/${var.project_id}/locations/${var.region}/connections/${var.cloudbuild_github_connection}/repositories/${var.cloudbuild_github_repo}"
    push {
      tag = "^v[0-9]+\\.[0-9]+\\.[0-9]+.*$"
    }
  }

  substitutions = {
    _TAG                   = "prod-$SHORT_SHA"
    _API_SERVICE           = "ep-api"
    _WEB_SERVICE           = "ep-web"
    _WORKER_POOL           = ""
    _WORKER_INSTANCES      = "0"
    _MIN_INSTANCES         = "0"
    _MAX_INSTANCES         = "4"
    _LLM_MODE              = "auto"
    _VOICE_MODE            = "soniox"
    _LIVE_MODE             = "off"
    _CREATE_MODE           = "on"
    _PLAY_MODES            = "party+solo+online"
    _STORY_REVIEWERS       = var.story_reviewers
    _STRIPE_SECRET         = "STRIPE_SECRET_KEY"
    _STRIPE_WEBHOOK_SECRET = "STRIPE_WEBHOOK_SECRET"
  }

  depends_on = [google_project_service.apis]
}
