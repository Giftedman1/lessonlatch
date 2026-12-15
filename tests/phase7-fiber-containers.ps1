$ErrorActionPreference = 'Stop'
$docker = Get-Command docker.exe -ErrorAction SilentlyContinue | Select-Object -ExpandProperty Source
if (-not $docker) {
    $backend = Get-Process com.docker.backend | Select-Object -First 1 -ExpandProperty Path
    $docker = Join-Path (Split-Path $backend) 'bin/docker.exe'
}
function Invoke-Docker {
    $result = & $docker @args
    if ($LASTEXITCODE -ne 0) { throw 'Disposable Fiber Docker command failed.' }
    $result
}

$prefix = 'lessonlatch-phase7-test-' + [guid]::NewGuid().ToString('N').Substring(0,12)
$roles = @('payer', 'merchant')
$nodeImage = 'lessonlatch-phase7-fnn:local'
$workerImage = 'lessonlatch-phase7-worker:local'
$createdVolumes = @()
$activeContainers = @()
$settings = @{}
function Await-Log($container, $expected) {
    for ($i = 0; $i -lt 25; $i++) {
        $output = & $docker logs $container 2>&1 | Out-String
        if ($output.Contains($expected)) { return }
        Start-Sleep -Seconds 1
    }
    & $docker ps -a --filter "name=$prefix" --format '{{.Names}} {{.Status}}'
    foreach ($other in @("$prefix-payer","$prefix-merchant",$container)) {
        & $docker logs --tail 4 $other 2>$null | Where-Object { $_ -match '^(Pudge rehearsal|Fiber process|Fiber startup)' }
    }
    $readiness = 'for (const role of ["payer","merchant"]){ const key="LESSONLATCH_CLOUD_"+role.toUpperCase(); try { const r=await fetch(process.env[key+"_RPC"]+"/health",{headers:{Authorization:"Bearer "+process.env[key+"_TOKEN"]}});console.log(role,r.status,await r.json()); }catch(e){console.log(role,e.cause?.code??e.name);} }'
    & $docker exec $container node --input-type=module -e $readiness
    throw 'Disposable worker readiness state was not observed.'
}

$null = Invoke-Docker network create $prefix
try {
    foreach ($role in $roles) {
        $volume = "$prefix-$role"
        $null = Invoke-Docker volume create $volume
        $createdVolumes += $volume
        $password = [Convert]::ToHexString([Security.Cryptography.RandomNumberGenerator]::GetBytes(32)).ToLowerInvariant()
        $token = [Convert]::ToHexString([Security.Cryptography.RandomNumberGenerator]::GetBytes(32)).ToLowerInvariant()
        $bootstrap = "$prefix-seed-$role"
        $activeContainers += $bootstrap
        $null = Invoke-Docker run -d --pull never --network $prefix --name $bootstrap --mount "source=$volume,target=/state" --log-driver none -e "FIBER_SECRET_KEY_PASSWORD=$password" --entrypoint /bin/sh $nodeImage -c 'set -eu; umask 077; mkdir /state/ckb; od -An -N32 -tx1 /dev/urandom | tr -d " \n" >/state/ckb/key; exec /usr/local/bin/fnn -d /state -c /app/testnet.yml'
        $probe = 'const r = await fetch("http://127.0.0.1:8227",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({jsonrpc:"2.0",id:1,method:"node_info",params:[]}),signal:AbortSignal.timeout(2000)}); const {result}=await r.json(); if(result?.version!=="0.10.1" || !/^0[23][a-f0-9]{64}$/.test(result.pubkey)) process.exit(1); console.log(result.pubkey);'
        $identity = $null
        for ($i = 0; $i -lt 20; $i++) {
            $identity = & $docker exec $bootstrap node --input-type=module -e $probe 2>$null
            if ($LASTEXITCODE -eq 0) { break }
            Start-Sleep -Seconds 1
        }
        if ($identity -notmatch '^0[23][a-f0-9]{64}$') { throw 'Bootstrap identity unavailable.' }
        $null = Invoke-Docker stop --time 15 $bootstrap
        $null = Invoke-Docker rm $bootstrap
        $activeContainers = @($activeContainers | Where-Object { $_ -ne $bootstrap })
        $container = "$prefix-$role"
        $activeContainers += $container
        $null = Invoke-Docker run -d --rm --pull never --network $prefix --network-alias "lessonlatch-$role.railway.internal" --name $container --memory 512m --cpus 1 --mount "source=$volume,target=/state" -e "LL_FNN_ROLE=$role" -e "LL_FNN_IDENTITY=$identity" -e "LL_FNN_RPC_TOKEN=$token" -e "LL_FNN_KEY_PASSWORD=$password" $nodeImage
        $settings[$role] = @{ Token=$token; Identity=$identity }
    }
    $volume = "$prefix-worker"
    $null = Invoke-Docker volume create $volume
    $createdVolumes += $volume
    $worker = "$prefix-worker"
    $activeContainers += $worker
    $options = @('--network', $prefix, '--name', $worker, '--memory', '256m', '--cpus', '0.5',
        '--mount', "source=$volume,target=/state", '-e', 'LESSONLATCH_PUDGE_EXECUTE=0')
    foreach ($role in $roles) {
        $key = 'LESSONLATCH_CLOUD_' + $role.ToUpperInvariant()
        $options += @('-e', "$($key)_RPC=http://lessonlatch-$role.railway.internal:8230",
            '-e', "$($key)_TOKEN=$($settings[$role].Token)", '-e', "$($key)_IDENTITY=$($settings[$role].Identity)")
    }
    $null = Invoke-Docker run -d --rm --pull never @options $workerImage
    Await-Log $worker 'Pudge rehearsal ready'
    Invoke-Docker stats --no-stream --format '{{.Name}} {{.CPUPerc}} {{.MemUsage}} {{.NetIO}}' "$prefix-payer" "$prefix-merchant" $worker
    $null = Invoke-Docker exec $worker node -e 'require("node:fs").writeFileSync("/state/issue-evidence/fixture.txt","fixture-only",{flag:"wx"})'
    $null = Invoke-Docker stop --time 15 $worker
    foreach ($role in $roles) { $null = Invoke-Docker restart --time 15 "$prefix-$role" }
    $null = Invoke-Docker pause "$prefix-merchant"
    $null = Invoke-Docker run -d --rm --pull never @options $workerImage
    Await-Log $worker 'Pudge rehearsal unavailable'
    $null = Invoke-Docker unpause "$prefix-merchant"
    Await-Log $worker 'Pudge rehearsal ready'
    $null = Invoke-Docker exec $worker node -e 'if(require("node:fs").readFileSync("/state/issue-evidence/fixture.txt","utf8")!=="fixture-only")process.exit(1)'
    Write-Output 'Both pinned node identities and zero-channel state survived restart. The worker recovery volume survived recreation.'
} finally {
    & $docker unpause "$prefix-merchant" 2>$null | Out-Null
    foreach ($container in $activeContainers) {
        & $docker stop --time 15 $container 2>$null | Out-Null
        & $docker rm $container 2>$null | Out-Null
    }
    foreach ($volume in $createdVolumes) {
        if ($volume -notlike "$prefix-*") { throw 'Unexpected fixture volume name.' }
        & $docker volume rm $volume | Out-Null
    }
    & $docker network rm $prefix | Out-Null
}
