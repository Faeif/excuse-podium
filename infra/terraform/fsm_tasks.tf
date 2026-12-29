# Serverless FSM Deadline Ticker via Cloud Tasks (P0 Fix #1):
# Enables exact-second OIDC callbacks to `ep-worker-http /tasks/tick` at $0 idle cost (1M free tasks/mo),
# eliminating the production blind spot where scale-to-zero Cloud Run had no active game clock.

resource "google_project_service" "cloudtasks" {
  project            = var.project_id
  service            = "cloudtasks.googleapis.com"
  disable_on_destroy = false
}

resource "google_cloud_tasks_queue" "fsm_ticks" {
  project  = var.project_id
  name     = "ep-fsm-ticks"
  location = var.region

  rate_limits {
    max_dispatches_per_second = 50
    max_concurrent_dispatches = 20
  }

  retry_config {
    max_attempts = 5
    min_backoff  = "2s"
    max_backoff  = "30s"
  }

  depends_on = [google_project_service.cloudtasks]
}

resource "google_project_iam_member" "api_cloudtasks_enqueuer" {
  project    = var.project_id
  role       = "roles/cloudtasks.enqueuer"
  member     = "serviceAccount:${google_service_account.api.email}"
  depends_on = [google_project_service.cloudtasks]
}

# Scoped strictly to sa-ep-worker so sa-ep-api can attach OIDC tokens when scheduling /tasks/tick.
resource "google_service_account_iam_member" "api_act_as_worker_for_tasks" {
  service_account_id = google_service_account.worker.name
  role               = "roles/iam.serviceAccountUser"
  member             = "serviceAccount:${google_service_account.api.email}"
}
