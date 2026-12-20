variable "project_id" {
  type        = string
  description = "GCP project ID for Excuse Podium (240-229 SDA)"
}

variable "billing_account_id" {
  type        = string
  description = "GCP Billing Account ID (format: 012345-6789AB-CDEF01)"
  validation {
    condition     = can(regex("^[A-Z0-9]{6}-[A-Z0-9]{6}-[A-Z0-9]{6}$", var.billing_account_id))
    error_message = "billing_account_id must match XXXXXX-XXXXXX-XXXXXX."
  }
}

variable "region" {
  type        = string
  default     = "asia-southeast1"
  description = "Primary GCP region (Singapore — lowest latency to PSU Thailand)"
}

variable "zone" {
  type        = string
  default     = "asia-southeast1-b"
  description = "Primary GCP zone for optional Proxmox nested-virtualization VM"
}

variable "app_origin" {
  type        = string
  description = "Exact HTTPS origin of the web app (used in GCS bucket CORS for uploads and Web Audio replay)"
  validation {
    condition     = can(regex("^https?://[^/]+$", var.app_origin))
    error_message = "app_origin must be a scheme + host origin without a trailing slash."
  }
}

variable "extra_cors_origins" {
  type        = list(string)
  default     = []
  description = "Optional extra CORS origins (e.g. [\"http://localhost:5173\"] for dev only; keep empty in prod)"
}

variable "budget_amount_usd" {
  type        = number
  default     = 30
  description = "FinOps Layer 2 hard alert/kill-switch cap in USD (10% of $300 Free Trial, excluding credits)"
  validation {
    condition     = var.budget_amount_usd >= 5 && var.budget_amount_usd <= 100
    error_message = "budget_amount_usd must stay between 5 and 100 USD for course safety."
  }
}

variable "proxmox_vm_name" {
  type        = string
  default     = "my-proxmox-host"
  description = "Target Compute Engine instance name stopped nightly at 22:00 and on 100% budget kill-switch"
}

variable "infra_admin_emails" {
  type        = list(string)
  default     = []
  description = "Team member emails granted scoped infra admin roles (least privilege, not project Owner)"
}

variable "developer_emails" {
  type        = list(string)
  default     = []
  description = "Team member emails granted developer/viewer roles (Cloud Run dev, logs, monitoring, AR writer)"
}
