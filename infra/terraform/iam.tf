locals {
  infra_admin_roles = toset([
    "roles/compute.instanceAdmin.v1",
    "roles/iam.serviceAccountUser",
    "roles/run.admin",
    "roles/pubsub.admin",
    "roles/secretmanager.admin",
    "roles/monitoring.admin",
    "roles/storage.admin",
    "roles/artifactregistry.writer",
    "roles/logging.viewer",
    "roles/cloudbuild.builds.editor",
  ])

  developer_roles = toset([
    "roles/run.developer",
    "roles/logging.viewer",
    "roles/monitoring.viewer",
    "roles/artifactregistry.writer",
  ])

  infra_bindings = {
    for pair in setproduct(var.infra_admin_emails, local.infra_admin_roles) :
    "${pair[0]}:${pair[1]}" => { email = pair[0], role = pair[1] }
  }

  developer_bindings = {
    for pair in setproduct(var.developer_emails, local.developer_roles) :
    "${pair[0]}:${pair[1]}" => { email = pair[0], role = pair[1] }
  }

  api_secret_ids = toset([
    "DATABASE_URL",
    "REDIS_URL",
    "BETTER_AUTH_SECRET",
    "ROOM_TOKEN_SECRET",
    "GOOGLE_CLIENT_ID",
    "GOOGLE_CLIENT_SECRET",
    "STRIPE_SECRET_KEY",
    "STRIPE_WEBHOOK_SECRET",
    "STRIPE_LIVE_SECRET_KEY",
    "STRIPE_LIVE_WEBHOOK_SECRET",
    "GEMINI_API_KEY",
    "OPENROUTER_API_KEY",
    "SONIOX_API_KEY",
    "LIVEKIT_URL",
    "LIVEKIT_API_KEY",
    "LIVEKIT_API_SECRET",
    "INTERNAL_PROXY_SECRET",
  ])

  worker_secret_ids = toset([
    "REDIS_URL",
    "GEMINI_API_KEY",
    "OPENROUTER_API_KEY",
    "SONIOX_API_KEY",
    "LIVEKIT_API_KEY",
    "LIVEKIT_API_SECRET",
  ])
}

resource "google_project_iam_member" "infra_admins" {
  for_each   = local.infra_bindings
  project    = var.project_id
  role       = each.value.role
  member     = "user:${each.value.email}"
  depends_on = [google_project_service.apis]
}

resource "google_project_iam_member" "developers" {
  for_each   = local.developer_bindings
  project    = var.project_id
  role       = each.value.role
  member     = "user:${each.value.email}"
  depends_on = [google_project_service.apis]
}

# Dedicated least-privilege Service Accounts per service (SECURITY.md §4)
resource "google_service_account" "api" {
  project      = var.project_id
  account_id   = "sa-ep-api"
  display_name = "Excuse Podium API (Cloud Run)"
  depends_on   = [google_project_service.apis]
}

resource "google_service_account" "web" {
  project      = var.project_id
  account_id   = "sa-ep-web"
  display_name = "Excuse Podium Web Frontend (Cloud Run Static/Proxy — Zero Permissions)"
  depends_on   = [google_project_service.apis]
}

resource "google_service_account" "worker" {
  project      = var.project_id
  account_id   = "sa-ep-worker"
  display_name = "Excuse Podium AI Worker (Proxmox / K3s)"
  depends_on   = [google_project_service.apis]
}

resource "google_service_account" "ops_fn" {
  project      = var.project_id
  account_id   = "sa-ep-ops-fn"
  display_name = "Excuse Podium Ops & FinOps Kill-Switch (Cloud Function)"
  depends_on   = [google_project_service.apis]
}

# API SA needs signBlob on itself to mint GCS v4 signed URLs on Cloud Run
resource "google_service_account_iam_member" "api_sign_blob" {
  service_account_id = google_service_account.api.name
  role               = "roles/iam.serviceAccountTokenCreator"
  member             = "serviceAccount:${google_service_account.api.email}"
}

# Scoped runtime permissions for ops-fn & GCE instance schedule: stop/start only
resource "google_project_iam_custom_role" "vm_stopper" {
  project     = var.project_id
  role_id     = "epFinopsVmStopper"
  title       = "Excuse Podium FinOps VM Stopper"
  description = "Allows ops-fn kill-switch to stop the Proxmox VM on 100% budget breach."
  permissions = [
    "compute.instances.get",
    "compute.instances.stop",
  ]
  depends_on = [google_project_service.apis]
}

resource "google_project_iam_member" "ops_fn_vm_stopper" {
  project = var.project_id
  role    = google_project_iam_custom_role.vm_stopper.name
  member  = "serviceAccount:${google_service_account.ops_fn.email}"

  condition {
    title       = "only-proxmox-vm"
    description = "Restrict stop permission strictly to the Proxmox VM instance."
    expression  = "resource.name.endsWith('/instances/${var.proxmox_vm_name}')"
  }
}

# Compute Engine service agent requires explicit start/stop permissions for Instance Schedule policies
resource "google_project_iam_custom_role" "compute_scheduler" {
  project     = var.project_id
  role_id     = "epComputeInstanceScheduler"
  title       = "Excuse Podium Instance Schedule Runner"
  description = "Grants Compute Engine service agent start/stop permissions for nightly VM stop."
  permissions = [
    "compute.instances.start",
    "compute.instances.stop",
  ]
  depends_on = [google_project_service.apis]
}

