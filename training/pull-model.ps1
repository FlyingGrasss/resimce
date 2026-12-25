# Downloads the labelling model on a slow, unreliable connection. Each retry resumes.
$log = Join-Path $PSScriptRoot 'work\pull.log'
for ($i = 1; $i -le 500; $i++) {
  & ollama show qwen3:8b *> $null
  if ($LASTEXITCODE -eq 0) { "$(Get-Date -Format s) DONE after $($i - 1) attempts" | Out-File $log -Append -Encoding utf8; exit 0 }
  "$(Get-Date -Format s) attempt $i" | Out-File $log -Append -Encoding utf8
  & ollama pull qwen3:8b *> $null
  Start-Sleep -Seconds 20
}
"$(Get-Date -Format s) GAVE UP" | Out-File $log -Append -Encoding utf8
exit 1
