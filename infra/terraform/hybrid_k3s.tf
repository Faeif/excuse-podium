# Sustainable Stage 2 Hybrid K3s + KEDA Worker Node (gated by var.enable_hybrid_k3s = false -> $0/hr).
# When enabled, provisions a single-command GCE VM (`my-proxmox-host`) attached to existing FinOps
# nightly-stop (22:00 ICT) + weekly disk snapshot policies, plus an OS-level self-destruct shutdown TTL.
# The exact same cloud-init bootstrap works on bare-metal Proxmox VE guest VMs in production.

resource "google_compute_instance" "hybrid_k3s" {
  count        = var.enable_hybrid_k3s ? 1 : 0
  project      = var.project_id
  name         = var.proxmox_vm_name
  machine_type = var.hybrid_k3s_machine_type
  zone         = var.zone
  tags         = ["ep-hybrid-k3s"]

  boot_disk {
    initialize_params {
      image = "debian-cloud/debian-12"
      size  = 30
      type  = "pd-balanced"
    }
  }

  network_interface {
    network = "default"
    access_config {}
  }

  service_account {
    email  = google_service_account.worker.email
    scopes = ["cloud-platform"]
  }

  resource_policies = [
    google_compute_resource_policy.proxmox_nightly_stop.self_link,
  ]

  metadata = {
    enable-oslogin = "FALSE"
    startup-script = <<-EOF
      #!/usr/bin/env bash
      set -euo pipefail
      # FinOps Layer 0 safety net: auto-shutdown after TTL minutes even if operator forgets destroy.
      shutdown -h +${var.hybrid_k3s_ttl_minutes} "FinOps TTL auto-shutdown (${var.hybrid_k3s_ttl_minutes}m)" || true

      if [ ! -f /var/lib/ep-k3s-bootstrapped ]; then
        apt-get update -qq
        apt-get install -y -qq curl ca-certificates jq gnupg apt-transport-https
        curl -sfL https://get.k3s.io | INSTALL_K3S_EXEC="--write-kubeconfig-mode=644 --disable=traefik" sh -
        export KUBECONFIG=/etc/rancher/k3s/k3s.yaml
        for i in $(seq 1 30); do
          kubectl get nodes >/dev/null 2>&1 && break
          sleep 2
        done
        # Install KEDA for Redis queue-depth autoscaling (1..12 pods)
        kubectl apply --server-side -f https://github.com/kedacore/keda/releases/download/v2.16.1/keda-2.16.1.yaml || true
        touch /var/lib/ep-k3s-bootstrapped
      fi
    EOF
  }

  depends_on = [
    google_project_service.apis,
    google_compute_resource_policy.proxmox_nightly_stop,
  ]
}

output "hybrid_k3s_instance_ip" {
  description = "External IP of the Hybrid K3s worker VM (null when enable_hybrid_k3s = false)"
  value       = var.enable_hybrid_k3s ? google_compute_instance.hybrid_k3s[0].network_interface[0].access_config[0].nat_ip : null
}
