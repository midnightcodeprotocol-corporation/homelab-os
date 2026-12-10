#!/usr/bin/env bash
# Tambah layanan ke dashboard lewat API Homelab OS.
# Pakai:  OS_ADMIN_TOKEN=xxx ./add-service.sh "Grup" "Nama" "icon.png" "http://192.168.1.x:port" "Deskripsi" [tab]
# Pantau otomatis memakai siteMonitor ke alamat yang sama.
OS_URL="${OS_URL:-http://192.168.1.3:8088}"
[ $# -ge 4 ] || { echo "Pakai: $0 Grup Nama icon url [deskripsi] [tab]"; exit 1; }
curl -fsS -X POST "$OS_URL/api/service" -H "X-Token: ${OS_ADMIN_TOKEN:?isi OS_ADMIN_TOKEN}" -H 'Content-Type: application/json' \
  -d "$(python3 -c 'import json,sys;g,n,i,u,d,t=(sys.argv[1:]+["",""])[:6];print(json.dumps(dict(group=g,name=n,icon=i,href=u,description=d,kind="siteMonitor",target=u,planned=False,tab=t)))' "$@")" \
  && echo " -> '$2' ditambahkan ke grup '$1'"
