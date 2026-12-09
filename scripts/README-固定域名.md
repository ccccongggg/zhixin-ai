# 换固定域名（评审前必做，约 10 分钟）

免费隧道实测都不行：

| 方案 | 实测问题 |
|---|---|
| `trycloudflare` 快速隧道 | `429 Tunnelstore request failed`、API 超时、进程被回收、域名每次都变 |
| `localhost.run` SSH 隧道 | 请求被拖慢 25–60 秒、域名周期轮换、隧道频繁断 |

**唯一可靠方案是 Cloudflare 命名隧道** —— 永久域名、免费、**不需要自有域名**、不限流、可开机自启。

---

## 三步

### 1. 注册 Cloudflare 账号（免费）

<https://dash.cloudflare.com/sign-up>

### 2. 登录授权并创建隧道

```bash
"/c/Program Files (x86)/cloudflared/cloudflared.exe" tunnel login
"/c/Program Files (x86)/cloudflared/cloudflared.exe" tunnel create zhixin-ai
```

记下输出的 **Tunnel ID**。

### 3. 填配置

```bash
cd E:/AI软件项目-知心AI
cp .cloudflare-tunnel.env.example .cloudflare-tunnel.env
# 编辑 .cloudflare-tunnel.env，把 TUNNEL_ID 填成上一步的值
```

### 4. 加 Public Hostname

Cloudflare 控制台 → 你的隧道 → **Public Hostname** 添加一条：

| 字段 | 值 |
|---|---|
| Subdomain | `zhixin`（或任意） |
| Type | `HTTP` |
| URL | `localhost:5182`（有生产构建时）或 `localhost:5181` |

得到的 `https://zhixin.<你的域名>.cfargotunnel.com` 就是**永久固定地址**，填进提交表单后再不用换。

---

## 切换计划任务

三个计划任务已注册（`ZhixinAI-Server` / `ZhixinAI-Web` / `ZhixinAI-Tunnel`），登录时自动拉起。
换成命名隧道后，把 `ZhixinAI-Tunnel` 的执行脚本换成 `run-tunnel-cloudflare.sh`：

```powershell
$root = "E:\AI软件项目-知心AI"
$bash = "C:\Program Files\Git\bin\bash.exe"
Unregister-ScheduledTask -TaskName 'ZhixinAI-Tunnel' -Confirm:$false -ErrorAction SilentlyContinue
$action = New-ScheduledTaskAction -Execute $bash -Argument "`"$root/scripts/run-tunnel-cloudflare.sh`"" -WorkingDirectory $root
$trigger = New-ScheduledTaskTrigger -AtLogOn
$settings = New-ScheduledTaskSettingsSet -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries -RestartCount 10 -RestartInterval (New-TimeSpan -Minutes 1) -ExecutionTimeLimit ([TimeSpan]::Zero) -MultipleInstances IgnoreNew
Register-ScheduledTask -TaskName 'ZhixinAI-Tunnel' -Action $action -Trigger $trigger -Settings $settings -RunLevel Limited -User $env:USERNAME | Out-Null
Start-ScheduledTask -TaskName 'ZhixinAI-Tunnel'
```

---

## 常驻脚本一览

| 脚本 | 作用 |
|---|---|
| `run-server.sh` | 后端 8791（**必须在 `apps/server` 下跑**，dotenv 才读得到 `.env`、路径别名才解析得了） |
| `run-web.sh` | 前端：优先生产构建静态服务 5182，无构建产物则退回 Vite dev 5181 |
| `run-tunnel.sh` | localhost.run 临时隧道（带断线重连，写 `.public-url.txt`） |
| `run-tunnel-cloudflare.sh` | **Cloudflare 命名隧道（固定域名，推荐）** |

---

## 服务端如何知道当前公网地址

服务端**每次建单**都读 `.public-url.txt` 拼 `notify_url` / `return_url`：

- 隧道域名变了 → 不用改 `.env`、不用重建订单
- 复用中的待付订单会**重新签发表单**（见 `refreshPayParams`），
  所以同一个订单单号也能拿到最新域名

实测：改运行时地址后复用同一订单，`notify_url` 自动跟随，**未重启服务**。

---

## 常用排查

```bash
# 当前公网地址
cat E:/AI软件项目-知心AI/.public-url.txt

# 三件套存活
curl -s -o /dev/null -w "8791=%{http_code}\n" http://127.0.0.1:8791/api/health
curl -s -o /dev/null -w "5182=%{http_code}\n" http://127.0.0.1:5182/

# 隧道日志
tail -20 E:/AI软件项目-知心AI/.public-tunnel.log
```

| 现象 | 原因 |
|---|---|
| 首页 403 `This host is not allowed` | Vite 的 `allowedHosts` 没放开（现在用静态服务 5182，无此问题） |
| 首页 502 / `no tunnel` | 隧道断了 —— 计划任务会自动重连，等几秒 |
| 建单报 `PROXY_ERROR` | 后端 8791 没起来，看 `ZhixinAI-Server` 任务状态 |
| 通知收不到 | 订单的 `notify_url` 是建单时固化的 —— 现在的实现会复用订单时重新签发表单，重建一次订单即可 |
