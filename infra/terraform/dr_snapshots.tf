# Disaster Recovery & Snapshot Architecture (Cat IV Snapshot + Backup + Least-Privilege IAM)
# 1) Cross-Provider DB Snapshots (Neon PG 16 -> Write-Only GCS Bucket via Cloud Run Job ep-db-snapshot)
# 2) Nightly Cloud Scheduler trigger (03:00 ICT) + Pre-Migration Gate in infra/cloudbuild.yaml
# 3) Standby GCE Disk Snapshot Schedule Policy ready for Stage 2 Hybrid Proxmox/K3s VM

resource "google_service_account" "backup" {
  project      = var.project_id
  account_id   = "sa-ep-backup"
  display_name = "Excuse Podium DR Snapshot Runner (Append-Only Backup)"
  depends_on   = [google_project_service.apis]
}

# Dedicated encrypted private bucket for point-in-time PostgreSQL snapshots (14-day retention)
resource "google_storage_bucket" "db_snapshots" {
  name                        = "${var.project_id}-db-snapshots"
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
      age = 14
    }
    action {
      type = "Delete"
    }
  }

  lifecycle_rule {
    condition {
      num_newer_versions         = 2
      days_since_noncurrent_time = 7
    }
    action {
      type = "Delete"
    }
  }

  depends_on = [google_project_service.apis]
}

# Ransomware-resistant append-only IAM: sa-ep-backup can ONLY create objects (cannot delete or overwrite old snapshots)
resource "google_storage_bucket_iam_member" "backup_snapshots_create_only" {
  bucket = google_storage_bucket.db_snapshots.name
  role   = "roles/storage.objectCreator"
  member = "serviceAccount:${google_service_account.backup.email}"
}

# Strictly scoped secret read: ONLY DATABASE_URL (zero Stripe, OpenRouter, or Auth secrets)
resource "google_secret_manager_secret_iam_member" "backup_db_secret" {
  project   = var.project_id
  secret_id = google_secret_manager_secret.app_secrets["DATABASE_URL"].secret_id
  role      = "roles/secretmanager.secretAccessor"
  member    = "serviceAccount:${google_service_account.backup.email}"
}

# Allow Cloud Scheduler (authenticating as sa-ep-backup) to invoke Cloud Run Job ep-db-snapshot
resource "google_project_iam_member" "backup_run_invoker" {
  project    = var.project_id
  role       = "roles/run.invoker"
  member     = "serviceAccount:${google_service_account.backup.email}"
  depends_on = [google_project_service.apis]
}

# Allow Cloud Build CD SA to act as sa-ep-backup when deploying/executing the pre-migration snapshot job
resource "google_service_account_iam_member" "cloudbuild_act_as_backup" {
  service_account_id = google_service_account.backup.name
  role               = "roles/iam.serviceAccountUser"
  member             = "serviceAccount:${google_service_account.cloudbuild.email}"
}

# Nightly Automated Cross-Provider PostgreSQL Snapshot (03:00 Asia/Bangkok -> Cloud Run Job ep-db-snapshot)
resource "google_cloud_scheduler_job" "nightly_db_snapshot" {
  project          = var.project_id
  region           = var.region
  name             = "ep-nightly-db-snapshot"
  description      = "Triggers serverless Cloud Run Job ep-db-snapshot nightly at 03:00 ICT (Neon PG 16 -> GCS db-snapshots)"
  schedule         = "0 3 * * *"
  time_zone        = "Asia/Bangkok"
  attempt_deadline = "180s"

  retry_config {
    retry_count = 1
  }

  http_target {
    http_method = "POST"
    uri         = "https://${var.region}-run.googleapis.com/apis/run.googleapis.com/v1/namespaces/${var.project_id}/jobs/ep-db-snapshot:run"
    oauth_token {
      service_account_email = google_service_account.backup.email
    }
  }

  depends_on = [
    google_project_service.apis,
    google_project_iam_member.backup_run_invoker,
  ]
}

# Standby GCE Disk Snapshot Schedule Policy (weekly Sunday 02:00 ICT, 7-day retention) for Stage 2 Hybrid Proxmox/K3s VM
resource "google_compute_resource_policy" "proxmox_disk_snapshot" {
  project     = var.project_id
  name        = "proxmox-weekly-disk-snapshot"
  region      = var.region
  description = "Weekly disk snapshot schedule (7-day retention) ready to attach to Stage 2 hybrid Proxmox/K3s VM disks"

  snapshot_schedule_policy {
    schedule {
      weekly_schedule {
        day_of_weeks {
          day        = "SUNDAY"
          start_time = "19:00" # 02:00 Asia/Bangkok (UTC+7)
        }
      }
    }
    retention_policy {
      max_retention_days    = 7
      on_source_disk_delete = "KEEP_AUTO_SNAPSHOTS"
    }
    snapshot_properties {
      storage_locations = [var.region]
      guest_flush       = true
      labels = {
        app        = "excuse-podium"
        managed_by = "terraform"
      }
    }
  }

  depends_on = [google_project_service.apis]
}
