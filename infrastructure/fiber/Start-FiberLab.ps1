[CmdletBinding()]
param()

$ErrorActionPreference = 'Stop'
$compose = Join-Path $PSScriptRoot 'compose.yml'
$docker = (Get-Command docker.exe -CommandType Application -ErrorAction Stop | Select-Object -First 1).Source

$version = & $docker run --rm --pull never --entrypoint fnn fiber:local --version
if ($LASTEXITCODE -ne 0 -or $version -notmatch '\bv0\.10\.1\b') {
    throw 'fiber:local must contain FNN v0.10.1.'
}

foreach ($role in 'learner', 'merchant') {
    & $docker compose -f $compose run --rm --no-deps -T $role provisioned
    if ($LASTEXITCODE -ne 0 -and $LASTEXITCODE -ne 1) { throw "Could not inspect $role volumes." }
    if ($LASTEXITCODE -eq 0) { continue }

    $seed = Join-Path $PSScriptRoot "$role/ckb/key"
    if (-not (Test-Path -LiteralPath $seed -PathType Leaf)) {
        throw "The original $role CKB key file is required to provision the lab."
    }
    # Mount the password volume writable only in this one-shot provisioning container.
    $secretVolume = "lessonlatch-fiber-$role-password"
    & $docker compose -f $compose run --rm --no-deps -T `
        --volume "${secretVolume}:/lab-provision" --volume "${seed}:/lab-seed:ro" $role provision
    if ($LASTEXITCODE -ne 0) { throw "Could not provision $role." }
}

& $docker compose -f $compose up -d --wait --wait-timeout 120
if ($LASTEXITCODE -ne 0) { throw 'The Fiber lab did not become healthy.' }
