output "audio_bucket_name" {
  value = google_storage_bucket.audio_clips.name
}

output "db_snapshots_bucket_name" {
  value = google_storage_bucket.db_snapshots.name
}

output "artifact_registry_repo" {
  value = "${var.region}-docker.pkg.dev/${var.project_id}/${google_artifact_registry_repository.containers.repository_id}"
}

output "nightly_stop_policy_self_link" {
  value = google_compute_resource_policy.proxmox_nightly_stop.self_link
}

output "disk_snapshot_policy_self_link" {
  value = google_compute_resource_policy.proxmox_disk_snapshot.self_link
}

output "billing_alerts_topic" {
  value = google_pubsub_topic.billing_alerts.id
}

output "service_accounts" {
  value = {
    api    = google_service_account.api.email
    worker = google_service_account.worker.email
    ops_fn = google_service_account.ops_fn.email
    backup = google_service_account.backup.email
  }
}
