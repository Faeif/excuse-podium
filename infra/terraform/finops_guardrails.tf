# FinOps Layer 1: Native GCP Instance Schedule — stops Proxmox VM automatically every night at 22:00 ICT
resource "google_compute_resource_policy" "proxmox_nightly_stop" {
  name        = "proxmox-nightly-stop"
  region      = var.region
  description = "Stops ${var.proxmox_vm_name} nightly at 22:00 Asia/Bangkok to prevent overnight credit drain"

  instance_schedule_policy {
    time_zone = "Asia/Bangkok"
    vm_stop_schedule {
      schedule = "0 22 * * *"
    }
  }
}

# FinOps Layer 2: $30 Billing Budget -> Pub/Sub billing-alerts -> ops-fn Discord & 100% VM kill-switch
resource "google_billing_budget" "sda_guard" {
  billing_account = var.billing_account_id
  display_name    = "sda-excuse-podium-${var.budget_amount_usd}usd-cap"

  budget_filter {
    projects = ["projects/${var.project_number}"]
  }

  amount {
    specified_amount {
      currency_code = "USD"
      units         = tostring(var.budget_amount_usd)
    }
  }

  threshold_rules { threshold_percent = 0.25 }
  threshold_rules { threshold_percent = 0.50 }
  threshold_rules { threshold_percent = 0.75 }
  threshold_rules { threshold_percent = 0.90 }
  threshold_rules { threshold_percent = 1.00 }

  all_updates_rule {
    pubsub_topic = google_pubsub_topic.billing_alerts.id
  }
}