resource "google_project_iam_member" "compute_agent_scheduler" {
  project = var.project_id
  role    = google_project_iam_custom_role.compute_scheduler.name
  member  = "serviceAccount:service-${data.google_project.current.number}@compute-system.iam.gserviceaccount.com"
}

# Scoped Secret Manager access per service account
resource "google_secret_manager_secret_iam_member" "api_secrets" {
  for_each  = local.api_secret_ids
  project   = var.project_id
  secret_id = google_secret_manager_secret.app_secrets[each.value].secret_id
  role      = "roles/secretmanager.secretAccessor"
  member    = "serviceAccount:${google_service_account.api.email}"
}

resource "google_secret_manager_secret_iam_member" "worker_secrets" {
  for_each  = local.worker_secret_ids
  project   = var.project_id
  secret_id = google_secret_manager_secret.app_secrets[each.value].secret_id
  role      = "roles/secretmanager.secretAccessor"
  member    = "serviceAccount:${google_service_account.worker.email}"
}

resource "google_secret_manager_secret_iam_member" "web_proxy_secret" {
  project   = var.project_id
  secret_id = google_secret_manager_secret.app_secrets["INTERNAL_PROXY_SECRET"].secret_id
  role      = "roles/secretmanager.secretAccessor"
  member    = "serviceAccount:${google_service_account.web.email}"
}

resource "google_secret_manager_secret_iam_member" "ops_fn_discord_secret" {
  project   = var.project_id
  secret_id = google_secret_manager_secret.app_secrets["DISCORD_WEBHOOK_URL"].secret_id
  role      = "roles/secretmanager.secretAccessor"
  member    = "serviceAccount:${google_service_account.ops_fn.email}"
}

resource "google_secret_manager_secret_iam_member" "ops_fn_discord_channel_secrets" {
  for_each  = toset(["DISCORD_WEBHOOK_CRITICAL", "DISCORD_WEBHOOK_OPS", "DISCORD_WEBHOOK_MOD"])
  project   = var.project_id
  secret_id = google_secret_manager_secret.app_secrets[each.value].secret_id
  role      = "roles/secretmanager.secretAccessor"
  member    = "serviceAccount:${google_service_account.ops_fn.email}"
}

# Cloud Functions Gen 2 Eventarc trigger identity permissions for sa-ep-ops-fn
resource "google_project_iam_member" "ops_fn_eventarc_receiver" {
  project    = var.project_id
  role       = "roles/eventarc.eventReceiver"
  member     = "serviceAccount:${google_service_account.ops_fn.email}"
  depends_on = [google_project_service.apis]
}

resource "google_project_iam_member" "ops_fn_run_invoker" {
  project    = var.project_id
  role       = "roles/run.invoker"
  member     = "serviceAccount:${google_service_account.ops_fn.email}"
  depends_on = [google_project_service.apis]
}

# Allow Google-managed Pub/Sub service agent to mint OIDC tokens as sa-ep-worker for private Cloud Run Push
resource "google_service_account_iam_member" "pubsub_token_creator_worker" {
  service_account_id = google_service_account.worker.name
  role               = "roles/iam.serviceAccountTokenCreator"
  member             = "serviceAccount:service-${data.google_project.current.number}@gcp-sa-pubsub.iam.gserviceaccount.com"
  depends_on         = [google_project_service.apis]
}

# Allow Google-managed Pub/Sub service agent to ack/forward messages to Dead-Letter Topics
resource "google_project_iam_member" "pubsub_agent_dlq_subscriber" {
  project    = var.project_id
  role       = "roles/pubsub.subscriber"
  member     = "serviceAccount:service-${data.google_project.current.number}@gcp-sa-pubsub.iam.gserviceaccount.com"
  depends_on = [google_project_service.apis]
}

# Scoped Cloud Build deploy permissions (Artifact Registry push + Cloud Run deploy as sa-ep-api / sa-ep-web only)
resource "google_project_iam_member" "cloudbuild_run_admin" {
  project    = var.project_id
  role       = "roles/run.admin"
  member     = "serviceAccount:${data.google_project.current.number}@cloudbuild.gserviceaccount.com"
  depends_on = [google_project_service.apis]
}

resource "google_project_iam_member" "cloudbuild_ar_writer" {
  project    = var.project_id
  role       = "roles/artifactregistry.writer"
  member     = "serviceAccount:${data.google_project.current.number}@cloudbuild.gserviceaccount.com"
  depends_on = [google_project_service.apis]
}

resource "google_service_account_iam_member" "cloudbuild_act_as_api" {
  service_account_id = google_service_account.api.name
  role               = "roles/iam.serviceAccountUser"
  member             = "serviceAccount:${data.google_project.current.number}@cloudbuild.gserviceaccount.com"
}

resource "google_service_account_iam_member" "cloudbuild_act_as_web" {
  service_account_id = google_service_account.web.name
  role               = "roles/iam.serviceAccountUser"
  member             = "serviceAccount:${data.google_project.current.number}@cloudbuild.gserviceaccount.com"
}

resource "google_project_iam_member" "cloudbuild_secret_viewer" {
  project    = var.project_id
  role       = "roles/secretmanager.viewer"
  member     = "serviceAccount:${data.google_project.current.number}@cloudbuild.gserviceaccount.com"
  depends_on = [google_project_service.apis]
}
