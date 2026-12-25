# Installs, tests, prepares and runs the 150-item pilot. Never starts the full run.
# Safe to run again: finished steps are skipped or resumed. Log: training\work\pilot.log
$root = Split-Path $PSScriptRoot
Set-Location $root
$py = "training\.venv\Scripts\python.exe"
$log = "training\work\pilot.log"
New-Item -ItemType Directory -Force training\work | Out-Null

function Step($name, $command) {
    "$(Get-Date -Format s) START $name" | Out-File $log -Append -Encoding utf8
    cmd /c "$command >> $log 2>&1"
    $code = $LASTEXITCODE
    "$(Get-Date -Format s) END $name exit $code" | Out-File $log -Append -Encoding utf8
    if ($code -ne 0) { exit $code }
}

if (-not (Test-Path $py)) { Step "venv" "uv venv training\.venv --python 3.14" }
Step "install" "uv pip install --python $py -r training\requirements.txt"
Step "test" "$py -I training\test_pipeline.py"
if (-not (Test-Path training\gold\gold_blank.csv)) { Step "prepare" "$py -I training\prepare.py" }
Step "pilot" "$py -I training\label.py --limit 150 --wait"
