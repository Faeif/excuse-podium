# Private GCS Audio Bucket: direct signed PUT/GET + CORS (1 MB range & Safari Web Audio) + true 1-day TTL
resource "google_storage_bucket" "audio_clips" {
  name                        = "${var.project_id}-audio-clips"
  project                     = var.project_id
  location                    = var.region
  storage_class               = "STANDARD"
  uniform_bucket_level_access = true
  public_access_prevention    = "enforced"
  force_destroy               = true

  # Disable default 7-day soft delete so deleted clips are purged immediately (PDPA + FinOps)
  soft_delete_policy {
    retention_duration_seconds = 0
  }

  cors {
    origin = distinct(concat([var.app_origin], var.extra_cors_origins))
    method = ["GET", "PUT", "HEAD", "OPTIONS"]
    response_header = [
      "Content-Type",
      "Content-Length",
      "ETag",
      "Range",
      "Content-Range",
      "Accept-Ranges",
      "x-goog-content-length-range",
    ]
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

  depends_on = [google_project_service.apis]
}

resource "google_storage_bucket_iam_member" "api_audio_rw" {
  bucket = google_storage_bucket.audio_clips.name
  role   = "roles/storage.objectUser"
  member = "serviceAccount:${google_service_account.api.email}"
}

resource "google_storage_bucket_iam_member" "worker_audio_read" {
  bucket = google_storage_bucket.audio_clips.name
  role   = "roles/storage.objectUser"
  member = "serviceAccount:${google_service_account.worker.email}"
}

# Spoken story lines, made once and played to everyone after. Script only, no player data, so no TTL.
# Durable paid TTS assets: protected with Object Versioning + 7-day Soft Delete (contrast with PDPA audio_clips).
resource "google_storage_bucket" "story_voices" {
  name                        = "${var.project_id}-story-voices"
  project                     = var.project_id
  location                    = var.region
  storage_class               = "STANDARD"
  uniform_bucket_level_access = true
  public_access_prevention    = "enforced"

  versioning {
    enabled = true
  }

  soft_delete_policy {
    retention_duration_seconds = 604800
  }

  lifecycle_rule {
    condition {
      num_newer_versions         = 3
      days_since_noncurrent_time = 14
    }
    action {
      type = "Delete"
    }
  }

  depends_on = [google_project_service.apis]
}

resource "google_storage_bucket_iam_member" "api_story_voices_rw" {
  bucket = google_storage_bucket.story_voices.name
  role   = "roles/storage.objectUser"
  member = "serviceAccount:${google_service_account.api.email}"
}

# Persistent monthly billing-milestone state for ops-fn (prevents 25-min GCP budget Discord spam)
resource "google_storage_bucket_iam_member" "ops_fn_billing_state_rw" {
  bucket = google_storage_bucket.story_voices.name
  role   = "roles/storage.objectUser"
  member = "serviceAccount:${google_service_account.ops_fn.email}"
}

# Pub/Sub topics with 1-day retention cap (FinOps Layer 3)
resource "google_pubsub_topic" "turns" {
  project                    = var.project_id
  name                       = "excuse-turns"
  message_retention_duration = "86400s"
  depends_on                 = [google_project_service.apis]
}

resource "google_pubsub_topic" "turns_dlq" {
  project                    = var.project_id
  name                       = "excuse-turns-dlq"
  message_retention_duration = "86400s"
  depends_on                 = [google_project_service.apis]
}

resource "google_pubsub_topic" "turns_stg" {
  project                    = var.project_id
  name                       = "excuse-turns-stg"
  message_retention_duration = "86400s"
  depends_on                 = [google_project_service.apis]
}

resource "google_pubsub_topic" "turns_stg_dlq" {
  project                    = var.project_id
  name                       = "excuse-turns-stg-dlq"
  message_retention_duration = "86400s"
  depends_on                 = [google_project_service.apis]
}

resource "google_pubsub_subscription" "turns_worker_pull" {
  project                    = var.project_id
  name                       = "excuse-turns-worker-pull"
  topic                      = google_pubsub_topic.turns.id
  ack_deadline_seconds       = 30
  message_retention_duration = "86400s"

  retry_policy {
    minimum_backoff = "5s"
    maximum_backoff = "60s"
  }

  dead_letter_policy {
    dead_letter_topic     = google_pubsub_topic.turns_dlq.id
    max_delivery_attempts = 5
  }
}

resource "google_pubsub_topic" "game_ended" {
  project                    = var.project_id
  name                       = "game-ended"
  message_retention_duration = "86400s"
  depends_on                 = [google_project_service.apis]
}

resource "google_pubsub_topic" "billing_alerts" {
  project                    = var.project_id
  name                       = "billing-alerts"
  message_retention_duration = "86400s"
  depends_on                 = [google_project_service.apis]
}

# Explicit Pub/Sub IAM bindings
resource "google_pubsub_topic_iam_member" "api_publish_turns" {
  project = var.project_id
  topic   = google_pubsub_topic.turns.name
  role    = "roles/pubsub.publisher"
  member  = "serviceAccount:${google_service_account.api.email}"
}

resource "google_pubsub_topic_iam_member" "api_publish_turns_stg" {
  project = var.project_id
  topic   = google_pubsub_topic.turns_stg.name
  role    = "roles/pubsub.publisher"
  member  = "serviceAccount:${google_service_account.api.email}"
}

resource "google_pubsub_topic_iam_member" "pubsub_agent_publish_turns_dlq" {
  project = var.project_id
  topic   = google_pubsub_topic.turns_dlq.name
  role    = "roles/pubsub.publisher"
  member  = "serviceAccount:service-${data.google_project.current.number}@gcp-sa-pubsub.iam.gserviceaccount.com"
}

resource "google_pubsub_topic_iam_member" "pubsub_agent_publish_turns_stg_dlq" {
  project = var.project_id
  topic   = google_pubsub_topic.turns_stg_dlq.name
  role    = "roles/pubsub.publisher"
  member  = "serviceAccount:service-${data.google_project.current.number}@gcp-sa-pubsub.iam.gserviceaccount.com"
}

resource "google_pubsub_topic_iam_member" "api_publish_game_ended" {
  project = var.project_id
  topic   = google_pubsub_topic.game_ended.name
  role    = "roles/pubsub.publisher"
  member  = "serviceAccount:${google_service_account.api.email}"
}

resource "google_pubsub_subscription_iam_member" "worker_pull_turns" {
  project      = var.project_id
  subscription = google_pubsub_subscription.turns_worker_pull.name
  role         = "roles/pubsub.subscriber"
  member       = "serviceAccount:${google_service_account.worker.email}"
}

# Grant GCP Billing Budget service agent permission to publish budget alerts
resource "google_pubsub_topic_iam_member" "billing_budget_publisher" {
  project = var.project_id
  topic   = google_pubsub_topic.billing_alerts.name
  role    = "roles/pubsub.publisher"
  member  = "serviceAccount:billing-budget-alert@system.gserviceaccount.com"
}

resource "google_artifact_registry_repository" "containers" {
  project       = var.project_id
  location      = var.region
  repository_id = "excuse-podium"
  format        = "DOCKER"
  description   = "Container images for Excuse Podium API, Web, and Worker"

  # FinOps Layer 3: GCP AR KEEP policies only exempt versions from a paired DELETE policy.
  # Delete versions older than 3 days while always keeping the 5 newest versions per package.
  cleanup_policies {
    id     = "delete-stale-images"
    action = "DELETE"
    condition {
      older_than = "259200s"
    }
  }

  cleanup_policies {
    id     = "keep-recent-images"
    action = "KEEP"
    most_recent_versions {
      keep_count = 5
    }
  }

  depends_on = [google_project_service.apis]
}

# Secret Manager shells (secret versions are populated out-of-band via gcloud, never stored in tfstate)
locals {
  secret_names = toset([
    "DATABASE_URL",
    "REDIS_URL",
    "GEMINI_API_KEY",
    "OPENROUTER_API_KEY",
    "SONIOX_API_KEY",
    "LIVEKIT_URL",
    "LIVEKIT_API_KEY",
    "LIVEKIT_API_SECRET",
    "BETTER_AUTH_SECRET",
    "ROOM_TOKEN_SECRET",
    "GOOGLE_CLIENT_ID",
    "GOOGLE_CLIENT_SECRET",
    "STRIPE_SECRET_KEY",
    "STRIPE_WEBHOOK_SECRET",
    "STRIPE_LIVE_SECRET_KEY",
    "STRIPE_LIVE_WEBHOOK_SECRET",
    "DISCORD_WEBHOOK_URL",
    "DISCORD_WEBHOOK_CRITICAL",
    "DISCORD_WEBHOOK_OPS",
    "DISCORD_WEBHOOK_MOD",
    "INTERNAL_PROXY_SECRET",
  ])
}

resource "google_secret_manager_secret" "app_secrets" {
  for_each   = local.secret_names
  project    = var.project_id
  secret_id  = each.value
  depends_on = [google_project_service.apis]

  replication {
    auto {}
  }
}
