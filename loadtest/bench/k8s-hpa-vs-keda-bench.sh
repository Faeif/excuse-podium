#!/usr/bin/env bash
# Real Kubernetes Autoscaling A/B Shootout: CPU-Only HPA (70%) vs KEDA Redis Queue-Depth (1..12).
# Runs cleanly on OrbStack Local K8s ($0) or GCE K3s VM.
set -euo pipefail

NS="${BENCH_NAMESPACE:-ep-k8s-bench}"
OUT_FILE="${OUT_FILE:-docs/reports/benchmarks/2026-12-29/raw/k8s-hpa-vs-keda.json}"
QUEUE_BURST="${QUEUE_BURST:-48}"
DURATION_SEC="${DURATION_SEC:-75}"

echo "[K8s Bench] Checking cluster reachability..."
kubectl cluster-info >/dev/null

kubectl create namespace "${NS}" --dry-run=client -o yaml | kubectl apply -f -

# 1. Deploy Redis 7 inside benchmark namespace
cat <<'EOF' | kubectl -n "${NS}" apply -f -
apiVersion: apps/v1
kind: Deployment
metadata:
  name: bench-redis
spec:
  replicas: 1
  selector:
    matchLabels:
      app: bench-redis
  template:
    metadata:
      labels:
        app: bench-redis
    spec:
      containers:
        - name: redis
          image: redis:7-alpine
          ports:
            - containerPort: 6379
          resources:
            requests: { cpu: 100m, memory: 128Mi }
            limits: { cpu: 500m, memory: 256Mi }
---
apiVersion: v1
kind: Service
metadata:
  name: bench-redis
spec:
  selector:
    app: bench-redis
  ports:
    - port: 6379
      targetPort: 6379
EOF
kubectl -n "${NS}" rollout status deployment/bench-redis --timeout=90s

# 2. Deploy I/O-bound worker (simulates 2.0s LLM+TTS network wait per turn on ep:turns:queue)
cat <<'EOF' | kubectl -n "${NS}" apply -f -
apiVersion: apps/v1
kind: Deployment
metadata:
  name: ep-worker
  labels:
    app: ep-worker
spec:
  replicas: 1
  selector:
    matchLabels:
      app: ep-worker
  template:
    metadata:
      labels:
        app: ep-worker
    spec:
      containers:
        - name: worker
          image: python:3.12-alpine
          command:
            - python
            - -u
            - -c
            - |
              import socket, time, os
              # Zero-dependency RESP Redis BLPOP consumer simulating 2.0s I/O-bound AI turn
              def connect():
                  s = socket.create_connection(("bench-redis", 6379), timeout=10)
                  return s
              def resp_cmd(sock, *args):
                  payload = f"*{len(args)}\r\n" + "".join(f"${len(a)}\r\n{a}\r\n" for a in args)
                  sock.sendall(payload.encode())
                  data = sock.recv(4096)
                  return data
              s = connect()
              print("worker ready", flush=True)
              while True:
                  try:
                      out = resp_cmd(s, "LPOP", "ep:turns:queue")
                      if out.startswith(b"$-1"):
                          time.sleep(0.25)
                          continue
                      # Simulate 2.0s Gemini + Soniox I/O wait (low CPU ~2-5%, identical to real AI turns)
                      time.sleep(2.0)
                  except Exception as e:
                      print("reconnect:", e, flush=True)
                      time.sleep(1)
                      s = connect()
          resources:
            requests: { cpu: 100m, memory: 64Mi }
            limits: { cpu: 500m, memory: 128Mi }
EOF
kubectl -n "${NS}" rollout status deployment/ep-worker --timeout=90s

push_burst() {
  local count="$1"
  kubectl -n "${NS}" exec deploy/bench-redis -- sh -c "redis-cli DEL ep:turns:queue >/dev/null && for i in \$(seq 1 ${count}); do redis-cli RPUSH ep:turns:queue \"turn-\$i\" >/dev/null; done && redis-cli LLEN ep:turns:queue"
}

sample_loop() {
  local label="$1"
  local tmp_jsonl="$2"
  : > "${tmp_jsonl}"
  local start_ts
  start_ts=$(date +%s)
  local drained_at="null"
  for elapsed in $(seq 0 3 "${DURATION_SEC}"); do
    local now_ts
    now_ts=$(date +%s)
    local real_elapsed=$((now_ts - start_ts))
    local qlen
    qlen=$(kubectl -n "${NS}" exec deploy/bench-redis -- redis-cli LLEN ep:turns:queue 2>/dev/null | tr -d '\r' || echo 0)
    local pods
    pods=$(kubectl -n "${NS}" get pods -l app=ep-worker --field-selector=status.phase=Running --no-headers 2>/dev/null | wc -l | tr -d ' ')
    if [[ "${qlen}" == "0" && "${drained_at}" == "null" && "${real_elapsed}" -gt 0 ]]; then
      drained_at="${real_elapsed}"
    fi
    echo "{\"elapsedSec\":${real_elapsed},\"queueLen\":${qlen},\"pods\":${pods}}" >> "${tmp_jsonl}"
    echo "[${label}] t=${real_elapsed}s queue=${qlen} pods=${pods}"
    sleep 3
  done
}

