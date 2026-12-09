# 安装开机自启：后端(8791) + 前端静态服务(5182) + SSH 隧道
# 隧道起好后会把当前公网域名写入 .public-url.txt，服务端每次建单都读它拼 notify_url，
# 因此域名轮换后回调地址自动跟随，无需人工干预。
$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
$bash = 'C:/Program Files\Git\bin\bash.exe'
if (-not (Test-Path $bash)) { $bash = 'D:/WorkBuddy_international/WorkBuddyAI/versions/5.12.3/resources/vendor/PortableGit/bin/bash.exe' }

function Add-Task($name, $command, $args) {
  Unregister-ScheduledTask -TaskName $name -Confirm:$false -ErrorAction SilentlyContinue
  $action = New-ScheduledTaskAction -Execute $command -Argument $args -WorkingDirectory $root
  $trigger = New-ScheduledTaskTrigger -AtLogOn
  $settings = New-ScheduledTaskSettingsSet -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries -RestartCount 5 -RestartInterval (New-TimeSpan -Minutes 1) -ExecutionTimeLimit ([TimeSpan]::Zero)
  Register-ScheduledTask -TaskName $name -Action $action -Trigger $trigger -Settings $settings -RunLevel Limited | Out-Null
  Write-Output "  已注册计划任务: $name"
}

Add-Task 'ZhixinAI-Server' $bash "`"$root/scripts/run-server.sh`""
Add-Task 'ZhixinAI-Web'    $bash "`"$root/scripts/run-web.sh`""
Add-Task 'ZhixinAI-Tunnel' $bash "`"$root/scripts/run-tunnel.sh`""

Write-Output ''
Write-Output '完成。开机/登录后自动拉起三件套。'
Write-Output '查看状态: Get-ScheduledTask -TaskName ZhixinAI-* | Get-ScheduledTaskInfo'
