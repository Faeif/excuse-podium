# Private GCS Audio Bucket: direct signed PUT/GET + CORS for Web Audio + 1-day PDPA/FinOps TTL
resource "google_storage_bucket" "audio_clips" {
  name                        = "${var.project_id}-audio-clips"
  location                    = var.region
  storage_class               = "STANDARD"
  uniform_bucket_level_access = true
  public_access_prevention    = "enforced"

  cors {
    origin          = [var.app_origin, "http://localhost:5173"]
    method          = ["GET", "PUT", "HEAD", "OPTIONS"]
    response_header = ["Content-Type", "Content-Length", "ETag"]
    max_age_seconds = 3600
  }

  lifecycle_rule {
    condition {
      age = 1
    }
    action {
      type = "Delete"
    }
  }
}

resource "google_storage_bucket_iam_member" "api_audio_rw" {
  bucket = google_storage_bucket.audio_clips.name
  role   = "roles/storage.objectUser"
  member = "serviceAccount:${google_service_account.api.email}"
}

resource "google_storage_bucket_iam_member" "worker_audio_read" {
  bucket = google_storage_bucket.audio_clips.name
  role   = "roles/storage.objectViewer"
  member = "serviceAccount:${google_service_account.worker.email}"
}

# Pub/Sub topics with 1-day retention cap (FinOps Layer 3)
resource "google_pubsub_topic" "turns" {
  name                       = "excuse-turns"
  message_retention_duration = "86400s"
}

resource "google_pubsub_subscription" "turns_worker_pull" {
  name                       = "excuse-turns-worker-pull"
  topic                      = google_pubsub_topic.turns.id
  ack_deadline_seconds       = 30
  message_retention_duration = "86400s"
}

resource "google_pubsub_topic" "game_ended" {
  name                       = "game-ended"
  message_retention_duration = "86400s"
}

resource "google_pubsub_topic" "billing_alerts" {
  name                       = "billing-alerts"
  message_retention_duration = "86400s"
}

resource "google_artifact_registry_repository" "containers" {
  location      = var.region
  repository_id = "excuse-podium"
  format        = "DOCKER"
  description   = "Container images for Excuse Podium API, Web, and Worker"
}

# Secret Manager shells (secret versions are populated out-of-band via gcloud, never stored in tfstate)
locals {
  secret_names = toset([
    "GEMINI_API_KEY",
    "OPENROUTER_API_KEY",
    "SONIOX_API_KEY",
    "LIVEKIT_API_KEY",
    "LIVEKIT_API_SECRET",
    "BETTER_AUTH_SECRET",
    "ROOM_TOKEN_SECRET",
    "GOOGLE_CLIENT_SECRET",
    "DISCORD_WEBHOOK_URL",
  ])
}

resource "google_secret_manager_secret" "app_secrets" {
  for_each  = local.secret_names
  secret_id = each.value

  replication {
    auto {}
  }
}
