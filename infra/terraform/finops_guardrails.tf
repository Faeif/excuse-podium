# FinOps Layer 1: Native GCP Instance Schedule — stops Proxmox VM automatically every night at 22:00 ICT
resource "google_compute_resource_policy" "proxmox_nightly_stop" {
  project     = var.project_id
  name        = "proxmox-nightly-stop"
  region      = var.region
  description = "Stops ${var.proxmox_vm_name} nightly at 22:00 Asia/Bangkok to prevent overnight credit drain"

  instance_schedule_policy {
    time_zone = "Asia/Bangkok"
    vm_stop_schedule {
      schedule = "0 22 * * *"
    }
  }

  depends_on = [
    google_project_service.apis,
    google_project_iam_member.compute_agent_scheduler,
  ]
}

# FinOps Layer 2: Billing Budget (~10% of $300 Free Trial) -> Pub/Sub billing-alerts -> ops-fn Discord & 100% VM kill-switch
resource "google_billing_budget" "sda_guard" {
  billing_account = var.billing_account_id
  display_name    = "sda-excuse-podium-${var.budget_amount}${lower(var.budget_currency)}-cap"

  budget_filter {
    projects = ["projects/${data.google_project.current.number}"]
    # CRITICAL: EXCLUDE_ALL_CREDITS so spend is measured against gross usage of the $300 Free Trial
    credit_types_treatment = "EXCLUDE_ALL_CREDITS"
  }

  amount {
    specified_amount {
      currency_code = var.budget_currency
      units         = tostring(var.budget_amount)
    }
  }

  threshold_rules { threshold_percent = 0.25 }
  threshold_rules { threshold_percent = 0.50 }
  threshold_rules { threshold_percent = 0.75 }
  threshold_rules { threshold_percent = 0.90 }
  threshold_rules { threshold_percent = 1.00 }

  all_updates_rule {
    pubsub_topic   = google_pubsub_topic.billing_alerts.id
    schema_version = "1.0"
  }

  depends_on = [
    google_project_service.apis,
    google_pubsub_topic_iam_member.billing_budget_publisher,
  ]
}
