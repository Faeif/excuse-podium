# GCP-Native Cloud CDN + Cloud Armor + Serverless NEG (240-229 GCP-First Architecture).
# Gated behind `var.enable_cloud_cdn` (default false) so zero fixed LB cost (~$18/mo) is incurred
# until a custom domain is purchased, and can be cleanly toggled off post-6 Jan 2027 FinOps cutover.

resource "google_compute_global_address" "cdn_ip" {
  count      = var.enable_cloud_cdn ? 1 : 0
  project    = var.project_id
  name       = "ep-cdn-global-ip"
  depends_on = [google_project_service.apis]
}

resource "google_compute_region_network_endpoint_group" "web_neg" {
  count                 = var.enable_cloud_cdn ? 1 : 0
  project               = var.project_id
  name                  = "ep-web-serverless-neg"
  region                = var.region
  network_endpoint_type = "SERVERLESS"

  cloud_run {
    service = var.web_cloud_run_service
  }

  depends_on = [google_project_service.apis]
}

resource "google_compute_security_policy" "edge_armor" {
  count   = var.enable_cloud_cdn ? 1 : 0
  project = var.project_id
  name    = "ep-edge-cloud-armor"

  rule {
    action   = "throttle"
    priority = 1000
    match {
      versioned_expr = "SRC_IPS_V1"
      config {
        src_ip_ranges = ["*"]
      }
    }
    rate_limit_options {
      conform_action = "allow"
      exceed_action  = "deny(429)"
      enforce_on_key = "IP"
      rate_limit_threshold {
        count        = 1200
        interval_sec = 60
      }
    }
    description = "Classroom NAT-safe baseline L7 edge throttle"
  }

  rule {
    action   = "allow"
    priority = 2147483647
    match {
      versioned_expr = "SRC_IPS_V1"
      config {
        src_ip_ranges = ["*"]
      }
    }
    description = "Default allow"
  }

  depends_on = [google_project_service.apis]
}

resource "google_compute_backend_service" "web_cdn" {
  count                 = var.enable_cloud_cdn ? 1 : 0
  project               = var.project_id
  name                  = "ep-web-cdn-backend"
  protocol              = "HTTP"
  load_balancing_scheme = "EXTERNAL_MANAGED"
  enable_cdn            = true
  security_policy       = google_compute_security_policy.edge_armor[0].id

  # Forward verified GCP edge client IP & country code to ep-web/ep-api for rate-limiting & PPP pricing.
  custom_request_headers = [
    "X-Client-IP: {client_ip}",
    "X-Client-Region: {client_region}",
  ]

  cdn_policy {
    # Respect origin Cache-Control headers so /assets/* caches 1y while /api/*, /sw.js, /manifest.webmanifest bypass cleanly.
    cache_mode = "USE_ORIGIN_HEADERS"
    cache_key_policy {
      include_host         = true
      include_protocol     = true
      include_query_string = true
    }
  }

  backend {
    group = google_compute_region_network_endpoint_group.web_neg[0].id
  }

  depends_on = [google_project_service.apis]
}

resource "google_compute_backend_bucket" "story_voices_cdn" {
  count       = var.enable_cloud_cdn ? 1 : 0
  project     = var.project_id
  name        = "ep-story-voices-cdn"
  bucket_name = google_storage_bucket.story_voices.name
  enable_cdn  = true

  cdn_policy {
    cache_mode  = "CACHE_ALL_STATIC"
    default_ttl = 86400
    max_ttl     = 31536000
  }

  depends_on = [google_project_service.apis]
}

resource "google_compute_url_map" "web_cdn" {
  count           = var.enable_cloud_cdn ? 1 : 0
  project         = var.project_id
  name            = "ep-web-cdn-map"
  default_service = google_compute_backend_service.web_cdn[0].id
}

resource "google_compute_managed_ssl_certificate" "web_cdn" {
  count   = var.enable_cloud_cdn && var.cdn_domain != "" ? 1 : 0
  project = var.project_id
  name    = "ep-web-cdn-cert"

  managed {
    domains = [var.cdn_domain]
  }
}

resource "google_compute_target_https_proxy" "web_cdn" {
  count            = var.enable_cloud_cdn && var.cdn_domain != "" ? 1 : 0
  project          = var.project_id
  name             = "ep-web-https-proxy"
  url_map          = google_compute_url_map.web_cdn[0].id
  ssl_certificates = [google_compute_managed_ssl_certificate.web_cdn[0].id]
}

resource "google_compute_global_forwarding_rule" "web_https" {
  count                 = var.enable_cloud_cdn && var.cdn_domain != "" ? 1 : 0
  project               = var.project_id
  name                  = "ep-web-https-forwarding-rule"
  ip_protocol           = "TCP"
  load_balancing_scheme = "EXTERNAL_MANAGED"
  port_range            = "443"
  target                = google_compute_target_https_proxy.web_cdn[0].id
  ip_address            = google_compute_global_address.cdn_ip[0].id
}
