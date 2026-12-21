# -*- coding: utf-8 -*-
import subprocess, json, base64, os, urllib.request, urllib.error, sys

REPO = "691129956/noel-particle-tree"
MSG = "初始化：3D 粒子圣诞树可自定义贺卡网页"

proc = subprocess.run(["git", "credential", "fill"],
                      input="protocol=https\nhost=github.com\n",
                      capture_output=True, text=True, encoding="utf-8")
token = None
for line in proc.stdout.splitlines():
    if line.startswith("password="):
        token = line.split("=", 1)[1].strip()
if not token:
    print("NO_TOKEN"); sys.exit(1)

H = {"Authorization": f"token {token}", "Accept": "application/vnd.github+json", "User-Agent": "local-deploy"}
API = f"https://api.github.com/repos/{REPO}"

def req(method, url, body=None):
    data = None
    h = dict(H)
    if body is not None:
        data = json.dumps(body).encode("utf-8")
        h["Content-Type"] = "application/json"
    r = urllib.request.Request(url, data=data, headers=h, method=method)
    try:
        with urllib.request.urlopen(r, timeout=120) as resp:
            return resp.status, resp.read().decode("utf-8")
    except urllib.error.HTTPError as e:
        return e.code, e.read().decode("utf-8")

# 需要上传的文件（按 .gitignore 规则过滤）
EXCLUDE_DIR = {".git"}
EXCLUDE_FILE = {"noel-christmas.html"}
files = []
for root, dirs, names in os.walk("."):
    dirs[:] = [d for d in dirs if d not in EXCLUDE_DIR]
    for n in names:
        if n in EXCLUDE_FILE or n.endswith(".pyc"):
            continue
        p = os.path.relpath(os.path.join(root, n), ".").replace("\\", "/")
        files.append(p)

print("files:", len(files))

# 取 main 当前 commit 与 tree
st, body = req("GET", f"{API}/git/ref/heads/main")
if st != 200:
    print("GET ref", st, body[:300]); sys.exit(1)
parent = json.loads(body)["object"]["sha"]
st, body = req("GET", f"{API}/git/commits/{parent}")
base_tree = json.loads(body)["tree"]["sha"]
print("parent:", parent)

# 创建 blob
entries = []
for p in files:
    raw = open(p, "rb").read()
    st, body = req("POST", f"{API}/git/blobs", {"content": base64.b64encode(raw).decode(), "encoding": "base64"})
    if st not in (200, 201):
        print("blob fail", p, st, body[:200]); sys.exit(1)
    entries.append({"path": p, "mode": "100644", "type": "blob", "sha": json.loads(body)["sha"]})
    print("blob ok", p, len(raw))

# 创建 tree
st, body = req("POST", f"{API}/git/trees", {"base_tree": base_tree, "tree": entries})
if st not in (200, 201):
    print("tree fail", st, body[:300]); sys.exit(1)
tree_sha = json.loads(body)["sha"]

# 创建 commit
st, body = req("POST", f"{API}/git/commits", {"message": MSG, "tree": tree_sha, "parents": [parent]})
if st not in (200, 201):
    print("commit fail", st, body[:300]); sys.exit(1)
commit_sha = json.loads(body)["sha"]

# 更新 ref
st, body = req("PATCH", f"{API}/git/refs/heads/main", {"sha": commit_sha, "force": False})
print("update ref:", st)
if st != 200:
    print(body[:300]); sys.exit(1)
print("commit:", commit_sha)
