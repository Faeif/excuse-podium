# Web Push Notification infrastructure (standalone file to avoid conflicts with storage_pubsub.tf / iam.tf)
# Secret versions are populated out-of-band via `gcloud secrets versions add`; never stored in tfstate.

locals {
  web_push_secret_names = toset([
    "VAPID_PUBLIC_KEY",
    "VAPID_PRIVATE_KEY",
    "VAPID_SUBJECT",
    "PUSH_DISPATCH_SECRET",
  ])
}

resource "google_secret_manager_secret" "web_push_secrets" {
  for_each   = local.web_push_secret_names
  project    = var.project_id
  secret_id  = each.value
  depends_on = [google_project_service.apis]

  replication {
    auto {}
  }
}

resource "google_secret_manager_secret_iam_member" "api_web_push_secrets" {
  for_each  = local.web_push_secret_names
  project   = var.project_id
  secret_id = google_secret_manager_secret.web_push_secrets[each.key].secret_id
  role      = "roles/secretmanager.secretAccessor"
  member    = "serviceAccount:${google_service_account.api.email}"
}

# FinOps Layer 3: 1-day retention cap for async Web Push dispatch jobs
resource "google_pubsub_topic" "push_notifications" {
  project                    = var.project_id
  name                       = "push-notifications"
  message_retention_duration = "86400s"
  depends_on                 = [google_project_service.apis]
}

resource "google_pubsub_topic_iam_member" "api_publish_push" {
  project = var.project_id
  topic   = google_pubsub_topic.push_notifications.name
  role    = "roles/pubsub.publisher"
  member  = "serviceAccount:${google_service_account.api.email}"
}
