locals {
  infra_admin_roles = toset([
    "roles/compute.instanceAdmin.v1",
    "roles/run.admin",
    "roles/pubsub.admin",
    "roles/secretmanager.admin",
    "roles/monitoring.admin",
    "roles/storage.admin",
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
}

resource "google_project_iam_member" "infra_admins" {
  for_each = local.infra_bindings
  project  = var.project_id
  role     = each.value.role
  member   = "user:${each.value.email}"
}

resource "google_project_iam_member" "developers" {
  for_each = local.developer_bindings
  project  = var.project_id
  role     = each.value.role
  member   = "user:${each.value.email}"
}

# Dedicated least-privilege Service Accounts per service (SECURITY.md §4)
resource "google_service_account" "api" {
  account_id   = "sa-ep-api"
  display_name = "Excuse Podium API (Cloud Run)"
}

resource "google_service_account" "worker" {
  account_id   = "sa-ep-worker"
  display_name = "Excuse Podium AI Worker (Proxmox / K3s)"
}

resource "google_service_account" "ops_fn" {
  account_id   = "sa-ep-ops-fn"
  display_name = "Excuse Podium Ops & FinOps Kill-Switch (Cloud Function)"
}

# Scoped runtime permissions for ops-fn: stop VM only (cannot create VMs or edit billing)
resource "google_project_iam_custom_role" "vm_stopper" {
  role_id     = "epFinopsVmStopper"
  title       = "Excuse Podium FinOps VM Stopper"
  description = "Allows ops-fn kill-switch to stop Compute Engine instances on 100% budget breach."
  permissions = [
    "compute.instances.get",
    "compute.instances.stop",
  ]
}

resource "google_project_iam_member" "ops_fn_vm_stopper" {
  project = var.project_id
  role    = google_project_iam_custom_role.vm_stopper.id
  member  = "serviceAccount:${google_service_account.ops_fn.email}"
}
