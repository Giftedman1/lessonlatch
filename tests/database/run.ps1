$ErrorActionPreference = 'Stop'
$root = Split-Path (Split-Path $PSScriptRoot -Parent) -Parent
$name = 'lessonlatch-phase1-db-' + [Guid]::NewGuid().ToString('N')
$database = 'lessonlatch_phase1'
$image = 'public.ecr.aws/supabase/postgres:17.11.0.011'
$container = docker run --rm --detach --pull never --network none --name $name -e POSTGRES_HOST_AUTH_METHOD=trust -e "POSTGRES_DB=$database" $image
if ($LASTEXITCODE -ne 0 -or -not $container) { throw 'Could not start the isolated PostgreSQL fixture.' }
try {
    $ready = $false
    for ($attempt = 0; $attempt -lt 30; $attempt++) {
        docker exec $container pg_isready -U supabase_admin -d $database | Out-Null
        if ($LASTEXITCODE -eq 0) {
            $state = docker inspect --format '{{.State.Health.Status}}' $container
            if ($state -eq 'healthy') { $ready = $true; break }
        }
        Start-Sleep -Seconds 2
    }
    if (-not $ready) { throw 'Isolated PostgreSQL did not become healthy.' }
    $files = @((Get-Item -LiteralPath (Join-Path $PSScriptRoot 'storage-fixture.sql')))
    $files += @(Get-ChildItem -File -LiteralPath (Join-Path $root 'supabase/migrations') -Filter '*.sql' | Sort-Object Name)
    $files += Get-Item -LiteralPath (Join-Path $PSScriptRoot 'foundation.test.sql')
    $files += Get-Item -LiteralPath (Join-Path $PSScriptRoot 'simulated-checkout.test.sql')
    $files += Get-Item -LiteralPath (Join-Path $PSScriptRoot 'pudge.test.sql')
    foreach ($file in $files) {
        if ($file.Name -eq 'foundation.test.sql') {
            docker exec $container createdb -U supabase_admin -T $database lessonlatch_multi_course
            if ($LASTEXITCODE -ne 0) { throw 'Could not create isolated multi-course fixture database.' }
            docker exec $container createdb -U supabase_admin -T $database lessonlatch_pudge_scope
            if ($LASTEXITCODE -ne 0) { throw 'Could not create independent Pudge fixture database.' }
            docker exec $container createdb -U supabase_admin -T $database lessonlatch_pudge_upgrade
            if ($LASTEXITCODE -ne 0) { throw 'Could not create Pudge upgrade fixture database.' }
        }
        Write-Output "Running $($file.Name)"
        [IO.File]::ReadAllText($file.FullName) | docker exec -i $container psql -X -q -1 -v ON_ERROR_STOP=1 -U supabase_admin -d $database
        if ($LASTEXITCODE -ne 0) { throw "$($file.Name) failed." }
    }
    node (Join-Path $PSScriptRoot 'multi-course.test.mjs') $container lessonlatch_multi_course
    if ($LASTEXITCODE -ne 0) { throw 'Isolated multi-course database tests failed.' }
    node (Join-Path $PSScriptRoot 'concurrency.test.mjs') $container $database
    if ($LASTEXITCODE -ne 0) { throw 'Independent PostgreSQL concurrency tests failed.' }
    node (Join-Path $PSScriptRoot 'pudge-scope.test.mjs') $container
    if ($LASTEXITCODE -ne 0) { throw 'Cross-program Pudge tests failed.' }
    node (Join-Path $PSScriptRoot 'pudge-scope.test.mjs') $container lessonlatch_pudge_upgrade upgrade
    if ($LASTEXITCODE -ne 0) { throw 'Pudge upgrade tests failed.' }
} finally {
    docker stop $container | Out-Null
}