TMP_DIR=$(mktemp -d)
trap 'rm -rf "${TMP_DIR}"' EXIT

# --- RUN A: CPU-Only HPA (70% target) ---
echo "[K8s Bench] === RUN A: CPU-Only HPA (worker-hpa.yaml) ==="
kubectl -n "${NS}" delete scaledobject ep-worker-keda --ignore-not-found >/dev/null 2>&1 || true
kubectl -n "${NS}" scale deployment/ep-worker --replicas=1
kubectl -n "${NS}" rollout status deployment/ep-worker --timeout=60s
cat <<'EOF' | kubectl -n "${NS}" apply -f -
apiVersion: autoscaling/v2
kind: HorizontalPodAutoscaler
metadata:
  name: ep-worker-hpa
spec:
  scaleTargetRef:
    apiVersion: apps/v1
    kind: Deployment
    name: ep-worker
  minReplicas: 1
  maxReplicas: 12
  metrics:
    - type: Resource
      resource:
        name: cpu
        target:
          type: Utilization
          averageUtilization: 70
EOF
sleep 5
push_burst "${QUEUE_BURST}"
sample_loop "HPA" "${TMP_DIR}/hpa.jsonl"
kubectl -n "${NS}" delete hpa ep-worker-hpa --ignore-not-found

# --- RUN B: KEDA Queue-Depth ScaledObject ---
echo "[K8s Bench] === RUN B: KEDA Redis Queue-Depth (1..12 pods) ==="
if ! kubectl get crd scaledobjects.keda.sh >/dev/null 2>&1; then
  echo "[K8s Bench] Installing KEDA v2.16.1 operator..."
  kubectl apply --server-side -f https://github.com/kedacore/keda/releases/download/v2.16.1/keda-2.16.1.yaml
  kubectl -n keda rollout status deployment/keda-operator --timeout=180s
  kubectl -n keda rollout status deployment/keda-operator-metrics-apiserver --timeout=180s
fi

kubectl -n "${NS}" scale deployment/ep-worker --replicas=1
kubectl -n "${NS}" rollout status deployment/ep-worker --timeout=60s
cat <<EOF | kubectl -n "${NS}" apply -f -
apiVersion: keda.sh/v1alpha1
kind: ScaledObject
metadata:
  name: ep-worker-keda
spec:
  scaleTargetRef:
    name: ep-worker
  pollingInterval: 5
  cooldownPeriod: 20
  minReplicaCount: 1
  maxReplicaCount: 12
  triggers:
    - type: redis
      metadata:
        address: bench-redis.${NS}.svc.cluster.local:6379
        listName: ep:turns:queue
        listLength: "4"
        activationListLength: "1"
EOF
sleep 5
push_burst "${QUEUE_BURST}"
sample_loop "KEDA" "${TMP_DIR}/keda.jsonl"

# Assemble JSON output cleanly using Python3 (portable across macOS & Debian/K3s VMs)
python3 - "${TMP_DIR}/hpa.jsonl" "${TMP_DIR}/keda.jsonl" "${OUT_FILE}" "$(kubectl config current-context)" "${QUEUE_BURST}" <<'PYEOF'
import json, sys
from datetime import datetime, timezone
from pathlib import Path

def parse(p):
    return [json.loads(line) for line in Path(p).read_text().splitlines() if line.strip()]

hpa = parse(sys.argv[1])
keda = parse(sys.argv[2])

def summarize(arr):
    drained = next((r["elapsedSec"] for r in arr if r["elapsedSec"] > 0 and r["queueLen"] == 0), None)
    scaled = next((r["elapsedSec"] for r in arr if r["pods"] > 1), None)
    return {
        "peakPods": max((r["pods"] for r in arr), default=1),
        "endQueueLen": arr[-1]["queueLen"] if arr else 0,
        "drainedAtSec": drained,
        "timeToScaleAbove1Sec": scaled,
    }

out = {
    "timestamp": datetime.now(timezone.utc).isoformat(),
    "clusterContext": sys.argv[4],
    "queueBurst": int(sys.argv[5]),
    "simulatedTurnIoSec": 2.0,
    "hpaSummary": summarize(hpa),
    "kedaSummary": summarize(keda),
    "hpa": hpa,
    "keda": keda,
}
Path(sys.argv[3]).write_text(json.dumps(out, indent=2))
print(json.dumps({"hpaSummary": out["hpaSummary"], "kedaSummary": out["kedaSummary"]}, indent=2))
PYEOF

# Clean up benchmark namespace
kubectl delete namespace "${NS}" --wait=false >/dev/null 2>&1 || true
echo "[K8s Bench] Saved results to ${OUT_FILE}"
