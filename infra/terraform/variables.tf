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

variable "budget_currency" {
  type        = string
  default     = "THB"
  description = "ISO-4217 currency code matching the GCP Billing Account currency (e.g. THB or USD)"
  validation {
    condition     = can(regex("^[A-Z]{3}$", var.budget_currency))
    error_message = "budget_currency must be a 3-letter uppercase ISO-4217 currency code (e.g. THB, USD)."
  }
}

variable "budget_amount" {
  type        = number
  default     = 1000
  description = "FinOps Layer 2 hard alert/kill-switch cap in budget_currency (~10% of $300 Free Trial: 1000 THB or 30 USD, excluding credits)"
  validation {
    condition     = var.budget_amount >= 5 && var.budget_amount <= 5000
    error_message = "budget_amount must stay between 5 and 5000 (in budget_currency) for course safety."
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

variable "alert_notification_emails" {
  type        = list(string)
  default     = []
  description = "Optional email addresses notified by Cloud Monitoring alert policies"
}

variable "cloudbuild_github_connection" {
  type        = string
  default     = "github-faeif"
  description = "Cloud Build 2nd-gen GitHub host connection name in var.region"
}

variable "cloudbuild_github_repo" {
  type        = string
  default     = "Faeif-excuse-podium"
  description = "Cloud Build 2nd-gen linked GitHub repository resource name"
}

variable "story_reviewers" {
  type        = string
  default     = ""
  description = "Plus-separated (+) Better Auth user IDs allowed to review community stories (injected into Cloud Build CD triggers)"
}

variable "enable_hybrid_k3s" {
  type        = bool
  default     = false
  description = "Provision Stage 2 Hybrid K3s + KEDA Worker VM (my-proxmox-host) with nightly auto-stop & OS self-destruct TTL ($0/hr when false)"
}

variable "hybrid_k3s_machine_type" {
  type        = string
  default     = "e2-standard-2"
  description = "GCE machine type for the optional Hybrid K3s + KEDA worker node"
}

variable "hybrid_k3s_ttl_minutes" {
  type        = number
  default     = 120
  description = "OS-level auto-shutdown TTL (minutes) on temporary Hybrid K3s VMs as FinOps Layer 0 safety net"
}

variable "enable_cloud_cdn" {
  type        = bool
  default     = false
  description = "Enable GCP External Global Load Balancer + Cloud CDN + Cloud Armor (keep false until a custom domain is attached; toggle false post-6 Jan 2027 to cut ~$18/mo fixed LB cost)"
}

variable "cdn_domain" {
  type        = string
  default     = ""
  description = "Custom HTTPS domain for Google-managed SSL certificate when enable_cloud_cdn = true"
}

variable "web_cloud_run_service" {
  type        = string
  default     = "ep-web"
  description = "Cloud Run service name fronted by Cloud CDN Serverless NEG when enable_cloud_cdn = true"
}
